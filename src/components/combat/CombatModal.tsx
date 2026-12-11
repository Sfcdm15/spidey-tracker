import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  CombatEngine,
  type ActionKey,
  type CombatResult,
  type HeldKey,
  type HudSnapshot,
} from '../../game/engine';
import { buildWavesForThreat, type EnemyKind, type ThreatLevel } from '../../game/entities';
import type { QuoteCategory } from '../../data/spideyQuotes';
import { SpideyComms } from '../hud/SpideyComms';
import { retroAudio } from '../../utils/retroAudio';

const KEY_HOLD: Record<string, HeldKey> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
};

const KEY_PRESS: Record<string, ActionKey> = {
  ArrowUp: 'jump',
  KeyW: 'jump',
  Space: 'jump',
  KeyJ: 'attack',
  KeyK: 'web',
  KeyL: 'dodge',
  ShiftLeft: 'dodge',
  ShiftRight: 'dodge',
  KeyU: 'zip',
  KeyI: 'focus',
  KeyO: 'bomb',
  KeyP: 'swing',
};

interface PadBtnProps {
  children: ReactNode;
  className?: string;
  onDown: () => void;
  onUp?: () => void;
  glow?: boolean;
  dim?: boolean;
}

function PadButton({ children, className = '', onDown, onUp, glow, dim }: PadBtnProps) {
  return (
    <button
      type="button"
      style={{ touchAction: 'none', userSelect: 'none' }}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        onDown();
      }}
      onPointerUp={() => onUp?.()}
      onPointerCancel={() => onUp?.()}
      onLostPointerCapture={() => onUp?.()}
      onContextMenu={(e) => e.preventDefault()}
      className={`pointer-events-auto flex select-none items-center justify-center border-2 font-pixel text-[7px] leading-tight transition-transform active:scale-95 ${
        glow
          ? 'animate-pulse border-[#ffe066] bg-[#ffe066]/35 text-[#ffe066]'
          : 'border-[#3ab8ff]/60 bg-[#050b14]/65 text-white'
      } ${dim ? 'opacity-45' : ''} ${className}`}
    >
      {children}
    </button>
  );
}

interface Props {
  title: string;
  threatLevel?: ThreatLevel;
  waves?: EnemyKind[][];
  onVictory: (result: CombatResult) => void;
  onRetreat: () => void;
}

const ROMAN: Record<ThreatLevel, string> = { 1: 'I', 2: 'II', 3: 'III' };

/**
 * Modal de combate 2D: monta o <canvas>, exibe o HUD leve
 * e envia comandos touch/teclado para o motor isolado.
 */
export function CombatModal({ title, threatLevel = 1, waves, onVictory, onRetreat }: Props) {
  const resolvedWaves = waves ?? buildWavesForThreat(threatLevel);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<CombatEngine | null>(null);
  const [runId, setRunId] = useState(0);
  const [hud, setHud] = useState<HudSnapshot>({
    hp: 100,
    maxHp: 100,
    webCharges: 4,
    maxWebCharges: 4,
    focus: 0,
    focusReady: false,
    zipReady: true,
    bombCooldown: 0,
    bombMaxCooldown: 8,
    combo: 0,
    wave: 1,
    totalWaves: resolvedWaves.length,
    senseActive: false,
    criticalDanger: false,
  });
  const dodgeHoldRef = useRef<number | null>(null);
  const swingFiredRef = useRef(false);
  const [result, setResult] = useState<CombatResult | null>(null);
  const [banter, setBanter] = useState<{ category: QuoteCategory; key: number } | null>(null);
  const prevWaveRef = useRef(1);
  const lowHpShownRef = useRef(false);
  const victoryShownRef = useRef(false);

  const triggerBanter = (category: QuoteCategory) => {
    setBanter((prev) => ({ category, key: (prev?.key ?? 0) + 1 }));
  };

  useEffect(() => {
    if (hud.wave > prevWaveRef.current) {
      prevWaveRef.current = hud.wave;
      triggerBanter('waveClear');
    }
  }, [hud.wave]);

  useEffect(() => {
    if (hud.criticalDanger && !lowHpShownRef.current) {
      lowHpShownRef.current = true;
      triggerBanter('lowHp');
    }
  }, [hud.criticalDanger]);

  useEffect(() => {
    if (result?.victory && !victoryShownRef.current) {
      victoryShownRef.current = true;
      triggerBanter('victory');
    }
  }, [result]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    retroAudio.unlock();
    const engine = new CombatEngine(canvas, {
      threatLevel,
      waves: resolvedWaves,
      onHud: setHud,
      onEnd: setResult,
      onSfx: (name) => retroAudio.sfx(name),
    });
    engineRef.current = engine;
    engine.start();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const hold = KEY_HOLD[e.code];
      const press = KEY_PRESS[e.code];
      if (hold) engine.setHeld(hold, true);
      if (press) engine.press(press);
      if (hold || press) e.preventDefault();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const hold = KEY_HOLD[e.code];
      if (hold) engine.setHeld(hold, false);
    };

    const onVisibility = () => {
      if (document.hidden) engine.stop();
      else engine.start();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      engine.stop();
      engineRef.current = null;
      retroAudio.stopSpideyVoice();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [threatLevel, waves, runId]);

  const retry = () => {
    retroAudio.click();
    prevWaveRef.current = 1;
    lowHpShownRef.current = false;
    victoryShownRef.current = false;
    setBanter(null);
    setResult(null);
    setRunId((n) => n + 1);
  };

  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));

  return (
    <div className="fixed inset-0 z-[5000] flex flex-col bg-[#050b14]">
      {/* Cabeçalho + HUD leve */}
      <header className="shrink-0 border-b-2 border-[#1e4b85] bg-[#0a1e38] px-3 py-2 pt-[max(8px,env(safe-area-inset-top))]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 bg-[#ff2e4d] px-1.5 py-0.5 font-pixel text-[6px] text-white">
              NÍVEL {ROMAN[threatLevel]}
            </span>
            <span className="truncate font-pixel text-[8px] text-[#ff2e4d]">⚔ {title}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              retroAudio.click();
              onRetreat();
            }}
            className="shrink-0 border border-[#ff2e4d] bg-[#050b14] px-2 py-1 font-pixel text-[7px] text-[#ff2e4d]"
          >
            RECUAR
          </button>
        </div>

        {/* Barra de vida, cargas de teia, foco e onda */}
        <div className="mt-2 grid grid-cols-12 items-center gap-2 font-mono-tech text-[10px]">
          {/* Vida */}
          <div className="col-span-4">
            <div className="mb-0.5 flex justify-between text-[#d8f3ff]">
              <span>HP</span>
              <span>{hud.hp}</span>
            </div>
            <div className="h-2.5 border border-[#1e4b85] bg-[#050b14]">
              <div
                className="h-full transition-all duration-100"
                style={{
                  width: `${hpPct}%`,
                  background: hpPct > 30 ? '#39ff14' : '#ff2e4d',
                }}
              />
            </div>
          </div>

          {/* Cargas de teia (4) */}
          <div className="col-span-3">
            <div className="mb-0.5 text-[#eaf6ff]">TEIA {hud.webCharges}/{hud.maxWebCharges}</div>
            <div className="grid grid-cols-4 gap-0.5">
              {Array.from({ length: hud.maxWebCharges }).map((_, i) => (
                <div
                  key={i}
                  className={`h-2.5 border border-[#1e4b85] ${
                    i < hud.webCharges ? 'bg-[#eaf6ff]' : 'bg-[#050b14]'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Foco */}
          <div className="col-span-3">
            <div className="mb-0.5 flex justify-between text-[#3ab8ff]">
              <span>FOCO</span>
              <span>{hud.focus}%</span>
            </div>
            <div className="h-2.5 border border-[#1e4b85] bg-[#050b14]">
              <div
                className="h-full transition-all duration-100"
                style={{
                  width: `${hud.focus}%`,
                  background: hud.focusReady ? '#ffe066' : '#3ab8ff',
                }}
              />
            </div>
          </div>

          {/* Onda */}
          <div className="col-span-2 text-right font-pixel text-[7px] text-[#39ff14] sm:text-[8px]">
            ONDA {hud.wave}/{hud.totalWaves}
          </div>
        </div>
      </header>

      {/* Arena Canvas + Controles Multi-Touch */}
      <div className="relative min-h-0 flex-1 bg-[#040914]">
        <canvas
          ref={canvasRef}
          className="h-full w-full object-contain"
          style={{ imageRendering: 'pixelated' }}
        />

        {banter && (
          <SpideyComms
            mode="banter"
            category={banter.category}
            triggerKey={banter.key}
            onDone={() => setBanter(null)}
          />
        )}

        {/* Dica discreta de atalhos no desktop */}
        <div className="pointer-events-none absolute bottom-1 left-1/2 hidden -translate-x-1/2 whitespace-nowrap bg-[#050b14]/80 px-2 py-0.5 font-mono-tech text-[10px] text-[#7ea8d6] md:block">
          A/D: Mover · W/Espaço: Pular · J: Combo/Aéreo · K: Teia · L: Esquiva · U: Zip · I: Foco · O: Bomba · P: Swing
        </div>

        {/* Controles Mobile Multi-Touch */}
        {!result && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between p-2 pb-[max(10px,env(safe-area-inset-bottom))]">
            {/* Esquerda: Mover + Pular */}
            <div className="flex items-end gap-1.5">
              <PadButton
                className="h-13 w-13 text-xs"
                onDown={() => engineRef.current?.setHeld('left', true)}
                onUp={() => engineRef.current?.setHeld('left', false)}
              >
                ◀
              </PadButton>
              <div className="flex flex-col gap-1.5">
                <PadButton
                  className="h-11 w-13 text-xs"
                  onDown={() => engineRef.current?.press('jump')}
                >
                  ▲
                </PadButton>
                <PadButton
                  className="h-13 w-13 text-xs"
                  onDown={() => engineRef.current?.setHeld('right', true)}
                  onUp={() => engineRef.current?.setHeld('right', false)}
                >
                  ▶
                </PadButton>
              </div>
            </div>

            {/* Direita: Ações ergonômicas + Bomba de Teia com cooldown circular */}
            <div className="grid grid-cols-3 gap-1.5">
              <PadButton
                className="relative h-11 w-13"
                dim={hud.bombCooldown > 0}
                onDown={() => engineRef.current?.press('bomb')}
              >
                {(() => {
                  const pct = hud.bombCooldown / hud.bombMaxCooldown;
                  const r = 14;
                  const c = 2 * Math.PI * r;
                  return (
                    <div className="relative flex h-full w-full items-center justify-center">
                      {hud.bombCooldown > 0 && (
                        <svg viewBox="0 0 36 36" className="absolute inset-0 m-auto h-9 w-9 -rotate-90">
                          <circle cx="18" cy="18" r={r} fill="none" stroke="#1e4b85" strokeWidth="2.5" />
                          <circle
                            cx="18"
                            cy="18"
                            r={r}
                            fill="none"
                            stroke="#39ff14"
                            strokeWidth="2.5"
                            strokeDasharray={c}
                            strokeDashoffset={c * pct}
                          />
                        </svg>
                      )}
                      <span>{hud.bombCooldown > 0 ? `${Math.ceil(hud.bombCooldown)}s` : 'BOMBA'}</span>
                    </div>
                  );
                })()}
              </PadButton>
              <PadButton
                className="h-11 w-13"
                dim={!hud.zipReady}
                onDown={() => engineRef.current?.press('zip')}
              >
                ZIP
              </PadButton>
              <PadButton
                className="h-11 w-13"
                glow={hud.focusReady}
                dim={!hud.focusReady}
                onDown={() => engineRef.current?.press('focus')}
              >
                FOCO
              </PadButton>

              <PadButton
                className="h-12 w-13"
                dim={hud.webCharges <= 0}
                onDown={() => engineRef.current?.press('web')}
              >
                TEIA ({hud.webCharges})
              </PadButton>
              <PadButton
                className="h-12 w-13"
                glow={hud.senseActive}
                onDown={() => {
                  swingFiredRef.current = false;
                  if (dodgeHoldRef.current) clearTimeout(dodgeHoldRef.current);
                  dodgeHoldRef.current = window.setTimeout(() => {
                    swingFiredRef.current = true;
                    engineRef.current?.press('swing');
                  }, 250);
                }}
                onUp={() => {
                  if (dodgeHoldRef.current) {
                    clearTimeout(dodgeHoldRef.current);
                    dodgeHoldRef.current = null;
                  }
                  if (!swingFiredRef.current) engineRef.current?.press('dodge');
                }}
              >
                ESQUIVA
              </PadButton>
              <PadButton
                className="h-12 w-13 !border-[#ff2e4d] !bg-[#ff2e4d]/55"
                onDown={() => engineRef.current?.press('attack')}
              >
                BATER
              </PadButton>
            </div>
          </div>
        )}

        {/* Tela de Vitória / Derrota */}
        {result && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/80 p-4">
            <div
              className="pixel-box w-full max-w-xs space-y-4 bg-[#081529] p-5 text-center"
              style={{ ['--frame' as string]: result.victory ? '#39ff14' : '#ff2e4d' }}
            >
              <p className={`font-pixel text-xs ${result.victory ? 'text-[#39ff14]' : 'text-[#ff2e4d]'}`}>
                {result.victory ? '✔ OCORRÊNCIA NEUTRALIZADA' : '✖ VOCÊ FOI DERROTADO'}
              </p>

              <dl className="grid grid-cols-2 gap-y-2 border border-[#1e4b85] bg-[#050b14] p-3 text-left font-mono-tech text-xs">
                <dt className="text-[#7ea8d6]">TEMPO</dt>
                <dd className="text-right text-white">{result.time}s</dd>
                <dt className="text-[#7ea8d6]">ESQ. PERFEITAS</dt>
                <dd className="text-right text-[#ffe066]">{result.perfectDodges}</dd>
                <dt className="text-[#7ea8d6]">MAIOR COMBO</dt>
                <dd className="text-right text-white">{result.bestCombo}x</dd>
                <dt className="text-[#7ea8d6]">XP GANHO</dt>
                <dd className="text-right font-bold text-[#39ff14]">+{result.xpEarned} XP</dd>
              </dl>

              {result.victory ? (
                <button
                  type="button"
                  onClick={() => {
                    retroAudio.confirm();
                    onVictory(result);
                  }}
                  className="w-full border border-[#39ff14] bg-[#39ff14] py-3 font-pixel text-[8px] text-[#050b14]"
                >
                  CONCLUIR (+{result.xpEarned} XP)
                </button>
              ) : (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={retry}
                    className="flex-1 border border-[#39ff14] bg-[#39ff14] py-2.5 font-pixel text-[7px] text-[#050b14]"
                  >
                    TENTAR NOVAMENTE
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      retroAudio.click();
                      onRetreat();
                    }}
                    className="flex-1 border border-[#ff2e4d] bg-[#050b14] py-2.5 font-pixel text-[7px] text-[#ff2e4d]"
                  >
                    RECUAR PARA O MAPA
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
