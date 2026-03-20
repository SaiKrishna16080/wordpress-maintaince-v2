/**
 * storage.js
 * All data persistence — localStorage read/write, JSON export/import,
 * session snapshots and revert logic.
 *
 * Data schema:
 *   wpm_sites    : Site[]
 *   wpm_plugins  : Plugin[]
 *   wpm_sessions : Session[]
 *   wpm_snapshots: Snapshot[]
 *
 * Site    : { id, name, url, email, wpVersion, phpVersion, cycle, cycleUnit, color, createdAt }
 * Plugin  : { id, siteId, name, category, currentVersion, lastUpdated }
 * Session : { id, siteId, siteName, date, handledBy, hoursWorked, wpVersion,
 *             updatedPlugins:[{pluginId,name,oldV,newV}], tasks, notes, reportPeriod }
 * Snapshot: { id, sessionId, siteId, date, plugins:[{pluginId,name,version}] }
 */

const DB = {
  SITES:     'wpm_sites',
  PLUGINS:   'wpm_plugins',
  SESSIONS:  'wpm_sessions',
  SNAPSHOTS: 'wpm_snapshots',
};

// ── Read / Write helpers ──────────────────────────────────────────────────────

function _get(key) {
  try { return JSON.parse(localStorage.getItem(key) || '[]'); }
  catch { return []; }
}

function _set(key, data) {
  localStorage.setItem(key, JSON.stringify(data));
}

function _id() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

// ── SITES ─────────────────────────────────────────────────────────────────────

function getSites()          { return _get(DB.SITES); }
function getSite(id)         { return getSites().find(s => s.id === id) || null; }

function saveSite(site) {
  const sites = getSites();
  const idx   = sites.findIndex(s => s.id === site.id);
  if (idx >= 0) sites[idx] = site;
  else          sites.push({ ...site, id: site.id || _id(), createdAt: site.createdAt || new Date().toISOString() });
  _set(DB.SITES, sites);
}

function deleteSite(id) {
  _set(DB.SITES,     getSites().filter(s => s.id !== id));
  _set(DB.PLUGINS,   getPlugins().filter(p => p.siteId !== id));
  _set(DB.SESSIONS,  getSessions().filter(s => s.siteId !== id));
  _set(DB.SNAPSHOTS, getSnapshots().filter(s => s.siteId !== id));
}

// ── PLUGINS ───────────────────────────────────────────────────────────────────

function getPlugins()              { return _get(DB.PLUGINS); }
function getPluginsForSite(siteId) { return getPlugins().filter(p => p.siteId === siteId); }

function savePlugin(plugin) {
  const plugins = getPlugins();
  const idx     = plugins.findIndex(p => p.id === plugin.id);
  if (idx >= 0) plugins[idx] = plugin;
  else          plugins.push({ ...plugin, id: plugin.id || _id() });
  _set(DB.PLUGINS, plugins);
}

function savePlugins(pluginList) {
  pluginList.forEach(p => savePlugin(p));
}

function deletePlugin(id) {
  _set(DB.PLUGINS, getPlugins().filter(p => p.id !== id));
}

/**
 * After report generation — update plugin currentVersion with new versions.
 * Also saves a snapshot first so we can revert.
 */
function applyPluginUpdates(siteId, updates, sessionId) {
  // 1. Save snapshot BEFORE applying
  _saveSnapshot(siteId, sessionId);

  // 2. Apply updates
  const plugins = getPlugins();
  const today   = new Date().toISOString().split('T')[0];

  updates.forEach(u => {
    const idx = plugins.findIndex(p => p.id === u.pluginId);
    if (idx >= 0 && u.newV) {
      plugins[idx].currentVersion = u.newV;
      plugins[idx].lastUpdated    = today;
    }
  });

  _set(DB.PLUGINS, plugins);
}

// ── SESSIONS ──────────────────────────────────────────────────────────────────

function getSessions()              { return _get(DB.SESSIONS); }
function getSessionsForSite(siteId) { return getSessions().filter(s => s.siteId === siteId).sort((a,b) => new Date(b.date) - new Date(a.date)); }

function saveSession(session) {
  const sessions = getSessions();
  const id       = session.id || _id();
  sessions.unshift({ ...session, id });
  _set(DB.SESSIONS, sessions);
  return id;
}

function deleteSession(id) {
  _set(DB.SESSIONS, getSessions().filter(s => s.id !== id));
}

// ── SNAPSHOTS (for revert) ────────────────────────────────────────────────────

function getSnapshots()              { return _get(DB.SNAPSHOTS); }
function getSnapshotsForSite(siteId) { return getSnapshots().filter(s => s.siteId === siteId); }

function _saveSnapshot(siteId, sessionId) {
  const plugins  = getPluginsForSite(siteId);
  const snapshot = {
    id:        _id(),
    sessionId,
    siteId,
    date:      new Date().toISOString(),
    plugins:   plugins.map(p => ({ pluginId: p.id, name: p.name, version: p.currentVersion })),
  };
  const snaps = getSnapshots();
  snaps.push(snapshot);
  _set(DB.SNAPSHOTS, snaps);
}

/**
 * Revert plugins to the state saved in a given snapshot.
 */
function revertToSnapshot(snapshotId) {
  const snap = getSnapshots().find(s => s.id === snapshotId);
  if (!snap) return false;

  const plugins = getPlugins();
  snap.plugins.forEach(sp => {
    const idx = plugins.findIndex(p => p.id === sp.pluginId);
    if (idx >= 0) plugins[idx].currentVersion = sp.version;
  });

  _set(DB.PLUGINS, plugins);

  // Remove this snapshot and any newer ones for this site
  const snapDate = new Date(snap.date);
  const filtered = getSnapshots().filter(s =>
    s.siteId !== snap.siteId || new Date(s.date) < snapDate
  );
  _set(DB.SNAPSHOTS, filtered);

  // Also remove the session that created this snapshot
  deleteSession(snap.sessionId);

  return true;
}

// ── IMPORT from Excel ─────────────────────────────────────────────────────────

/**
 * One-time import from parsed Excel data.
 * Only imports if no data exists yet (first-time setup).
 * @param {Array} clients
 * @param {Array} plugins
 * @param {Boolean} force — overwrite existing data
 */
function importFromExcel(clients, plugins, force = false) {
  const existing = getSites();
  if (existing.length > 0 && !force) return { sites: 0, plugins: 0 };

  const COLORS = [
    '#3b6ef0','#10b981','#f59e0b','#6c3aed',
    '#ef4444','#0ea5e9','#f97316','#84cc16',
  ];

  let siteCount   = 0;
  let pluginCount = 0;

  clients.forEach((c, i) => {
    const site = {
      id:         _id(),
      name:       c.name,
      url:        c.url   || '',
      email:      c.email || '',
      wpVersion:  c.wpVersion  || '',
      phpVersion: c.phpVersion || '',
      cycle:      c.cycle      || 1,
      cycleUnit:  c.cycleUnit  || 'month',
      color:      COLORS[i % COLORS.length],
      createdAt:  new Date().toISOString(),
    };
    saveSite(site);
    siteCount++;

    // Attach plugins
    plugins
      .filter(p => p.client_name === c.name)
      .forEach(p => {
        savePlugin({
          id:             _id(),
          siteId:         site.id,
          name:           p.plugin_name,
          category:       p.category       || '',
          currentVersion: p.current_version || '',
          lastUpdated:    p.last_updated    || '',
        });
        pluginCount++;
      });
  });

  return { sites: siteCount, plugins: pluginCount };
}

// ── EXPORT to JSON ────────────────────────────────────────────────────────────

function exportToJSON() {
  const data = {
    exportedAt: new Date().toISOString(),
    version:    2,
    sites:      getSites(),
    plugins:    getPlugins(),
    sessions:   getSessions(),
    snapshots:  getSnapshots(),
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = `wp-maintenance-backup-${new Date().toISOString().split('T')[0]}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

// ── IMPORT from JSON ──────────────────────────────────────────────────────────

function importFromJSON(file, onSuccess, onError) {
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const data = JSON.parse(e.target.result);
      if (!data.sites || !data.plugins) throw new Error('Invalid backup file');

      _set(DB.SITES,     data.sites     || []);
      _set(DB.PLUGINS,   data.plugins   || []);
      _set(DB.SESSIONS,  data.sessions  || []);
      _set(DB.SNAPSHOTS, data.snapshots || []);

      onSuccess(data.sites.length, data.plugins.length);
    } catch (err) {
      onError('Invalid backup file. Please use a file exported from this app.');
    }
  };
  reader.readAsText(file);
}

// ── EXPORT to Excel ───────────────────────────────────────────────────────────

function exportToExcel() {
  const sites   = getSites();
  const plugins = getPlugins();
  const wb      = XLSX.utils.book_new();

  // Clients sheet
  const clientRows = [['client_name','website_url','contact_email','wp_version','maintenance_cycle']];
  sites.forEach(s => clientRows.push([s.name, s.url, s.email, s.wpVersion, `Every ${s.cycle} ${s.cycleUnit}`]));
  const ws1 = XLSX.utils.aoa_to_sheet(clientRows);
  ws1['!cols'] = [{wch:28},{wch:26},{wch:28},{wch:14},{wch:20}];
  XLSX.utils.book_append_sheet(wb, ws1, 'Clients');

  // Plugins sheet
  const pluginRows = [['client_name','plugin_name','current_version','category','last_updated']];
  sites.forEach(s => {
    plugins.filter(p => p.siteId === s.id).forEach(p => {
      pluginRows.push([s.name, p.name, p.currentVersion, p.category, p.lastUpdated]);
    });
  });
  const ws2 = XLSX.utils.aoa_to_sheet(pluginRows);
  ws2['!cols'] = [{wch:28},{wch:28},{wch:18},{wch:16},{wch:16}];
  XLSX.utils.book_append_sheet(wb, ws2, 'Plugins');

  XLSX.writeFile(wb, `wp-maintenance-export-${new Date().toISOString().split('T')[0]}.xlsx`);
}

// ── CLEAR ALL DATA ────────────────────────────────────────────────────────────

function clearAllData() {
  Object.values(DB).forEach(key => localStorage.removeItem(key));
}

// ── NOTIFICATION CHECK ────────────────────────────────────────────────────────

/**
 * Returns sites that are overdue or due soon based on their maintenance cycle.
 * @returns { overdue: Site[], dueSoon: Site[], upToDate: Site[] }
 */
function getNotificationStatus() {
  const sites    = getSites();
  const sessions = getSessions();
  const today    = new Date();

  const overdue  = [];
  const dueSoon  = [];
  const upToDate = [];

  sites.forEach(site => {
    const siteSessions = sessions.filter(s => s.siteId === site.id);
    const lastSession  = siteSessions.length > 0
      ? new Date(siteSessions[0].date)
      : null;

    if (!lastSession) {
      overdue.push({ ...site, dueDate: null, lastSession: null });
      return;
    }

    // Calculate due date based on cycle
    const dueDate = new Date(lastSession);
    if (site.cycleUnit === 'month') dueDate.setMonth(dueDate.getMonth() + (site.cycle || 1));
    else if (site.cycleUnit === 'week') dueDate.setDate(dueDate.getDate() + (site.cycle || 1) * 7);

    const daysUntilDue = Math.ceil((dueDate - today) / (1000 * 60 * 60 * 24));
    const siteWithDue  = { ...site, dueDate: dueDate.toISOString(), lastSession: lastSession.toISOString(), daysUntilDue };

    if (daysUntilDue < 0)      overdue.push(siteWithDue);
    else if (daysUntilDue <= 7) dueSoon.push(siteWithDue);
    else                        upToDate.push(siteWithDue);
  });

  return { overdue, dueSoon, upToDate };
}

function hasData() {
  return getSites().length > 0;
}
