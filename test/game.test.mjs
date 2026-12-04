import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../js/game.js';

const fresh = () => G.dailyGame('2026-11-30');
const firstEmpty = g => g.puzzle.indexOf(0);
const wrongDigit = (g, i) => (g.solution[i] % 9) + 1;

test('daily game is the same for the same date and versioned', () => {
  const a = fresh(), b = fresh();
  assert.deepEqual(a.puzzle, b.puzzle);
  assert.equal(a.id, `daily-v${G.GENERATOR_VERSION}-2026-11-30`);
  assert.notDeepEqual(a.puzzle, G.dailyGame('2026-12-01').puzzle);
});

test('digits on givens are ignored', () => {
  const g = fresh();
  const given = g.puzzle.findIndex(Boolean);
  assert.equal(G.input(g, given, 5), 'ignored');
  assert.equal(G.erase(g, given), false);
});

test('correct digit clears that note from peers in one undo group', () => {
  const g = fresh();
  const i = firstEmpty(g), d = g.solution[i];
  const peer = G.peersOf(i).find(j => !g.puzzle[j]);
  G.input(g, peer, d, { noteMode: true });
  assert.ok(g.notes[peer] & (1 << d));
  assert.equal(G.input(g, i, d), 'correct');
  assert.equal(g.notes[peer] & (1 << d), 0);
  G.undo(g);
  assert.equal(g.values[i], 0);
  assert.ok(g.notes[peer] & (1 << d), 'note comes back with undo');
});

test('notes toggle and are ignored on filled cells', () => {
  const g = fresh();
  const i = firstEmpty(g);
  G.input(g, i, 3, { noteMode: true });
  G.input(g, i, 7, { noteMode: true });
  assert.equal(g.notes[i], (1 << 3) | (1 << 7));
  G.input(g, i, 3, { noteMode: true });
  assert.equal(g.notes[i], 1 << 7);
  G.input(g, i, g.solution[i]);
  assert.equal(g.notes[i], 0);
  assert.equal(G.input(g, i, 4, { noteMode: true }), 'ignored');
});

test('wrong digit counts a mistake that undo does not refund', () => {
  const g = fresh();
  const i = firstEmpty(g);
  assert.equal(G.input(g, i, wrongDigit(g, i)), 'wrong');
  assert.ok(G.isWrong(g, i));
  assert.ok(G.conflicts(g).has(i));
  G.undo(g);
  assert.equal(g.values[i], 0);
  assert.equal(g.mistakes, 1);
});

test('three mistakes fail the game unless the limit is off', () => {
  const g = fresh();
  const i = firstEmpty(g);
  const wrongs = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter(d => d !== g.solution[i]);
  G.input(g, i, wrongs[0]);
  G.input(g, i, wrongs[1]);
  assert.equal(G.input(g, i, wrongs[2]), 'failed');
  assert.equal(g.status, 'failed');
  assert.equal(G.input(g, firstEmpty(g), 1), 'ignored');

  const h = fresh();
  for (const d of wrongs.slice(0, 4)) G.input(h, i, d, { limitMistakes: false });
  assert.equal(h.status, 'playing');
  assert.equal(h.mistakes, 4);
});

test('erase clears value and notes and can be undone', () => {
  const g = fresh();
  const i = firstEmpty(g);
  G.input(g, i, 2, { noteMode: true });
  assert.equal(G.erase(g, i), true);
  assert.equal(g.notes[i], 0);
  G.undo(g);
  assert.equal(g.notes[i], 1 << 2);
});

test('hint fills selected empty or wrong cell, else the first empty one', () => {
  const g = fresh();
  const empties = g.puzzle.map((v, i) => v ? -1 : i).filter(i => i >= 0);
  const sel = empties[5];
  G.input(g, sel, wrongDigit(g, sel));
  assert.equal(G.hint(g, sel), sel);
  assert.equal(g.values[sel], g.solution[sel]);
  const given = g.puzzle.findIndex(Boolean);
  assert.equal(G.hint(g, given), empties[0]);
  assert.equal(G.hint(g, null), empties[1]);
  assert.equal(g.hintsLeft, 0);
  assert.equal(G.hint(g, null), null);
});

test('filling every cell solves the game and remaining() reaches 0', () => {
  const g = fresh();
  let last;
  for (let i = 0; i < 81; i++) if (!g.puzzle[i]) last = G.input(g, i, g.solution[i]);
  assert.equal(last, 'solved');
  assert.equal(g.status, 'solved');
  for (let d = 1; d <= 9; d++) assert.equal(G.remaining(g, d), 0);
  assert.equal(G.undo(g), false, 'no undo after solving');
});

test('completedUnits finds a finished row', () => {
  const g = fresh();
  for (let i = 0; i < 9; i++) if (!g.puzzle[i]) G.input(g, i, g.solution[i]);
  const units = G.completedUnits(g, 0);
  assert.ok(units.some(u => u.join() === '0,1,2,3,4,5,6,7,8'));
});

test('restart keeps the puzzle and resets progress', () => {
  const g = fresh();
  G.input(g, firstEmpty(g), wrongDigit(g, firstEmpty(g)));
  const r = G.restart(g);
  assert.deepEqual(r.values, g.puzzle);
  assert.equal(r.mistakes, 0);
  assert.equal(r.id, g.id);
});

test('streak grows on consecutive days and resets after a gap', () => {
  assert.equal(G.nextStreak({ streak: 0, lastDaily: null }, '2026-11-30'), 1);
  assert.equal(G.nextStreak({ streak: 4, lastDaily: '2026-11-29' }, '2026-11-30'), 5);
  assert.equal(G.nextStreak({ streak: 4, lastDaily: '2026-11-30' }, '2026-11-30'), 4);
  assert.equal(G.nextStreak({ streak: 4, lastDaily: '2026-11-27' }, '2026-11-30'), 1);
  assert.equal(G.nextStreak({ streak: 2, lastDaily: '2026-11-30' }, '2026-12-01'), 3, 'crosses month');
  assert.equal(G.currentStreak({ streak: 4, lastDaily: '2026-11-29' }, '2026-11-30'), 4);
  assert.equal(G.currentStreak({ streak: 4, lastDaily: '2026-11-27' }, '2026-11-30'), 0);
});

test('formatTime', () => {
  assert.equal(G.formatTime(252000), '04:12');
  assert.equal(G.formatTime(3723000), '1:02:03');
});

test('fill order is recorded for the solve replay', () => {
  const g = fresh();
  const empties = g.puzzle.map((v, i) => v ? -1 : i).filter(i => i >= 0);
  const [a, b] = empties;
  G.input(g, b, g.solution[b]);
  G.input(g, a, g.solution[a]);
  for (const i of empties.slice(2)) G.input(g, i, g.solution[i]);
  const r = G.fillRanks(g);
  assert.equal(r[b], 0, 'first filled ranks 0');
  assert.ok(r[a] > 0 && r[a] < 0.1);
  assert.equal(r[empties.at(-1)], 1, 'last filled ranks 1');
  assert.equal(r[g.puzzle.findIndex(Boolean)], null, 'givens have no rank');
});

test('old saves without fill order still load', () => {
  const g = fresh();
  delete g.filledAt; delete g.steps;
  G.normalize(g);
  assert.equal(g.filledAt.length, 81);
  const i = firstEmpty(g);
  assert.equal(G.input(g, i, g.solution[i]), 'correct');
  assert.equal(g.filledAt[i], 0);
});

test('calendar helpers', () => {
  assert.equal(G.addDays('2026-12-31', 1), '2027-01-01');
  assert.deepEqual(G.weekDates('2026-12-04'),
    ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
  const dec = G.monthGrid(2026, 11);          // 1 December 2026 is a Tuesday
  assert.equal(dec[0], null);
  assert.equal(dec[1], '2026-12-01');
  assert.equal(dec.length % 7, 0);
  assert.equal(dec.filter(Boolean).length, 31);
  assert.equal(G.dailyId('2026-12-04'), G.dailyGame('2026-12-04').id);
});
