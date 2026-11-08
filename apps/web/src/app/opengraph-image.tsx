import { ImageResponse } from 'next/og';

export const alt = 'Fondealo — Business Passport';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

/** Social card in the landing palette (brand book: Midnight, Deep Ocean, Electric Teal). */
export default function OpengraphImage() {
  const midnight = 'rgb(5 22 26)';
  const ocean = 'rgb(7 46 51)';
  const electric = 'rgb(15 150 156)';
  const ink = 'rgb(232 241 243)';
  const mist = 'rgb(143 169 179)';
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: 72,
        backgroundColor: midnight,
        backgroundImage:
          'radial-gradient(circle at 85% 40%, rgba(15,150,156,0.30), rgba(5,22,26,0) 55%)',
        color: ink,
        fontFamily: 'sans-serif',
      }}
    >
      <div
        style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 36, fontWeight: 700 }}
      >
        <div
          style={{
            width: 44,
            height: 44,
            borderRadius: 12,
            background: ocean,
            border: `2px solid ${electric}`,
          }}
        />
        Fondealo
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div style={{ fontSize: 72, fontWeight: 700, lineHeight: 1.05, letterSpacing: -2 }}>
          Tu empresa tiene potencial.
        </div>
        <div style={{ fontSize: 72, fontWeight: 700, lineHeight: 1.05, letterSpacing: -2 }}>
          Hazlo visible.
        </div>
      </div>
      <div style={{ display: 'flex', fontSize: 30, color: mist }}>
        Business Passport · Acceso anticipado
      </div>
    </div>,
    size,
  );
}
