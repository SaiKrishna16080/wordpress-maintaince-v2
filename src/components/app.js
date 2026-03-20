/**
 * app.js — WP Maintenance Report Generator v2
 * Main controller: view routing, site CRUD modals, maintenance session flow,
 * import/export, report generation with session save + plugin writeback.
 */

// ── Global view state ──
window.activeView   = 'dashboard'; // dashboard | form | history | import
window.activeSiteId = null;

// ── Init ──────────────────────────────────────────────────────────────────────
window.addEventListener('load', () => {
  const today = new Date();
  if (document.getElementById('maintDate'))
    document.getElementById('maintDate').value = today.toISOString().split('T')[0];
  if (document.getElementById('reportPeriod'))
    document.getElementById('reportPeriod').value =
      today.toLocaleString('default', { month:'long' }).toUpperCase() + '-' + today.getFullYear();

  initTaskPanel();
  renderTasks();

  if (hasData()) {
    showView('dashboard');
  } else {
    showView('import');
  }

  // Wire import file inputs
  document.getElementById('excelImportInput')?.addEventListener('change', e => {
    if (e.target.files[0]) _handleExcelImport(e.target.files[0]);
  });
  document.getElementById('jsonImportInput')?.addEventListener('change', e => {
    if (e.target.files[0]) importFromJSON(e.target.files[0],
      (s, p) => { showToast(`✓ Imported ${s} sites, ${p} plugins`); showView('dashboard'); },
      msg   => showToast(msg, true)
    );
  });
});

// ── View Router ───────────────────────────────────────────────────────────────
function showView(view, siteId) {
  window.activeView   = view;
  window.activeSiteId = siteId || null;

  document.getElementById('viewDashboard').style.display = view === 'dashboard' ? '' : 'none';
  document.getElementById('viewForm').style.display      = view === 'form'      ? '' : 'none';
  document.getElementById('viewHistory').style.display   = view === 'history'   ? '' : 'none';
  document.getElementById('viewImport').style.display    = view === 'import'    ? '' : 'none';

  // Nav active state
  document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
  const navMap = { dashboard:'navDashboard', form:'navDashboard', history:'navHistory', import:'navImport' };
  document.getElementById(navMap[view])?.classList.add('active');

  if (view === 'dashboard') {
    renderDashboard();
  } else if (view === 'form' && siteId) {
    _initMaintenanceForm(siteId);
  } else if (view === 'history' && siteId) {
    renderHistory(siteId);
  }
}

// ── Maintenance form init ─────────────────────────────────────────────────────
function startMaintenance(siteId) {
  showView('form', siteId);
}

function viewHistory(siteId) {
  showView('history', siteId);
}

function _initMaintenanceForm(siteId) {
  const site    = getSite(siteId);
  const plugins = getPluginsForSite(siteId);
  if (!site) return;

  // Banner
  const av       = document.getElementById('bannerAvatar');
  const initials = site.name.split(' ').map(w=>w[0]).join('').slice(0,2).toUpperCase();
  av.style.background = site.color;
  av.textContent      = initials;
  document.getElementById('bannerName').textContent    = site.name;
  document.getElementById('bannerUrl').textContent     = site.url || 'No URL';
  document.getElementById('bannerMeta').textContent    = `${plugins.length} plugins · Every ${site.cycle} ${site.cycleUnit}`;
  document.getElementById('formSubtitle').textContent  = `${site.name} — monthly retainer log`;

  // Pre-fill WP version
  if (site.wpVersion) document.getElementById('wpVersion').value = site.wpVersion;

  // Load plugins into table
  loadPluginsFromStorage(siteId);

  // Update sidebar highlight
  renderSidebarSiteList(getSites(), getNotificationStatus());
}

// ── Load plugins from storage into plugin table ───────────────────────────────
function loadPluginsFromStorage(siteId) {
  const plugins = getPluginsForSite(siteId);
  pluginRows  = [];
  pluginRowId = 0;

  plugins.forEach(p => {
    pluginRowId++;
    pluginRows.push({
      id:          pluginRowId,
      pluginDbId:  p.id,
      name:        p.name,
      category:    p.category,
      oldV:        p.currentVersion,
      newV:        '',
      updated:     false,
      fromSheet:   true,
      lastUpdated: p.lastUpdated,
    });
  });

  if (pluginRows.length === 0) addPluginRow(false);
  renderPluginTable();
}

// ── Collect form data ─────────────────────────────────────────────────────────
function collectData() {
  return {
    client:       getSite(window.activeSiteId) || { name:'Unknown', url:'' },
    maintDate:    document.getElementById('maintDate').value,
    handledBy:    document.getElementById('handledBy').value  || 'WP Maintenance Team',
    reportPeriod: document.getElementById('reportPeriod').value,
    hoursWorked:  document.getElementById('hoursWorked').value || '',
    wpVersion:    document.getElementById('wpVersion').value   || '',
    plugins:      getPluginRows(),
    tasks:        getCheckedTasks(),
    notes:        document.getElementById('maintNotes').value,
    generatedAt:  new Date().toLocaleString(),
  };
}

// ── Generate Report ───────────────────────────────────────────────────────────
async function generateReport() {
  const btn = document.getElementById('generateBtn');
  btn.textContent = '⏳ Generating…';
  btn.disabled    = true;
  await new Promise(r => setTimeout(r, 80));

  const data = collectData();

  try {
    if (selectedFormat === 'pdf') await generatePDF(data);
    else                           await generateDOCX(data);

    // Save session record
    const updatedPlugins = data.plugins
      .filter(p => p.updated && p.name.trim())
      .map(p => ({ pluginId: p.pluginDbId || '', name: p.name, oldV: p.oldV, newV: p.newV }));

    const sessionId = saveSession({
      siteId:         window.activeSiteId,
      siteName:       data.client.name,
      date:           new Date().toISOString(),
      handledBy:      data.handledBy,
      hoursWorked:    data.hoursWorked,
      wpVersion:      data.wpVersion,
      reportPeriod:   data.reportPeriod,
      updatedPlugins,
      tasks:          data.tasks,
      notes:          data.notes,
    });

    // Update plugin versions in storage + save snapshot for revert
    const withNewV = updatedPlugins.filter(p => p.newV && p.newV.trim());
    if (withNewV.length > 0) {
      applyPluginUpdates(window.activeSiteId, withNewV.map(p => ({ pluginId: p.pluginId, newV: p.newV })), sessionId);
    }

    // Update site WP version if changed
    if (data.wpVersion) {
      const site = getSite(window.activeSiteId);
      if (site && site.wpVersion !== data.wpVersion) {
        saveSite({ ...site, wpVersion: data.wpVersion });
      }
    }

    showToast(`✓ ${selectedFormat.toUpperCase()} downloaded & session saved`);

    // Show revert hint
    if (withNewV.length > 0) {
      setTimeout(() => showToast(`💾 ${withNewV.length} plugin version${withNewV.length!==1?'s':''} updated in master data`), 1200);
    }

  } catch (err) {
    console.error('[app] Generation failed:', err);
    showToast('Generation failed — check console', true);
  }

  btn.innerHTML = '<span>⬇</span> Generate Report';
  btn.disabled  = false;
}

// ── Format selector ───────────────────────────────────────────────────────────
let selectedFormat = 'pdf';
function selectFormat(fmt) {
  selectedFormat = fmt;
  document.getElementById('fmtPDF').classList.toggle('selected',  fmt==='pdf');
  document.getElementById('fmtDOCX').classList.toggle('selected', fmt==='docx');
  document.getElementById('rPDF').checked  = fmt==='pdf';
  document.getElementById('rDOCX').checked = fmt==='docx';
}

// ── Clear form ────────────────────────────────────────────────────────────────
function clearForm() {
  document.getElementById('handledBy').value   = '';
  document.getElementById('hoursWorked').value = '';
  document.getElementById('maintNotes').value  = '';
  if (window.activeSiteId) loadPluginsFromStorage(window.activeSiteId);
  resetTasks();
  showToast('Form cleared');
}

// ── ADD / EDIT SITE MODAL ─────────────────────────────────────────────────────
function openAddSiteModal() {
  _populateSiteModal(null);
  document.getElementById('siteModalTitle').textContent = 'Add New Site';
  document.getElementById('deleteSiteBtn').style.display = 'none';
  document.getElementById('addSiteModal').classList.add('open');
}

function openEditSiteModal(siteId) {
  const site = getSite(siteId);
  if (!site) return;
  _populateSiteModal(site);
  document.getElementById('siteModalTitle').textContent  = 'Edit Site';
  document.getElementById('deleteSiteBtn').style.display = '';
  document.getElementById('addSiteModal').classList.add('open');
}

function _populateSiteModal(site) {
  document.getElementById('siteModalId').value       = site?.id        || '';
  document.getElementById('siteName').value          = site?.name      || '';
  document.getElementById('siteUrl').value           = site?.url       || '';
  document.getElementById('siteEmail').value         = site?.email     || '';
  document.getElementById('siteWpVersion').value     = site?.wpVersion || '';
  document.getElementById('sitePhpVersion').value    = site?.phpVersion|| '';
  document.getElementById('siteCycle').value         = site?.cycle     || '1';
  document.getElementById('siteCycleUnit').value     = site?.cycleUnit || 'month';
}

function closeSiteModal() {
  document.getElementById('addSiteModal').classList.remove('open');
}

function saveSiteFromModal() {
  const id   = document.getElementById('siteModalId').value;
  const name = document.getElementById('siteName').value.trim();
  if (!name) { document.getElementById('siteName').focus(); return; }

  const COLORS = ['#3b6ef0','#10b981','#f59e0b','#6c3aed','#ef4444','#0ea5e9','#f97316','#84cc16'];
  const existing = id ? getSite(id) : null;

  saveSite({
    id:         id || undefined,
    name,
    url:        document.getElementById('siteUrl').value.trim(),
    email:      document.getElementById('siteEmail').value.trim(),
    wpVersion:  document.getElementById('siteWpVersion').value.trim(),
    phpVersion: document.getElementById('sitePhpVersion').value.trim(),
    cycle:      parseInt(document.getElementById('siteCycle').value) || 1,
    cycleUnit:  document.getElementById('siteCycleUnit').value,
    color:      existing?.color || COLORS[getSites().length % COLORS.length],
    createdAt:  existing?.createdAt,
  });

  closeSiteModal();
  showToast(id ? '✓ Site updated' : '✓ Site added');
  renderDashboard();
}

function deleteSiteFromModal() {
  const id = document.getElementById('siteModalId').value;
  if (!id) return;
  if (!confirm('Delete this site and all its plugin data, sessions and history? This cannot be undone.')) return;
  deleteSite(id);
  closeSiteModal();
  showToast('Site deleted');
  renderDashboard();
}

// ── ADD PLUGIN MODAL ──────────────────────────────────────────────────────────
function openAddPluginModal(siteId) {
  document.getElementById('pluginSiteId').value      = siteId;
  document.getElementById('pluginName').value        = '';
  document.getElementById('pluginVersion').value     = '';
  document.getElementById('pluginCategory').value    = '';
  document.getElementById('addPluginModal').classList.add('open');
}

function closePluginModal() {
  document.getElementById('addPluginModal').classList.remove('open');
}

function savePluginFromModal() {
  const siteId   = document.getElementById('pluginSiteId').value;
  const name     = document.getElementById('pluginName').value.trim();
  const version  = document.getElementById('pluginVersion').value.trim();
  const category = document.getElementById('pluginCategory').value.trim();

  if (!name) { document.getElementById('pluginName').focus(); return; }

  savePlugin({ siteId, name, currentVersion: version, category, lastUpdated: '' });
  closePluginModal();
  showToast('✓ Plugin added');
  if (window.activeView === 'form') loadPluginsFromStorage(siteId);
}

// ── EXCEL IMPORT ──────────────────────────────────────────────────────────────
function _handleExcelImport(file) {
  parseDataFile(
    file,
    (clients, plugins, fileName) => {
      const forceOverwrite = document.getElementById('importOverwrite')?.checked;
      const result = importFromExcel(clients, plugins, forceOverwrite);
      showToast(`✓ Imported ${result.sites} sites, ${result.plugins} plugins from ${fileName}`);
      showView('dashboard');
    },
    msg => showToast(msg, true)
  );
}

function triggerExcelImport() {
  document.getElementById('excelImportInput').click();
}

function triggerJsonImport() {
  document.getElementById('jsonImportInput').click();
}

// ── DOWNLOAD TEMPLATE ─────────────────────────────────────────────────────────
function downloadTemplate() {
  const wb = XLSX.utils.book_new();

  const clientData = [
    ['client_name','website_url','contact_email','wp_version','cycle','cycle_unit'],
    ['TechStartup Blog',  'techstartup.io',   'admin@techstartup.io',  '6.7.1','1','month'],
    ['E-Commerce Store',  'shopglobal.com',    'wp@shopglobal.com',     '6.6.2','2','month'],
    ['Portfolio Agency',  'creativestudio.co', 'team@creativestudio.co','6.7.0','1','month'],
  ];

  const pluginData = [
    ['client_name','plugin_name','current_version','category','last_updated'],
    ['TechStartup Blog', 'Yoast SEO',          '22.1',   'SEO',         '2026-02-15'],
    ['TechStartup Blog', 'WooCommerce',         '8.5.2',  'eCommerce',   '2026-02-15'],
    ['TechStartup Blog', 'Elementor',           '3.18.0', 'Builder',     '2026-02-15'],
    ['TechStartup Blog', 'WP Rocket',           '3.15.4', 'Performance', '2026-02-15'],
    ['TechStartup Blog', 'Wordfence Security',  '7.11.1', 'Security',    '2026-02-15'],
    ['E-Commerce Store', 'WooCommerce',         '8.4.0',  'eCommerce',   '2026-02-20'],
    ['E-Commerce Store', 'WooCommerce Stripe',  '8.2.1',  'Payment',     '2026-02-20'],
    ['E-Commerce Store', 'WP Super Cache',      '1.12.0', 'Performance', '2026-02-20'],
    ['Portfolio Agency', 'Elementor Pro',       '3.19.0', 'Builder',     '2026-01-30'],
    ['Portfolio Agency', 'WPForms',             '1.8.7',  'Forms',       '2026-01-30'],
  ];

  const ws1 = XLSX.utils.aoa_to_sheet(clientData);
  ws1['!cols'] = [{wch:26},{wch:24},{wch:28},{wch:12},{wch:8},{wch:10}];

  const ws2 = XLSX.utils.aoa_to_sheet(pluginData);
  ws2['!cols'] = [{wch:26},{wch:28},{wch:18},{wch:16},{wch:16}];

  XLSX.utils.book_append_sheet(wb, ws1, 'Clients');
  XLSX.utils.book_append_sheet(wb, ws2, 'Plugins');
  XLSX.writeFile(wb, 'wp_maintenance_template_v2.xlsx');
  showToast('✓ Template downloaded');
}

// ── TOAST ─────────────────────────────────────────────────────────────────────
let _toastTimer;
function showToast(msg, isError = false) {
  const toast = document.getElementById('toast');
  document.getElementById('toastMsg').textContent  = msg;
  document.getElementById('toastIcon').textContent = isError ? '✗' : '✓';
  toast.style.borderColor = isError ? 'var(--red)' : 'var(--green)';
  toast.style.color       = isError ? 'var(--red)' : 'var(--green)';
  toast.classList.add('show');
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => toast.classList.remove('show'), 3400);
}
