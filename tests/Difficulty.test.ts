import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DIFFICULTY,
  DEFAULT_INPUT_BUFFER_TIMEOUT_MS,
  INPUT_BUFFER_TIMEOUT_BY_DIFFICULTY,
  parseDifficulty,
  toggleDifficulty,
} from '../src/core';

describe('Difficulty', () => {
  it('defaults to easy, which matches the default input buffer timeout', () => {
    expect(DEFAULT_DIFFICULTY).toBe('easy');
    expect(INPUT_BUFFER_TIMEOUT_BY_DIFFICULTY.easy).toBe(DEFAULT_INPUT_BUFFER_TIMEOUT_MS);
  });

  it('keeps early turns forever on easy and only briefly on hard', () => {
    expect(INPUT_BUFFER_TIMEOUT_BY_DIFFICULTY.easy).toBe(Number.POSITIVE_INFINITY);
    expect(INPUT_BUFFER_TIMEOUT_BY_DIFFICULTY.hard).toBe(250);
  });

  it('parses stored values and falls back to the default for anything else', () => {
    expect(parseDifficulty('easy')).toBe('easy');
    expect(parseDifficulty('hard')).toBe('hard');
    expect(parseDifficulty('nightmare')).toBe(DEFAULT_DIFFICULTY);
    expect(parseDifficulty(null)).toBe(DEFAULT_DIFFICULTY);
    expect(parseDifficulty(undefined)).toBe(DEFAULT_DIFFICULTY);
  });

  it('toggles between easy and hard', () => {
    expect(toggleDifficulty('easy')).toBe('hard');
    expect(toggleDifficulty('hard')).toBe('easy');
  });
});
