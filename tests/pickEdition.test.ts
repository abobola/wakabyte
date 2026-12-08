import { describe, expect, it } from 'vitest';
import { HALLOWEEN_EDITION, pickEdition, WINTER_EDITION } from '../src/themes';

describe('pickEdition', () => {
  it('returns undefined outside every season', () => {
    expect(pickEdition(new Date(2026, 5, 15), '')).toBeUndefined();
  });

  it('picks Halloween in its window', () => {
    expect(pickEdition(new Date(2026, 9, 31), '')).toBe(HALLOWEEN_EDITION);
  });

  it('picks Winter in its window', () => {
    expect(pickEdition(new Date(2026, 11, 20), '')).toBe(WINTER_EDITION);
  });

  it('honours URL overrides', () => {
    const summer = new Date(2026, 5, 15);
    expect(pickEdition(summer, '?winter=1')).toBe(WINTER_EDITION);
    expect(pickEdition(new Date(2026, 11, 20), '?winter=0')).toBeUndefined();
  });

  it('prefers Halloween when several editions are forced on', () => {
    expect(pickEdition(new Date(2026, 5, 15), '?winter=1&halloween=1')).toBe(HALLOWEEN_EDITION);
  });
});
