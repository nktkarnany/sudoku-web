# Implementation plan

A playable web Sudoku built from the wireframes and `BUILD-NOTES.md`, kept as
small as possible. This plan replaces the Nuxt suggestion in the build notes.

## Decisions

- **No framework, no build step.** Plain HTML, CSS and JavaScript ES modules.
  The existing `logic/sudoku.mjs` is imported directly by the browser.
- **One page.** `index.html` holds the game. Practice, Stats and Settings are
  small `<dialog>`s instead of separate routes.
- **Tests:** Node's built-in runner (`node --test`), no dependencies.
- **Hosting:** GitHub Pages straight from `main` (repo root). No CI needed.
- **Local dev:** any static server, e.g. `npx serve .` or `python3 -m http.server`.
- **Difficulty:** clue count only. Easy 38, Medium 32, Hard 26.
- **Saved games** carry a generator version in their id
  (`daily-v1-2026-11-30`), so changing the generator never breaks a save.

## Files

```
index.html          markup: header, board, status, tools, pad, dialogs
style.css           layout, cell states, dark mode, breakpoints
js/
  main.js           wires DOM events to the game, renders on every change
  game.js           game state and actions (no DOM, unit-tested)
  storage.js        localStorage with try/catch and an in-memory fallback
logic/
  sudoku.mjs        existing generator and solver (unchanged)
test/
  logic.test.mjs    uniqueness, determinism, validity over ~50 seeds
  game.test.mjs     one test per row of the interaction table
```

Rendering is one `render(state)` function that updates the 81 cell buttons
and the controls. With 81 cells that is fast enough; no virtual DOM needed.

## Milestones

1. **Board.** Static grid of 81 buttons in 9 `role="row"` groups; click and
   arrow-key selection; row, column, box and same-digit highlights. Board size
   `min(580px, 100vw - 32px)`.
2. **Play.** Digits 1–9 by key or pad, erase, conflicts, mistakes (3 ends the
   game), solved detection, pad shows remaining counts.
3. **Notes, undo, hints.** Note bitmasks and `N` toggle; a correct digit clears
   that note from its peers in the same undo group; Ctrl/Cmd+Z; hints.
4. **Daily, timer, saving.** Date seed, timer that pauses when the tab is
   hidden, save after every move, restore on reload, streak.
5. **Dialogs.** Pause (hides board), Win/Fail with a copyable result line,
   Practice (difficulty + new random puzzle), Stats, Settings.
6. **Polish.** Cell `aria-label`s, roving tabindex, live region for mistakes
   and completion, reduced motion, dark mode, check at 360 px width.
7. **Publish.** Turn on GitHub Pages for `main`.

Each milestone ends with the game working in the browser and `node --test`
green.

## Later
- Technique-based difficulty grading.
- Pre-generated daily puzzles in a JSON file.
- Offline install (PWA).

## Acceptance criteria (from build notes)
- Every generated puzzle has exactly one solution.
- Same date and generator version give the same puzzle.
- A full game is playable by keyboard only and by touch only.
- No horizontal scroll at 360 px.
- Reload restores values, notes, timer and mistakes.
