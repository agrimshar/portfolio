// The whole system in three marks. Scout is a point, Mesh is a line, Vision is a field.
const dots = [[4, 6], [10, 6], [16, 6], [22, 6], [4, 13], [10, 13], [16, 13], [22, 13], [4, 20], [10, 20], [16, 20], [22, 20]], R = [1.2, 1.7, 2.2, 1.7, 1.7, 2.4, 2.7, 2.2, 1.2, 1.7, 2.2, 1.7];
export const GLYPH = {
  scout: '<svg viewBox="0 0 26 26" aria-hidden="true"><circle cx="19" cy="8" r="4.6"/><circle cx="12.4" cy="13.2" r="1.7"/><circle cx="7.8" cy="17.2" r="1.4"/><circle cx="4" cy="21" r="1.1"/></svg>',
  mesh: '<svg viewBox="0 0 26 26" aria-hidden="true"><path d="M5 19 13 6l8 11M5 19l16-2" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="5" cy="19" r="3"/><circle cx="13" cy="6" r="3"/><circle cx="21" cy="17" r="3"/></svg>',
  vision: '<svg viewBox="0 0 26 26" aria-hidden="true">' + dots.map((d, i) => `<circle cx="${d[0]}" cy="${d[1]}" r="${R[i]}"/>`).join('') + '</svg>',
  all: '<svg viewBox="0 0 26 26" aria-hidden="true"><path d="M4 20h5.5M12.5 20H18" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="4" cy="20" r="2.2"/><circle cx="11" cy="20" r="2.2"/><circle cx="20" cy="20" r="2.2"/><circle cx="20" cy="7" r="4"/><circle cx="14" cy="11" r="1.4"/><circle cx="20" cy="14" r="1.1"/></svg>',
  sound: '<svg viewBox="0 0 26 26" aria-hidden="true"><path d="M5 10.5v5h3.5L13 20V6l-4.500 4.500z"/><path class="w" d="M16.500 9.500a5 5 0 0 1 0 7M19 7a8.500 8.500 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/><path class="x" d="m17 10 5 6m0-6-5 6" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/></svg>',
  close: '<svg viewBox="0 0 26 26" aria-hidden="true"><path d="m7.500 7.500 11 11m0-11-11 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
};
