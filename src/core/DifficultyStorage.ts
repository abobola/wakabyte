import { type Difficulty, parseDifficulty } from './Difficulty';
import type { KeyValueStorage } from './KeyValueStorage';

/**
 * Key under which the chosen difficulty is remembered between visits.
 */
export const DIFFICULTY_STORAGE_KEY = 'wakabyte.difficulty';

/**
 * Reads the stored difficulty. Falls back to the default when nothing valid is stored or
 * storage is unavailable (for example blocked in private mode).
 */
export function loadDifficulty(storage: KeyValueStorage | undefined): Difficulty {
  try {
    return parseDifficulty(storage?.getItem(DIFFICULTY_STORAGE_KEY));
  } catch {
    return parseDifficulty(undefined);
  }
}

/**
 * Stores the difficulty. Returns false when storage is unavailable; the choice then lasts for
 * this visit only.
 */
export function saveDifficulty(storage: KeyValueStorage | undefined, value: Difficulty): boolean {
  if (!storage) {
    return false;
  }
  try {
    storage.setItem(DIFFICULTY_STORAGE_KEY, value);
    return true;
  } catch {
    return false;
  }
}
