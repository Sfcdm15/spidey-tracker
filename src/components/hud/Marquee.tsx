/** Letreiro digital verde (#39ff14) rolando continuamente acima da barra inferior. */
export function Marquee({ items }: { items: string[] }) {
  const line = items.join('   ✦   ');
  return (
    <div className="relative z-[1200] shrink-0 overflow-hidden border-t-2 border-[#1e4b85] bg-[#050b14] py-1.5">
      <div className="animate-marquee flex w-max whitespace-nowrap font-mono-tech text-[11px] font-semibold leading-none text-[#39ff14] text-glow-green">
        <span className="px-4">{line}</span>
        <span className="px-4" aria-hidden>
          {line}
        </span>
      </div>
    </div>
  );
}
