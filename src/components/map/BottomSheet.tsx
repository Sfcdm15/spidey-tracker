import { useState } from 'react';
import { CATEGORY_COLOR, THREAT_ROMAN, TYPE_META, XP_BY_THREAT, type Pin } from '../../data/mockData';
import { formatCoord } from '../../utils/geoFuzzy';
import { retroAudio } from '../../utils/retroAudio';

interface Props {
  pin: Pin | null;
  confirmedByMe: boolean;
  reportedByMe: boolean;
  onClose: () => void;
  onConfirmSeen: (pinId: string) => void;
  onReportPin: (pinId: string) => void;
  onInterceptCombat: (pin: Pin) => void;
}

/**
 * Foto placeholder estilizada em pixel art para pinos mockados sem imagem local.
 */
function PlaceholderPhoto({ pin }: { pin: Pin }) {
  const color = CATEGORY_COLOR[TYPE_META[pin.type].category];
  return (
    <div
      className="relative flex h-28 w-full items-center justify-center overflow-hidden border border-[#1e4b85] bg-[#050b14]"
      style={{
        backgroundImage: `radial-gradient(circle at 50% 45%, ${color}22, transparent 70%), repeating-linear-gradient(0deg, rgba(255,255,255,0.03) 0 1px, transparent 1px 6px)`,
      }}
    >
      <svg viewBox="0 0 32 18" className="h-16 w-28 opacity-85" shapeRendering="crispEdges">
        {/* Silhueta urbana + teia */}
        <rect x="2" y="10" width="5" height="8" fill="#0f294a" />
        <rect x="8" y="6" width="6" height="12" fill="#13335c" />
        <rect x="16" y="8" width="5" height="10" fill="#0f294a" />
        <rect x="23" y="4" width="7" height="14" fill="#13335c" />
        <line x1="0" y1="0" x2="32" y2="18" stroke={color} strokeWidth="0.5" strokeDasharray="1 1" />
        <line x1="32" y1="0" x2="0" y2="18" stroke={color} strokeWidth="0.5" strokeDasharray="1 1" />
        <rect x="14" y="6" width="4" height="5" fill={color} />
        <rect x="13" y="5" width="1" height="2" fill={color} />
        <rect x="18" y="5" width="1" height="2" fill={color} />
        <rect x="12" y="8" width="2" height="1" fill={color} />
        <rect x="18" y="8" width="2" height="1" fill={color} />
      </svg>
      <span className="absolute bottom-1.5 right-2 bg-[#050b14]/90 px-1.5 py-0.5 font-mono-tech text-[9px] text-[#7ea8d6]">
        CAPTURA TÁTICA // {pin.reportedAt.toUpperCase()}
      </span>
    </div>
  );
}

/** Bottom Sheet de detalhes do pino selecionado no mapa. */
export function BottomSheet({
  pin,
  confirmedByMe,
  reportedByMe,
  onClose,
  onConfirmSeen,
  onReportPin,
  onInterceptCombat,
}: Props) {
  const [shown, setShown] = useState<Pin | null>(pin);
  const [shareNote, setShareNote] = useState<string | null>(null);

  if (pin && pin !== shown) {
    setShown(pin);
    setShareNote(null);
  }

  const isOpen = !!pin;
  const meta = shown ? TYPE_META[shown.type] : null;
  const color = meta ? CATEGORY_COLOR[meta.category] : '#3ab8ff';
  const isCombat = shown?.type === 'combat';

  const handleShare = async () => {
    if (!shown) return;
    retroAudio.click();
    const summary = `[Spidey Tracker] ${shown.title} (${shown.neighborhood}) — ${formatCoord(shown)}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Spidey Tracker', text: summary });
        setShareNote('Sinal compartilhado!');
        return;
      }
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(summary);
        setShareNote('Coordenadas copiadas!');
        return;
      }
    } catch {
      /* usuário cancelou share */
    }
    setShareNote('Link pronto para envio.');
  };

  return (
    <div
      className="pixel-box absolute inset-x-2 bottom-2 z-[1150] bg-[#081529]/95 transition-transform duration-200 sm:inset-x-auto sm:left-1/2 sm:w-full sm:max-w-md sm:-translate-x-1/2"
      style={{
        ['--frame' as string]: color,
        transform: isOpen ? 'translateY(0)' : 'translateY(calc(100% + 28px))',
      }}
    >
      {/* Alça superior */}
      <div className="flex items-center justify-between border-b border-[#1e4b85] px-3 py-2">
        <span className="font-pixel text-[7px] sm:text-[8px]" style={{ color }}>
          {meta?.label ?? 'SINAL'}
        </span>
        <button
          type="button"
          onClick={() => {
            retroAudio.click();
            onClose();
          }}
          aria-label="Fechar ficha do pino"
          className="px-1.5 font-pixel text-[9px] text-[#7ea8d6] hover:text-white"
        >
          ✕
        </button>
      </div>

      {shown && (
        <div className="max-h-[58dvh] space-y-3 overflow-y-auto p-3 no-scrollbar">
          {shown.photo ? (
            <img
              src={shown.photo}
              alt={shown.title}
              className="h-32 w-full border border-[#1e4b85] object-cover"
            />
          ) : (
            <PlaceholderPhoto pin={shown} />
          )}

          <div>
            <h2 className="font-pixel text-[10px] leading-relaxed text-white sm:text-[11px]">{shown.title}</h2>
            <p className="mt-1 font-mono-tech text-[11px] text-[#39ff14]">
              ◎ {shown.neighborhood} · {formatCoord(shown)}
            </p>
          </div>

          <p className="font-mono-tech text-xs leading-relaxed text-[#c6e2ff]">{shown.description}</p>

          <div className="flex items-center justify-between border border-[#1e4b85] bg-[#050b14] px-2.5 py-1.5 font-mono-tech text-[11px]">
            <span className="text-[#7ea8d6]">CONFIRMAÇÕES NA REDE</span>
            <span className="font-bold text-[#39ff14]">{shown.confirmations}</span>
          </div>

          {/* Botão em destaque para ocorrências de combate */}
          {isCombat &&
            (shown.neutralized ? (
              <div className="border border-[#39ff14] bg-[#39ff14]/15 py-2.5 text-center font-pixel text-[8px] text-[#39ff14]">
                ✔ OCORRÊNCIA NEUTRALIZADA
              </div>
            ) : (
              <div className="space-y-2">
                {(() => {
                  const threat = shown.threatLevel ?? 1;
                  const xpReward = shown.xpReward ?? XP_BY_THREAT[threat];
                  const badgeColor = threat === 3 ? '#ff2e4d' : threat === 2 ? '#ffb703' : '#39ff14';
                  return (
                    <div className="flex items-center justify-between border border-[#1e4b85] bg-[#050b14] px-2.5 py-1.5">
                      <span
                        className="px-1.5 py-0.5 font-pixel text-[7px] text-[#050b14]"
                        style={{ background: badgeColor }}
                      >
                        AMEAÇA NÍVEL {THREAT_ROMAN[threat]}
                      </span>
                      <span className="font-mono-tech text-[11px] font-bold text-[#39ff14]">
                        +{xpReward} XP
                      </span>
                    </div>
                  );
                })()}
                <button
                  type="button"
                  onClick={() => {
                    retroAudio.alert();
                    onInterceptCombat(shown);
                  }}
                  className="w-full border-2 border-[#ffb703] bg-[#ff2e4d] py-3 font-pixel text-[9px] text-white shadow-lg active:translate-y-0.5 sm:text-[10px]"
                >
                  ⚔ INTERCEPTAR OCORRÊNCIA
                </button>
              </div>
            ))}

          {/* Ações principais */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={confirmedByMe}
              onClick={() => {
                retroAudio.confirm();
                onConfirmSeen(shown.id);
              }}
              className={`border py-2 font-pixel text-[7px] leading-tight ${
                confirmedByMe
                  ? 'border-[#1d6b42] bg-[#39ff14]/15 text-[#39ff14]'
                  : 'border-[#39ff14] bg-[#39ff14] text-[#050b14] active:translate-y-0.5'
              }`}
            >
              {confirmedByMe ? '✔ CONFIRMADO' : 'EU VI TAMBÉM'}
            </button>

            <button
              type="button"
              onClick={handleShare}
              className="border border-[#3ab8ff] bg-[#050b14] py-2 font-pixel text-[7px] leading-tight text-[#3ab8ff] active:translate-y-0.5"
            >
              COMPARTILHAR
            </button>

            <button
              type="button"
              disabled={reportedByMe}
              onClick={() => {
                retroAudio.deny();
                onReportPin(shown.id);
              }}
              className={`border py-2 font-pixel text-[7px] leading-tight ${
                reportedByMe
                  ? 'border-[#ff2e4d]/40 bg-[#ff2e4d]/10 text-[#ff2e4d]/60'
                  : 'border-[#ff2e4d] bg-[#050b14] text-[#ff2e4d] active:translate-y-0.5'
              }`}
            >
              {reportedByMe ? 'DENUNCIADO' : 'DENUNCIAR'}
            </button>
          </div>

          {shareNote && <p className="text-center font-mono-tech text-[11px] text-[#39ff14]">{shareNote}</p>}
        </div>
      )}
    </div>
  );
}
