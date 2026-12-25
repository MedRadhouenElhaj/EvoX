const s = (body: string, vb = '0 0 24 24') => `<svg viewBox="${vb}" aria-hidden="true">${body}</svg>`
const f = 'fill="currentColor"', l = 'fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"'
export const ICONS = {
  bite: s(`<path ${f} d="M3 9c0-4 4-6 9-6s9 2 9 6l-2.6 5-2.7-4-2.4 4L12 9.500l-1.300 4.500-2.400-4-2.700 4z"/><path ${f} d="M5 17l2.500-2 2.500 3 2-3 2 3 2.500-3 2.500 2c-1 3-3.500 4-7 4s-6-1-7-4z"/>`),
  charge: s(`<path ${f} d="M21 12l-8-8v5H9v6h4v5z"/><path ${l} d="M5.500 9.500v5M2 10.500v3"/>`),
  leap: s(`<path ${l} d="M3 19C5 8 13 5 19 13"/><path ${f} d="M21.500 17.500l-6.800-2.200 5-4.600z"/><path ${l} d="M15 21h7"/>`),
  venom: s(`<path ${f} d="M12 2c4 5.500 6.500 8.700 6.500 12.300A6.500 6.500 0 0 1 12 21a6.500 6.500 0 0 1-6.500-6.700C5.500 10.700 8 7.500 12 2z"/><circle cx="9.800" cy="13.500" r="1.500" fill="#fff"/><circle cx="14.200" cy="13.500" r="1.500" fill="#fff"/><path d="M10 17.300h4" stroke="#fff" stroke-width="1.600" stroke-linecap="round"/>`),
  beetle: s(`<path ${l} stroke-width="1.800" d="M6 10L2.500 8M6 14H2.500M7 18l-3 2.500M18 10l3.500-2M18 14h3.500M17 18l3 2.500M12 6V2.500"/><path ${f} d="M8 7a4 3 0 0 1 8 0z"/><path ${f} d="M11.300 8.200v13.300C7.500 21 5.800 17.800 5.800 14c0-2.500.8-4.600 2.200-5.800zM12.700 8.200v13.300c3.800-.5 5.500-3.700 5.500-7.500 0-2.500-.8-4.600-2.200-5.800z"/>`),
  frog: s(`<circle ${f} cx="7" cy="7" r="3.300"/><circle ${f} cx="17" cy="7" r="3.300"/><path ${f} d="M12 7c6 0 9.500 3 9.500 6.500S18 20 12 20s-9.500-3-9.500-6.500S6 7 12 7z"/><path d="M6 13.500c3 3 9 3 12 0" fill="none" stroke="#fff" stroke-width="1.600" stroke-linecap="round"/>`),
  spider: s(`<circle ${f} cx="12" cy="14.500" r="4.800"/><circle ${f} cx="12" cy="7.500" r="2.900"/><path ${l} stroke-width="1.700" d="M8 11L4 9 3 4.500M7.500 14H3l-1.500 3M8.500 17.500L5 19.500V22M16 11l4-2 1-4.500M16.500 14H21l1.500 3M15.500 17.500l3.500 2V22"/>`),
  flame: s(`<path ${f} d="M13 1.500c1 4.500 6.500 6.500 6.500 13A7.500 7.500 0 0 1 12 22a7.500 7.500 0 0 1-7.500-7.500c0-3.500 2-5.500 3.300-7.500.6 1.700 1.500 2.500 2.500 2.800C10 7 10.500 4 13 1.500z"/><path d="M12 20a3.400 3.400 0 0 1-3.400-3.500c0-2 1.700-3 2.700-4.700 1.700 1.500 4.100 2.700 4.100 5A3.400 3.400 0 0 1 12 20z" fill="#fff" opacity=".85"/>`),
  gust: s(`<path ${l} d="M3 4.500h18M5 9h14M7.500 13.500h9.500M10 18h5M12 21.700h1.500"/>`),
  salamander: s(`<ellipse ${f} cx="8" cy="9.500" rx="5" ry="4"/><path ${l} stroke-width="3" d="M11 11c5 0 5 7 10 5"/><path ${l} stroke-width="1.800" d="M5 13l-1.500 4M10 13l.5 4.500M15 16l-1 4"/><circle cx="6" cy="8.500" r="1.200" fill="#fff"/><path ${f} d="M20 16.500c-1.500-2 .5-3.500.3-6 2.500 2 3 5 .9 6.500z"/>`),
  moth: s(`<path ${f} d="M11 9C8 4 3 3.500 1.500 5c-.5 4 2 8 6 8.500C4.500 15 5 19.500 7.500 20c2 .2 3.200-2.500 3.500-5zM13 9c3-5 8-5.500 9.500-4 .5 4-2 8-6 8.500 3 1.500 2.500 6 0 6.500-2 .2-3.200-2.500-3.500-5z"/><path ${l} stroke-width="1.900" d="M12 8.500v10M12 8.500L9.500 3.500M12 8.500l2.500-5"/>`),
  biomass: s(`<path ${f} d="M12 2.500c3 3.700 7.500 6.500 7.500 11.500a7.500 7.500 0 0 1-15 0C4.500 9 9 6.200 12 2.500z"/><path d="M8 14.500a4 4 0 0 0 3.500 3.800" fill="none" stroke="#fff" stroke-width="1.900" stroke-linecap="round"/>`),
  heart: s(`<path ${f} d="M12 21C5 15.500 2.500 12 2.500 8.300 2.500 5.300 4.800 3.200 7.400 3.200c1.900 0 3.600 1 4.600 2.800 1-1.800 2.700-2.800 4.600-2.800 2.600 0 4.900 2.100 4.900 5.100C21.500 12 19 15.500 12 21z"/>`),
  inhale: s(`<path ${l} d="M21 5c-6 0-7 4-12 4M21 12H7M21 19c-6 0-7-4-12-4"/><circle ${f} cx="4.500" cy="12" r="2.800"/>`),
  point: s(`<path ${f} d="M12 2l8.500 18.500L12 16l-8.500 4.500z"/>`),
  pause: s(`<rect ${f} x="5.500" y="4" width="4.500" height="16" rx="1.500"/><rect ${f} x="14" y="4" width="4.500" height="16" rx="1.500"/>`),
  lock: s(`<rect ${f} x="5" y="10.500" width="14" height="10.500" rx="2.500"/><path ${l} d="M8 10V7.500a4 4 0 0 1 8 0V10"/>`),
  check: s(`<path ${l} stroke-width="3.400" d="M5 12.500l4.700 4.700L19.500 7"/>`),
  boar: s(`<path ${f} d="M4 4l4 3c2.500-1 5.500-1 8 0l4-3-.8 6c.8 5-2 10.500-7.200 10.500S4 15 4.800 10z"/><circle cx="9" cy="11" r="1.300" fill="#fff"/><circle cx="15" cy="11" r="1.300" fill="#fff"/><path d="M8 19.500l-1.800-3.300M16 19.500l1.800-3.300" stroke="#fff" stroke-width="1.800" stroke-linecap="round"/>`),
  slime: s(`<path ${f} d="M2.500 20C2.500 10 6.500 4 12 4s9.500 6 9.500 16z"/><ellipse cx="9" cy="13" rx="1.500" ry="2.200" fill="#fff"/><ellipse cx="15" cy="13" rx="1.500" ry="2.200" fill="#fff"/>`),
  warn: s(`<path ${f} d="M12 2.500L23 21H1z"/><path d="M12 9v5.500M12 17.600v.1" stroke="#fff" stroke-width="2.200" stroke-linecap="round"/>`),
}
export type IconId = keyof typeof ICONS
