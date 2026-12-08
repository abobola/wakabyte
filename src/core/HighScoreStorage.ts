import type { KeyValueStorage } from './KeyValueStorage';

/**
 * Key under which the best score is remembered between visits.
 */
export const HIGH_SCORE_STORAGE_KEY = 'wakabyte.highScore';

/**
 * The part of the Web Storage API the high score needs (satisfied by `window.localStorage`).
 */
export type HighScoreStorage = KeyValueStorage;

/**
 * Converts an untrusted stored value to a high score.
 * Anything that is not a non-negative integer (missing, corrupted, edited by hand) counts as 0.
 */
export function parseHighScore(value: unknown): number {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    return 0;
  }
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : 0;
}

/**
 * Reads the stored high score. Returns 0 when nothing is stored or storage is unavailable
 * (for example blocked in private mode).
 */
export function loadHighScore(storage: HighScoreStorage | undefined): number {
  try {
    return parseHighScore(storage?.getItem(HIGH_SCORE_STORAGE_KEY));
  } catch {
    return 0;
  }
}

/**
 * Stores the high score. Returns false when storage is unavailable; the score then lasts for
 * this visit only.
 */
export function saveHighScore(storage: HighScoreStorage | undefined, value: number): boolean {
  if (!storage) {
    return false;
  }
  try {
    storage.setItem(HIGH_SCORE_STORAGE_KEY, String(Math.max(0, Math.floor(value))));
    return true;
  } catch {
    return false;
  }
}
