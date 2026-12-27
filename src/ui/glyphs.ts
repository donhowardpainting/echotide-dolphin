import type { FormId } from '../core/forms';

export const svg = (p: string, v = 24) => `<svg viewBox="0 0 ${v} ${v}" aria-hidden="true">${p}</svg>`;

/** What Space does, drawn for the ability button. */
export const ABILITY_GLYPH: Record<FormId, string> = {
  star: '<circle cx="12" cy="13" r="5"/><path d="M12 5V2M5.500 8 3.500 6M18.500 8l2-2M8 6c0-3 8-3 8 0"/>', planet: '<circle cx="12" cy="12" r="8.500"/><path d="M4 10c4-3 6 3 9 0s5-1 7 0M4.500 15c4-3 6 3 9 0s4-1 6 0"/>', whale: '<path d="M3 12c3-6 6-6 9 0s6 6 9 0"/><path d="M3 17c3-4 6-4 9 0s6 4 9 0"/>', dolphin: '<circle cx="6" cy="12" r="1.500"/><path d="M10 8a6 6 0 0 1 0 8M13.500 5.500a10 10 0 0 1 0 13M17 3a14 14 0 0 1 0 18"/>', crab: '<path d="M5 14c0-6 4-9 9-9l-3 4 6-1c0 6-4 10-9 10z"/>',
  micro: '<circle cx="12" cy="12" r="3.500"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2 2M16.400 16.400l2 2M18.400 5.600l-2 2M7.600 16.400l-2 2"/>', atom: '<circle cx="12" cy="12" r="1.800"/><ellipse cx="12" cy="12" rx="9.500" ry="3.800" transform="rotate(30 12 12)"/><ellipse cx="12" cy="12" rx="9.500" ry="3.800" transform="rotate(-30 12 12)"/>', manta: '<path d="M2 12c5-6 15-6 20 0-6-2-7 1-10 5-3-4-4-7-10-5z"/>', turtle: '<ellipse cx="12" cy="12" rx="7" ry="5.500"/><path d="m9 9 3-1.500L15 9v5l-3 1.500L9 14zM5 7 3 5M19 7l2-2M5 17l-2 2M19 17l2 2"/>', fish: '<path d="M3 12c4-6 10-5 13-1l4-3v8l-4-3c-3 4-9 5-13-1z"/>',
  orca: '<path d="M3 15c3-5 7-6 11-5l1-6c2 2 3 4 3 7l3 1-3 3c-4 3-10 3-15 0z"/><path d="M7 13.500h2.500"/>', shark: '<path d="M2 14c4-3 8-4 11-4l2-5 2 6 5-3-2 6 2 4-5-3c-5 2-11 2-15-1z"/>', bird: '<path d="M2 9c4-3 7-2 10 3 3-5 6-6 10-3-4 0-6 2-7 5l-3 4-3-4c-1-3-3-5-7-5z"/>',
  butterfly: '<path d="M12 7v11M12 10C9 3 3 3 3 7c0 3 3 5 9 5-5 0-6 6-3 7 2 0 3-3 3-6M12 10c3-7 9-7 9-3 0 3-3 5-9 5 5 0 6 6 3 7-2 0-3-3-3-6"/>', dragonfly: '<path d="M12 5v16M12 9 3 6v3l9 2 9-2V6zM12 12l-7 4 7-2 7 2z"/>',
  octopus: '<path d="M7 11a5 5 0 1 1 10 0c0 2-1 3-1 4M7 11c0 2 1 3 1 4M8 15c0 3-2 4-4 3M10.500 15.500c0 3-1 5-3 5M13.500 15.500c0 3 1 5 3 5M16 15c0 3 2 4 4 3"/><path d="M10 11h.010M14 11h.010"/>', squid: '<path d="M12 2c3 3 4 6 4 10H8c0-4 1-7 4-10zM8.500 7 5 10h3M15.500 7l3.500 3h-3M9 12v3M15 12v3M9 15c0 3-1 4-2.500 5M11 14.500V21M13 14.500V21M15 15c0 3 1 4 2.500 5"/>',
  'giant-squid': '<path d="M12 2c2.500 2 3.500 5 3.500 8h-7C8.500 7 9.500 4 12 2z"/><path d="M9.500 12.500c-1 3 1 4-1 8M12 12.500V22M14.500 12.500c1 3-1 4 1 8"/><path d="M5.500 13c-1.500 2-1.500 4 0 6M18.500 13c1.500 2 1.500 4 0 6"/>',
};

/** What each form looks like. Most ability glyphs already draw the animal; these are the ones that draw a sound or a gesture. */
const PORTRAIT: Partial<Record<FormId, string>> = {
  star: '<circle cx="12" cy="12" r="4.500"/><path d="M12 2.500v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300l1.800 1.800M16.900 16.900l1.800 1.800M18.700 5.300l-1.800 1.800M7.100 16.900l-1.800 1.800"/>',
  dolphin: '<path d="M2 15.500c1.500-.5 2.500-1 3.500-2C7.500 9.500 11 8 14 8.500c.5-2 1.500-3 3-3.500-.3 1.500-.2 3 .5 4.500 2 1.500 3 3.500 3 6l1.500 2.500-3-.5-2 1.500c.3-1.300.3-2.300 0-3.500-3 1.500-7 1.500-10.500.500-1.500 0-3 .2-4.500-.5z"/><path d="M7.500 13h.010"/>',
  whale: '<path d="M2.500 12c0-3 3-5 7-5 5 0 7.500 3 10 3 .5-1.800.3-3-.5-4.500 1.300.3 2.200 1 3 2 0 5-3.500 9.500-10 9.500-6 0-9.500-1.500-9.500-5z"/><path d="M3 13.500c3 1 5.500 1 8 0M7 10.500h.010M8 7c0-1.500-.6-2.500-1.500-3M8 7c0-1.500.6-2.500 1.500-3"/>',
  crab: '<ellipse cx="12" cy="14" rx="5.500" ry="3.800"/><path d="M7.500 11.500C5 11 4 9 4.500 6c1 .3 1.500 1 2 2 .5-1 1-1.700 2-2 .3 2-.2 3.700-1.500 4.500M16.500 11.500C19 11 20 9 19.500 6c-1 .3-1.500 1-2 2-.5-1-1-1.700-2-2-.3 2 .2 3.700 1.500 4.500M6.500 15l-3 1M7 17l-2.500 2.500M17.500 15l3 1M17 17l2.500 2.500"/>',
};
export const portrait = (f: FormId) => svg(PORTRAIT[f] ?? ABILITY_GLYPH[f]);
