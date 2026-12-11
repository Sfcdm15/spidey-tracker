import { getRank } from '../../data/mockData';
import { retroAudio } from '../../utils/retroAudio';

interface Props {
  unexploredCount: number;
  xp: number;
  muted: boolean;
  onToggleMute: () => void;
  onTestCombat?: () => void;
  onOpenProfile?: () => void;
}

/** Barra superior tática com contador central, patente/XP e botão de áudio. */
export function TopBar({
  unexploredCount,
  xp,
  muted,
  onToggleMute,
  onTestCombat,
  onOpenProfile,
}: Props) {
  const rank = getRank(xp);
  const countStr = String(unexploredCount).padStart(2, '0');

  return (
    <header className="relative z-[1200] flex shrink-0 flex-col gap-1.5 border-b-2 border-[#1e4b85] bg-[#0a1e38] px-2.5 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
      {/* Linha superior no mobile (patente + ações); esquerda/direita no desktop */}
      <div className="flex items-center justify-between gap-2 sm:contents">
        {/* Patente atual (toque abre o perfil do olheiro) */}
        <button
          type="button"
          onClick={() => {
            retroAudio.click();
            onOpenProfile?.();
          }}
          className="min-w-0 shrink text-left sm:order-1"
          title="Abrir perfil do olheiro"
        >
          <div className="inline-block max-w-full border border-[#3ab8ff]/60 bg-[#050b14] px-2 py-1 hover:border-[#39ff14]">
            <p className="truncate font-pixel text-[7px] leading-tight text-[#3ab8ff] sm:text-[8px]">
              {rank.title.toUpperCase()} — {xp} XP
            </p>
          </div>
        </button>

        {/* Botões de atalho e som */}
        <div className="flex shrink-0 items-center gap-1.5 sm:order-3">
          {onTestCombat && (
            <button
              type="button"
              onClick={() => {
                retroAudio.click();
                onTestCombat();
              }}
              title="Testar Arena de Combate"
              aria-label="Testar Arena de Combate"
              className="border border-[#ff2e4d]/70 bg-[#050b14] px-1.5 py-1 font-pixel text-[7px] text-[#ff2e4d] hover:border-[#ff2e4d]"
            >
              ⚔
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onToggleMute();
              retroAudio.click();
            }}
            aria-label={muted ? 'Ativar som retrô' : 'Mutar som retrô'}
            className={`shrink-0 border px-2 py-1 font-pixel text-[7px] transition-colors sm:text-[8px] ${
              muted
                ? 'border-[#ff2e4d]/60 bg-[#050b14] text-[#ff2e4d]'
                : 'border-[#39ff14] bg-[#050b14] text-[#39ff14]'
            }`}
          >
            {muted ? 'SOM: OFF' : 'SOM: ON'}
          </button>
        </div>
      </div>

      {/* Contador central */}
      <div className="text-center sm:order-2">
        <p className="font-pixel text-[8px] leading-tight text-[#39ff14] text-glow-green sm:text-[10px]">
          {countStr} UNEXPLORED SIGHTINGS
        </p>
      </div>
    </header>
  );
}
