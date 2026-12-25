/** Inline icon set drawn on a 24px grid with the same ink line as the UI. */
const svg = (body: string): string =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="#2E1F16" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const icon = {
  gold: svg('<circle cx="12" cy="12" r="9" fill="#F6C044"/><path d="M12 8v8" stroke-width="3"/>'),
  diamond: svg('<path d="M7 4h10l4 6-9 11L3 10z" fill="#6FC3FF"/><path d="M3 10h18M9 10l3 11 3-11"/>'),
  heart: svg('<path d="M12 20.5C5 15.5 3 12 3 8.8A4.8 4.8 0 0 1 12 6.6a4.8 4.8 0 0 1 9 2.2c0 3.2-2 6.7-9 11.7z" fill="#E8604F"/>'),
  sound: svg('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="#2E1F16"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.3 6.5a8 8 0 0 1 0 11"/>'),
  mute: svg('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="#2E1F16"/><path d="m16 9.5 5 5m0-5-5 5"/>'),
  pause: svg('<path d="M8.5 6v12M15.5 6v12" stroke-width="4"/>'),
  close: svg('<path d="m6 6 12 12M18 6 6 18" stroke-width="3"/>'),
  user: svg('<circle cx="12" cy="8" r="4" fill="#F6C044"/><path d="M4 20.5c.8-4.5 4-6.5 8-6.5s7.2 2 8 6.5z" fill="#5B9AE8"/>'),
  shop: svg('<path d="M4 9h16l-1.2 11.5H5.2z" fill="#E8604F"/><path d="M8.5 9V7a3.5 3.5 0 0 1 7 0v2"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="9.5" rx="2.5" fill="#F6C044"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  garden: svg('<path d="M12 21v-8M12 16.5l-3-2.5"/><path d="M12 14.5c-5 0-7.5-2.3-7.5-5.6C4.5 5.5 8 3 12 3s7.5 2.5 7.5 5.9-2.5 5.6-7.5 5.6z" fill="#74A84A"/>'),
  sandpit: svg('<path d="M5 20.5 6.5 9h11L19 20.5z" fill="#E3BE82"/><path d="M6.5 9V5.5h2.7V8h1.5V5.5h2.6V8h1.5V5.5h2.7V9" fill="#E3BE82"/><path d="M10 20.5v-3a2 2 0 0 1 4 0v3"/>'),
  share: svg('<path d="M12 15V4m0 0L8 8m4-4 4 4" stroke-width="2.4"/><path d="M7 11H5v9.5h14V11h-2"/>'),
  star: svg('<path d="m12 2.8 2.8 5.8 6.4.9-4.6 4.4 1.1 6.3-5.7-3-5.7 3 1.1-6.3L2.8 9.5l6.4-.9z" fill="#F6C044"/>'),
  trophy: svg('<path d="M7 4h10v5.5a5 5 0 0 1-10 0z" fill="#F6C044"/><path d="M7 5.5H3.5c0 3.5 1.3 5.2 3.9 5.4M17 5.5h3.5c0 3.5-1.3 5.2-3.9 5.4M12 14.5V18"/><path d="M8 20.5h8c0-1.7-1.3-2.5-4-2.5s-4 .8-4 2.5z" fill="#F6C044"/>'),
  up: svg('<path d="m12 4 7.5 8H15.5v8h-7v-8H4.5z" fill="#fff"/>'),
  meteor: svg('<path d="M21 3 11 7.5M21 3l-4.5 10M21 3l-7.5 7.5" /><circle cx="9" cy="15" r="6" fill="#E8604F"/><circle cx="7.5" cy="14" r="1.3" fill="#F6C044"/><circle cx="11" cy="17" r="1" fill="#F6C044"/>'),
  freeze: svg('<path d="M12 2.5v19M3.8 7.2l16.4 9.6M20.2 7.2 3.8 16.8M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5M4 10.7l3.3-1L6.4 6.4M20 13.3l-3.3 1 .9 3.3M20 10.7l-3.3-1 .9-3.3M4 13.3l3.3 1-.9 3.3"/>'),
  dash: svg('<path d="M12 5h5.5l3 5.5-3 8.5H12l3-8.5z" fill="#FFF8E7"/><path d="M9 7H3.5M10 11.5H2.5M9 16H3.5"/>'),
  slam: svg('<path d="M12 2.5v9m0 0-4-4m4 4 4-4" stroke-width="2.6"/><path d="M4 15.5h16M7 19.5h10" />'),
  nova: svg('<path d="m12 2.5 2.4 5.2 5.3-2.4-2.4 5.3L22.5 12l-5.2 1.4 2.4 5.3-5.3-2.4L12 21.5l-2.4-5.2-5.3 2.4 2.4-5.3L1.5 12l5.2-1.4-2.4-5.3 5.3 2.4z" fill="#F6C044"/>'),
  check: svg('<path d="m5 12.5 4.5 4.5L19 7.5" stroke-width="3.2"/>'),
} as const;
export type IconName = keyof typeof icon;
