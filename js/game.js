// Game state and rules. No DOM here, so it can be tested with `node --test`.
import { generate, peers } from '../logic/sudoku.mjs';

// Bump this whenever logic/sudoku.mjs changes, so old saves are not mixed
// with new puzzles for the same date.
export const GENERATOR_VERSION = 1;
export const CLUES = { easy: 38, medium: 32, hard: 26 };
export const MAX_MISTAKES = 3;
export const HINTS = 3;

const PEERS = [...Array(81).keys()].map(peers);
export const peersOf = i => PEERS[i];
export const rowOf = i => Math.floor(i / 9);
export const colOf = i => i % 9;
export const boxOf = i => Math.floor(rowOf(i) / 3) * 3 + Math.floor(colOf(i) / 3);

// Local date as YYYY-MM-DD.
export function dateKey(d = new Date()) {
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function createGame({ mode = 'practice', difficulty = 'medium', seed, date = null }) {
  const { puzzle, solution } = generate(seed, CLUES[difficulty]);
  const id = mode === 'daily' ? dailyId(date) : `practice-v${GENERATOR_VERSION}-${seed}`;
  return {
    id, mode, difficulty, date, seed, puzzle, solution,
    values: [...puzzle],
    notes: Array(81).fill(0),    // bitmask per cell, bit d = digit d
    history: [],                 // undo groups: [{ i, value, notes }]
    mistakes: 0,
    hintsLeft: HINTS,
    elapsedMs: 0,
    started: false,              // the timer starts on the first input
    status: 'playing',           // 'playing' | 'solved' | 'failed'
    recorded: false,             // result already counted in stats
    filledAt: Array(81).fill(-1), // step at which each cell was last filled correctly
    steps: 0,
  };
}

export const dailyId = date => `daily-v${GENERATOR_VERSION}-${date}`;

// Saves from before fill order was tracked get empty fill data.
export function normalize(g) {
  if (g && !g.filledAt) { g.filledAt = Array(81).fill(-1); g.steps = 0; }
  return g;
}

export function dailyGame(date = dateKey()) {
  return createGame({ mode: 'daily', difficulty: 'medium', seed: Number(date.replaceAll('-', '')), date });
}

export function practiceGame(difficulty = 'medium', seed = Math.floor(Math.random() * 2 ** 31)) {
  return createGame({ mode: 'practice', difficulty, seed });
}

// Same puzzle, fresh start (used by Retry).
export function restart(g) {
  return { ...g, values: [...g.puzzle], notes: Array(81).fill(0), history: [], mistakes: 0,
    hintsLeft: HINTS, elapsedMs: 0, started: false, status: 'playing', recorded: false,
    filledAt: Array(81).fill(-1), steps: 0 };
}

export const isGiven = (g, i) => g.puzzle[i] !== 0;
export const isWrong = (g, i) => g.values[i] !== 0 && g.values[i] !== g.solution[i];
export const isSolved = g => g.values.every((v, i) => v === g.solution[i]);

// How many more of digit d still need to be placed correctly.
export const remaining = (g, d) =>
  9 - g.values.filter((v, i) => v === d && g.solution[i] === d).length;

// Cells that clash with a wrong entry: the wrong cell and peers holding the same digit.
export function conflicts(g) {
  const out = new Set();
  for (let i = 0; i < 81; i++) {
    if (!isWrong(g, i)) continue;
    out.add(i);
    for (const j of PEERS[i]) if (g.values[j] === g.values[i]) out.add(j);
  }
  return out;
}

// Record the old cell state in the undo group, then change it.
function change(group, g, i, value, notes) {
  group.push({ i, value: g.values[i], notes: g.notes[i] });
  g.values[i] = value;
  g.notes[i] = notes;
}

// Place the right digit and remove that note from every peer (same undo group).
function placeCorrect(group, g, i, d) {
  change(group, g, i, d, 0);
  normalize(g);
  g.filledAt[i] = g.steps++;
  const bit = 1 << d;
  for (const j of PEERS[i]) if (g.notes[j] & bit) change(group, g, j, g.values[j], g.notes[j] & ~bit);
}

// Returns 'ignored' | 'note' | 'correct' | 'wrong' | 'solved' | 'failed'.
export function input(g, i, d, { noteMode = false, limitMistakes = true } = {}) {
  if (g.status !== 'playing' || i == null || isGiven(g, i)) return 'ignored';
  const group = [];
  if (noteMode) {
    if (g.values[i]) return 'ignored';
    change(group, g, i, 0, g.notes[i] ^ (1 << d));
    g.history.push(group);
    g.started = true;
    return 'note';
  }
  if (g.values[i] === d) return 'ignored';
  g.started = true;
  if (d === g.solution[i]) {
    placeCorrect(group, g, i, d);
    g.history.push(group);
    if (isSolved(g)) { g.status = 'solved'; return 'solved'; }
    return 'correct';
  }
  change(group, g, i, d, 0);
  g.history.push(group);
  g.mistakes++;                  // undo never refunds a mistake
  if (limitMistakes && g.mistakes >= MAX_MISTAKES) { g.status = 'failed'; return 'failed'; }
  return 'wrong';
}

export function erase(g, i) {
  if (g.status !== 'playing' || i == null || isGiven(g, i)) return false;
  if (!g.values[i] && !g.notes[i]) return false;
  const group = [];
  change(group, g, i, 0, 0);
  g.history.push(group);
  return true;
}

export function undo(g) {
  if (g.status !== 'playing') return false;
  const group = g.history.pop();
  if (!group) return false;
  for (let k = group.length - 1; k >= 0; k--) {
    const { i, value, notes } = group[k];
    g.values[i] = value;
    g.notes[i] = notes;
  }
  return true;
}

// Fill the selected cell if it is empty or wrong, else the first such cell.
// Returns the filled index, or null.
export function hint(g, i) {
  if (g.status !== 'playing' || g.hintsLeft <= 0) return null;
  const needs = j => g.values[j] !== g.solution[j];
  const target = i != null && needs(i) ? i : g.values.findIndex((_, j) => needs(j));
  if (target < 0) return null;
  const group = [];
  placeCorrect(group, g, target, g.solution[target]);
  g.history.push(group);
  g.hintsLeft--;
  g.started = true;
  if (isSolved(g)) g.status = 'solved';
  return target;
}

// Rows, columns and boxes through cell i that are now fully correct.
export function completedUnits(g, i) {
  const ok = cells => cells.every(j => g.values[j] === g.solution[j]);
  const all = [...Array(81).keys()];
  return [
    all.filter(j => rowOf(j) === rowOf(i)),
    all.filter(j => colOf(j) === colOf(i)),
    all.filter(j => boxOf(j) === boxOf(i)),
  ].filter(ok);
}

// For the solve replay: each player-filled cell's place in fill order, 0 (first)
// to 1 (last); null for givens.
export function fillRanks(g) {
  normalize(g);
  const cells = [...Array(81).keys()].filter(i => !isGiven(g, i));
  cells.sort((a, b) => g.filledAt[a] - g.filledAt[b]);
  const ranks = Array(81).fill(null);
  cells.forEach((i, n) => { ranks[i] = cells.length > 1 ? n / (cells.length - 1) : 1; });
  return ranks;
}

/* ---------- Dates (all local, as YYYY-MM-DD) ---------- */

const atNoon = date => new Date(date + 'T12:00:00');

export function addDays(date, n) {
  const d = atNoon(date);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}

// Monday to Sunday of the week containing `date`.
export function weekDates(date) {
  const offset = (atNoon(date).getDay() + 6) % 7;
  return [...Array(7).keys()].map(k => addDays(date, k - offset));
}

// A month as Monday-first weeks: date keys, with null padding. month is 0–11.
export function monthGrid(year, month) {
  const lead = (new Date(year, month, 1, 12).getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const out = Array(lead).fill(null);
  for (let n = 1; n <= days; n++) out.push(dateKey(new Date(year, month, n, 12)));
  while (out.length % 7) out.push(null);
  return out;
}

// Streak after solving the daily puzzle for `date`.
export function nextStreak(stats, date) {
  if (stats.lastDaily === date) return stats.streak;
  return stats.lastDaily === addDays(date, -1) ? stats.streak + 1 : 1;
}

// Streak to show today: 0 if the last solved daily is older than yesterday.
export function currentStreak(stats, today = dateKey()) {
  if (!stats.lastDaily) return 0;
  return nextStreak(stats, today) > 1 || stats.lastDaily === today ? stats.streak : 0;
}

export const formatTime = ms => {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, sec = s % 60;
  const p = n => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(sec)}` : `${p(m)}:${p(sec)}`;
};
