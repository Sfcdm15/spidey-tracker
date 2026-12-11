import { useCallback, useEffect, useState } from 'react';
import { pickRandomQuote, type QuoteCategory, type SpideyQuote } from '../../data/spideyQuotes';
import { retroAudio } from '../../utils/retroAudio';

interface PortraitProps {
  speaking: boolean;
  waving?: boolean;
  compact?: boolean;
}

/**
 * Retrato detalhado em pixel art (SVG) do Homem-Aranha:
 * busto com traje vermelho e azul sombreado, textura de teia na máscara,
 * lentes brancas que piscam e mão direita acenando em loop no modo welcome.
 */
function SpideyPixelPortrait({ speaking, waving = false, compact = false }: PortraitProps) {
  const [blink, setBlink] = useState(false);
  const [waveFrame, setWaveFrame] = useState(0);
  const [talkFrame, setTalkFrame] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setBlink(true);
      window.setTimeout(() => setBlink(false), 140);
    }, 3100);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!waving) return;
    const id = window.setInterval(() => setWaveFrame((f) => (f + 1) % 2), 320);
    return () => clearInterval(id);
  }, [waving]);

  useEffect(() => {
    if (!speaking) {
      setTalkFrame(0);
      return;
    }
    const id = window.setInterval(() => setTalkFrame((f) => (f + 1) % 2), 140);
    return () => clearInterval(id);
  }, [speaking]);

  return (
    <svg
      viewBox="0 0 32 32"
      shapeRendering="crispEdges"
      className={
        compact
          ? 'h-14 w-14 shrink-0 border border-[#3ab8ff] bg-[#050b14]'
          : 'h-28 w-28 shrink-0 border-2 border-[#3ab8ff] bg-[#050b14]'
      }
    >
      {/* Fundo grade tática */}
      <rect x="0" y="0" width="32" height="32" fill="#071326" />
      <rect x="0" y="8" width="32" height="1" fill="#0f284a" />
      <rect x="0" y="16" width="32" height="1" fill="#0f284a" />
      <rect x="0" y="24" width="32" height="1" fill="#0f284a" />
      <rect x="8" y="0" width="1" height="32" fill="#0f284a" />
      <rect x="16" y="0" width="1" height="32" fill="#0f284a" />
      <rect x="24" y="0" width="1" height="32" fill="#0f284a" />

      {/* Busto / Ombros: azul sombreado + vermelho vibrante com brilho */}
      <rect x="5" y="22" width="20" height="10" fill="#143299" />
      <rect x="6" y="21" width="18" height="2" fill="#1f51ff" />
      <rect x="10" y="21" width="10" height="11" fill="#c91830" />
      <rect x="11" y="21" width="8" height="9" fill="#e6243d" />
      <rect x="12" y="22" width="2" height="4" fill="#ff4757" />

      {/* Emblema aranha no peito */}
      <rect x="14" y="25" width="2" height="4" fill="#050b14" />
      <rect x="12" y="24" width="2" height="2" fill="#050b14" />
      <rect x="16" y="24" width="2" height="2" fill="#050b14" />
      <rect x="12" y="27" width="1" height="2" fill="#050b14" />
      <rect x="17" y="27" width="1" height="2" fill="#050b14" />

      {/* Mão direita do personagem acenando em loop suave (lado direito do busto) */}
      {waving && (
        <g>
          <rect x="24" y={waveFrame === 0 ? 15 : 13} width="3" height="7" fill="#1f51ff" />
          <rect x="25" y={waveFrame === 0 ? 11 : 9} width="4" height="4" fill="#e6243d" />
          <rect x="25" y={waveFrame === 0 ? 10 : 8} width="1" height="2" fill="#ff4757" />
          <rect x="28" y={waveFrame === 0 ? 10 : 8} width="1" height="2" fill="#ff4757" />
        </g>
      )}

      {/* Pescoço sombreado */}
      <rect x="13" y="19" width="4" height="2" fill="#8c1022" />

      {/* Cabeça / Máscara */}
      <rect x="10" y="4" width="10" height="15" fill="#c91830" />
      <rect x="9" y="6" width="12" height="11" fill="#e6243d" />
      <rect x="11" y="5" width="4" height="3" fill="#ff4757" />
      <rect x="11" y="18" width="8" height="2" fill="#8c1022" />

      {/* Textura de teia na máscara */}
      <rect x="14" y="4" width="2" height="15" fill="#8c1022" />
      <rect x="9" y="11" width="12" height="1" fill="#8c1022" />
      <rect x="11" y="7" width="1" height="2" fill="#8c1022" />
      <rect x="18" y="7" width="1" height="2" fill="#8c1022" />
      <rect x="11" y="15" width="1" height="2" fill="#8c1022" />
      <rect x="18" y="15" width="1" height="2" fill="#8c1022" />

      {/* Movimento sutil da máscara ao falar */}
      {speaking && talkFrame === 1 && <rect x="12" y="17" width="6" height="2" fill="#a81326" />}

      {/* Lentes brancas expressivas */}
      {blink ? (
        <>
          <rect x="10" y="11" width="4" height="1" fill="#050b14" />
          <rect x="16" y="11" width="4" height="1" fill="#050b14" />
        </>
      ) : (
        <>
          <rect x="10" y="9" width="4" height="4" fill="#050b14" />
          <rect x="16" y="9" width="4" height="4" fill="#050b14" />
          <rect x="10" y="10" width="3" height="2" fill="#f4f8ff" />
          <rect x="11" y="9" width="2" height="1" fill="#f4f8ff" />
          <rect x="17" y="10" width="3" height="2" fill="#f4f8ff" />
          <rect x="17" y="9" width="2" height="1" fill="#f4f8ff" />
        </>
      )}
    </svg>
  );
}

interface WelcomeProps {
  mode: 'welcome';
  onDismiss: (dontShowAgainSession: boolean) => void;
}

interface BanterProps {
  mode: 'banter';
  category: QuoteCategory;
  triggerKey: number;
  onDone?: () => void;
}

type Props = WelcomeProps | BanterProps;

/**
 * Apresentação animada do personagem (Spidey Comms):
 * - `welcome`: busto acenando, digitação letra por letra + voz filtrada + checkbox de sessão
 * - `banter`: banner compacto de 2.8s no topo da arena de combate
 */
export function SpideyComms(props: Props) {
  const [quote, setQuote] = useState<SpideyQuote>(() =>
    pickRandomQuote(props.mode === 'welcome' ? 'welcome' : props.category),
  );
  const [speaking, setSpeaking] = useState(false);
  const [typedLen, setTypedLen] = useState(0);
  const [skipSession, setSkipSession] = useState(false);

  const playQuote = useCallback((q: SpideyQuote) => {
    setSpeaking(true);
    setTypedLen(0);
    retroAudio.playSpideyVoice(q.audioUrl, () => setSpeaking(false));
  }, []);

  // Digitação letra por letra no modo welcome com bipes suaves
  useEffect(() => {
    if (props.mode !== 'welcome') {
      setTypedLen(quote.text.length);
      return;
    }
    if (typedLen >= quote.text.length) return;
    const t = window.setTimeout(() => {
      setTypedLen((n) => n + 1);
      if (typedLen % 3 === 0) retroAudio.typeTick();
    }, 24);
    return () => clearTimeout(t);
  }, [props.mode, typedLen, quote.text]);

  // Modo welcome: toca ao montar
  useEffect(() => {
    if (props.mode !== 'welcome') return;
    const q = pickRandomQuote('welcome');
    setQuote(q);
    playQuote(q);
    return () => retroAudio.stopSpideyVoice();
  }, [props.mode, playQuote]);

  // Modo banter: desliza por 2.8s no topo da arena
  const banterCategory = props.mode === 'banter' ? props.category : null;
  const banterTrigger = props.mode === 'banter' ? props.triggerKey : 0;
  const onBanterDone = props.mode === 'banter' ? props.onDone : undefined;

  useEffect(() => {
    if (!banterCategory || banterTrigger === 0) return;
    const q = pickRandomQuote(banterCategory);
    setQuote(q);
    playQuote(q);
    const timer = window.setTimeout(() => {
      onBanterDone?.();
    }, 2800);
    return () => clearTimeout(timer);
  }, [banterCategory, banterTrigger, onBanterDone, playQuote]);

  if (props.mode === 'banter') {
    return (
      <div className="pointer-events-none absolute inset-x-2 top-2 z-[40] mx-auto flex max-w-md items-center gap-2.5 border-2 border-[#3ab8ff] bg-[#081529]/95 p-2 shadow-lg transition-all duration-200">
        <SpideyPixelPortrait speaking={speaking} compact />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-pixel text-[6px] text-[#39ff14]">SPIDEY // COMMS</span>
            {speaking && (
              <span className="flex items-end gap-0.5">
                <span className="h-2 w-0.5 animate-pulse bg-[#39ff14]" />
                <span className="h-3 w-0.5 animate-pulse bg-[#3ab8ff]" />
                <span className="h-1.5 w-0.5 animate-pulse bg-[#39ff14]" />
              </span>
            )}
          </div>
          <p className="mt-1 font-mono-tech text-[11px] leading-snug text-white">{quote.text}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[8500] flex items-center justify-center bg-black/85 p-4">
      <div
        className="pixel-box w-full max-w-md space-y-4 bg-[#081529] p-5"
        style={{ ['--frame' as string]: '#3ab8ff' }}
      >
        <div className="flex items-center justify-between border-b border-[#1e4b85] pb-2">
          <span className="font-pixel text-[8px] text-[#39ff14]">CANAL PRIVADO // HOMEM-ARANHA</span>
          <span className="font-mono-tech text-[10px] text-[#3ab8ff]">
            {speaking ? 'TRANSMITINDO...' : 'EM ESCUTA'}
          </span>
        </div>

        <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
          <SpideyPixelPortrait speaking={speaking} waving />
          <div className="min-h-[84px] min-w-0 flex-1 border border-[#1e4b85] bg-[#050b14] p-3">
            <p className="font-mono-tech text-xs leading-relaxed text-[#d8f3ff]">
              “{quote.text.slice(0, typedLen)}
              {typedLen < quote.text.length && (
                <span className="animate-blink ml-0.5 inline-block h-3 w-1.5 bg-[#39ff14] align-middle" />
              )}
              ”
            </p>
          </div>
        </div>

        <label className="flex cursor-pointer items-center gap-2 font-mono-tech text-[11px] text-[#7ea8d6]">
          <input
            type="checkbox"
            checked={skipSession}
            onChange={(e) => setSkipSession(e.target.checked)}
            className="accent-[#39ff14]"
          />
          Não mostrar novamente nesta sessão
        </label>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              retroAudio.click();
              playQuote(quote);
            }}
            className="border border-[#3ab8ff] bg-[#050b14] px-3 py-3 font-pixel text-[7px] text-[#3ab8ff] active:translate-y-0.5"
          >
            ↻ REPETIR ÁUDIO
          </button>
          <button
            type="button"
            onClick={() => {
              retroAudio.stopSpideyVoice();
              retroAudio.confirm();
              props.onDismiss(skipSession);
            }}
            className="flex-1 border border-[#39ff14] bg-[#39ff14] py-3 font-pixel text-[8px] text-[#050b14] active:translate-y-0.5"
          >
            ▶ BORA PATRULHAR
          </button>
        </div>
      </div>
    </div>
  );
}
