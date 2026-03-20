/**
 * dashboard.js
 * Renders the main dashboard: stats row, notification banner, site cards.
 */

function renderDashboard() {
  const sites    = getSites();
  const sessions = getSessions();
  const plugins  = getPlugins();
  const status   = getNotificationStatus();

  // Stats
  const totalPlugins   = plugins.length;
  const totalSessions  = sessions.length;

  document.getElementById('statSites').textContent    = sites.length;
  document.getElementById('statPlugins').textContent  = totalPlugins;
  document.getElementById('statOverdue').textContent  = status.overdue.length;
  document.getElementById('statSessions').textContent = totalSessions;

  // Notification banner
  _renderNotifBanner(status);

  // Site grid
  _renderSiteGrid(sites, sessions, plugins, status);

  // Sidebar site list
  renderSidebarSiteList(sites, status);
}

function _renderNotifBanner(status) {
  const banner = document.getElementById('notifBanner');
  const total  = status.overdue.length + status.dueSoon.length;

  if (total === 0) { banner.classList.add('hidden'); return; }
  banner.classList.remove('hidden');

  const items = document.getElementById('notifItems');
  items.innerHTML = [
    ...status.overdue.map(s  => `<span class="notif-pill red" onclick="startMaintenance('${s.id}')">🔴 ${_esc(s.name)}</span>`),
    ...status.dueSoon.map(s  => `<span class="notif-pill amber" onclick="startMaintenance('${s.id}')">🟡 ${_esc(s.name)}</span>`),
  ].join('');

  document.getElementById('notifText').innerHTML =
    `<strong>${status.overdue.length} overdue</strong>, <strong>${status.dueSoon.length} due within 7 days</strong> — click a site to start maintenance.`;
}

function _renderSiteGrid(sites, sessions, plugins, status) {
  const grid = document.getElementById('sitesGrid');

  if (sites.length === 0) {
    grid.innerHTML = `
      <div class="empty-state" style="grid-column:1/-1">
        <div class="empty-icon">🌐</div>
        <div class="empty-title">No sites yet</div>
        <div class="empty-sub">Add your first client site to get started.<br>You can also import from an Excel file.</div>
        <button class="btn-primary" onclick="openAddSiteModal()">＋ Add Site</button>
      </div>`;
    return;
  }

  const allStatus = [...status.overdue, ...status.dueSoon, ...status.upToDate];

  grid.innerHTML = sites.map(site => {
    const siteStatus   = allStatus.find(s => s.id === site.id) || site;
    const siteSessions = sessions.filter(s => s.siteId === site.id);
    const sitePlugins  = plugins.filter(p => p.siteId === site.id);
    const lastSession  = siteSessions[0] || null;

    const statusInfo = _getStatusInfo(siteStatus, status);
    const initials   = site.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();

    return `
      <div class="site-card" onclick="startMaintenance('${site.id}')">
        <div class="site-card-top">
          <div class="site-card-avatar" style="background:${site.color}">${initials}</div>
          <div class="site-card-status ${statusInfo.cls}">
            ${statusInfo.dot} ${statusInfo.label}
          </div>
        </div>

        <div class="site-card-name">${_esc(site.name)}</div>
        <div class="site-card-url">${_esc(site.url || 'No URL')}</div>

        <div class="site-card-meta">
          <div class="meta-item">
            <div class="meta-label">WP Version</div>
            <div class="meta-value">${_esc(site.wpVersion || '—')}</div>
          </div>
          <div class="meta-item">
            <div class="meta-label">Cycle</div>
            <div class="meta-value">Every ${site.cycle} ${site.cycleUnit}</div>
          </div>
          <div class="meta-item">
            <div class="meta-label">Plugins</div>
            <div class="meta-value">${sitePlugins.length}</div>
          </div>
          <div class="meta-item">
            <div class="meta-label">Last Worked</div>
            <div class="meta-value">${lastSession ? _shortDate(lastSession.date) : 'Never'}</div>
          </div>
        </div>

        <div class="site-card-footer" onclick="event.stopPropagation()">
          <button class="btn-card-action btn-card-primary" onclick="startMaintenance('${site.id}')">
            ⚡ Maintain
          </button>
          <button class="btn-card-action btn-card-secondary" onclick="viewHistory('${site.id}')">
            📋 History
          </button>
          <button class="btn-card-action btn-card-secondary" onclick="openEditSiteModal('${site.id}')" style="flex:0;padding:8px 10px">
            ✏️
          </button>
        </div>
      </div>`;
  }).join('');
}

function _getStatusInfo(siteStatus, status) {
  if (status.overdue.find(s => s.id === siteStatus.id))
    return { cls: 'red',   dot: '🔴', label: 'Overdue' };
  if (status.dueSoon.find(s => s.id === siteStatus.id))
    return { cls: 'amber', dot: '🟡', label: 'Due Soon' };
  return { cls: 'green', dot: '🟢', label: 'Up to Date' };
}

function renderSidebarSiteList(sites, status) {
  const list = document.getElementById('sidebarSiteList');
  if (!list) return;

  document.getElementById('sidebarSiteCount').textContent = sites.length;

  if (sites.length === 0) {
    list.innerHTML = `
      <div class="sidebar-empty">
        <div class="sidebar-empty-icon">🌐</div>
        <div class="sidebar-empty-text">No sites added yet</div>
      </div>`;
    return;
  }

  const allStatus = [...(status?.overdue||[]), ...(status?.dueSoon||[]), ...(status?.upToDate||[])];

  list.innerHTML = sites.map(site => {
    const s        = allStatus.find(x => x.id === site.id);
    const dotCls   = s && status.overdue.find(x=>x.id===site.id) ? 'red'
                   : s && status.dueSoon.find(x=>x.id===site.id) ? 'amber' : '';
    const initials = site.name.split(' ').map(w=>w[0]).join('').slice(0,2).toUpperCase();
    const isActive = window.activeView === 'form' && window.activeSiteId === site.id;

    return `
      <div class="site-item ${isActive?'active':''}" onclick="startMaintenance('${site.id}')">
        <div class="site-avatar" style="background:${site.color}">${initials}</div>
        <div class="site-info">
          <div class="site-name">${_esc(site.name)}</div>
          <div class="site-url">${_esc(site.url||'no URL')}</div>
        </div>
        <div class="site-dot ${dotCls}"></div>
      </div>`;
  }).join('');
}

function _shortDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GB', { day:'2-digit', month:'short', year:'2-digit' });
}

function _esc(s) {
  return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
