import { type Difficulty, toggleDifficulty } from './Difficulty';
import { loadDifficulty, saveDifficulty } from './DifficultyStorage';
import { loadHighScore, saveHighScore } from './HighScoreStorage';
import type { KeyValueStorage } from './KeyValueStorage';

/**
 * Player preferences and records remembered between visits.
 */
export interface Settings {
  getDifficulty(): Difficulty;
  /** Switches between easy and hard, remembers the choice and returns the new difficulty. */
  toggleDifficulty(): Difficulty;
  /** The best score stored so far (0 on a first visit). */
  getSavedHighScore(): number;
  /** Stores the high score, but only when it has grown, so it is cheap to call often. */
  persistHighScore(highScore: number): void;
}

/**
 * Loads the stored settings. Without storage (or when it is blocked) the settings still work,
 * but last for this visit only.
 */
export function createSettings(storage: KeyValueStorage | undefined): Settings {
  let difficulty = loadDifficulty(storage);
  let savedHighScore = loadHighScore(storage);

  return {
    getDifficulty: () => difficulty,
    toggleDifficulty: () => {
      difficulty = toggleDifficulty(difficulty);
      saveDifficulty(storage, difficulty);
      return difficulty;
    },
    getSavedHighScore: () => savedHighScore,
    persistHighScore: (highScore) => {
      if (highScore > savedHighScore && saveHighScore(storage, highScore)) {
        savedHighScore = highScore;
      }
    },
  };
}
