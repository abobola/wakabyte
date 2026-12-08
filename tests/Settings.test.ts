import { describe, expect, it } from 'vitest';
import {
  createSettings,
  DIFFICULTY_STORAGE_KEY,
  HIGH_SCORE_STORAGE_KEY,
  type KeyValueStorage,
} from '../src/core';

const createStorage = (initial: Record<string, string> = {}) => {
  const data = new Map(Object.entries(initial));
  const writes: string[] = [];
  const storage: KeyValueStorage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      writes.push(key);
      data.set(key, value);
    },
  };
  return { storage, data, writes };
};

const throwingStorage: KeyValueStorage = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
};

describe('Settings', () => {
  it('starts with easy and no high score on a first visit', () => {
    const settings = createSettings(createStorage().storage);
    expect(settings.getDifficulty()).toBe('easy');
    expect(settings.getSavedHighScore()).toBe(0);
  });

  it('restores stored values', () => {
    const { storage } = createStorage({
      [DIFFICULTY_STORAGE_KEY]: 'hard',
      [HIGH_SCORE_STORAGE_KEY]: '4200',
    });
    const settings = createSettings(storage);
    expect(settings.getDifficulty()).toBe('hard');
    expect(settings.getSavedHighScore()).toBe(4200);
  });

  it('toggles the difficulty, returns it and remembers it', () => {
    const { storage, data } = createStorage();
    const settings = createSettings(storage);
    expect(settings.toggleDifficulty()).toBe('hard');
    expect(settings.getDifficulty()).toBe('hard');
    expect(data.get(DIFFICULTY_STORAGE_KEY)).toBe('hard');
    expect(settings.toggleDifficulty()).toBe('easy');
    expect(data.get(DIFFICULTY_STORAGE_KEY)).toBe('easy');
  });

  it('writes the high score only when it has grown', () => {
    const { storage, data, writes } = createStorage({ [HIGH_SCORE_STORAGE_KEY]: '500' });
    const settings = createSettings(storage);

    settings.persistHighScore(500);
    settings.persistHighScore(100);
    expect(writes).toEqual([]);

    settings.persistHighScore(900);
    expect(writes).toEqual([HIGH_SCORE_STORAGE_KEY]);
    expect(data.get(HIGH_SCORE_STORAGE_KEY)).toBe('900');
    expect(settings.getSavedHighScore()).toBe(900);

    settings.persistHighScore(900);
    expect(writes).toHaveLength(1);
  });

  it('keeps working for this visit when storage is missing or blocked', () => {
    for (const storage of [undefined, throwingStorage]) {
      const settings = createSettings(storage);
      expect(settings.getDifficulty()).toBe('easy');
      expect(settings.toggleDifficulty()).toBe('hard');
      expect(settings.getDifficulty()).toBe('hard');
      settings.persistHighScore(300);
      expect(settings.getSavedHighScore()).toBe(0);
    }
  });
});
