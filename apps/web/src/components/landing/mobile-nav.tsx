'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';

/** Section links, sign-in and language below `xl`, where the inline nav is hidden. */
export function MobileNav({
  nav,
  navAria,
  open: openLabel,
  close: closeLabel,
  signIn,
  lang,
}: {
  nav: { href: string; label: string }[];
  navAria: string;
  open: string;
  close: string;
  signIn: string;
  lang: { href: string; label: string; code: string; aria: string };
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const item =
    'flex min-h-12 items-center rounded-lg px-3 text-lg font-medium text-l-ink transition-colors hover:bg-l-ocean';

  return (
    <div className="xl:hidden">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        aria-label={open ? closeLabel : openLabel}
        onClick={() => setOpen((o) => !o)}
        className="grid h-10 w-10 place-items-center rounded-lg text-l-ink transition-colors hover:bg-l-ocean"
      >
        <svg aria-hidden viewBox="0 0 24 24" width="22" height="22" fill="none">
          {open ? (
            <path
              d="m6 6 12 12M18 6 6 18"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          ) : (
            <path
              d="M4 7h16M4 12h16M4 17h16"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          )}
        </svg>
      </button>
      <nav
        id={id}
        aria-label={navAria}
        hidden={!open}
        className="absolute inset-x-0 top-[calc(100%+8px)] max-h-[calc(100svh-6rem)] overflow-y-auto rounded-2xl bg-l-midnight/95 px-2 pb-4 pt-2 shadow-2xl ring-1 ring-inset ring-white/10 backdrop-blur-md"
      >
        <ul>
          {nav.map((n) => (
            <li key={n.href}>
              <a href={n.href} onClick={() => setOpen(false)} className={item}>
                {n.label}
              </a>
            </li>
          ))}
          <li className="mt-2 border-t border-line pt-2">
            <Link href="/onboarding" className={item}>
              {signIn}
            </Link>
          </li>
          <li className="sm:hidden">
            <a href={lang.href} hrefLang={lang.code} lang={lang.code} className={item}>
              {lang.aria}
            </a>
          </li>
        </ul>
      </nav>
    </div>
  );
}
