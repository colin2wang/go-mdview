/**
 * Central registry of inline UI icons (stroke style kept uniform).
 * Each export is a complete <svg> string, consumed via v-html in components.
 */

/** Chevron used by tree rows; `open` rotates 90° (see .chev.open in style.css). */
export const ICON_CHEV = (open: boolean): string =>
  `<svg class="chev${open ? ' open' : ''}" viewBox="0 0 16 16" width="12" height="12"><path d="M5.5 4 10 8l-4.5 4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`

/** Closed folder icon (tree rows). */
export const ICON_FOLDER =
  `<svg class="ficon" viewBox="0 0 16 16" width="14" height="14"><path d="M1.5 3.5h4l1.5 2h7.5v7a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-9Z" fill="currentColor" opacity=".8"/></svg>`

/** Document icon (tree rows). */
export const ICON_DOC =
  `<svg class="ficon" viewBox="0 0 16 16" width="14" height="14"><path d="M4 1.5h5L12.5 5v9.5h-8.5Z" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M9 1.5V5h3.5" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M5.5 8.5h5M5.5 11h3.5" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>`

/** Open-folder icon (files panel toolbar). */
export const ICON_FOLDER_OPEN =
  `<svg viewBox="0 0 16 16" width="14" height="14"><path d="M1.5 3.5h4l1.5 2h7.5v7a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-9Zm1 3v6h11v-5H6.4L4.9 5.5H2.5Z" fill="currentColor" opacity=".85"/></svg>`

/** Refresh icon (files panel toolbar). */
export const ICON_REFRESH =
  `<svg viewBox="0 0 16 16" width="14" height="14"><path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 1.5v3h-3" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>`

/** Collapse icon (files panel toolbar). */
export const ICON_COLLAPSE =
  `<svg viewBox="0 0 16 16" width="14" height="14"><path d="M4 6.5 8 10l4-3.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>`

/** Nav arrow left (title bar). */
export const ICON_NAV_BACK =
  `<svg viewBox="0 0 16 16" width="14" height="14"><path d="M10.5 3 5.5 8l5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`

/** Nav arrow right (title bar). */
export const ICON_NAV_FORWARD =
  `<svg viewBox="0 0 16 16" width="14" height="14"><path d="M5.5 3l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`

/** Settings gear (title bar). */
export const ICON_SETTINGS =
  `<svg viewBox="0 0 16 16" width="15" height="15"><path fill="currentColor" d="M8 4.75a3.25 3.25 0 1 0 0 6.5 3.25 3.25 0 0 0 0-6.5ZM6.25 8a1.75 1.75 0 1 1 3.5 0 1.75 1.75 0 0 1-3.5 0Z"/><path fill="currentColor" d="M7.94 1.5c-.4 0-.74.28-.82.66l-.24 1.1a5.6 5.6 0 0 0-1.3.75l-1.08-.34a.83.83 0 0 0-.97.38l-1.06 1.83c-.2.35-.12.8.19 1.05l.85.7a5.7 5.7 0 0 0 0 1.5l-.85.7c-.31.25-.4.7-.19 1.05l1.06 1.83c.2.35.62.5.97.38l1.08-.34c.4.3.84.56 1.3.75l.24 1.1c.08.38.43.66.82.66h2.12c.4 0 .74-.28.82-.66l.24-1.1a5.6 5.6 0 0 0 1.3-.75l1.08.34c.35.12.77-.03.97-.38l1.06-1.83c.2-.35.12-.8-.19-1.05l-.85-.7a5.7 5.7 0 0 0 0-1.5l.85-.7c.31-.25.4-.7.19-1.05l-1.06-1.83a.83.83 0 0 0-.97-.38l-1.08.34a5.6 5.6 0 0 0-1.3-.75l-.24-1.1a.83.83 0 0 0-.82-.66H7.94Zm.06 8.75A2.25 2.25 0 1 1 8 5.75a2.25 2.25 0 0 1 0 4.5Z"/></svg>`

/** Fullscreen toggle (title bar). */
export const ICON_FULLSCREEN =
  `<svg viewBox="0 0 16 16" width="15" height="15"><path fill="currentColor" d="M2 5.5V2.75C2 2.34 2.34 2 2.75 2H5.5a.5.5 0 0 1 0 1H3v2.5a.5.5 0 0 1-1 0Zm12 0V2.75c0-.41-.34-.75-.75-.75H10.5a.5.5 0 0 0 0 1H13v2.5a.5.5 0 0 0 1 0ZM2 10.5v2.75c0 .41.34.75.75.75H5.5a.5.5 0 0 0 0-1H3v-2.5a.5.5 0 0 0-1 0Zm12 0v2.75c0 .41-.34.75-.75.75H10.5a.5.5 0 0 1 0-1H13v-2.5a.5.5 0 0 1 1 0Z"/></svg>`

/** Always-on-top pin (title bar). */
export const ICON_PIN =
  `<svg viewBox="0 0 24 24" width="15" height="15"><path fill="currentColor" d="M16 9V4h1c.55 0 1-.45 1-1s-.45-1-1-1H7c-.55 0-1 .45-1 1s.45 1 1 1h1v5c0 1.66-1.34 3-3 3v2h5.97v7l1 1 1-1v-7H18v-2c-1.66 0-3-1.34-3-3z"/></svg>`

/** Window minimize (title bar). */
export const ICON_MINIMIZE =
  `<svg viewBox="0 0 12 12" width="12" height="12"><rect x="1.5" y="5.4" width="9" height="1.2" rx="0.6" fill="currentColor"/></svg>`

/** Window maximize toggle (title bar). */
export const ICON_MAXIMIZE =
  `<svg viewBox="0 0 12 12" width="12" height="12"><rect x="2" y="2" width="8" height="8" rx="1" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>`

/** Window close (title bar). */
export const ICON_CLOSE =
  `<svg viewBox="0 0 12 12" width="12" height="12"><path d="M2.3 2.3l7.4 7.4M9.7 2.3l-7.4 7.4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>`
