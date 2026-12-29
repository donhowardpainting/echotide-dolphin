import type { Category } from '../core/collectibles';
import { svg } from './glyphs';

/** Pictures shared by the pieces that versions 9 and 10 added. */
export const TROPHY = svg('<path d="M7.500 4h9v5.500a4.500 4.500 0 0 1-9 0zM7.500 5.500H4c0 3.500 1.200 5 3.800 5.300M16.500 5.500H20c0 3.500-1.200 5-3.800 5.300M12 14v3.500M8.500 20.500h7M9.500 20.500c0-2 1-3 2.500-3s2.500 1 2.500 3"/>');
export const BEAST = svg('<path d="M3 13c2-6 7-8.500 12-7.500 3 .6 5 2.500 6 5.500l-3.500-.5 1 2.500-3-.8.300 2.800-3-1.700-1.300 3.200-2-2.700C7.500 16 5 17.500 3 19c.8-2.500.8-4 0-6z"/><path d="M15.500 9h.010"/>');
export const CAMERA = svg('<path d="M4 8h3.500L9 5.500h6L16.500 8H20a1.500 1.500 0 0 1 1.500 1.500v8A1.500 1.500 0 0 1 20 19H4a1.500 1.500 0 0 1-1.500-1.500v-8A1.500 1.500 0 0 1 4 8z"/><circle cx="12" cy="13" r="3.500"/>');
/** And by version 11: the explorer's log, and a mark for every kind of thing in it. */
export const COMPASS = svg('<circle cx="12" cy="12" r="8.500"/><path d="m15.500 8.500-2 5-5 2 2-5z"/>');
export const PEAK = svg('<path d="M12 21c4.500-4.500 7-7.800 7-11a7 7 0 1 0-14 0c0 3.200 2.500 6.500 7 11z"/><path d="m8.800 12 2.200-3.500 1.400 2 1-1.300 1.800 2.800z"/>');
export const SPARKLE = svg('<path d="M12 3.500c.8 5 3 7.200 8 8.500-5 1.300-7.200 3.500-8 8.500-.8-5-3-7.200-8-8.500 5-1.300 7.200-3.500 8-8.500z"/>');
export const KIND: Record<Category, string> = {
  shell: svg('<path d="M12 19.500C6 17 3.500 13 4.500 8.500 6 5.500 9 4.500 12 4.500s6 1 7.500 4c1 4.500-1.500 8.500-7.500 11z"/><path d="M12 19.500v-15M12 19.500 8 5.500M12 19.500l4-14M9.500 20.500h5"/>'),
  treasure: svg('<path d="m4 17-1-9 5 4 4-7 4 7 5-4-1 9zM4.500 20h15"/>'), fossil: svg('<path d="M12 12c0-1.500 2.200-1.500 2.200.3 0 2.200-4.400 2.200-4.400-.8 0-4 7-3.800 7 .9 0 5.300-9.800 5.200-9.800-.9C7 5.500 19 5 20 12.500c0 4-3 7-7 7.500"/>'),
  feather: svg('<path d="M5 19.500C5 11 10 4.500 19.500 4.500c0 9-5.500 13-12 13zM5 19.500 14 10M9 15.500V11M12 12.500h4.500"/>'), creature: svg('<path d="M5.500 12a6.500 7 0 0 1 13 0zM8 12c0 3-1.500 4-.5 7.500M12 12c0 3 1 4.500 0 8M16 12c0 3 1.500 4 .5 7.500"/>'),
};
