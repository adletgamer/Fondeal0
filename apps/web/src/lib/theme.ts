export type Theme = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'fdo-theme';

/**
 * Runs in <head> before first paint: applies a saved theme so a Day user never
 * sees a Night flash. Night (the `data-theme` default on <html>) otherwise.
 */
export const THEME_INIT_SCRIPT = `try{var t=localStorage.getItem('${THEME_STORAGE_KEY}');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}`;

/**
 * CSP hash of THEME_INIT_SCRIPT. The root layout is prerendered for the public
 * pages, so the script cannot carry a per-request nonce; the signed-in routes
 * allow it by this hash instead. security-headers.test.ts fails if the two drift apart.
 */
export const THEME_INIT_SCRIPT_CSP_HASH = 'sha256-g7ZrU98NIxQnRr2bmqyImL0wdR3jt5/3XcHwFLebE40=';
