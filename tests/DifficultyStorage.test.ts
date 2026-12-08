import { describe, expect, it } from 'vitest';
import {
  DIFFICULTY_STORAGE_KEY,
  type KeyValueStorage,
  loadDifficulty,
  saveDifficulty,
} from '../src/core';

const createStorage = (initial: Record<string, string> = {}): KeyValueStorage => {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
};

const throwingStorage: KeyValueStorage = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
};

describe('DifficultyStorage', () => {
  it('defaults to easy when nothing is stored', () => {
    expect(loadDifficulty(createStorage())).toBe('easy');
  });

  it('saves a difficulty and loads it back', () => {
    const storage = createStorage();
    expect(saveDifficulty(storage, 'hard')).toBe(true);
    expect(storage.getItem(DIFFICULTY_STORAGE_KEY)).toBe('hard');
    expect(loadDifficulty(storage)).toBe('hard');
  });

  it('ignores a corrupted stored value', () => {
    expect(loadDifficulty(createStorage({ [DIFFICULTY_STORAGE_KEY]: 'nightmare' }))).toBe('easy');
  });

  it('survives missing or blocked storage', () => {
    expect(loadDifficulty(undefined)).toBe('easy');
    expect(saveDifficulty(undefined, 'hard')).toBe(false);
    expect(loadDifficulty(throwingStorage)).toBe('easy');
    expect(saveDifficulty(throwingStorage, 'hard')).toBe(false);
  });
});
