// Wires the DOM to the game rules in game.js.
import * as G from './game.js';
import { load, save } from './storage.js';

const $ = id => document.getElementById(id);
const KEYS = { mode: 'sudoku.mode', daily: 'sudoku.game.daily', practice: 'sudoku.game.practice',
  stats: 'sudoku.stats', settings: 'sudoku.settings' };
const LABEL = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };

let settings = { limitMistakes: true, highlight: true, ...load(KEYS.settings, {}) };
let stats = { streak: 0, lastDaily: null, played: 0, solved: 0, best: {}, ...load(KEYS.stats, {}) };
let game;
let selected = null;
let noteMode = false;
let paused = false;
let runStart = null;          // Date.now() when the clock last started, or null

/* ---------- Clock ---------- */

const elapsed = () => game.elapsedMs + (runStart ? Date.now() - runStart : 0);

function stopClock() {
  if (runStart) { game.elapsedMs += Date.now() - runStart; runStart = null; }
}
function syncClock() {
  const shouldRun = game.started && game.status === 'playing' && !paused && !document.hidden;
  if (shouldRun && !runStart) runStart = Date.now();
  if (!shouldRun) stopClock();
  $('status-time').textContent = G.formatTime(elapsed());
}
setInterval(() => {
  if (!runStart) return;
  $('status-time').textContent = G.formatTime(elapsed());
}, 250);
setInterval(() => { if (runStart) persist(); }, 5000);

/* ---------- Saving ---------- */

function persist() {
  save(KEYS[game.mode], { ...game, elapsedMs: elapsed() });
  save(KEYS.mode, game.mode);
}

function loadGame(mode) {
  const saved = load(KEYS[mode]);
  if (mode === 'daily') {
    const today = G.dailyGame();
    return saved && saved.id === today.id ? saved : today;
  }
  return saved || G.practiceGame('medium');
}

function startGame(g) {
  if (game) { stopClock(); persist(); }
  game = g;
  selected = null;
  noteMode = false;
  persist();
  render();
  syncClock();
  if (game.status !== 'playing') showResult();
  else if (game.started) pause();
}

/* ---------- Board ---------- */

const board = $('board');
const cells = [];
for (let r = 0; r < 9; r++) {
  const row = document.createElement('div');
  row.className = 'row';
  row.setAttribute('role', 'row');
  for (let c = 0; c < 9; c++) {
    const i = r * 9 + c;
    const cell = document.createElement('div');
    cell.className = `cell r${r} c${c}`;
    cell.setAttribute('role', 'gridcell');
    cell.tabIndex = -1;
    cell.dataset.i = i;
    cell.innerHTML = '<span class="value"></span><span class="notes" aria-hidden="true">' +
      [1, 2, 3, 4, 5, 6, 7, 8, 9].map(() => '<span></span>').join('') + '</span>';
    row.append(cell);
    cells.push(cell);
  }
  board.append(row);
}

board.addEventListener('click', e => {
  const cell = e.target.closest('.cell');
  if (cell) select(Number(cell.dataset.i));
});

function select(i, focus = true) {
  selected = i;
  render();
  if (focus) cells[i].focus();
}

/* ---------- Number pad ---------- */

const pad = $('pad');
const padButtons = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn';
  b.innerHTML = `<span>${d}</span><small></small>`;
  b.addEventListener('click', () => enter(d));
  pad.append(b);
  return b;
});

// Keep focus on the board when tapping controls, so the keyboard keeps working.
for (const el of [pad, document.querySelector('.tools')]) {
  el.addEventListener('mousedown', e => { if (selected != null) e.preventDefault(); });
}

/* ---------- Actions ---------- */

function enter(d) {
  if (selected == null) return announce('Select a cell first.');
  const result = G.input(game, selected, d, { noteMode, limitMistakes: settings.limitMistakes });
  if (result === 'ignored') return;
  if (result === 'wrong') announce(`${d} is not correct here. Mistake ${game.mistakes}.`);
  if (result === 'correct' || result === 'solved') pulse(selected);
  after();
}

function after() {
  persist();
  render();
  syncClock();
  if (game.status !== 'playing') finish();
}

function finish() {
  stopClock();
  if (!game.recorded) {
    game.recorded = true;
    stats.played++;
    if (game.status === 'solved') {
      stats.solved++;
      const best = stats.best[game.difficulty];
      if (!best || game.elapsedMs < best) stats.best[game.difficulty] = game.elapsedMs;
      if (game.mode === 'daily') {
        stats.streak = G.nextStreak(stats, game.date);
        stats.lastDaily = game.date;
      }
    }
    save(KEYS.stats, stats);
    persist();
  }
  announce(game.status === 'solved' ? 'Puzzle solved!' : 'Out of mistakes.');
  showResult();
}

function pulse(i) {
  for (const unit of G.completedUnits(game, i)) {
    for (const j of unit) {
      cells[j].classList.remove('pulse');
      void cells[j].offsetWidth;          // restart the animation
      cells[j].classList.add('pulse');
    }
  }
}

function undo() { if (G.undo(game)) after(); }
function erase() { if (G.erase(game, selected)) after(); }
function hint() {
  const i = G.hint(game, selected);
  if (i == null) return;
  selected = i;
  announce(`Hint: row ${G.rowOf(i) + 1}, column ${G.colOf(i) + 1} is ${game.values[i]}.`);
  pulse(i);
  after();
  cells[i].focus();
}
function toggleNotes() { noteMode = !noteMode; render(); }

function move(dr, dc) {
  if (selected == null) return select(0);
  const r = Math.min(8, Math.max(0, G.rowOf(selected) + dr));
  const c = Math.min(8, Math.max(0, G.colOf(selected) + dc));
  select(r * 9 + c);
}

$('btn-undo').addEventListener('click', undo);
$('btn-erase').addEventListener('click', erase);
$('btn-hint').addEventListener('click', hint);
$('btn-notes').addEventListener('click', toggleNotes);

document.addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]')) return;
  if (e.target.closest?.('input, textarea, select')) return;
  const k = e.key;
  if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'z') { e.preventDefault(); return undo(); }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (/^[1-9]$/.test(k)) { e.preventDefault(); return enter(Number(k)); }
  if (k === 'Backspace' || k === 'Delete' || k === '0') { e.preventDefault(); return erase(); }
  if (k === 'n' || k === 'N') return toggleNotes();
  const arrows = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
  if (arrows[k] && (board.contains(e.target) || e.target === document.body)) {
    e.preventDefault();
    move(...arrows[k]);
  }
});

/* ---------- Render ---------- */

function render() {
  const conflicts = G.conflicts(game);
  const sel = selected;
  const selValue = sel != null ? game.values[sel] : 0;
  const hl = settings.highlight;

  cells.forEach((cell, i) => {
    const v = game.values[i];
    const given = G.isGiven(game, i);
    const wrong = G.isWrong(game, i);
    const peer = hl && sel != null && i !== sel && G.peersOf(sel).includes(i);
    const match = hl && selValue && i !== sel && v === selValue;
    const cls = cell.classList;
    cls.toggle('given', given);
    cls.toggle('has-value', !!v);
    cls.toggle('wrong', wrong);
    cls.toggle('conflict', conflicts.has(i));
    cls.toggle('peer', !!peer);
    cls.toggle('match', !!match);
    cls.toggle('selected', i === sel);
    cell.firstChild.textContent = v || '';
    const noteSpans = cell.lastChild.children;
    const noted = [];
    for (let d = 1; d <= 9; d++) {
      const on = !v && game.notes[i] & (1 << d);
      noteSpans[d - 1].textContent = on ? d : '';
      if (on) noted.push(d);
    }
    cell.tabIndex = i === (sel ?? 0) ? 0 : -1;
    cell.setAttribute('aria-selected', i === sel);
    let label = `Row ${G.rowOf(i) + 1}, column ${G.colOf(i) + 1}, `;
    label += v ? `${v}${given ? ', given' : ''}${wrong ? ', incorrect' : conflicts.has(i) ? ', conflict' : ''}`
      : noted.length ? `empty, notes ${noted.join(' ')}` : 'empty';
    cell.setAttribute('aria-label', label);
  });

  padButtons.forEach((b, k) => {
    const left = G.remaining(game, k + 1);
    b.querySelector('small').textContent = left;
    b.disabled = left === 0 || game.status !== 'playing';
    b.setAttribute('aria-label', `${k + 1}, ${left} left`);
  });
  pad.classList.toggle('note-mode', noteMode);

  $('btn-notes').textContent = `Notes: ${noteMode ? 'on' : 'off'}`;
  $('btn-notes').setAttribute('aria-pressed', noteMode);
  $('btn-hint').textContent = `Hint (${game.hintsLeft})`;
  $('btn-hint').disabled = game.hintsLeft === 0 || game.status !== 'playing';
  $('btn-undo').disabled = !game.history.length || game.status !== 'playing';

  $('status-mode').textContent = (game.mode === 'daily' ? 'Daily · ' : '') + LABEL[game.difficulty];
  $('status-mistakes').textContent = settings.limitMistakes
    ? `Mistakes ${game.mistakes}/${G.MAX_MISTAKES}` : `Mistakes ${game.mistakes}`;
  $('status-time').textContent = G.formatTime(elapsed());

  $('nav-daily').toggleAttribute('aria-current', game.mode === 'daily');
  if (game.mode === 'daily') $('nav-daily').setAttribute('aria-current', 'page');
  $('nav-practice').toggleAttribute('aria-current', game.mode === 'practice');
  if (game.mode === 'practice') $('nav-practice').setAttribute('aria-current', 'page');

  board.classList.toggle('hidden', paused);
}

const live = $('live');
function announce(msg) {
  live.textContent = '';
  requestAnimationFrame(() => { live.textContent = msg; });
}

/* ---------- Dialogs ---------- */

function pause() {
  if (game.status !== 'playing' || paused) return;
  paused = true;
  syncClock();
  persist();
  render();
  $('pause-info').textContent = `${game.mode === 'daily' ? 'Daily' : 'Practice'} · ${LABEL[game.difficulty]} · ${G.formatTime(elapsed())}`;
  $('dlg-pause').showModal();
}
$('btn-pause').addEventListener('click', pause);
$('dlg-pause').addEventListener('close', () => {
  paused = false;
  render();
  syncClock();
  if (selected != null) cells[selected].focus();
});

function shareText() {
  const d = game.mode === 'daily'
    ? new Date(game.date + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
    : 'Practice';
  const m = game.mistakes === 1 ? '1 mistake' : `${game.mistakes} mistakes`;
  return `Sudoku, ${d} (${LABEL[game.difficulty]})\nSolved in ${G.formatTime(game.elapsedMs)}, ${m}\n${location.origin}${location.pathname}`;
}

function showResult() {
  const solved = game.status === 'solved';
  $('result-title').textContent = solved ? 'Puzzle solved' : 'Out of mistakes';
  $('result-time').textContent = G.formatTime(game.elapsedMs);
  $('result-mistakes').textContent = game.mistakes;
  const daily = game.mode === 'daily';
  $('result-third-label').textContent = daily ? 'Streak' : 'Hints used';
  $('result-third').textContent = daily ? G.currentStreak(stats) : G.HINTS - game.hintsLeft;
  $('share-box').hidden = !solved;
  $('share-text').textContent = solved ? shareText() : '';
  $('btn-retry').hidden = solved;
  const dlg = $('dlg-result');
  if (!dlg.open) dlg.showModal();
}

$('btn-share').addEventListener('click', async () => {
  const text = shareText();
  try {
    if (navigator.share) return await navigator.share({ text });
  } catch (err) {
    if (err.name === 'AbortError') return;
  }
  try {
    await navigator.clipboard.writeText(text);
    $('btn-share').textContent = 'Copied';
    setTimeout(() => { $('btn-share').textContent = 'Share result'; }, 2000);
  } catch {
    announce('Could not copy. Select the text above to copy it.');
  }
});

$('btn-retry').addEventListener('click', () => {
  $('dlg-result').close();
  startGame(G.restart(game));
});
$('btn-result-practice').addEventListener('click', () => {
  $('dlg-result').close();
  openPractice();
});

function openPractice() {
  const saved = load(KEYS.practice);
  const canContinue = saved && saved.status === 'playing' && game.mode !== 'practice';
  $('btn-continue').hidden = !canContinue;
  $('dlg-practice').showModal();
}
$('nav-practice').addEventListener('click', openPractice);
$('btn-new').addEventListener('click', openPractice);
$('btn-continue').addEventListener('click', () => {
  $('dlg-practice').close();
  startGame(loadGame('practice'));
});
document.querySelectorAll('[data-difficulty]').forEach(b => b.addEventListener('click', () => {
  $('dlg-practice').close();
  startGame(G.practiceGame(b.dataset.difficulty));
}));

$('nav-daily').addEventListener('click', () => {
  if (game.mode === 'daily' && game.date === G.dateKey()) return;
  startGame(loadGame('daily'));
});

$('nav-stats').addEventListener('click', () => {
  const rate = stats.played ? Math.round(stats.solved / stats.played * 100) : 0;
  $('stats-list').innerHTML = `
    <div><dt>Streak</dt><dd>${G.currentStreak(stats)}</dd></div>
    <div><dt>Solved</dt><dd>${stats.solved}</dd></div>
    <div><dt>Win rate</dt><dd>${rate}%</dd></div>`;
  $('stats-best').innerHTML = Object.keys(LABEL).map(k =>
    `<tr><th scope="row">${LABEL[k]}</th><td>${stats.best[k] ? G.formatTime(stats.best[k]) : '–'}</td></tr>`).join('');
  $('dlg-stats').showModal();
});

$('nav-settings').addEventListener('click', () => {
  $('set-mistakes').checked = settings.limitMistakes;
  $('set-highlight').checked = settings.highlight;
  $('dlg-settings').showModal();
});
$('set-mistakes').addEventListener('change', e => {
  settings.limitMistakes = e.target.checked;
  save(KEYS.settings, settings);
  render();
});
$('set-highlight').addEventListener('change', e => {
  settings.highlight = e.target.checked;
  save(KEYS.settings, settings);
  render();
});

/* ---------- Page lifecycle ---------- */

document.addEventListener('visibilitychange', () => {
  syncClock();
  if (document.hidden) persist();
});
window.addEventListener('pagehide', () => { stopClock(); persist(); });

startGame(loadGame(load(KEYS.mode) || 'daily'));
