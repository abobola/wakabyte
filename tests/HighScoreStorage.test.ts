import { describe, expect, it } from 'vitest';
import {
  HIGH_SCORE_STORAGE_KEY,
  type HighScoreStorage,
  loadHighScore,
  parseHighScore,
  saveHighScore,
} from '../src/core';

const createStorage = (initial: Record<string, string> = {}): HighScoreStorage => {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
};

const throwingStorage: HighScoreStorage = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
};

describe('HighScoreStorage', () => {
  it('parses stored integers and treats anything else as 0', () => {
    expect(parseHighScore('12340')).toBe(12340);
    expect(parseHighScore('0')).toBe(0);
    expect(parseHighScore(null)).toBe(0);
    expect(parseHighScore(undefined)).toBe(0);
    expect(parseHighScore('')).toBe(0);
    expect(parseHighScore('-5')).toBe(0);
    expect(parseHighScore('12.5')).toBe(0);
    expect(parseHighScore('abc')).toBe(0);
    expect(parseHighScore('99999999999999999999')).toBe(0);
    expect(parseHighScore(500)).toBe(0);
  });

  it('returns 0 when nothing is stored', () => {
    expect(loadHighScore(createStorage())).toBe(0);
  });

  it('saves a score and loads it back', () => {
    const storage = createStorage();
    expect(saveHighScore(storage, 4200)).toBe(true);
    expect(storage.getItem(HIGH_SCORE_STORAGE_KEY)).toBe('4200');
    expect(loadHighScore(storage)).toBe(4200);
  });

  it('stores a whole non-negative number', () => {
    const storage = createStorage();
    saveHighScore(storage, 99.9);
    expect(loadHighScore(storage)).toBe(99);
    saveHighScore(storage, -10);
    expect(loadHighScore(storage)).toBe(0);
  });

  it('ignores a corrupted stored value', () => {
    expect(loadHighScore(createStorage({ [HIGH_SCORE_STORAGE_KEY]: 'garbage' }))).toBe(0);
  });

  it('survives missing or blocked storage', () => {
    expect(loadHighScore(undefined)).toBe(0);
    expect(saveHighScore(undefined, 100)).toBe(false);
    expect(loadHighScore(throwingStorage)).toBe(0);
    expect(saveHighScore(throwingStorage, 100)).toBe(false);
  });
});
