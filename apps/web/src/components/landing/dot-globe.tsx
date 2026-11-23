'use client';

import { cn } from '@fondealo/ui';
import { useEffect, useRef } from 'react';
import { GLOBE_ROWS } from './globe-data';

/** Dot classes: ocean, land, Latin America, Peru. */
type Kind = 0 | 1 | 2 | 3;

interface Dot {
  sinLat: number;
  cosLat: number;
  lon: number;
  kind: Kind;
}

const RAD = Math.PI / 180;
/** Resting view: South America in the middle, tilted so the south reads well. */
const HOME_LON = -68;
const HOME_TILT = -12;
const LIMA = { lat: -12.05, lon: -77.04 };

function bits(hex: string) {
  let out = '';
  for (const ch of hex) out += parseInt(ch, 16).toString(2).padStart(4, '0');
  return out;
}

function decode(): Dot[] {
  const dots: Dot[] = [];
  for (const [lat, n, land, latam, peru] of GLOBE_ROWS) {
    const a = bits(land);
    const b = bits(latam);
    const c = bits(peru);
    for (let i = 0; i < n; i++) {
      const lon = -180 + ((i + 0.5) * 360) / n;
      const kind: Kind = c[i] === '1' ? 3 : b[i] === '1' ? 2 : a[i] === '1' ? 1 : 0;
      dots.push({ sinLat: Math.sin(lat * RAD), cosLat: Math.cos(lat * RAD), lon, kind });
    }
  }
  return dots;
}

/**
 * Dot-matrix globe with Latin America highlighted and Peru marked at Lima. Drag to
 * turn it; it drifts gently around the region otherwise. Pauses off-screen and
 * holds still for reduced motion. Decorative: the label sits on the wrapper.
 */
export function DotGlobe({
  label,
  marker,
  className,
}: {
  label: string;
  marker: string;
  className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const dots = decode();
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

    let size = 0;
    let dpr = 1;
    let lon0 = HOME_LON;
    let tilt = HOME_TILT;
    let dragLon = 0;
    let dragTilt = 0;
    let dragging = false;
    let last = { x: 0, y: 0 };
    let raf = 0;
    let visible = true;
    const start = performance.now();

    const resize = () => {
      const rect = el.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      size = rect.width;
      el.width = Math.round(rect.width * dpr);
      el.height = Math.round(rect.width * dpr);
    };

    const draw = (now: number) => {
      const t = reduce.matches ? 0 : (now - start) / 1000;
      // Gentle sway around the region, plus whatever the visitor dragged.
      lon0 = HOME_LON + Math.sin(t * 0.18) * 22 + dragLon;
      tilt = HOME_TILT + dragTilt;
      if (!dragging) {
        dragLon *= 0.985;
        dragTilt *= 0.95;
      }

      const w = el.width;
      const R = (w / 2) * 0.94;
      const cx = w / 2;
      const cy = w / 2;
      const sT = Math.sin(tilt * RAD);
      const cT = Math.cos(tilt * RAD);
      const base = Math.max(1, (w / 520) * 1.55);

      ctx.clearRect(0, 0, w, w);

      // Soft limb so the sphere reads as a body, not a flat disc.
      const limb = ctx.createRadialGradient(cx, cy, R * 0.6, cx, cy, R * 1.04);
      limb.addColorStop(0, 'rgba(15,150,156,0)');
      limb.addColorStop(1, 'rgba(15,150,156,0.10)');
      ctx.fillStyle = limb;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.02, 0, Math.PI * 2);
      ctx.fill();

      // Bucket by class and depth, so each bucket is one fill call.
      const buckets: Path2D[][] = [0, 1, 2, 3].map(() => [
        new Path2D(),
        new Path2D(),
        new Path2D(),
      ]);
      for (const d of dots) {
        const dl = (d.lon - lon0) * RAD;
        const cosDl = Math.cos(dl);
        const z = sT * d.sinLat + cT * d.cosLat * cosDl;
        if (z <= 0.02) continue;
        const x = cx + R * d.cosLat * Math.sin(dl);
        const y = cy - R * (cT * d.sinLat - sT * d.cosLat * cosDl);
        const depth = z > 0.66 ? 2 : z > 0.33 ? 1 : 0;
        const r = base * (d.kind === 0 ? 0.7 : d.kind === 1 ? 1.1 : 1.25) * (0.55 + 0.45 * z);
        const p = buckets[d.kind]![depth]!;
        p.moveTo(x + r, y);
        p.arc(x, y, r, 0, Math.PI * 2);
      }
      const colours: string[][] = [
        ['rgba(109,165,192,0.10)', 'rgba(109,165,192,0.17)', 'rgba(109,165,192,0.24)'],
        ['rgba(120,170,196,0.42)', 'rgba(130,180,205,0.7)', 'rgba(165,205,222,0.92)'],
        ['rgba(60,192,198,0.45)', 'rgba(60,192,198,0.8)', 'rgba(95,212,217,1)'],
        ['rgba(232,241,243,0.6)', 'rgba(232,241,243,0.85)', 'rgba(255,255,255,1)'],
      ];
      for (let k = 0; k < 4; k++) {
        for (let d = 0; d < 3; d++) {
          ctx.fillStyle = colours[k]![d]!;
          ctx.fill(buckets[k]![d]!);
        }
      }

      // Lima: a node with a slow pulse.
      const dl = (LIMA.lon - lon0) * RAD;
      const sl = Math.sin(LIMA.lat * RAD);
      const cl = Math.cos(LIMA.lat * RAD);
      const z = sT * sl + cT * cl * Math.cos(dl);
      if (z > 0.1) {
        const x = cx + R * cl * Math.sin(dl);
        const y = cy - R * (cT * sl - sT * cl * Math.cos(dl));
        const phase = reduce.matches ? 0.35 : (t * 0.45) % 1;
        ctx.strokeStyle = `rgba(95,212,217,${0.7 * (1 - phase)})`;
        ctx.lineWidth = 1.5 * dpr;
        ctx.beginPath();
        ctx.arc(x, y, base * (3 + phase * 9), 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,1)';
        ctx.beginPath();
        ctx.arc(x, y, base * 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = `600 ${Math.round(13 * dpr)}px Sora, system-ui, sans-serif`;
        ctx.lineJoin = 'round';
        ctx.lineWidth = 4 * dpr;
        ctx.strokeStyle = 'rgba(5,22,26,0.85)';
        ctx.textAlign = 'right';
        ctx.strokeText(marker, x - base * 5, y + 4 * dpr);
        ctx.fillStyle = 'rgba(255,255,255,1)';
        ctx.fillText(marker, x - base * 5, y + 4 * dpr);
      }
    };

    const loop = (now: number) => {
      draw(now);
      raf = visible && !reduce.matches ? requestAnimationFrame(loop) : 0;
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(loop);
    };

    const onDown = (e: PointerEvent) => {
      dragging = true;
      last = { x: e.clientX, y: e.clientY };
      el.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const k = 180 / Math.max(size, 1);
      dragLon -= (e.clientX - last.x) * k;
      dragTilt = Math.max(-40, Math.min(40, dragTilt + (e.clientY - last.y) * k));
      last = { x: e.clientX, y: e.clientY };
      if (reduce.matches) draw(performance.now());
    };
    const onUp = () => {
      dragging = false;
    };

    resize();
    draw(performance.now());
    const ro = new ResizeObserver(() => {
      resize();
      draw(performance.now());
    });
    ro.observe(el);
    const io = new IntersectionObserver(([entry]) => {
      visible = !!entry?.isIntersecting;
      if (visible) kick();
    });
    io.observe(el);
    const onMotion = () => (reduce.matches ? draw(0) : kick());
    reduce.addEventListener('change', onMotion);
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    kick();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      reduce.removeEventListener('change', onMotion);
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
    };
  }, [marker]);

  return (
    <div role="img" aria-label={label} className={cn('relative aspect-square', className)}>
      <canvas
        ref={canvas}
        className="h-full w-full cursor-grab touch-pan-y active:cursor-grabbing"
      />
    </div>
  );
}
