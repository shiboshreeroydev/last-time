/**
 * Last Time — app logic. Data lives only in localStorage.
 * Storage shape: { version: 1, things: [{id,name,targetDays,createdAt}],
 *   logs: [{id,thingId,ts,note}] }
 */
import {
  daysSince, relativeTime, shortDate, fullDateTime, lastLog, learnedGapDays,
  overdueStatus, searchThings, computeStats, validateImport, toCSV, newId,
} from './core.js';

const KEY = 'lasttime-v1';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

const STARTERS = [
  { name: 'Washed my hair', targetDays: 3 },
  { name: 'Brushed my teeth', targetDays: 1 },
  { name: 'Changed bedsheets', targetDays: 7 },
  { name: 'Cleaned the bathroom', targetDays: 7 },
  { name: 'Watered plants', targetDays: 7 },
  { name: 'Took medication', targetDays: 1 },
  { name: 'Did laundry', targetDays: 7 },
  { name: 'Vacuumed', targetDays: 7 },
  { name: 'Changed the oil', targetDays: 90 },
  { name: 'Backed up files', targetDays: 30 },
];

let state = load();
let query = '';
let editingLogId = null;
let editingThingId = null;

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { version: 1, things: [], logs: [] };
    const data = JSON.parse(raw);
    if (!Array.isArray(data.things) || !Array.isArray(data.logs)) return { version: 1, things: [], logs: [] };
    return data;
  } catch { return { version: 1, things: [], logs: [] }; }
}
function save() { localStorage.setItem(KEY, JSON.stringify(state)); }
function logsFor(id) { return state.logs.filter((l) => l.thingId === id); }
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

function toast(msg) {
  const old = $('.toast'); if (old) old.remove();
  const t = document.createElement('div');
  t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}

/* ---------- rendering ---------- */
function render() {
  renderStats();
  renderList();
  renderSuggestions();
}

function renderStats() {
  const byThing = {};
  for (const th of state.things) byThing[th.id] = logsFor(th.id);
  const s = computeStats(state.things, byThing);
  $('#stat-logs').textContent = s.totalLogs;
  $('#stat-week').textContent = s.thisWeek;
  $('#stat-streak').textContent = s.longestStreakDays;
  $('#stat-consistent').textContent = s.mostConsistent ?? '—';
  $('#stat-consistent-label').textContent = s.mostConsistent ? 'most consistent' : 'most consistent';
}

function renderList() {
  const list = $('#things');
  const things = searchThings(query, state.things);
  if (state.things.length === 0) {
    list.innerHTML = `<div class="card empty"><div class="big">🕰️</div><p><strong>Nothing tracked yet.</strong></p><p>Add a thing below, or tap a suggestion — then tap “Did it now” whenever you do it. No reminders, no nagging. Just an answer when you ask.</p></div>`;
    return;
  }
  if (things.length === 0) {
    list.innerHTML = `<div class="card empty"><p>No matches for “${esc(query)}”.</p><p>Try a shorter word, or add it as a new thing below.</p></div>`;
    return;
  }
  list.innerHTML = things.map((th) => {
    const logs = logsFor(th.id).sort((a, b) => b.ts - a.ts);
    const last = lastLog(logs);
    const status = overdueStatus(th, logs);
    const days = last ? daysSince(last.ts) : null;
    const gap = learnedGapDays(logs);
    const cls = status.status === 'overdue' ? ' overdue' : status.status === 'due' ? ' due' : '';
    const big = last
      ? `<div class="days-big">${days} <small>${days === 1 ? 'day' : 'days'} ago</small></div>
         <p class="last-line">Last time: ${relativeTime(last.ts)} · ${shortDate(last.ts)}</p>`
      : `<div class="days-big"><small>not yet</small></div><p class="last-line">No logs yet — tap “Did it now” when you do it.</p>`;
    const overdue = status.status !== 'ok'
      ? `<p class="overdue-note">${status.status === 'due' ? 'Due around now' : `Overdue by ${status.overdueByDays} ${status.overdueByDays === 1 ? 'day' : 'days'}`} — no rush, just a gentle note.</p>` : '';
    const expect = th.targetDays
      ? `<p class="expect-note">Your target: every ${th.targetDays} ${th.targetDays === 1 ? 'day' : 'days'}.</p>`
      : gap !== null
        ? `<p class="expect-note">Your usual gap: about every ${Math.round(gap)} ${Math.round(gap) === 1 ? 'day' : 'days'} (learned from your history).</p>`
        : `<p class="expect-note">Log it a few times and I'll learn your usual gap.</p>`;
    const history = logs.map((l) => `
      <li>
        <span>${fullDateTime(l.ts)}${l.note ? ` <span class="note">— ${esc(l.note)}</span>` : ''}</span>
        <span class="row-btns">
          <button data-edit-log="${l.id}" aria-label="Edit this log">Edit</button>
          <button data-del-log="${l.id}" aria-label="Delete this log">Delete</button>
        </span>
      </li>`).join('');
    return `<article class="card${cls}" data-thing="${th.id}">
      <div class="thing-head">
        <div>
          <h3 class="thing-name">${esc(th.name)}</h3>
          <p class="thing-meta">${logs.length} ${logs.length === 1 ? 'time' : 'times'} logged</p>
        </div>
        <div style="text-align:right;flex:none">${big}</div>
      </div>
      ${overdue}${expect}
      <div class="actions">
        <button class="btn primary" data-did="${th.id}">✓ Did it now</button>
        <button class="btn" data-log="${th.id}">Log a past time</button>
        <button class="btn ghost" data-edit-thing="${th.id}">Edit</button>
      </div>
      <details class="history">
        <summary>History (${logs.length})</summary>
        ${logs.length ? `<ul class="history-list">${history}</ul>` : '<p class="hint">No entries yet.</p>'}
      </details>
    </article>`;
  }).join('');
}

function renderSuggestions() {
  const have = new Set(state.things.map((t) => t.name.toLowerCase()));
  $('#suggestions').innerHTML = STARTERS.map((s) => {
    const added = have.has(s.name.toLowerCase());
    return `<button class="chip${added ? ' added' : ''}" data-starter="${esc(s.name)}" ${added ? 'disabled aria-disabled="true"' : ''}>+ ${esc(s.name)}</button>`;
  }).join('');
}

/* ---------- actions ---------- */
function addThing(name, targetDays = null) {
  name = (name || '').trim();
  if (!name) { toast('Give it a name first.'); return null; }
  if (state.things.some((t) => t.name.toLowerCase() === name.toLowerCase())) { toast('That one is already tracked.'); return null; }
  const th = { id: newId('thing'), name, targetDays, createdAt: Date.now() };
  state.things.push(th); save(); render();
  return th;
}

function logNow(thingId, ts = Date.now(), note = '') {
  state.logs.push({ id: newId('log'), thingId, ts, note });
  save(); render();
}

function deleteThing(id) {
  const th = state.things.find((t) => t.id === id);
  if (!th) return;
  state.things = state.things.filter((t) => t.id !== id);
  state.logs = state.logs.filter((l) => l.thingId !== id);
  save(); render();
  toast(`Removed “${th.name}” and its history.`);
}

/* ---------- dialogs ---------- */
const logDialog = $('#log-dialog');
const thingDialog = $('#thing-dialog');

function openLogDialog(thingId, existing = null) {
  editingLogId = existing?.id ?? null;
  $('#log-thing-id').value = thingId;
  const th = state.things.find((t) => t.id === thingId);
  $('#log-title').textContent = existing ? `Edit log — ${th?.name ?? ''}` : `Log a past time — ${th?.name ?? ''}`;
  const d = existing ? new Date(existing.ts) : new Date();
  const pad = (n) => String(n).padStart(2, '0');
  $('#log-date').value = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  $('#log-note').value = existing?.note ?? '';
  $('#log-delete').style.display = existing ? '' : 'none';
  logDialog.showModal();
}

function openThingDialog(thingId) {
  const th = state.things.find((t) => t.id === thingId);
  if (!th) return;
  editingThingId = thingId;
  $('#thing-name').value = th.name;
  $('#thing-target').value = th.targetDays ?? '';
  thingDialog.showModal();
}

/* ---------- events ---------- */
$('#search').addEventListener('input', (e) => { query = e.target.value; renderList(); });
$('#search').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.target.value = ''; query = ''; renderList(); } });

$('#things').addEventListener('click', (e) => {
  const btn = e.target.closest('button'); if (!btn) return;
  const did = btn.dataset.did, log = btn.dataset.log, editT = btn.dataset.editThing;
  const editL = btn.dataset.editLog, delL = btn.dataset.delLog;
  if (did) { logNow(did); toast('Logged — nice, done.'); }
  else if (log) openLogDialog(log);
  else if (editT) openThingDialog(editT);
  else if (editL) {
    const entry = state.logs.find((l) => l.id === editL);
    if (entry) openLogDialog(entry.thingId, entry);
  } else if (delL) {
    if (confirm('Delete this log entry?')) {
      state.logs = state.logs.filter((l) => l.id !== delL);
      save(); render(); toast('Log entry deleted.');
    }
  }
});

$('#suggestions').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-starter]'); if (!btn) return;
  const s = STARTERS.find((x) => x.name === btn.dataset.starter);
  const th = addThing(s.name, s.targetDays);
  if (th) toast(`Added “${s.name}”. Tap “Did it now” when you do it.`);
});

$('#add-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('#new-thing').value;
  const th = addThing(name);
  if (th) { $('#new-thing').value = ''; toast(`Added “${th.name}”.`); }
});

$('#log-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const ts = new Date($('#log-date').value).getTime();
  if (Number.isNaN(ts)) { toast('Pick a valid date and time.'); return; }
  const note = $('#log-note').value.trim();
  if (editingLogId) {
    const entry = state.logs.find((l) => l.id === editingLogId);
    if (entry) { entry.ts = ts; entry.note = note; }
    toast('Log updated.');
  } else {
    logNow($('#log-thing-id').value, ts, note);
    toast('Logged.');
  }
  save(); render(); logDialog.close();
});
$('#log-delete').addEventListener('click', () => {
  if (editingLogId && confirm('Delete this log entry?')) {
    state.logs = state.logs.filter((l) => l.id !== editingLogId);
    save(); render(); logDialog.close(); toast('Log entry deleted.');
  }
});
$('#log-cancel').addEventListener('click', () => logDialog.close());

$('#thing-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const th = state.things.find((t) => t.id === editingThingId);
  if (!th) return;
  const name = $('#thing-name').value.trim();
  if (!name) { toast('Give it a name.'); return; }
  const target = $('#thing-target').value === '' ? null : Math.max(1, Math.round(Number($('#thing-target').value) || 1));
  th.name = name; th.targetDays = target;
  save(); render(); thingDialog.close(); toast('Updated.');
});
$('#thing-delete').addEventListener('click', () => {
  if (editingThingId && confirm('Delete this thing and all its history? This cannot be undone.')) {
    thingDialog.close(); deleteThing(editingThingId);
  }
});
$('#thing-cancel').addEventListener('click', () => thingDialog.close());

/* ---------- data tools ---------- */
function download(filename, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
$('#export-json').addEventListener('click', () => {
  download('last-time-export.json', JSON.stringify({ app: 'last-time', version: 1, exportedAt: new Date().toISOString(), things: state.things, logs: state.logs }, null, 2), 'application/json');
  toast('Exported JSON.');
});
$('#export-csv').addEventListener('click', () => {
  download('last-time-export.csv', toCSV(state.things, state.logs), 'text/csv');
  toast('Exported CSV.');
});
$('#import-file').addEventListener('change', async (e) => {
  const file = e.target.files?.[0]; if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const check = validateImport(data);
    if (!check.ok) { toast(check.error); return; }
    if (!confirm(`Import ${data.things.length} things and ${data.logs.length} logs? This replaces what you have now.`)) return;
    state = { version: 1, things: data.things, logs: data.logs };
    save(); render(); toast('Import complete.');
  } catch { toast('That file could not be read as a Last Time export.'); }
  e.target.value = '';
});
$('#clear-all').addEventListener('click', () => {
  if (confirm('Delete EVERYTHING — all things and all history? This cannot be undone. Export first if you want a backup.')) {
    state = { version: 1, things: [], logs: [] };
    save(); render(); toast('All data cleared.');
  }
});

/* ---------- theme ---------- */
const themeBtn = $('#theme-toggle');
function applyTheme() {
  const dark = localStorage.getItem('lasttime-theme') === 'dark';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  themeBtn.setAttribute('aria-pressed', String(dark));
  themeBtn.textContent = dark ? '☀️' : '🌙';
}
themeBtn.addEventListener('click', () => {
  const dark = document.documentElement.dataset.theme !== 'dark';
  localStorage.setItem('lasttime-theme', dark ? 'dark' : 'light');
  applyTheme();
});
if (window.matchMedia?.('(prefers-color-scheme: dark)').matches && !localStorage.getItem('lasttime-theme')) {
  localStorage.setItem('lasttime-theme', 'dark');
}
applyTheme();

/* ---------- init ---------- */
render();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* offline support is optional */ });
}
