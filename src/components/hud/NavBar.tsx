import { retroAudio } from '../../utils/retroAudio';

export type NavTab = 'mapa' | 'registrar' | 'dossie' | 'radio';

const ITEMS: { id: NavTab; label: string; badgeColor?: string }[] = [
  { id: 'mapa', label: 'MAPA' },
  { id: 'registrar', label: '+ REGISTRAR' },
  { id: 'dossie', label: 'DOSSIÊ' },
  { id: 'radio', label: 'RÁDIO' },
];

interface Props {
  active: NavTab;
  onSelect: (tab: NavTab) => void;
  radioUnread?: number;
}

/** Barra inferior fixa com 4 botões táticos. */
export function NavBar({ active, onSelect, radioUnread = 0 }: Props) {
  return (
    <nav className="relative z-[1200] grid shrink-0 grid-cols-4 gap-1 border-t-2 border-[#1e4b85] bg-[#0a1e38] p-1.5">
      {ITEMS.map((item) => {
        const isActive = item.id === active;
        const isRegister = item.id === 'registrar';
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              retroAudio.click();
              onSelect(item.id);
            }}
            className={`relative flex items-center justify-center border py-2.5 font-pixel text-[7px] leading-none transition-transform active:translate-y-0.5 sm:text-[8px] ${
              isActive
                ? 'border-[#39ff14] bg-[#39ff14] text-[#050b14]'
                : isRegister
                  ? 'border-[#ff2e4d] bg-[#ff2e4d]/15 text-[#ff2e4d] hover:bg-[#ff2e4d]/25'
                  : 'border-[#1e4b85] bg-[#050b14] text-[#3ab8ff] hover:border-[#3ab8ff]'
            }`}
          >
            <span className="truncate px-1">{item.label}</span>
            {item.id === 'radio' && radioUnread > 0 && !isActive && (
              <span className="absolute -top-1 right-1 bg-[#ff2e4d] px-1 py-0.5 font-pixel text-[6px] text-white">
                {radioUnread}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
