'use client';

import { useEffect, useRef, type ReactNode } from 'react';

/**
 * Header that sits flat over the hero and, once the page scrolls, gathers into
 * a floating pill (styles in globals.css, `.l-nav`). Without JavaScript it
 * simply stays in its flat state.
 */
export function NavShell({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => el.toggleAttribute('data-scrolled', window.scrollY > 24);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  return (
    <header ref={ref} className="l-nav sticky top-0 z-40">
      <div className="l-nav-bar relative mx-auto flex items-center justify-between gap-3">
        {children}
      </div>
    </header>
  );
}
