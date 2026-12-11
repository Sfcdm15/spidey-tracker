import { useEffect, useRef, useState } from 'react';
import { CombatEngine, type ActionKey, type CombatResult, type HeldKey, type HudSnapshot } from '../../game/engine';
import type { Incident } from '../../data/mockData';
import { retroAudio } from '../../utils/retroAudio';
import { TouchControls } from './TouchControls';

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
  KeyK: 'dodge',
  KeyL: 'web',
  KeyF: 'focus',
  Semicolon: 'focus',
};

interface Props {
  incident: Incident;
  onClose: (result: CombatResult | null) => void;
}

export function CombatModal({ incident, onClose }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<CombatEngine | null>(null);
  const [run, setRun] = useState(0);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [result, setResult] = useState<CombatResult | null>(null);
  const [showHelp, setShowHelp] = useState(true);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || showHelp) return;
    const engine = new CombatEngine(canvas, {
      waves: incident.waves,
      onHud: setHud,
      onEnd: setResult,
      onSfx: (name) => retroAudio.sfx(name),
    });
    engineRef.current = engine;
    engine.start();

    const down = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const hold = KEY_HOLD[e.code];
      const press = KEY_PRESS[e.code];
      if (hold) engine.setHeld(hold, true);
      if (press) engine.press(press);
      if (hold || press) e.preventDefault();
    };
    const up = (e: KeyboardEvent) => {
      const hold = KEY_HOLD[e.code];
      if (hold) engine.setHeld(hold, false);
    };
    const pause = () => document.hidden ? engine.stop() : engine.start();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    document.addEventListener('visibilitychange', pause);
    return () => {
      engine.stop();
      engineRef.current = null;
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      document.removeEventListener('visibilitychange', pause);
    };
  }, [incident, run, showHelp]);

  const restart = () => {
    setResult(null);
    setHud(null);
    setRun((r) => r + 1);
  };

  return (
    <div className="fixed inset-0 z-[5000] flex flex-col bg-black">
      <div className="flex items-center justify-between px-3 py-2 pt-[max(8px,env(safe-area-inset-top))] text-[8px]">
        <span className="truncate text-hud-green">⚔ {incident.title}</span>
        <button
          type="button"
          onClick={() => onClose(null)}
          className="ml-3 shrink-0 border border-spidey-red px-2 py-1 text-spidey-red active:bg-spidey-red active:text-white"
        >
          FUGIR
        </button>
      </div>

      <div className="relative min-h-0 flex-1">
        <canvas ref={canvasRef} className="pixelated h-full w-full object-contain" />

        {!result && !showHelp && (
          <TouchControls
            onHold={(k, v) => engineRef.current?.setHeld(k, v)}
            onPress={(a) => engineRef.current?.press(a)}
            focusReady={!!hud?.focusReady}
            zipReady={hud?.zipReady ?? true}
            senseActive={!!hud?.senseActive}
          />
        )}

        {showHelp && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/85 p-4">
            <div className="max-w-sm space-y-3 bg-hud-panel p-5 text-[8px] leading-relaxed text-[#b8d8c0] pixel-frame">
              <p className="text-[10px] text-spidey-red">BRIEFING TÁTICO</p>
              <p><span className="text-white">SOCO</span> — toque em sequência: soco, soco, chute.</p>
              <p><span className="text-yellow-300">SENTIDO-ARANHA</span> — tela fica lenta e vermelha: aperte <span className="text-white">ESQUIVA</span> para esquiva perfeita (atordoa o inimigo).</p>
              <p><span className="text-white">TEIA</span> — Web-Zip até o inimigo mais próximo e prende ele.</p>
              <p><span className="text-white">FOCO</span> — barra cheia libera o golpe final em área.</p>
              <p><span className="text-hud-amber">BRUTAMONTES</span> bloqueia socos: atordoe-o antes. Pule as balas do atirador.</p>
              <p className="text-hud-dim">Teclado: ←→/AD andar · W/Espaço pular · J soco · K esquiva · L teia · F foco</p>
              <button
                type="button"
                onClick={() => {
                  retroAudio.unlock();
                  retroAudio.select();
                  setShowHelp(false);
                }}
                className="mt-2 w-full bg-spidey-red py-3 text-[10px] text-white"
                style={{ boxShadow: '0 4px 0 #8f1414' }}
              >
                ▶ COMEÇAR
              </button>
            </div>
          </div>
        )}

        {result && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/75 p-4">
            <div
              className="w-full max-w-xs space-y-3 bg-hud-panel p-5 text-center text-[8px] pixel-frame"
              style={{ ['--frame' as string]: result.victory ? '#39ff6a' : '#ff3b3b' }}
            >
              <p className={`text-[14px] text-glow ${result.victory ? 'text-hud-green' : 'text-spidey-red'}`}>
                {result.victory ? 'VITÓRIA' : 'DERROTA'}
              </p>
              <dl className="grid grid-cols-2 gap-y-2 text-left text-[#b8d8c0]">
                <dt>PONTOS</dt>
                <dd className="text-right text-white">{result.score}</dd>
                <dt>MAIOR COMBO</dt>
                <dd className="text-right text-white">{result.bestCombo}x</dd>
                <dt>ESQ. PERFEITAS</dt>
                <dd className="text-right text-white">{result.perfectDodges}</dd>
                <dt>GOLPES</dt>
                <dd className="text-right text-white">{result.hits}</dd>
                <dt>TEMPO</dt>
                <dd className="text-right text-white">{result.time}s</dd>
              </dl>
              <div className="flex gap-2 pt-2">
                <button type="button" onClick={restart} className="flex-1 border border-hud-green py-2.5 text-hud-green">
                  REPETIR
                </button>
                <button
                  type="button"
                  onClick={() => onClose(result)}
                  className="flex-1 bg-hud-green py-2.5 text-black"
                >
                  MAPA
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
