import { retroAudio } from '../../utils/retroAudio';

interface Props {
  active: boolean;
  onToggle: () => void;
  pinCountInRange: number;
}

/**
 * Radar de teia animado no canto inferior direito do mapa.
 * Ao tocar: dispara pulso no mapa, toca sonar e alterna o filtro de 10 km.
 */
export function WebRadar({ active, onToggle, pinCountInRange }: Props) {
  return (
    <div className="flex flex-col items-center gap-1">
      <button
        type="button"
        onClick={() => {
          retroAudio.radarPing();
          onToggle();
        }}
        aria-label="Alternar filtro de proximidade 10 km"
        className={`relative h-16 w-16 overflow-hidden rounded-full border-2 bg-[#050b14]/90 shadow-lg transition-transform active:scale-95 ${
          active ? 'border-[#39ff14]' : 'border-[#3ab8ff]'
        }`}
        style={{
          boxShadow: active ? '0 0 14px rgba(57,255,20,0.45)' : '0 0 10px rgba(58,184,255,0.25)',
        }}
      >
        {/* Anéis concêntricos e fios da teia */}
        <svg viewBox="0 0 64 64" className="absolute inset-0 h-full w-full">
          <circle cx="32" cy="32" r="10" fill="none" stroke={active ? '#1d6b42' : '#1e4b85'} strokeWidth="1" />
          <circle cx="32" cy="32" r="20" fill="none" stroke={active ? '#1d6b42' : '#1e4b85'} strokeWidth="1" />
          <circle cx="32" cy="32" r="29" fill="none" stroke={active ? '#1d6b42' : '#1e4b85'} strokeWidth="1" />
          <line x1="32" y1="0" x2="32" y2="64" stroke={active ? '#1d6b42' : '#1e4b85'} strokeWidth="1" />
          <line x1="0" y1="32" x2="64" y2="32" stroke={active ? '#1d6b42' : '#1e4b85'} strokeWidth="1" />
          <line x1="9" y1="9" x2="55" y2="55" stroke={active ? '#1d6b42' : '#1e4b85'} strokeWidth="0.7" />
          <line x1="55" y1="9" x2="9" y2="55" stroke={active ? '#1d6b42' : '#1e4b85'} strokeWidth="0.7" />
        </svg>

        {/* Varredura */}
        <span
          className="animate-radar-sweep absolute inset-0 rounded-full"
          style={{
            background: active
              ? 'conic-gradient(from 0deg, rgba(57,255,20,0.55), rgba(57,255,20,0) 75deg, transparent 360deg)'
              : 'conic-gradient(from 0deg, rgba(58,184,255,0.4), rgba(58,184,255,0) 75deg, transparent 360deg)',
          }}
        />

        {/* Ponto central */}
        <span
          className={`absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 ${
            active ? 'bg-[#39ff14]' : 'bg-[#3ab8ff]'
          }`}
        />
      </button>

      <span
        className={`border px-1.5 py-0.5 font-pixel text-[6px] ${
          active ? 'border-[#39ff14] bg-[#050b14] text-[#39ff14]' : 'border-[#1e4b85] bg-[#050b14]/90 text-[#3ab8ff]'
        }`}
      >
        {active ? `10KM (${pinCountInRange})` : 'RADAR 10KM'}
      </span>
    </div>
  );
}
