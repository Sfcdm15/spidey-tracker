import type { ReactNode } from 'react';
import type { ActionKey, HeldKey } from '../../game/engine';

interface Props {
  onHold: (key: HeldKey, value: boolean) => void;
  onPress: (action: ActionKey) => void;
  focusReady: boolean;
  zipReady: boolean;
  senseActive: boolean;
}

/**
 * Controles touch multi-toque: cada botão captura o próprio ponteiro,
 * então é possível andar e socar/esquivar ao mesmo tempo.
 */
function PadButton({
  children,
  className = '',
  onDown,
  onUp,
  highlight,
  dim,
}: {
  children: ReactNode;
  className?: string;
  onDown: () => void;
  onUp?: () => void;
  highlight?: boolean;
  dim?: boolean;
}) {
  return (
    <button
      type="button"
      className={`pointer-events-auto flex touch-none select-none items-center justify-center border-2 text-[8px] leading-tight active:scale-95 active:brightness-150 ${
        highlight ? 'animate-pulse border-yellow-300 bg-yellow-400/40 text-yellow-100' : 'border-white/40 bg-black/45 text-white'
      } ${dim ? 'opacity-40' : ''} ${className}`}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        onDown();
      }}
      onPointerUp={() => onUp?.()}
      onPointerCancel={() => onUp?.()}
      onLostPointerCapture={() => onUp?.()}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  );
}

export function TouchControls({ onHold, onPress, focusReady, zipReady, senseActive }: Props) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between p-3 pb-[max(12px,env(safe-area-inset-bottom))]">
      {/* Movimento */}
      <div className="grid grid-cols-3 grid-rows-2 gap-1.5">
        <span />
        <PadButton className="h-14 w-14" onDown={() => onPress('jump')}>
          ▲
        </PadButton>
        <span />
        <PadButton className="h-14 w-14" onDown={() => onHold('left', true)} onUp={() => onHold('left', false)}>
          ◀
        </PadButton>
        <span />
        <PadButton className="h-14 w-14" onDown={() => onHold('right', true)} onUp={() => onHold('right', false)}>
          ▶
        </PadButton>
      </div>

      {/* Ações */}
      <div className="grid grid-cols-2 gap-2">
        <PadButton className="h-14 w-16" onDown={() => onPress('web')} dim={!zipReady}>
          TEIA
        </PadButton>
        <PadButton className="h-14 w-16" onDown={() => onPress('focus')} highlight={focusReady} dim={!focusReady}>
          FOCO
        </PadButton>
        <PadButton className="h-16 w-16" onDown={() => onPress('dodge')} highlight={senseActive}>
          ESQUIVA
        </PadButton>
        <PadButton className="h-16 w-16 !border-red-400 !bg-red-600/60" onDown={() => onPress('attack')}>
          SOCO
        </PadButton>
      </div>
    </div>
  );
}
