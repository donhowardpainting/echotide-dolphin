/** What stands between a blow and the player: the wind-up before it, and the moment it can be slipped. The food webs ask; the game answers. */
export interface Guard<T> {
  /** About to go for `foe`. @returns true while it should hold still and coil. */ coil(by: T, foe: T, dt: number): boolean;
  /** The blow has arrived. @returns true if it passes through nothing. */ spared(by: T, foe: T): boolean;
  /** The player has been hit, and perhaps beaten. */ downed(by: T, routed: boolean): void;
  /** `by` has landed a blow on `v`. */ struck(v: T, by: T): void;
}
export const OPEN: Guard<unknown> = { coil: () => false, spared: () => false, downed: () => {}, struck: () => {} };
