import localFont from 'next/font/local';

/**
 * Display face for the public landing only; the app keeps Onest. Self-hosted
 * like the rest (see lib/fonts.ts); `.landing` in globals.css joins the pair
 * into `--font-sora`. The range stays 500-700, as the Google build declared.
 */
export const sora = localFont({
  src: '../../../../../packages/ui/fonts/sora-latin-wght-normal.woff2',
  weight: '500 700',
  style: 'normal',
  variable: '--font-sora-latin',
  display: 'swap',
  adjustFontFallback: false,
});

export const soraExt = localFont({
  src: '../../../../../packages/ui/fonts/sora-latin-ext-wght-normal.woff2',
  weight: '500 700',
  style: 'normal',
  variable: '--font-sora-ext',
  display: 'swap',
  preload: false,
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF',
    },
  ],
});
