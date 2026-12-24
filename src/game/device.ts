// Kept out of config.ts, which the Worker also loads and which has no window to ask.

/** Touch-first devices skip what costs most and shows least on a small screen. */
export const PHONE = matchMedia('(pointer: coarse)').matches;
