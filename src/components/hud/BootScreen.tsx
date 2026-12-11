import { useEffect, useState } from 'react';
import { retroAudio } from '../../utils/retroAudio';

const LINES = [
  'INICIALIZANDO MÓDULO DE TEIA v1.0...',
  'CARREGANDO MALHA DE RECIFE-PE...',
  'CALIBRANDO FREQUÊNCIA... REDE ONLINE',
];

/**
 * Tela de Boot de 1.5 s com botão "CONECTAR FREQUÊNCIA" ao final
 * para destravar a Web Audio API no toque em celulares Android/iOS.
 */
export function BootScreen({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(1);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const t1 = window.setTimeout(() => {
      setStep(2);
      retroAudio.bootTick();
    }, 500);
    const t2 = window.setTimeout(() => {
      setStep(3);
      retroAudio.bootTick();
    }, 1000);
    const t3 = window.setTimeout(() => {
      setReady(true);
    }, 1500);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, []);

  return (
    <div className="scanlines fixed inset-0 z-[9000] flex flex-col items-center justify-between bg-[#050b14] px-6 py-10 text-center">
      <div className="text-[10px] tracking-widest text-[#3ab8ff]">REDE DA TEIA // RECIFE</div>

      <div className="w-full max-w-sm space-y-5">
        {/* Ícone aranha pixel art */}
        <svg viewBox="0 0 16 16" className="mx-auto h-16 w-16" shapeRendering="crispEdges">
          <rect x="7" y="4" width="2" height="3" fill="#ff2e4d" />
          <rect x="6" y="7" width="4" height="5" fill="#ff2e4d" />
          <rect x="4" y="3" width="2" height="2" fill="#39ff14" />
          <rect x="10" y="3" width="2" height="2" fill="#39ff14" />
          <rect x="2" y="5" width="2" height="2" fill="#39ff14" />
          <rect x="12" y="5" width="2" height="2" fill="#39ff14" />
          <rect x="2" y="9" width="2" height="2" fill="#39ff14" />
          <rect x="12" y="9" width="2" height="2" fill="#39ff14" />
          <rect x="4" y="12" width="2" height="2" fill="#39ff14" />
          <rect x="10" y="12" width="2" height="2" fill="#39ff14" />
        </svg>

        <h1 className="font-pixel text-sm tracking-wider text-white" style={{ textShadow: '2px 2px 0 #ff2e4d' }}>
          SPIDEY TRACKER
        </h1>

        <div className="space-y-2 border border-[#1d6b42] bg-black/70 p-4 text-left font-mono-tech text-xs text-[#39ff14]">
          {LINES.slice(0, step).map((line, idx) => (
            <p key={line} className={idx === step - 1 ? 'text-glow-green' : 'opacity-80'}>
              &gt; {line}
              {idx === step - 1 && !ready && (
                <span className="animate-blink ml-1 inline-block h-3 w-1.5 bg-[#39ff14] align-middle" />
              )}
            </p>
          ))}
        </div>

        {ready && (
          <button
            type="button"
            onClick={() => {
              retroAudio.unlock();
              retroAudio.confirm();
              onDone();
            }}
            className="w-full animate-pulse border-2 border-[#39ff14] bg-[#39ff14] py-3.5 font-pixel text-[9px] text-[#050b14] shadow-[0_0_16px_rgba(57,255,20,0.45)] active:translate-y-0.5"
          >
            ▶ CONECTAR FREQUÊNCIA
          </button>
        )}
      </div>

      <p className="max-w-xs font-mono-tech text-[11px] leading-relaxed text-[#6b8cae]">
        Fan Project — Sem fins lucrativos ou vínculo oficial
      </p>
    </div>
  );
}
