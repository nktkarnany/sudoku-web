import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generate, solve, peers } from '../logic/sudoku.mjs';

const seeds = [20261130, 1, 2, 3, 99, ...Array.from({ length: 25 }, (_, k) => 1000 + k * 7919)];

test('every cell has 20 peers', () => {
  for (let i = 0; i < 81; i++) assert.equal(peers(i).length, 20);
});

for (const clues of [38, 32, 26]) {
  test(`puzzles with ${clues} clues are unique, valid and deterministic`, () => {
    for (const s of seeds) {
      const { puzzle, solution } = generate(s, clues);
      assert.equal(solve([...puzzle]), 1, `seed ${s} has one solution`);
      assert.ok(puzzle.every((v, i) => !v || v === solution[i]), 'clues match solution');
      assert.ok(solution.every((v, i) => v >= 1 && v <= 9 && peers(i).every(j => solution[j] !== v)), 'solution valid');
      assert.ok(puzzle.filter(Boolean).length >= clues, 'clue count at or above target');
      assert.deepEqual(generate(s, clues), { puzzle, solution }, 'same seed, same puzzle');
    }
  });
}
