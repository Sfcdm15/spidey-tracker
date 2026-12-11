import { useState } from 'react';
import {
  CATEGORY_COLOR,
  DOSSIER,
  TYPE_META,
  type DossierEntry,
  type Pin,
} from '../../data/mockData';
import { formatCoord } from '../../utils/geoFuzzy';
import { retroAudio } from '../../utils/retroAudio';

type DossierSubTab = 'teia' | 'arquivo';

interface Props {
  pins: Pin[];
  xp: number;
  exploredIds: Set<string>;
  onSelectArchivePin: (pin: Pin) => void;
}

const STATUS_COLOR: Record<DossierEntry['status'], string> = {
  ATIVO: '#39ff14',
  MONITORADO: '#ffb703',
  DESAPARECIDO: '#3ab8ff',
  CLASSIFICADO: '#ff2e4d',
  BLOQUEADO: '#ff2e4d',
};

/**
 * Aba DOSSIÊ: alterna entre "Observação da Teia" (6 fichas: 4 abertas, 2 classificadas/bloqueadas)
 * e "Arquivo" (lista de pinos; clicar em um item fecha o painel e move a câmera do mapa até ele).
 */
export function Dossier({ pins, xp, exploredIds, onSelectArchivePin }: Props) {
  const [subTab, setSubTab] = useState<DossierSubTab>('teia');
  const [openId, setOpenId] = useState<string | null>('ds-01');

  return (
    <div className="flex h-full flex-col bg-[#050b14]">
      {/* Sub-abas */}
      <div className="grid grid-cols-2 gap-1.5 border-b-2 border-[#1e4b85] bg-[#0a1e38] p-2">
        <button
          type="button"
          onClick={() => {
            retroAudio.click();
            setSubTab('teia');
          }}
          className={`border py-2 font-pixel text-[7px] sm:text-[8px] ${
            subTab === 'teia'
              ? 'border-[#39ff14] bg-[#39ff14] text-[#050b14]'
              : 'border-[#1e4b85] bg-[#050b14] text-[#3ab8ff]'
          }`}
        >
          OBSERVAÇÃO DA TEIA
        </button>

        <button
          type="button"
          onClick={() => {
            retroAudio.click();
            setSubTab('arquivo');
          }}
          className={`border py-2 font-pixel text-[7px] sm:text-[8px] ${
            subTab === 'arquivo'
              ? 'border-[#39ff14] bg-[#39ff14] text-[#050b14]'
              : 'border-[#1e4b85] bg-[#050b14] text-[#3ab8ff]'
          }`}
        >
          ARQUIVO ({pins.length})
        </button>
      </div>

      {/* Conteúdo */}
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 no-scrollbar">
        {subTab === 'teia' ? (
          <div className="mx-auto max-w-lg space-y-3">
            <p className="font-mono-tech text-[11px] text-[#7ea8d6]">
              4 fichas liberadas · 2 arquivos restritos por patente (XP atual: {xp})
            </p>

            {DOSSIER.map((entry) => {
              const isLocked = !!entry.locked;
              const isOpen = openId === entry.id && !isLocked;
              const color = STATUS_COLOR[entry.status];

              return (
                <div
                  key={entry.id}
                  className="border bg-[#081529]"
                  style={{ borderColor: isOpen ? color : '#1e4b85' }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (isLocked) {
                        retroAudio.deny();
                        return;
                      }
                      retroAudio.click();
                      setOpenId((cur) => (cur === entry.id ? null : entry.id));
                    }}
                    className="flex w-full items-center justify-between gap-2 p-3 text-left"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="px-1.5 py-0.5 font-pixel text-[6px] text-[#050b14]"
                          style={{ background: color }}
                        >
                          {entry.status}
                        </span>
                        <span className="truncate font-pixel text-[8px] text-white sm:text-[9px]">
                          {entry.codename}
                        </span>
                      </div>
                      <p className="mt-1.5 font-mono-tech text-[11px] text-[#8ab4dc]">
                        {isLocked ? `🔒 ${entry.locked?.reason}` : `${entry.subject} · ${entry.area}`}
                      </p>
                    </div>
                    <span className="font-pixel text-[8px]" style={{ color }}>
                      {isLocked ? '🔒' : isOpen ? '▾' : '▸'}
                    </span>
                  </button>

                  {isOpen && (
                    <div className="space-y-2 border-t border-[#1e4b85] px-3 pb-3 pt-2.5 font-mono-tech text-xs">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#7ea8d6]">ÚLTIMO REGISTRO:</span>
                        <span className="text-[#39ff14]">{entry.lastSeen}</span>
                      </div>
                      <p className="leading-relaxed text-[#cce4ff]">{entry.summary}</p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {entry.tags.map((tag) => (
                          <span
                            key={tag}
                            className="border border-[#1e4b85] bg-[#050b14] px-2 py-0.5 text-[10px] text-[#3ab8ff]"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="mx-auto max-w-lg space-y-2.5">
            <p className="font-mono-tech text-[11px] text-[#7ea8d6]">
              Toque em qualquer registro para fechar o dossiê e mover a câmera do mapa até o sinal.
            </p>

            {pins.map((pin) => {
              const meta = TYPE_META[pin.type];
              const color = CATEGORY_COLOR[meta.category];
              const explored = exploredIds.has(pin.id);

              return (
                <button
                  key={pin.id}
                  type="button"
                  onClick={() => {
                    retroAudio.confirm();
                    onSelectArchivePin(pin);
                  }}
                  className="flex w-full items-center justify-between gap-3 border border-[#1e4b85] bg-[#081529] p-3 text-left transition-colors hover:border-[#3ab8ff]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="inline-block h-2.5 w-2.5 shrink-0" style={{ background: color }} />
                      <span className="truncate font-pixel text-[8px] text-white">{pin.title}</span>
                    </div>
                    <p className="mt-1.5 font-mono-tech text-[11px] text-[#8ab4dc]">
                      {pin.neighborhood} · {formatCoord(pin, 3)}
                    </p>
                    <p className="mt-1 font-mono-tech text-[10px]" style={{ color }}>
                      {meta.label} · {pin.confirmations} confirmações · {explored ? 'EXPLORADO' : 'NOVO'}
                    </p>
                  </div>
                  <span className="shrink-0 font-pixel text-[8px] text-[#39ff14]">IR ▶</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
