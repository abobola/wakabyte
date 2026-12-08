import type { Edition } from './Edition';
import { HALLOWEEN_EDITION, isHalloweenActive } from './halloween';
import { isWinterActive, WINTER_EDITION } from './winter';

interface EditionEntry {
  edition: Edition;
  isActive: (now: Date, search: string) => boolean;
}

/**
 * Known editions in priority order: when several are active at once, the first one wins.
 * To add an edition, add one entry here.
 */
const EDITIONS: readonly EditionEntry[] = [
  { edition: HALLOWEEN_EDITION, isActive: isHalloweenActive },
  { edition: WINTER_EDITION, isActive: isWinterActive },
];

/**
 * Picks the edition to show, or undefined for the regular arcade look.
 */
export function pickEdition(now: Date, search = ''): Edition | undefined {
  return EDITIONS.find((entry) => entry.isActive(now, search))?.edition;
}
