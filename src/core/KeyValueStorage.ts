/**
 * The part of the Web Storage API the game settings need (satisfied by `window.localStorage`).
 */
export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem'>;
