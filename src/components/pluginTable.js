/**
 * pluginTable.js
 * Manages the plugin update table — dynamic add/remove rows,
 * toggle updated state, pre-load from sheet data.
 *
 * Exposes: loadPluginsForClient(), addPluginRow(), renderPluginTable(),
 *          updatePluginRow(), deletePluginRow()
 */

// ── Module state ──
let pluginRows  = [];
let pluginRowId = 0;

/** Load plugins for the selected client from the parsed sheet data. */
function loadPluginsForClient(clientName) {
  const clientPlugins = allPlugins.filter(p => p.client_name === clientName);

  pluginRows  = [];
  pluginRowId = 0;

  clientPlugins.forEach(p => {
    pluginRowId++;
    pluginRows.push({
      id:        pluginRowId,
      name:      p.plugin_name,
      category:  p.category,
      oldV:      p.current_version,
      lastUpdated: p.last_updated,
      newV:      '',
      updated:   false,
      fromSheet: true,
    });
  });

  // Always ensure at least one blank row for manual entry
  if (pluginRows.length === 0) addPluginRow(false);

  renderPluginTable();
}

/** Add a blank manual row. */
function addPluginRow(rerender = true) {
  pluginRowId++;
  pluginRows.push({
    id:          pluginRowId,
    name:        '',
    category:    '',
    oldV:        '',
    newV:        '',
    updated:     false,
    fromSheet:   false,
    lastUpdated: '',
  });
  if (rerender) renderPluginTable();
}

/** Update a single field on a row; re-render if toggling updated state. */
function updatePluginRow(id, field, val) {
  const row = pluginRows.find(r => r.id === id);
  if (!row) return;
  row[field] = val;
  if (field === 'updated') renderPluginTable();
}

/** Remove a row by id and re-render. */
function deletePluginRow(id) {
  pluginRows = pluginRows.filter(r => r.id !== id);
  renderPluginTable();
}

/** Get a clean snapshot of all named plugin rows (for report generation). */
function getPluginRows() {
  return pluginRows.filter(r => r.name.trim());
}

/** Render the full plugin table body. */
function renderPluginTable() {
  const tbody = document.getElementById('pluginTableBody');

  tbody.innerHTML = pluginRows.map((r, i) => `
    <tr>
      <td><span class="row-num">${i + 1}</span></td>

      <td>
        <input type="text" value="${_esc(r.name)}" placeholder="Plugin name…"
          oninput="updatePluginRow(${r.id}, 'name', this.value)"
          style="width:100%;min-width:160px">
        <span class="src-badge ${r.fromSheet ? 'src-sheet' : 'src-manual'}"
              title="${r.fromSheet ? 'Loaded from sheet' : 'Added manually'}">
          ${r.fromSheet ? 'sheet' : 'manual'}
        </span>
      </td>

      <td>
        <input type="text" value="${_esc(r.category)}" placeholder="e.g. SEO"
          oninput="updatePluginRow(${r.id}, 'category', this.value)"
          style="width:90px">
      </td>

      <td>
        <div class="ver-cell">
          <input type="text" class="ver-input ver-old"
            value="${_esc(r.oldV)}" placeholder="Old ver"
            title="${r.lastUpdated ? 'Last updated: ' + r.lastUpdated : 'Loaded from sheet'}"
            oninput="updatePluginRow(${r.id}, 'oldV', this.value)">
          <span class="ver-arrow">→</span>
          <input type="text" class="ver-input"
            value="${_esc(r.newV)}" placeholder="New ver"
            oninput="updatePluginRow(${r.id}, 'newV', this.value)"
            ${r.updated ? 'style="color:var(--green)"' : ''}>
        </div>
      </td>

      <td>
        <div class="toggle-wrap">
          <label class="toggle">
            <input type="checkbox" ${r.updated ? 'checked' : ''}
              onchange="updatePluginRow(${r.id}, 'updated', this.checked)">
            <span class="slider"></span>
          </label>
        </div>
      </td>

      <td>
        <div style="text-align:center">
          <button class="delete-row-btn" onclick="deletePluginRow(${r.id})" title="Remove row">✕</button>
        </div>
      </td>
    </tr>
  `).join('');

  // Update count badges
  const total   = pluginRows.length;
  const updated = pluginRows.filter(r => r.updated).length;

  document.getElementById('pluginCount').textContent =
    `${total} plugin${total !== 1 ? 's' : ''}`;

  const updBadge = document.getElementById('updatedCount');
  updBadge.textContent = `${updated} updated`;
  updBadge.style.display = updated > 0 ? 'inline-flex' : 'none';
}

// ── Private helpers ──
function _esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
