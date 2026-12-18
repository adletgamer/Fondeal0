import localFont from 'next/font/local';

/**
 * Self-hosted type (files and OFL-1.1 licences in packages/ui/fonts), so the
 * build never calls Google Fonts. Same split as the public app: a preloaded
 * Latin file, plus a Latin Extended file fetched only when needed;
 * globals.css joins each pair into `--font-sans` and `--font-brand`.
 * next/font needs literal arguments, so the range is repeated per call.
 */
export const onest = localFont({
  src: '../../../../packages/ui/fonts/onest-latin-wght-normal.woff2',
  weight: '100 900',
  style: 'normal',
  variable: '--font-sans-latin',
  display: 'swap',
  adjustFontFallback: false,
});

export const onestExt = localFont({
  src: '../../../../packages/ui/fonts/onest-latin-ext-wght-normal.woff2',
  weight: '100 900',
  style: 'normal',
  variable: '--font-sans-ext',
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

export const unbounded = localFont({
  src: '../../../../packages/ui/fonts/unbounded-latin-wght-normal.woff2',
  weight: '600',
  style: 'normal',
  variable: '--font-brand-latin',
  display: 'swap',
  adjustFontFallback: false,
});

export const unboundedExt = localFont({
  src: '../../../../packages/ui/fonts/unbounded-latin-ext-wght-normal.woff2',
  weight: '600',
  style: 'normal',
  variable: '--font-brand-ext',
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
