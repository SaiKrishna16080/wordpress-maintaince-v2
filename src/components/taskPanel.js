/**
 * taskPanel.js
 * Manages the additional maintenance tasks checklist panel.
 * Supports default tasks, custom task entry (keyboard + button),
 * and toggle on/off.
 *
 * Exposes: initTaskPanel(), renderTasks(), toggleTask(),
 *          addCustomTask(), getCheckedTasks()
 */

// ── Default task list ──
let tasks = [
  { id: 'ui',       label: 'UI Fixes',                   checked: false },
  { id: 'perf',     label: 'Performance Optimization',   checked: false },
  { id: 'backup',   label: 'Backup Verified',            checked: false },
  { id: 'security', label: 'Security Scan',              checked: false },
  { id: 'uptime',   label: 'Uptime Monitoring',          checked: false },
  { id: 'db',       label: 'Database Cleanup',           checked: false },
];

/** Wire up the custom task input (Enter key support). */
function initTaskPanel() {
  const input = document.getElementById('customTaskInput');
  if (input) {
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') addCustomTask();
    });
  }
}

/** Toggle a task's checked state by id. */
function toggleTask(id) {
  const task = tasks.find(t => t.id === id);
  if (task) {
    task.checked = !task.checked;
    renderTasks();
  }
}

/** Add a new custom task from the input field. */
function addCustomTask() {
  const input = document.getElementById('customTaskInput');
  const val   = input.value.trim();
  if (!val) return;

  tasks.push({ id: `custom_${Date.now()}`, label: val, checked: true });
  input.value = '';
  renderTasks();
}

/** Return labels of all checked tasks. */
function getCheckedTasks() {
  return tasks.filter(t => t.checked).map(t => t.label);
}

/** Reset all tasks to unchecked (removes custom tasks). */
function resetTasks() {
  tasks.forEach(t => { t.checked = false; });
  // Remove custom tasks
  tasks = tasks.filter(t => !t.id.startsWith('custom_'));
  renderTasks();
}

/** Render the task grid. */
function renderTasks() {
  const grid = document.getElementById('taskGrid');
  if (!grid) return;

  grid.innerHTML = tasks.map(t => `
    <div class="task-item ${t.checked ? 'checked' : ''}" onclick="toggleTask('${t.id}')">
      <div class="task-cb">${t.checked ? '✓' : ''}</div>
      <div class="task-label">${_esc(t.label)}</div>
    </div>
  `).join('');
}

// ── Private helper ──
function _esc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
