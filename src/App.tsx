import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BootScreen } from './components/hud/BootScreen';
import { HudFrame } from './components/hud/HudFrame';
import { Marquee } from './components/hud/Marquee';
import { NavBar, type NavTab } from './components/hud/NavBar';
import { TopBar } from './components/hud/TopBar';
import { WebRadar } from './components/hud/WebRadar';
import { SpideyComms } from './components/hud/SpideyComms';
import { BottomSheet } from './components/map/BottomSheet';
import { MapView, type FlyTarget } from './components/map/MapView';
import { RegisterModal } from './components/map/RegisterModal';
import { Dossier } from './components/dossier/Dossier';
import { RadioChat } from './components/radio/RadioChat';
import { CombatModal } from './components/combat/CombatModal';
import { OperatorPanel } from './components/admin/OperatorPanel';
import {
  ALERTS,
  MOCK_PINS,
  PROXIMITY_RADIUS_M,
  RECIFE_CENTER,
  XP,
  getRank,
  type Pin,
} from './data/mockData';
import { distanceMeters, type LatLng } from './utils/geoFuzzy';
import { retroAudio } from './utils/retroAudio';
import { isSupabaseConfigured } from './services/supabaseClient';
import type { ProfileRow } from './services/database.types';
import {
  completeCombatEncounter,
  confirmSightingVote,
  fetchSightingsWithUserState,
  fetchTickerAlerts,
  initSessionAndProfile,
  submitReport,
  subscribeToSightings,
  subscribeToTickerAlerts,
  updateCodename,
} from './services/trackerService';

export default function App() {
  const testCombatParam =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('testCombat') === '1';

  const [booted, setBooted] = useState(testCombatParam);
  const [showWelcome, setShowWelcome] = useState(false);
  const [isDaytime, setIsDaytime] = useState(() => {
    const h = new Date().getHours();
    return h >= 6 && h < 18;
  });
  const [tab, setTab] = useState<NavTab>('mapa');
  const [pins, setPins] = useState<Pin[]>(MOCK_PINS);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [exploredIds, setExploredIds] = useState<Set<string>>(() => new Set(['pin-01', 'pin-02']));
  const [confirmedIds, setConfirmedIds] = useState<Set<string>>(() => new Set());
  const [reportedIds, setReportedIds] = useState<Set<string>>(() => new Set());
  const [xp, setXp] = useState(0);
  const [muted, setMuted] = useState(retroAudio.muted);
  const [userPos, setUserPos] = useState<LatLng | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsActive, setGpsActive] = useState(false);
  const [gpsBlocked, setGpsBlocked] = useState(false);
  const watchIdRef = useRef<number | null>(null);
  const [proximityFilter, setProximityFilter] = useState(false);
  const [sonarPulseKey, setSonarPulseKey] = useState(0);
  const [flyTarget, setFlyTarget] = useState<FlyTarget | null>(null);
  const [activeCombatPin, setActiveCombatPin] = useState<Pin | null>(() =>
    testCombatParam ? MOCK_PINS.find((p) => p.type === 'combat') ?? MOCK_PINS[0] : null,
  );
  const [radioUnread, setRadioUnread] = useState(2);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [alerts, setAlerts] = useState<string[]>(ALERTS);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [localCodename, setLocalCodename] = useState(() => `OLHEIRO-#${Math.floor(1000 + Math.random() * 9000)}`);
  const [profileOpen, setProfileOpen] = useState(false);
  const [codenameDraft, setCodenameDraft] = useState('');
  const [copiedUid, setCopiedUid] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [showPwaHint, setShowPwaHint] = useState(() => {
    try {
      const standalone = window.matchMedia('(display-mode: standalone)').matches;
      return !standalone && localStorage.getItem('spidey:pwa-dismissed') !== '1';
    } catch {
      return false;
    }
  });

  const radarCenter = userPos ?? RECIFE_CENTER;

  const pinsInRange = useMemo(
    () => pins.filter((p) => distanceMeters(radarCenter, p) <= PROXIMITY_RADIUS_M),
    [pins, radarCenter],
  );

  const visiblePins = proximityFilter ? pinsInRange : pins;
  const unexploredCount = useMemo(
    () => pins.filter((p) => !exploredIds.has(p.id)).length,
    [pins, exploredIds],
  );

  const selectedPin = pins.find((p) => p.id === selectedId) ?? null;

  useEffect(() => {
    const updateClockTheme = () => {
      const h = new Date().getHours();
      setIsDaytime(h >= 6 && h < 18);
    };
    const id = window.setInterval(updateClockTheme, 60_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const unlock = () => retroAudio.unlock();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Fase 3: Sessão anônima automática, perfil, pinos e Realtime quando Supabase estiver configurado
  useEffect(() => {
    if (!isSupabaseConfigured) return;

    let active = true;
    let unsubscribe = () => {};
    let unsubscribeTicker = () => {};

    void (async () => {
      const loadedProfile = await initSessionAndProfile();
      const [state, liveAlerts] = await Promise.all([
        fetchSightingsWithUserState(loadedProfile?.id),
        fetchTickerAlerts(),
      ]);
      if (!active) return;

      if (loadedProfile) {
        setProfile(loadedProfile);
        setXp(loadedProfile.xp);
      }
      if (state.fromSupabase) {
        setPins(state.pins);
        setConfirmedIds(state.confirmedIds);
      }
      setAlerts(liveAlerts);

      unsubscribe = subscribeToSightings((incoming) => {
        setPins((prev) => {
          const idx = prev.findIndex((p) => p.id === incoming.id);
          if (idx === -1) return [incoming, ...prev];
          const next = [...prev];
          next[idx] = incoming;
          return next;
        });
      }, state.completedIds);

      unsubscribeTicker = subscribeToTickerAlerts(setAlerts);
    })();

    return () => {
      active = false;
      unsubscribe();
      unsubscribeTicker();
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setStatusToast(msg);
    window.setTimeout(() => {
      setStatusToast((cur) => (cur === msg ? null : cur));
    }, 2400);
  }, []);

  const flyTo = useCallback((pos: LatLng, zoom?: number) => {
    setFlyTarget((prev) => ({ pos, zoom, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const startWatchGps = useCallback(() => {
    if (!('geolocation' in navigator) || watchIdRef.current !== null) return;
    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        setUserPos({ lat: position.coords.latitude, lng: position.coords.longitude });
        setGpsBlocked(false);
        setGpsActive(true);
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGpsBlocked(true);
          setGpsActive(false);
        }
      },
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 10_000 },
    );
  }, []);

  // Solicita localização ao carregar o mapa e mantém atualização em tempo real
  useEffect(() => {
    if (!('geolocation' in navigator)) {
      setGpsBlocked(true);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const pos = { lat: position.coords.latitude, lng: position.coords.longitude };
        setUserPos(pos);
        setGpsBlocked(false);
        setGpsActive(true);
        startWatchGps();
      },
      () => {
        setGpsBlocked(true);
        setGpsActive(false);
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );

    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [startWatchGps]);

  const handleRequestGps = () => {
    retroAudio.click();
    if (!('geolocation' in navigator)) {
      setGpsBlocked(true);
      showToast('GPS BLOQUEADO PELO NAVEGADOR — ATIVE A PERMISSÃO DE LOCALIZAÇÃO');
      return;
    }
    if (userPos) {
      flyTo(userPos, 15);
      setGpsActive(true);
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGpsLoading(false);
        const pos = { lat: position.coords.latitude, lng: position.coords.longitude };
        setUserPos(pos);
        setGpsBlocked(false);
        setGpsActive(true);
        startWatchGps();
        flyTo(pos, 15);
        retroAudio.confirm();
        showToast('Sinal local centralizado (zoom 15).');
      },
      () => {
        setGpsLoading(false);
        setGpsBlocked(true);
        setGpsActive(false);
        retroAudio.deny();
        showToast('GPS BLOQUEADO PELO NAVEGADOR — ATIVE A PERMISSÃO DE LOCALIZAÇÃO');
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const handleSelectPin = useCallback(
    (pin: Pin) => {
      if (pin.type === 'combat') retroAudio.alert();
      else retroAudio.click();

      setSelectedId(pin.id);
      if (!exploredIds.has(pin.id)) {
        setExploredIds((prev) => new Set(prev).add(pin.id));
        setXp((v) => v + XP.EXPLORE);
      }
    },
    [exploredIds],
  );

  const handleConfirmSeen = (pinId: string) => {
    if (confirmedIds.has(pinId)) return;
    setConfirmedIds((prev) => new Set(prev).add(pinId));
    setPins((prev) =>
      prev.map((p) => (p.id === pinId ? { ...p, confirmations: p.confirmations + 1 } : p)),
    );
    setXp((v) => v + XP.CONFIRM);
    void confirmSightingVote(pinId, profile?.id);
    showToast(`+${XP.CONFIRM} XP · Avistamento confirmado!`);
  };

  const handleReportPin = (pinId: string) => {
    if (reportedIds.has(pinId)) return;
    setReportedIds((prev) => new Set(prev).add(pinId));
    void submitReport('sighting', pinId, profile?.id);
    showToast('Sinal marcado para moderação.');
  };

  const handleToggleMute = () => {
    const next = !muted;
    retroAudio.setMuted(next);
    setMuted(next);
  };

  const handleToggleRadar = () => {
    setSonarPulseKey((k) => k + 1);
    setProximityFilter((prev) => {
      const next = !prev;
      showToast(next ? 'Filtro 10 km ativado.' : 'Exibindo todos os sinais.');
      return next;
    });
  };

  const handleTabChange = (nextTab: NavTab) => {
    setTab(nextTab);
    if (nextTab === 'radio') setRadioUnread(0);
    if (nextTab !== 'mapa') setSelectedId(null);
  };

  return (
    <>
      {!booted && (
        <BootScreen
          onDone={() => {
            setBooted(true);
            try {
              const hidden = sessionStorage.getItem('spidey:hide-welcome') === '1';
              setShowWelcome(!hidden);
            } catch {
              setShowWelcome(true);
            }
          }}
        />
      )}

      {booted && showWelcome && (
        <SpideyComms
          mode="welcome"
          onDismiss={(dontShowAgainSession) => {
            if (dontShowAgainSession) {
              try {
                sessionStorage.setItem('spidey:hide-welcome', '1');
              } catch {
                /* ignore */
              }
            }
            setShowWelcome(false);
          }}
        />
      )}

      <HudFrame>
        <TopBar
          unexploredCount={unexploredCount}
          xp={xp}
          muted={muted}
          onToggleMute={handleToggleMute}
          onOpenProfile={() => {
            setCodenameDraft(profile?.username ?? localCodename);
            setProfileOpen(true);
          }}
          onTestCombat={() =>
            setActiveCombatPin(
              pins.find((p) => p.type === 'combat' && !p.neutralized) ?? pins[0],
            )
          }
        />

        <main className="relative min-h-0 flex-1 overflow-hidden">
          {tab === 'mapa' && (
            <>
              <MapView
                pins={visiblePins}
                selectedId={selectedId}
                exploredIds={exploredIds}
                userPos={userPos}
                radarCenter={radarCenter}
                proximityFilter={proximityFilter}
                sonarPulseKey={sonarPulseKey}
                flyTarget={flyTarget}
                gpsLoading={gpsLoading}
                gpsActive={gpsActive}
                gpsBlocked={gpsBlocked}
                isDaytime={isDaytime}
                onRequestGps={handleRequestGps}
                onSelectPin={handleSelectPin}
                onMapClick={() => setSelectedId(null)}
              />

              {/* Radar de teia no canto inferior direito do mapa */}
              {!selectedPin && (
                <div className="absolute bottom-3 right-3 z-[1060] sm:right-6">
                  <WebRadar
                    active={proximityFilter}
                    onToggle={handleToggleRadar}
                    pinCountInRange={pinsInRange.length}
                  />
                </div>
              )}

              <BottomSheet
                pin={selectedPin}
                confirmedByMe={!!selectedPin && confirmedIds.has(selectedPin.id)}
                reportedByMe={!!selectedPin && reportedIds.has(selectedPin.id)}
                onClose={() => setSelectedId(null)}
                onConfirmSeen={handleConfirmSeen}
                onReportPin={handleReportPin}
                onInterceptCombat={(p) => setActiveCombatPin(p)}
              />
            </>
          )}

          {tab === 'registrar' && (
            <RegisterModal
              initialCenter={radarCenter}
              userId={profile?.id}
              isDaytime={isDaytime}
              onCancel={() => setTab('mapa')}
              onSubmit={(newPin) => {
                setPins((prev) => [newPin, ...prev]);
                setExploredIds((prev) => new Set(prev).add(newPin.id));
                setXp((v) => v + XP.REGISTER);
                setTab('mapa');
                setSelectedId(newPin.id);
                flyTo({ lat: newPin.lat, lng: newPin.lng });
                showToast(`+${XP.REGISTER} XP · Novo sinal publicado!`);
              }}
            />
          )}

          {tab === 'dossie' && (
            <Dossier
              pins={pins}
              xp={xp}
              exploredIds={exploredIds}
              onSelectArchivePin={(pin) => {
                setTab('mapa');
                handleSelectPin(pin);
                flyTo({ lat: pin.lat, lng: pin.lng });
              }}
            />
          )}

          {tab === 'radio' && (
            <RadioChat
              userId={profile?.id}
              username={profile?.username ?? localCodename}
              xp={xp}
            />
          )}

          {/* Toast discreto de feedback */}
          {statusToast && (
            <div className="pointer-events-none absolute left-1/2 top-3 z-[1400] -translate-x-1/2 border border-[#39ff14] bg-[#050b14]/95 px-3 py-1.5 font-mono-tech text-[11px] text-[#39ff14] shadow-lg">
              {statusToast}
            </div>
          )}
        </main>

        <Marquee items={alerts} />
        {showPwaHint && (
          <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[#1e4b85] bg-[#081529] px-3 py-1.5 font-mono-tech text-[10px] text-[#9ec5eb]">
            <span>
              📲 Instale como app: toque em <strong className="text-[#39ff14]">Adicionar à Tela de Início</strong> no menu do navegador.
            </span>
            <button
              type="button"
              onClick={() => {
                retroAudio.click();
                setShowPwaHint(false);
                try {
                  localStorage.setItem('spidey:pwa-dismissed', '1');
                } catch {
                  /* ignore */
                }
              }}
              className="shrink-0 border border-[#1e4b85] px-1.5 py-0.5 font-pixel text-[6px] text-[#3ab8ff]"
            >
              OK
            </button>
          </div>
        )}
        <NavBar active={tab} onSelect={handleTabChange} radioUnread={radioUnread} />
      </HudFrame>

      {/* Modal de Perfil do Olheiro (codinome, barra de progresso, User ID e Admin) */}
      {profileOpen && (() => {
        const rank = getRank(xp);
        const minXp = rank.minXp;
        const maxXp = rank.next ? rank.next.minXp : minXp;
        const progressPct = rank.next
          ? Math.max(0, Math.min(100, Math.round(((xp - minXp) / (maxXp - minXp)) * 100)))
          : 100;
        const uid = profile?.id ?? 'modo-offline-local';

        return (
          <div className="fixed inset-0 z-[4500] flex items-center justify-center bg-black/80 p-4">
            <div className="pixel-box w-full max-w-sm space-y-3 bg-[#081529] p-4">
              <div className="flex items-center justify-between border-b border-[#1e4b85] pb-2">
                <span className="font-pixel text-[9px] text-[#3ab8ff]">PERFIL DO OLHEIRO</span>
                <button
                  type="button"
                  onClick={() => {
                    retroAudio.click();
                    setProfileOpen(false);
                  }}
                  className="font-pixel text-[9px] text-[#7ea8d6] hover:text-white"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-2 border border-[#1e4b85] bg-[#050b14] p-2.5 font-mono-tech text-xs">
                <p className="text-[#39ff14]">
                  Patente: <span className="font-bold">{rank.title}</span>
                </p>
                <div>
                  <div className="mb-1 flex justify-between text-[11px] text-[#d8f3ff]">
                    <span>{xp} XP</span>
                    <span>{rank.next ? `Próx: ${rank.next.minXp} XP` : 'MÁXIMO'}</span>
                  </div>
                  <div className="h-2.5 border border-[#1e4b85] bg-[#081529]">
                    <div className="h-full bg-[#39ff14] transition-all" style={{ width: `${progressPct}%` }} />
                  </div>
                </div>

                {/* User ID copiável */}
                <div className="flex items-center justify-between gap-2 pt-1 text-[10px] text-[#7ea8d6]">
                  <span className="truncate">ID: {uid}</span>
                  <button
                    type="button"
                    onClick={() => {
                      retroAudio.click();
                      void navigator.clipboard?.writeText(uid);
                      setCopiedUid(true);
                      window.setTimeout(() => setCopiedUid(false), 1800);
                    }}
                    className="shrink-0 border border-[#3ab8ff] px-1.5 py-0.5 font-pixel text-[6px] text-[#3ab8ff]"
                  >
                    {copiedUid ? 'COPIADO!' : 'COPIAR ID'}
                  </button>
                </div>
              </div>

              <form
                className="space-y-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = codenameDraft.trim().slice(0, 24);
                  if (!clean) return;
                  retroAudio.confirm();
                  setLocalCodename(clean);
                  if (profile) {
                    void updateCodename(profile.id, clean).then((updated) => {
                      if (updated) setProfile(updated);
                    });
                  }
                  setProfileOpen(false);
                  showToast(`Codinome atualizado: ${clean}`);
                }}
              >
                <label className="block font-mono-tech text-[11px] text-[#7ea8d6]">
                  PERSONALIZAR CODINOME
                  <input
                    value={codenameDraft}
                    onChange={(e) => setCodenameDraft(e.target.value)}
                    maxLength={24}
                    className="mt-1 w-full border border-[#1e4b85] bg-[#050b14] px-2.5 py-2 font-mono-tech text-xs text-[#39ff14] outline-none focus:border-[#39ff14]"
                  />
                </label>
                <button
                  type="submit"
                  className="w-full border border-[#39ff14] bg-[#39ff14] py-2 font-pixel text-[8px] text-[#050b14]"
                >
                  SALVAR CODINOME
                </button>
              </form>

              {profile?.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => {
                    retroAudio.confirm();
                    setProfileOpen(false);
                    setAdminOpen(true);
                  }}
                  className="w-full border-2 border-[#ffb703] bg-[#ffb703]/20 py-2.5 font-pixel text-[8px] text-[#ffb703]"
                >
                  ⚡ CADEIRA DO OPERADOR (ADMIN)
                </button>
              )}
            </div>
          </div>
        );
      })()}

      {/* Painel Admin: Cadeira do Operador */}
      {adminOpen && profile?.role === 'admin' && (
        <OperatorPanel
          adminUserId={profile.id}
          onClose={() => setAdminOpen(false)}
          onDataChanged={() => {
            void fetchSightingsWithUserState(profile.id).then((state) => {
              if (state.fromSupabase) setPins(state.pins);
            });
            void fetchTickerAlerts().then(setAlerts);
          }}
        />
      )}

      {/* Mini-game de combate 2D (Fase 2) */}
      {activeCombatPin && (
        <CombatModal
          title={activeCombatPin.title}
          threatLevel={activeCombatPin.threatLevel ?? 1}
          onRetreat={() => setActiveCombatPin(null)}
          onVictory={(result) => {
            const targetId = activeCombatPin.id;
            const alreadyNeutralized = activeCombatPin.neutralized;
            const earned = activeCombatPin.xpReward ?? result.xpEarned;
            setPins((prev) =>
              prev.map((p) => (p.id === targetId ? { ...p, neutralized: true } : p)),
            );
            setExploredIds((prev) => new Set(prev).add(targetId));
            if (!alreadyNeutralized) {
              void completeCombatEncounter(targetId, profile?.id, result.score, earned).then(
                (res) => {
                  if (res.firstCompletion) {
                    setXp((v) => v + res.xpAdded);
                    showToast(`+${res.xpAdded} XP · Ocorrência neutralizada!`);
                  } else {
                    showToast('Ocorrência concluída!');
                  }
                },
              );
            } else {
              showToast('Ocorrência concluída!');
            }
            setActiveCombatPin(null);
          }}
        />
      )}
    </>
  );
}
