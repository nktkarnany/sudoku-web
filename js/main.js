// Wires the page to the game rules in game.js: screens, input, timer, saving.
import * as G from './game.js';
import { load, save } from './storage.js';

const $ = id => document.getElementById(id);
const KEYS = { current: 'sudoku.current', practice: 'sudoku.game.practice', stats: 'sudoku.stats', settings: 'sudoku.settings' };
const dailyKey = date => `sudoku.daily.${date}`;
const LABEL = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
const LEVEL = { easy: 1, medium: 2, hard: 3 };
const TABS = ['today', 'practice', 'journey', 'me'];
const VIEWS = [...TABS, 'play', 'solved'];
const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';
const ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
const LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';

let settings = { limitMistakes: true, highlight: true, ...load(KEYS.settings, {}) };
let stats = { streak: 0, lastDaily: null, played: 0, solved: 0, best: {}, days: {}, ...load(KEYS.stats, {}) };
let game = null;
let selected = null;          // selected cell (cell-first input)
let locked = null;            // locked digit (digit-first input)
let noteMode = false;
let paused = false;
let runStart = null;          // Date.now() when the clock last started
let view = null;
let lastTab = 'today';
let month = null;             // { y, m } shown in Journey
let firstRoute = true;

const today = () => G.dateKey();
const fmt = (date, opts) => new Date(date + 'T12:00:00').toLocaleDateString('en-GB', opts);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/* ---------- Saving ---------- */

// One-time move from the first version's storage layout.
(function migrate() {
  const old = load('sudoku.game.daily');
  if (old && old.date) {
    if (!load(dailyKey(old.date))) save(dailyKey(old.date), old);
    if (old.status === 'solved' && !stats.days[old.date]) {
      stats.days[old.date] = { time: old.elapsedMs, mistakes: old.mistakes, hints: G.HINTS - old.hintsLeft };
    }
    save('sudoku.game.daily', null);
  }
  const mode = load('sudoku.mode');
  if (mode) {
    if (!load(KEYS.current)) save(KEYS.current, { mode, date: old?.date ?? null });
    save('sudoku.mode', null);
  }
  save(KEYS.stats, stats);
})();

function savedDaily(date) {
  const s = load(dailyKey(date));
  return s && s.id === G.dailyId(date) ? G.normalize(s) : null;
}
const dailyCache = new Map();  // generated, unplayed dailies (generation takes a few ms)
function loadDaily(date) {
  const s = savedDaily(date);
  if (s) return s;
  if (!dailyCache.has(date)) dailyCache.set(date, G.dailyGame(date));
  return structuredClone(dailyCache.get(date));
}
const savedPractice = () => G.normalize(load(KEYS.practice));

function persist() {
  if (!game) return;
  save(game.mode === 'daily' ? dailyKey(game.date) : KEYS.practice, { ...game, elapsedMs: elapsed() });
  save(KEYS.current, { mode: game.mode, date: game.date });
}
function restoreCurrent() {
  const cur = load(KEYS.current);
  if (!cur) return null;
  return cur.mode === 'daily' ? loadDaily(cur.date) : savedPractice();
}

/* ---------- Clock ---------- */

const elapsed = () => game.elapsedMs + (runStart ? Date.now() - runStart : 0);
function stopClock() {
  if (runStart) { game.elapsedMs += Date.now() - runStart; runStart = null; }
}
function syncClock() {
  if (!game) return;
  const run = view === 'play' && game.started && game.status === 'playing' && !paused && !document.hidden;
  if (run && !runStart) runStart = Date.now();
  if (!run) stopClock();
  $('status-time').textContent = G.formatTime(elapsed());
}
setInterval(() => { if (runStart) $('status-time').textContent = G.formatTime(elapsed()); }, 250);
setInterval(() => { if (runStart) persist(); }, 5000);

/* ---------- Screens ---------- */

function go(v) {
  if (location.hash.slice(1) === v) route();
  else location.hash = v;
}

function route() {
  let v = location.hash.slice(1) || 'today';
  if (!VIEWS.includes(v)) v = 'today';
  if ((v === 'play' || v === 'solved') && !game) game = restoreCurrent();
  if ((v === 'play' || v === 'solved') && !game) v = 'today';
  if (v === 'play' && game.status !== 'playing') v = 'solved';
  if (v === 'solved' && game.status === 'playing') v = 'play';

  const leaving = view;
  view = v;
  if (TABS.includes(v)) lastTab = v;
  if (leaving === 'play' && v !== 'play') { stopClock(); persist(); }

  document.body.dataset.view = v;
  for (const id of VIEWS) $(`view-${id}`).hidden = id !== v;
  document.querySelectorAll('.tabs a').forEach(a => {
    if (a.hash === '#' + lastTab) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  $('play-back').href = '#' + lastTab;
  $('solved-close').href = '#' + lastTab;

  RENDER[v]();
  syncClock();
  if (leaving !== v) window.scrollTo(0, 0);
  // Reopening the app straight into a started game: show it paused.
  if (firstRoute && v === 'play' && game.started) pause();
  firstRoute = false;
  maybeUpdate();
}
window.addEventListener('hashchange', route);

function openGame(g) {
  if (game && game !== g) { stopClock(); persist(); }
  game = G.normalize(g);
  selected = null;
  locked = null;
  noteMode = false;
  paused = false;
  persist();
  go(game.status === 'playing' ? 'play' : 'solved');
}

function weekStrip(t) {
  return G.weekDates(t).map(d => {
    const done = !!stats.days[d];
    const cls = ['day', done && 'done', d === t && 'today'].filter(Boolean).join(' ');
    const label = fmt(d, { weekday: 'long' }) + (done ? ', solved' : d === t ? ', today' : '');
    return `<div class="wk"><span aria-hidden="true">${fmt(d, { weekday: 'narrow' })}</span><div class="${cls}" role="img" aria-label="${label}">${done ? CHECK : ''}</div></div>`;
  }).join('');
}

function levelCards() {
  return Object.keys(LABEL).map(k => `
    <button type="button" class="level" data-level="${k}">
      <span class="bars" aria-hidden="true">${[1, 2, 3].map(n => `<i class="${n <= LEVEL[k] ? 'on' : ''}"></i>`).join('')}</span>
      <strong>${LABEL[k]}</strong>
      <small>${stats.best[k] ? 'Best ' + G.formatTime(stats.best[k]) : 'Not played yet'}</small>
    </button>`).join('');
}

function resumeCard() {
  const p = savedPractice();
  if (!p || p.status !== 'playing' || !p.started) return '';
  return `<button type="button" class="resume" data-resume>
    <div><strong>Continue practice</strong><span>${LABEL[p.difficulty]} · ${G.formatTime(p.elapsedMs)}</span></div>${ARROW}</button>`;
}

const filledCount = g => g.values.filter((v, i) => v && v === g.solution[i]).length;
// Share of the cells the player has to fill that are done (givens don't count).
const progress = g => {
  const empty = g.puzzle.filter(v => !v).length;
  return empty ? Math.round((filledCount(g) - (81 - empty)) / empty * 100) : 100;
};
const cellsLeft = g => 81 - filledCount(g);

const RENDER = {
  today() {
    const t = today();
    $('today-date').textContent = fmt(t, { weekday: 'long', day: 'numeric', month: 'long' });
    $('today-streak').textContent = plural(G.currentStreak(stats, t), 'day');
    $('today-week').innerHTML = weekStrip(t);

    const g = loadDaily(t);
    let lines, cta;
    if (g.status === 'solved') { lines = [`Solved in ${G.formatTime(g.elapsedMs)}`, plural(g.mistakes, 'mistake')]; cta = 'See your solve'; }
    else if (g.status === 'failed') { lines = ['Out of mistakes', 'Try it again']; cta = 'See result'; }
    else if (g.started) { lines = [`In progress · ${G.formatTime(g.elapsedMs)}`, plural(cellsLeft(g), 'cell') + ' left']; cta = 'Continue'; }
    else { lines = ['Not started', plural(cellsLeft(g), 'cell') + ' to fill']; cta = 'Play'; }
    const mini = g.values.map((v, i) => `<i class="${g.puzzle[i] ? 'g' : v ? 'f' : ''}"></i>`).join('');
    $('today-daily').innerHTML = `
      <div class="hero-top">
        <div class="hero-text">
          <span class="label">Daily puzzle</span>
          <strong>${LABEL[g.difficulty]}</strong>
          ${lines.map(l => `<span class="soft">${l}</span>`).join('')}
        </div>
        <div class="mini" aria-hidden="true">${mini}</div>
      </div>
      <div class="hero-bar" aria-hidden="true"><i style="width:${progress(g)}%"></i></div>
      <button type="button" class="go" data-daily="${t}">${cta}</button>`;
    $('today-resume').innerHTML = resumeCard();
    $('today-levels').innerHTML = levelCards();
  },

  practice() {
    $('practice-resume').innerHTML = resumeCard();
    $('practice-levels').innerHTML = levelCards();
  },

  journey() {
    const t = today();
    if (!month) { const d = new Date(); month = { y: d.getFullYear(), m: d.getMonth() }; }
    const now = new Date();
    const isCurrent = month.y === now.getFullYear() && month.m === now.getMonth();
    $('cal-title').textContent = new Date(month.y, month.m, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    $('cal-next').disabled = isCurrent;
    const first = Object.keys(stats.days).sort()[0] || t;
    const heads = G.weekDates(t).map(d => `<span class="dow" aria-hidden="true">${fmt(d, { weekday: 'narrow' })}</span>`).join('');
    let solvedInMonth = 0;
    const cells = G.monthGrid(month.y, month.m).map(d => {
      if (!d) return '<span></span>';
      const n = Number(d.slice(8));
      const done = stats.days[d];
      if (done) solvedInMonth++;
      const s = !done && d <= t ? savedDaily(d) : null;
      const started = s && s.started && s.status === 'playing';
      const cls = ['cal-day', done && 'solved', d === t && 'today', started && 'started',
        !done && !started && d < t && d >= first && 'missed'].filter(Boolean).join(' ');
      const label = fmt(d, { day: 'numeric', month: 'long' }) +
        (done ? `, solved in ${G.formatTime(done.time)}` : started ? ', started' : d === t ? ', today' : '');
      return `<button type="button" class="${cls}" data-day="${d}" aria-label="${label}" ${d > t ? 'disabled' : ''}>${n}</button>`;
    }).join('');
    $('cal-grid').innerHTML = heads + cells;
    $('cal-summary').textContent = solvedInMonth
      ? `${plural(solvedInMonth, 'daily puzzle')} solved this month.`
      : 'No daily puzzles solved this month yet.';
    $('journey-bests').innerHTML = bestRows();
  },

  me() {
    const rate = stats.played ? Math.round(stats.solved / stats.played * 100) : 0;
    $('me-stats').innerHTML = `
      <div class="tile"><strong class="warm-text">${G.currentStreak(stats)}</strong><span>Day streak</span></div>
      <div class="tile"><strong>${stats.solved}</strong><span>Solved</span></div>
      <div class="tile"><strong>${rate}%</strong><span>Win rate</span></div>`;
    $('set-mistakes').checked = settings.limitMistakes;
    $('set-highlight').checked = settings.highlight;
    $('offline-status').textContent = navigator.serviceWorker?.controller
      ? 'Saved on this device: the game opens without internet.'
      : 'Offline play turns on once the game has loaded with internet.';
  },

  play() { render(); },
  solved() { renderSolved(); },
};

function bestRows() {
  return Object.keys(LABEL).map(k =>
    `<div class="row"><span>${LABEL[k]}</span><strong>${stats.best[k] ? G.formatTime(stats.best[k]) : 'Not yet'}</strong></div>`).join('');
}

document.addEventListener('click', e => {
  const t = e.target.closest('[data-level], [data-resume], [data-daily], [data-day]');
  if (!t) return;
  if (t.dataset.level) openGame(G.practiceGame(t.dataset.level));
  else if ('resume' in t.dataset) openGame(savedPractice());
  else openGame(loadDaily(t.dataset.daily || t.dataset.day));
});

$('cal-prev').addEventListener('click', () => {
  month = month.m === 0 ? { y: month.y - 1, m: 11 } : { y: month.y, m: month.m - 1 };
  RENDER.journey();
});
$('cal-next').addEventListener('click', () => {
  month = month.m === 11 ? { y: month.y + 1, m: 0 } : { y: month.y, m: month.m + 1 };
  RENDER.journey();
});

/* ---------- Board ---------- */

const board = $('board');
const cells = [];
for (let r = 0; r < 9; r++) {
  const row = document.createElement('div');
  row.className = 'row-g';
  row.setAttribute('role', 'row');
  for (let c = 0; c < 9; c++) {
    const i = r * 9 + c;
    const cell = document.createElement('div');
    cell.className = `cell r${r} c${c}`;
    cell.setAttribute('role', 'gridcell');
    cell.tabIndex = -1;
    cell.dataset.i = i;
    // Drop the class when done, or the animation replays whenever the board is shown again.
    cell.addEventListener('animationend', () => cell.classList.remove('pulse'));
    cell.innerHTML = '<span class="value"></span><span class="notes" aria-hidden="true">' +
      '<span></span>'.repeat(9) + '</span>';
    row.append(cell);
    cells.push(cell);
  }
  board.append(row);
}

board.addEventListener('click', e => {
  const cell = e.target.closest('.cell');
  if (!cell || game.status !== 'playing') return;
  const i = Number(cell.dataset.i);
  if (locked) return place(i, locked);
  selected = selected === i ? null : i;
  render();
  if (selected != null) cells[i].focus();
});

/* ---------- Number pad: tap a digit to enter it, or to lock it ---------- */

const pad = $('pad');
const keys = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'key';
  b.innerHTML = `<span>${d}</span><i aria-hidden="true"><b></b></i>`;
  let timer = null, held = false;
  b.addEventListener('pointerdown', () => {
    held = false;
    timer = setTimeout(() => { held = true; lockDigit(d); }, 450);   // hold to lock
  });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => clearTimeout(timer));
  b.addEventListener('click', () => { if (held) { held = false; return; } tapDigit(d); });
  b.addEventListener('contextmenu', e => e.preventDefault());
  pad.append(b);
  return b;
});

// Keep focus on the board when tapping controls, so the keyboard keeps working.
for (const el of [pad, document.querySelector('.tools')]) {
  el.addEventListener('mousedown', e => { if (selected != null) e.preventDefault(); });
}

function tapDigit(d) {
  if (game.status !== 'playing') return;
  if (locked === d) { locked = null; announce(`${d} unlocked.`); return render(); }
  if (locked == null && selected != null) return place(selected, d);
  lockDigit(d);
}

function lockDigit(d) {
  if (game.status !== 'playing' || G.remaining(game, d) === 0) return;
  locked = d;
  selected = null;
  navigator.vibrate?.(10);
  announce(`${d} locked. Tap cells to place it.`);
  render();
}

/* ---------- Actions ---------- */

function place(i, d) {
  const result = G.input(game, i, d, { noteMode, limitMistakes: settings.limitMistakes });
  if (result === 'ignored') return;
  if (result === 'wrong') announce(`${d} is not correct here. Mistake ${game.mistakes}.`);
  if (result === 'correct' || result === 'solved') pulse(i);
  if (locked && G.remaining(game, locked) === 0) { announce(`All ${locked}s placed.`); locked = null; }
  after();
}

function after() {
  persist();
  if (game.status !== 'playing') return finish();
  render();
  syncClock();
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
        stats.days[game.date] = { time: game.elapsedMs, mistakes: game.mistakes, hints: G.HINTS - game.hintsLeft };
        if (game.date === today()) {        // replaying a past day does not touch the streak
          stats.streak = G.nextStreak(stats, game.date);
          stats.lastDaily = game.date;
        }
      }
    }
    save(KEYS.stats, stats);
    persist();
  }
  announce(game.status === 'solved' ? 'Puzzle solved!' : 'Out of mistakes.');
  go('solved');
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
  if (!locked) selected = i;
  announce(`Hint: row ${G.rowOf(i) + 1}, column ${G.colOf(i) + 1} is ${game.values[i]}.`);
  pulse(i);
  after();
}
function toggleNotes() { noteMode = !noteMode; render(); }

function move(dr, dc) {
  locked = null;
  if (selected == null) { selected = 0; render(); return cells[0].focus(); }
  const r = Math.min(8, Math.max(0, G.rowOf(selected) + dr));
  const c = Math.min(8, Math.max(0, G.colOf(selected) + dc));
  selected = r * 9 + c;
  render();
  cells[selected].focus();
}

$('btn-undo').addEventListener('click', undo);
$('btn-erase').addEventListener('click', erase);
$('btn-hint').addEventListener('click', hint);
$('btn-notes').addEventListener('click', toggleNotes);

document.addEventListener('keydown', e => {
  if (view !== 'play' || document.querySelector('dialog[open]')) return;
  if (e.target.closest?.('input, textarea, select')) return;
  const k = e.key;
  if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'z') { e.preventDefault(); return undo(); }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (/^[1-9]$/.test(k)) {
    e.preventDefault();
    const d = Number(k);
    return selected != null ? place(selected, d) : tapDigit(d);
  }
  if (k === 'Backspace' || k === 'Delete' || k === '0') { e.preventDefault(); return erase(); }
  if (k === 'n' || k === 'N') return toggleNotes();
  if (k === 'Escape') { locked = null; selected = null; return render(); }
  const arrows = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
  if (arrows[k] && (board.contains(e.target) || e.target === document.body)) {
    e.preventDefault();
    move(...arrows[k]);
  }
});

/* ---------- Render: Play ---------- */

function render() {
  if (!game) return;
  const conflicts = G.conflicts(game);
  const sel = selected;
  const focus = locked ?? (sel != null ? game.values[sel] : 0);
  const hl = settings.highlight;

  cells.forEach((cell, i) => {
    const v = game.values[i];
    const given = G.isGiven(game, i);
    const wrong = G.isWrong(game, i);
    const cls = cell.classList;
    cls.toggle('given', given);
    cls.toggle('has-value', !!v);
    cls.toggle('wrong', wrong);
    cls.toggle('conflict', conflicts.has(i));
    cls.toggle('peer', hl && sel != null && i !== sel && G.peersOf(sel).includes(i));
    cls.toggle('match', hl && !!focus && i !== sel && v === focus);
    cls.toggle('selected', i === sel);
    cell.firstChild.textContent = v || '';
    const spans = cell.lastChild.children;
    const noted = [];
    for (let d = 1; d <= 9; d++) {
      const on = !v && game.notes[i] & (1 << d);
      spans[d - 1].textContent = on ? d : '';
      spans[d - 1].className = on && hl && d === focus ? 'hit' : '';
      if (on) noted.push(d);
    }
    cell.tabIndex = i === (sel ?? 0) ? 0 : -1;
    cell.setAttribute('aria-selected', i === sel);
    let label = `Row ${G.rowOf(i) + 1}, column ${G.colOf(i) + 1}, `;
    label += v ? `${v}${given ? ', given' : ''}${wrong ? ', incorrect' : conflicts.has(i) ? ', conflict' : ''}`
      : noted.length ? `empty, notes ${noted.join(' ')}` : 'empty';
    cell.setAttribute('aria-label', label);
  });

  keys.forEach((b, k) => {
    const d = k + 1;
    const left = G.remaining(game, d);
    b.querySelector('b').style.width = `${Math.round((9 - left) / 9 * 100)}%`;
    b.disabled = left === 0 || game.status !== 'playing';
    b.classList.toggle('locked', locked === d);
    b.setAttribute('aria-pressed', locked === d);
    b.setAttribute('aria-label', `${d}, ${left} left${locked === d ? ', locked' : ''}`);
  });
  pad.classList.toggle('note-mode', noteMode);

  $('play-title').textContent = `${game.mode === 'daily' ? 'Daily' : 'Practice'} · ${LABEL[game.difficulty]}`;
  $('play-sub').textContent = game.mode === 'daily'
    ? fmt(game.date, { weekday: 'long', day: 'numeric', month: 'long' }) : 'Random puzzle';
  $('mistakes').innerHTML = settings.limitMistakes
    ? [0, 1, 2].map(n => `<i class="${n < game.mistakes ? 'used' : ''}"></i>`).join('') + '<span>Mistakes</span>'
    : `<span>Mistakes ${game.mistakes}</span>`;
  $('mistakes').setAttribute('aria-label', settings.limitMistakes
    ? `${game.mistakes} of ${G.MAX_MISTAKES} mistakes` : plural(game.mistakes, 'mistake'));
  $('status-filled').textContent = `${cellsLeft(game)} left`;
  $('progress-bar').style.width = `${progress(game)}%`;
  $('status-time').textContent = G.formatTime(elapsed());

  $('notes-label').textContent = noteMode ? 'Notes on' : 'Notes off';
  $('btn-notes').setAttribute('aria-pressed', noteMode);
  $('hint-label').textContent = `Hint · ${game.hintsLeft}`;
  $('btn-hint').disabled = game.hintsLeft === 0;
  $('btn-undo').disabled = !game.history.length;

  const tip = $('tip');
  tip.classList.toggle('on', !!locked);
  tip.innerHTML = locked
    ? `${LOCK}<span>${locked} is locked. Tap cells to ${noteMode ? 'note' : 'place'} it; tap ${locked} again to unlock.</span>`
    : noteMode ? '<span>Notes on: digits go in as pencil marks.</span>'
    : '<span>Tip: tap a digit first to lock it, then tap every cell where it goes.</span>';

  board.classList.toggle('hidden', paused);
}

const live = $('live');
function announce(msg) {
  live.textContent = '';
  requestAnimationFrame(() => { live.textContent = msg; });
}

/* ---------- Render: Solved ---------- */

const solvedBoard = $('solved-board');
const replayCells = [...Array(81).keys()].map(i => {
  const c = document.createElement('div');
  c.className = `cell r${Math.floor(i / 9)} c${i % 9}`;
  solvedBoard.append(c);
  return c;
});

function renderSolved() {
  const solved = game.status === 'solved';
  const daily = game.mode === 'daily';
  $('solved-eyebrow').textContent = [daily ? 'Daily' : 'Practice', LABEL[game.difficulty],
    daily && fmt(game.date, { day: 'numeric', month: 'long' })].filter(Boolean).join(' · ');
  $('solved-title').textContent = solved ? `Solved in ${G.formatTime(game.elapsedMs)}` : 'Out of mistakes';

  const ranks = G.fillRanks(game);
  const mix = (a, b, t) => Math.round(a + (b - a) * t);
  replayCells.forEach((c, i) => {
    const v = game.values[i];
    const given = G.isGiven(game, i);
    c.textContent = v || '';
    c.classList.toggle('given', given);
    c.classList.toggle('wrong', G.isWrong(game, i));
    c.style.background = '';
    c.style.color = '';
    if (solved && !given) {
      const t = ranks[i];
      c.style.background = `rgb(${mix(214, 29, t)}, ${mix(228, 78, t)}, ${mix(255, 216, t)})`;
      c.style.color = t > 0.45 ? '#FFFFFF' : '#14181F';
    }
  });
  solvedBoard.setAttribute('aria-label', solved
    ? 'The solved board, each cell shaded by when you filled it, light for first and dark for last'
    : 'The board as you left it');
  $('solved-legend').hidden = !solved;
  $('solved-caption').hidden = !solved;

  const third = daily
    ? `<div class="tile"><strong class="warm-text">${G.currentStreak(stats)}</strong><span>Day streak</span></div>`
    : `<div class="tile"><strong>${stats.best[game.difficulty] ? G.formatTime(stats.best[game.difficulty]) : '–'}</strong><span>Best ${LABEL[game.difficulty]}</span></div>`;
  $('solved-tiles').innerHTML = `
    <div class="tile"><strong>${game.mistakes}</strong><span>${game.mistakes === 1 ? 'Mistake' : 'Mistakes'}</span></div>
    <div class="tile"><strong>${G.HINTS - game.hintsLeft}</strong><span>Hints used</span></div>${third}`;
  $('solved-week').hidden = !daily;
  if (daily) $('solved-week').innerHTML = weekStrip(today());

  $('btn-share').hidden = !solved;
  $('btn-retry').hidden = solved;
}

function shareText() {
  const d = game.mode === 'daily' ? fmt(game.date, { day: 'numeric', month: 'short' }) : 'Practice';
  return `Sudoku, ${d} (${LABEL[game.difficulty]})\nSolved in ${G.formatTime(game.elapsedMs)}, ${plural(game.mistakes, 'mistake')}\n${location.origin}${location.pathname}`;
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
    announce('Could not copy the result.');
  }
});
$('btn-retry').addEventListener('click', () => openGame(G.restart(game)));
$('btn-quick').addEventListener('click', () => openGame(G.practiceGame(game.difficulty)));

/* ---------- Pause ---------- */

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

/* ---------- Settings ---------- */

$('set-mistakes').addEventListener('change', e => { settings.limitMistakes = e.target.checked; save(KEYS.settings, settings); });
$('set-highlight').addEventListener('change', e => { settings.highlight = e.target.checked; save(KEYS.settings, settings); });

/* ---------- Page lifecycle ---------- */

document.addEventListener('visibilitychange', () => {
  syncClock();
  if (document.hidden) persist();
  else if (view && TABS.includes(view)) RENDER[view]();   // the date may have changed
});
window.addEventListener('pagehide', () => { if (game) { stopClock(); persist(); } });

/* ---------- Offline (service worker) ---------- */

let waitingWorker = null;
function maybeUpdate() {
  // Switch to a new version only between games, never mid-puzzle.
  if (!waitingWorker || view === 'play') return;
  persist();
  waitingWorker.postMessage('skipWaiting');
  waitingWorker = null;
}
if ('serviceWorker' in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then(reg => {
    const check = () => { if (reg.waiting && navigator.serviceWorker.controller) { waitingWorker = reg.waiting; maybeUpdate(); } };
    check();
    reg.addEventListener('updatefound', () => {
      reg.installing?.addEventListener('statechange', check);
    });
  }).catch(() => { /* offline play just stays off */ });
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;    // first install: nothing to reload
    reloading = true;
    location.reload();
  });
}

route();
