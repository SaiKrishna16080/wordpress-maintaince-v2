/**
 * history.js
 * Renders maintenance session history per site, with revert capability.
 */

function renderHistory(siteId) {
  const site     = getSite(siteId);
  const sessions = getSessionsForSite(siteId);
  const snaps    = getSnapshotsForSite(siteId);

  document.getElementById('historyTitle').textContent =
    site ? `${site.name} — History` : 'Maintenance History';

  const container = document.getElementById('historyList');

  if (sessions.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">📋</div>
        <div class="empty-title">No sessions yet</div>
        <div class="empty-sub">Maintenance sessions will appear here after you generate your first report for this site.</div>
        <button class="btn-primary" onclick="startMaintenance('${siteId}')">⚡ Start Maintenance</button>
      </div>`;
    return;
  }

  container.innerHTML = sessions.map(session => {
    const snap         = snaps.find(s => s.sessionId === session.id);
    const canRevert    = !!snap;
    const updatedCount = (session.updatedPlugins || []).length;

    return `
      <div class="history-item">
        <div class="history-header" onclick="_toggleHistoryBody('${session.id}')">
          <div>
            <div class="history-date">${_formatDate(session.date)}</div>
            <div class="history-meta">
              By ${_esc(session.handledBy || '—')}
              ${session.hoursWorked ? ` · ${session.hoursWorked}` : ''}
              ${session.reportPeriod ? ` · ${session.reportPeriod}` : ''}
            </div>
          </div>

          <div class="history-tags">
            ${updatedCount > 0 ? `<span class="history-tag">${updatedCount} plugin${updatedCount!==1?'s':''} updated</span>` : ''}
            ${session.wpVersion ? `<span class="history-tag">WP ${session.wpVersion}</span>` : ''}
            ${(session.tasks||[]).length > 0 ? `<span class="history-tag">${session.tasks.length} tasks</span>` : ''}
            <span style="font-size:12px;color:var(--text3);margin-left:4px">▾</span>
          </div>
        </div>

        <div class="history-body" id="hbody_${session.id}" style="display:none">

          ${(session.updatedPlugins||[]).length > 0 ? `
            <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:var(--text3);margin-bottom:8px">Updated Plugins</div>
            <div class="history-plugins">
              ${session.updatedPlugins.map(p => `
                <div class="history-plugin">
                  <div class="history-plugin-name">${_esc(p.name)}</div>
                  <span class="history-ver-old">${_esc(p.oldV||'—')}</span>
                  <span class="history-ver-arrow">→</span>
                  <span class="history-ver-new">${_esc(p.newV||'—')}</span>
                </div>`).join('')}
            </div>` : ''}

          ${(session.tasks||[]).length > 0 ? `
            <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:var(--text3);margin:12px 0 6px">Tasks Done</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              ${session.tasks.map(t => `<span class="badge badge-blue">${_esc(t)}</span>`).join('')}
            </div>` : ''}

          ${session.notes ? `
            <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:var(--text3);margin:12px 0 6px">Notes</div>
            <div style="font-size:12px;color:var(--text2);line-height:1.6;padding:10px 12px;background:var(--bg);border-radius:8px;border:1px solid var(--border)">${_esc(session.notes)}</div>` : ''}

          <div class="history-footer">
            <div class="history-notes">
              ${canRevert ? '⚠️ Reverting will restore plugin versions to before this session.' : 'No revert snapshot available for this session.'}
            </div>
            <div style="display:flex;gap:8px">
              ${canRevert ? `
                <button class="btn-danger" onclick="_confirmRevert('${snap.id}', '${session.id}', '${siteId}')">
                  ↩ Revert
                </button>` : ''}
              <button class="btn-icon" onclick="_deleteSession('${session.id}', '${siteId}')" title="Delete session">🗑</button>
            </div>
          </div>
        </div>
      </div>`;
  }).join('');
}

function _toggleHistoryBody(sessionId) {
  const body = document.getElementById(`hbody_${sessionId}`);
  if (!body) return;
  body.style.display = body.style.display === 'none' ? '' : 'none';
}

function _confirmRevert(snapId, sessionId, siteId) {
  if (!confirm('Are you sure you want to revert? This will restore plugin versions to before this session and delete the session record.')) return;

  const success = revertToSnapshot(snapId);
  if (success) {
    showToast('✓ Versions reverted successfully');
    renderHistory(siteId);
    renderDashboard();
  } else {
    showToast('Could not revert — snapshot not found', true);
  }
}

function _deleteSession(sessionId, siteId) {
  if (!confirm('Delete this session record? This cannot be undone.')) return;
  deleteSession(sessionId);
  showToast('Session deleted');
  renderHistory(siteId);
}

function _formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'long', year: 'numeric',
  });
}

function _esc(s) {
  return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
