# Build notes

## Stack choice

| Option                         | Good at                                                        | Cost                                                                 |
|--------------------------------|----------------------------------------------------------------|----------------------------------------------------------------------|
| **Nuxt 3 + DOM (recommended)** | Small download, native buttons and focus, SEO, responsive CSS  | You write the UI state yourself                                      |
| Godot web export               | Learning Godot, rich animation, native builds from one project | WebAssembly download, canvas UI, extra accessibility and layout work |

## Components

| Nuxt                             | Godot node                   | Responsibility                |
|----------------------------------|------------------------------|-------------------------------|
| pages/index.vue, pages/play.vue  | Home.tscn, Game.tscn         | Routing and screens           |
| SudokuBoard.vue                  | GridContainer (9 columns)    | Layout, selection, keyboard   |
| SudokuCell.vue                   | Button scene                 | Renders one cell state        |
| NumberPad.vue, ToolBar.vue       | GridContainer, HBoxContainer | Input                         |
| PauseDialog.vue, ResultPanel.vue | CanvasLayer panels           | Pause and result              |
| composables/useSudoku.ts         | Autoload GameState.gd        | Rules, history, timer, saving |

## State model

    type Game = {
      id: string                  // 'daily-2026-11-30'
      puzzle: number[]            // 81 values, 0 = empty
      solution: number[]
      values: number[]            // current grid
      notes: number[]             // 81 bitmasks, bit n = digit n
      selected: number | null     // 0..80
      noteMode: boolean
      history: { i: number; value: number; notes: number }[][]  // one group per move
      mistakes: number
      hintsLeft: number
      elapsedMs: number
      status: 'playing' | 'paused' | 'solved' | 'failed'
    }

## Core logic

    row = Math.floor(i / 9)    col = i % 9    box = Math.floor(row / 3) * 3 + Math.floor(col / 3)
    peers(i): the 20 other cells sharing a row, column or box

    generate(seed, clues):
      1. Fill an empty grid by backtracking, trying digits in seeded random order.
      2. Visit cells in seeded random order and remove one at a time.
      3. If the puzzle no longer has exactly one solution, put the digit back.
      4. Stop at the target clue count (or when every cell has been tried).

Clue count is only a rough guide to difficulty. For reliable Easy,
Medium and Hard, grade puzzles by the solving techniques they require.
Run generation in a Web Worker if it stalls the UI.

## Interaction rules

| Input                | Result                                                                      |
|----------------------|-----------------------------------------------------------------------------|
| Click or tap a cell  | Select it                                                                   |
| Arrow keys           | Move selection; stop at edges                                               |
| 1 to 9               | Set digit, or toggle a note in note mode. Ignored on givens                 |
| Backspace, Delete, 0 | Clear entry and notes                                                       |
| N                    | Toggle note mode                                                            |
| Ctrl or Cmd + Z      | Undo one move                                                               |
| Correct digit        | Remove that note from all peers (same undo group)                           |
| Wrong digit          | Show error, add a mistake. Undo does not refund it                          |
| Hint                 | Fill the selected empty or wrong cell; first empty cell if none is selected |

## Daily puzzle and saving

- Seed from the date (YYYYMMDD) in the player's local time. Changing
  generator code changes puzzles, so version it or pre-generate a JSON
  file.
- Save to localStorage after every move; handle missing or blocked
  storage.
- Streak increases once per solved daily puzzle and resets after a
  missed day.
- The solution is visible to the browser. A trusted leaderboard needs
  server-side checking and timing.

## Accessibility

- ARIA grid with nine rows; one tab stop (roving tabindex). Wrap each
  row in role="row" (the mockup board is flat).
- Cell label: row, column, value, given or conflict. Announce mistakes
  and completion in a polite live region.
- Dialogs trap focus and return it on close. Respect reduced motion.

## Acceptance criteria

- Every generated puzzle has exactly one solution.
- The same date and generator version give the same puzzle.
- A full game is playable by keyboard only and by touch only.
- No horizontal scroll at 360 px width (cell size scales down).
- Reloading restores values, notes, timer and mistakes.

## Build order

1\. Logic and tests. 2. Board and input. 3. Notes, undo, mistakes. 4.
Saving and daily seed. 5. Pause, result, share. 6. Accessibility and
device testing.
