/**
 * Game difficulty. Currently it only controls how long a turn pressed too early is remembered.
 */
export type Difficulty = 'easy' | 'hard';

export const DEFAULT_DIFFICULTY: Difficulty = 'easy';

/**
 * How long (ms) a buffered turn request survives per difficulty.
 * Easy keeps the last command until it can be applied; hard forgets it after a quarter of a second.
 */
export const INPUT_BUFFER_TIMEOUT_BY_DIFFICULTY: Readonly<Record<Difficulty, number>> = {
  easy: Number.POSITIVE_INFINITY,
  hard: 250,
};

/**
 * Converts an untrusted value (storage, URL) to a difficulty, falling back to the default.
 */
export function parseDifficulty(value: unknown): Difficulty {
  return value === 'easy' || value === 'hard' ? value : DEFAULT_DIFFICULTY;
}

/**
 * Returns the other difficulty.
 */
export function toggleDifficulty(difficulty: Difficulty): Difficulty {
  return difficulty === 'easy' ? 'hard' : 'easy';
}
