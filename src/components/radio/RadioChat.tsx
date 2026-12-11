import { useEffect, useRef, useState } from 'react';
import {
  RADIO_CHATTER,
  RADIO_INITIAL,
  RADIO_REPLIES,
  getRank,
  type RadioMessage,
} from '../../data/mockData';
import type { RadioRoom } from '../../services/database.types';
import { isSupabaseConfigured } from '../../services/supabaseClient';
import {
  fetchRadioMessages,
  sendRadioMessage,
  submitReport,
  subscribeToRadioMessages,
} from '../../services/trackerService';
import { retroAudio } from '../../utils/retroAudio';

const QUICK_REPLIES = ['QSL', 'A caminho', 'Confirmo sinal', 'Área limpa'];
const ROOMS: { id: RadioRoom; label: string }[] = [
  { id: 'global', label: 'GLOBAL' },
  { id: 'cinema', label: 'CINEMA' },
  { id: 'cosplay', label: 'COSPLAY' },
];

const nowHHMM = () => new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
let seq = 0;
const nextId = () => `msg-${Date.now()}-${seq++}`;

interface Props {
  userId?: string;
  username?: string;
  xp: number;
}

/** Chat tático com salas (global/cinema/cosplay), Realtime no Supabase e fallback mock. */
export function RadioChat({ userId, username = 'VOCÊ (OLHEIRO)', xp }: Props) {
  const [room, setRoom] = useState<RadioRoom>('global');
  const [messages, setMessages] = useState<RadioMessage[]>(RADIO_INITIAL);
  const [draft, setDraft] = useState('');
  const [typingFrom, setTypingFrom] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [reportedMsgs, setReportedMsgs] = useState<Set<string>>(() => new Set());
  const listRef = useRef<HTMLDivElement>(null);
  const timersRef = useRef<number[]>([]);

  const rankTitle = getRank(xp).title;

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, typingFrom]);

  // Cooldown local de 5 segundos entre envios
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  // Carrega mensagens da sala e assina Realtime quando Supabase está ativo
  useEffect(() => {
    if (!isSupabaseConfigured) return;

    let active = true;
    void fetchRadioMessages(room, userId).then((res) => {
      if (active && res.fromSupabase) setMessages(res.messages);
    });

    const unsubscribe = subscribeToRadioMessages(room, userId, (incoming) => {
      setMessages((prev) => (prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]));
      if (!incoming.self) retroAudio.radio(false);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [room, userId]);

  // Chatter simulado apenas no modo offline/mock
  useEffect(() => {
    if (isSupabaseConfigured) return;
    const interval = window.setInterval(() => {
      const pick = RADIO_CHATTER[Math.floor(Math.random() * RADIO_CHATTER.length)];
      setMessages((prev) => [...prev, { id: nextId(), from: pick.from, text: pick.text, time: nowHHMM() }]);
      retroAudio.radio(false);
    }, 24_000);

    const pending = timersRef.current;
    return () => {
      clearInterval(interval);
      pending.forEach(clearTimeout);
    };
  }, []);

  const handleSend = async (raw: string) => {
    if (cooldown > 0) {
      retroAudio.deny();
      return;
    }
    const text = raw.trim().slice(0, 240);
    if (!text) return;
    setDraft('');
    setCooldown(5);
    retroAudio.radio(true);

    if (isSupabaseConfigured && userId) {
      const sent = await sendRadioMessage(room, userId, username, rankTitle, text);
      if (sent) {
        setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
      }
      return;
    }

    // Fallback offline/mock
    setMessages((prev) => [
      ...prev,
      { id: nextId(), from: `${username} (${rankTitle})`, text, time: nowHHMM(), self: true },
    ]);

    const t1 = window.setTimeout(() => setTypingFrom('CENTRAL'), 450);
    const t2 = window.setTimeout(() => {
      setTypingFrom(null);
      const reply = RADIO_REPLIES[Math.floor(Math.random() * RADIO_REPLIES.length)];
      setMessages((prev) => [...prev, { id: nextId(), from: 'CENTRAL', text: reply, time: nowHHMM() }]);
      retroAudio.radio(false);
    }, 1300 + Math.random() * 800);
    timersRef.current.push(t1, t2);
  };

  return (
    <div className="flex h-full flex-col bg-[#050b14]">
      {/* Barra de frequência + seletor de salas */}
      <div className="border-b-2 border-[#1e4b85] bg-[#0a1e38] px-3 py-2">
        <div className="flex items-center justify-between font-mono-tech text-[11px]">
          <span className="text-[#39ff14]">◉ FREQ 146.520 MHz · RECIFE</span>
          <span className="text-[#ffb703]">{isSupabaseConfigured ? 'LIVE REALTIME' : 'MODO LOCAL'}</span>
        </div>

        <div className="mt-2 grid grid-cols-3 gap-1.5">
          {ROOMS.map((r) => {
            const active = r.id === room;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  retroAudio.click();
                  setRoom(r.id);
                }}
                className={`border py-1 font-pixel text-[7px] ${
                  active
                    ? 'border-[#39ff14] bg-[#39ff14] text-[#050b14]'
                    : 'border-[#1e4b85] bg-[#050b14] text-[#3ab8ff]'
                }`}
              >
                #{r.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Mensagens */}
      <div ref={listRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 no-scrollbar">
        {messages.map((m) => {
          const isReported = reportedMsgs.has(m.id);
          return (
            <div key={m.id} className={`flex flex-col ${m.self ? 'items-end' : 'items-start'}`}>
              <div className="mb-1 flex items-center gap-2">
                <span className={`font-pixel text-[6px] ${m.self ? 'text-[#3ab8ff]' : 'text-[#7ea8d6]'}`}>
                  {m.from} · {m.time}
                </span>
                {!m.self && (
                  <button
                    type="button"
                    disabled={isReported}
                    title="Denunciar mensagem"
                    onClick={() => {
                      retroAudio.deny();
                      setReportedMsgs((prev) => new Set(prev).add(m.id));
                      void submitReport('message', m.id, userId, 'Mensagem imprópria no rádio');
                    }}
                    className={`font-mono-tech text-[9px] ${
                      isReported ? 'text-[#ff2e4d]' : 'text-[#557a9e] hover:text-[#ff2e4d]'
                    }`}
                  >
                    {isReported ? '⚑ DENUNCIADO' : '⚑'}
                  </button>
                )}
              </div>
              <p
                className={`max-w-[85%] border px-3 py-2 font-mono-tech text-xs leading-relaxed ${
                  m.self
                    ? 'border-[#3ab8ff] bg-[#0a1e38] text-white'
                    : 'border-[#1d6b42] bg-[#081529] text-[#39ff14]'
                }`}
              >
                {m.text}
              </p>
            </div>
          );
        })}

        {typingFrom && (
          <p className="font-mono-tech text-[11px] text-[#7ea8d6]">
            {typingFrom} transmitindo<span className="animate-blink">...</span>
          </p>
        )}
      </div>

      {/* Respostas rápidas */}
      <div className="flex gap-1.5 overflow-x-auto border-t border-[#1e4b85] bg-[#081529] px-3 py-2 no-scrollbar">
        {QUICK_REPLIES.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => void handleSend(q)}
            className="shrink-0 border border-[#1e4b85] bg-[#050b14] px-2.5 py-1 font-mono-tech text-[11px] text-[#39ff14] active:bg-[#39ff14] active:text-[#050b14]"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Campo de envio */}
      <form
        className="flex gap-2 border-t-2 border-[#1e4b85] bg-[#0a1e38] p-2"
        onSubmit={(e) => {
          e.preventDefault();
          void handleSend(draft);
        }}
      >
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={`Transmitir em #${room}...`}
          maxLength={240}
          className="min-w-0 flex-1 border border-[#1e4b85] bg-[#050b14] px-2.5 py-2 font-mono-tech text-sm text-[#39ff14] outline-none placeholder:text-[#4c6f91] focus:border-[#39ff14]"
        />
        <button
          type="submit"
          disabled={cooldown > 0}
          className="border border-[#39ff14] bg-[#39ff14] px-3.5 font-pixel text-[8px] text-[#050b14] active:translate-y-0.5 disabled:border-[#1d6b42] disabled:bg-[#050b14] disabled:text-[#1d6b42]"
        >
          {cooldown > 0 ? `${cooldown}s` : 'TX'}
        </button>
      </form>
    </div>
  );
}
