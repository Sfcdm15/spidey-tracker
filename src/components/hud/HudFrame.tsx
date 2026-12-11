import type { ReactNode } from 'react';

const LAT_TICKS = ['08°01S', '08°03S', '08°05S', '08°07S', '08°09S', '08°11S'];
const LNG_TICKS = ['34°51W', '34°52W', '34°53W', '34°54W', '34°55W', '34°56W'];

/**
 * Moldura tática azul escura (#0a1e38) em tela cheia (100dvh),
 * com cantos pixelados e réguas de coordenadas nas laterais.
 */
export function HudFrame({ children }: { children: ReactNode }) {
  return (
    <div
      className="scanlines relative flex h-[100dvh] w-full flex-col overflow-hidden bg-[#0a1e38]"
      style={{
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)',
      }}
    >
      {/* Cantoneiras pixel art */}
      <Corner className="left-1 top-1" />
      <Corner className="right-1 top-1 -scale-x-100" />
      <Corner className="bottom-1 left-1 -scale-y-100" />
      <Corner className="bottom-1 right-1 -scale-100" />

      <div className="relative m-1.5 flex min-h-0 flex-1 flex-col border-2 border-[#1e4b85] bg-[#050b14]">
        {/* Régua lateral esquerda (latitude) */}
        <aside
          aria-hidden
          className="pointer-events-none absolute inset-y-12 left-0 z-[1050] hidden w-4 flex-col justify-between border-r border-[#1e4b85]/50 bg-[#0a1e38]/70 py-3 sm:flex"
        >
          {LAT_TICKS.map((t) => (
            <span key={t} className="origin-center -rotate-90 whitespace-nowrap font-mono-tech text-[8px] text-[#4c82b8]">
              {t}
            </span>
          ))}
        </aside>

        {/* Régua lateral direita (longitude) */}
        <aside
          aria-hidden
          className="pointer-events-none absolute inset-y-12 right-0 z-[1050] hidden w-4 flex-col justify-between border-l border-[#1e4b85]/50 bg-[#0a1e38]/70 py-3 sm:flex"
        >
          {LNG_TICKS.map((t) => (
            <span key={t} className="origin-center rotate-90 whitespace-nowrap font-mono-tech text-[8px] text-[#4c82b8]">
              {t}
            </span>
          ))}
        </aside>

        {children}
      </div>
    </div>
  );
}

function Corner({ className }: { className: string }) {
  return (
    <svg
      viewBox="0 0 10 10"
      shapeRendering="crispEdges"
      className={`pointer-events-none absolute z-[2500] h-4 w-4 ${className}`}
    >
      <rect x="0" y="0" width="10" height="2" fill="#3ab8ff" />
      <rect x="0" y="0" width="2" height="10" fill="#3ab8ff" />
      <rect x="4" y="4" width="2" height="2" fill="#39ff14" />
    </svg>
  );
}
