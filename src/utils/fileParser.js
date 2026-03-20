/**
 * fileParser.js
 * Handles Excel (.xlsx/.xls) and CSV file parsing.
 * Depends on SheetJS (XLSX) loaded globally via CDN.
 *
 * Master sheet workflow:
 *   - Clients sheet : client_name | website_url | contact_email
 *   - Plugins sheet : client_name | plugin_name | current_version | category | last_updated
 *
 * current_version = version currently installed on site → becomes "Old Version" in report.
 * After report generation, the tool writes entered new versions back as current_version.
 */

// Holds the raw workbook so we can write back updated versions after report generation
let _rawWorkbook    = null;
let _loadedFileName = '';

/**
 * Entry point — reads a File, detects type, dispatches to parser.
 * @param {File}     file
 * @param {Function} onSuccess  — (clients[], plugins[], fileName)
 * @param {Function} onError    — (message)
 */
function parseDataFile(file, onSuccess, onError) {
  const name = file.name.toLowerCase();

  if (!name.endsWith('.xlsx') && !name.endsWith('.xls') && !name.endsWith('.csv')) {
    onError('Please upload an Excel (.xlsx / .xls) or CSV file.');
    return;
  }

  _loadedFileName = file.name;
  const reader    = new FileReader();

  reader.onload = (e) => {
    try {
      const result = name.endsWith('.csv')
        ? _parseCSV(e.target.result)
        : _parseExcel(e.target.result);
      onSuccess(result.clients, result.plugins, file.name);
    } catch (err) {
      console.error('[fileParser] Parse error:', err);
      onError('Could not parse the file. Please check the format and try again.');
    }
  };

  reader.onerror = () => onError('Failed to read the file.');

  if (name.endsWith('.csv')) reader.readAsText(file);
  else                       reader.readAsArrayBuffer(file);
}

/** Parse Excel workbook. Stores raw workbook for writeback. */
function _parseExcel(buffer) {
  _rawWorkbook = XLSX.read(buffer, { type: 'array' });

  const clientSheet = _rawWorkbook.SheetNames.find(n => n.toLowerCase().includes('client'));
  const pluginSheet = _rawWorkbook.SheetNames.find(n => n.toLowerCase().includes('plugin'));

  let rawClients = [];
  let rawPlugins = [];

  if (clientSheet) rawClients = XLSX.utils.sheet_to_json(_rawWorkbook.Sheets[clientSheet], { defval: '' });
  if (pluginSheet)  rawPlugins = XLSX.utils.sheet_to_json(_rawWorkbook.Sheets[pluginSheet],  { defval: '' });

  if (!clientSheet && !pluginSheet && _rawWorkbook.SheetNames.length >= 1) {
    rawPlugins = XLSX.utils.sheet_to_json(_rawWorkbook.Sheets[_rawWorkbook.SheetNames[0]], { defval: '' });
  }

  return _buildData(_normalizeRows(rawClients), _normalizeRows(rawPlugins));
}

/** Parse CSV string (plugins-only). */
function _parseCSV(text) {
  _rawWorkbook = XLSX.read(text, { type: 'string' });
  const rawPlugins = _normalizeRows(
    XLSX.utils.sheet_to_json(_rawWorkbook.Sheets[_rawWorkbook.SheetNames[0]], { defval: '' })
  );
  return _buildData([], rawPlugins);
}

/** Normalise row keys to lowercase_underscore format. */
function _normalizeRows(rows) {
  return rows.map(row => {
    const norm = {};
    Object.keys(row).forEach(k => {
      norm[k.toLowerCase().trim().replace(/\s+/g, '_')] = String(row[k]).trim();
    });
    return norm;
  });
}

/** Build structured clients[] and plugins[] from normalised rows. */
function _buildData(rawClients, rawPlugins) {
  const COLORS = [
    ['#4f8ef7','#1a2a4a'], ['#22d3a0','#0d2e25'], ['#f59e0b','#2e2000'],
    ['#a78bfa','#1e1340'], ['#fb7185','#2e0d18'], ['#38bdf8','#0c2030'],
    ['#f97316','#2e1500'], ['#84cc16','#142500'],
  ];

  const plugins = rawPlugins
    .filter(r => r.plugin_name || r.pluginname)
    .map(r => ({
      client_name:     r.client_name     || r.clientname  || r.client  || '',
      plugin_name:     r.plugin_name     || r.pluginname  || r.plugin  || '',
      current_version: r.current_version || r.currentversion || r.version || '',
      category:        r.category        || '',
      last_updated:    r.last_updated    || r.lastupdated || '',
    }));

  let clients;
  if (rawClients.length > 0) {
    clients = rawClients.map((r, i) => ({
      name:  r.client_name  || r.clientname || r.name  || `Client ${i + 1}`,
      url:   r.website_url  || r.websiteurl || r.url   || '',
      email: r.contact_email || r.email     || '',
      color: i % COLORS.length,
    }));
  } else {
    const seen = new Set();
    clients = [];
    plugins.forEach(p => {
      if (p.client_name && !seen.has(p.client_name)) {
        seen.add(p.client_name);
        clients.push({ name: p.client_name, url: '', email: '', color: clients.length % COLORS.length });
      }
    });
  }

  return { clients, plugins };
}

/**
 * Write updated plugin versions back into the master Excel and download it.
 * The entered new_version becomes the new current_version for next month.
 *
 * @param {Array} updatedPlugins — rows from pluginTable that have updated=true and newV filled
 * @returns {number} count of rows updated
 */
function writebackExcel(updatedPlugins) {
  if (!_rawWorkbook) return 0;

  const pluginSheetName = _rawWorkbook.SheetNames.find(n => n.toLowerCase().includes('plugin'));
  if (!pluginSheetName) return 0;

  const ws   = _rawWorkbook.Sheets[pluginSheetName];
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });

  if (rows.length < 2) return 0;

  // Map header names to column indices
  const headers    = rows[0].map(h => String(h).toLowerCase().trim().replace(/\s+/g, '_'));
  const colClient  = headers.indexOf('client_name');
  const colPlugin  = headers.indexOf('plugin_name');
  const colVersion = headers.findIndex(h => h.includes('current_version') || h === 'version');
  const colUpdated = headers.findIndex(h => h.includes('last_updated'));

  if (colVersion === -1) return 0;

  const today  = new Date().toISOString().split('T')[0];
  const lookup = {};

  updatedPlugins.forEach(p => {
    if (p.newV && p.newV.trim()) {
      lookup[`${p.client_name}|||${p.plugin_name}`] = p.newV.trim();
    }
  });

  let updatedCount = 0;
  for (let i = 1; i < rows.length; i++) {
    const clientName = colClient >= 0 ? String(rows[i][colClient] || '').trim() : '';
    const pluginName = colPlugin >= 0 ? String(rows[i][colPlugin] || '').trim() : '';
    const key        = `${clientName}|||${pluginName}`;

    if (lookup[key]) {
      rows[i][colVersion] = lookup[key];
      if (colUpdated >= 0) rows[i][colUpdated] = today;
      updatedCount++;
    }
  }

  if (updatedCount === 0) return 0;

  _rawWorkbook.Sheets[pluginSheetName] = XLSX.utils.aoa_to_sheet(rows);

  const baseName = _loadedFileName.replace(/\.[^.]+$/, '');
  XLSX.writeFile(_rawWorkbook, `${baseName}_updated.xlsx`);

  return updatedCount;
}
