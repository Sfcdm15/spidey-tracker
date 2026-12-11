import { useEffect, useState } from 'react';
import { MapContainer, Marker, TileLayer, useMapEvents } from 'react-leaflet';
import { RECIFE_CENTER, type ThreatLevel } from '../../data/mockData';
import type { DbCategory, SightingRow, TickerAlertRow } from '../../services/database.types';
import {
  adminAddTickerAlert,
  adminCreateDrop,
  adminFetchAllTickerAlerts,
  adminToggleTickerAlert,
  adminUpdateSighting,
  fetchAdminSightingsAndReports,
} from '../../services/trackerService';
import { formatCoord, type LatLng } from '../../utils/geoFuzzy';
import { retroAudio } from '../../utils/retroAudio';
import { createSpiderIcon } from '../map/markerIcons';

type AdminTab = 'sinais' | 'drop' | 'letreiro';

function DropPointPicker({ onPick }: { onPick: (pos: LatLng) => void }) {
  useMapEvents({
    click(e) {
      retroAudio.click();
      onPick({ lat: e.latlng.lat, lng: e.latlng.lng });
    },
  });
  return null;
}

interface Props {
  adminUserId: string;
  onClose: () => void;
  onDataChanged: () => void;
}

/**
 * CADEIRA DO OPERADOR (Painel Admin — acessível apenas para role === 'admin').
 * 3 abas: Sinais & Moderação, Lançar Sinal Relâmpago (Drop) e Letreiro ao Vivo.
 */
export function OperatorPanel({ adminUserId, onClose, onDataChanged }: Props) {
  const [tab, setTab] = useState<AdminTab>('sinais');
  const [sightings, setSightings] = useState<SightingRow[]>([]);
  const [reportedIds, setReportedIds] = useState<Set<string>>(() => new Set());
  const [tickerList, setTickerList] = useState<TickerAlertRow[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Drop relâmpago
  const [dropTitle, setDropTitle] = useState('SINAL RELÂMPAGO — INVASÃO');
  const [dropArea, setDropArea] = useState('Recife Antigo');
  const [dropDesc, setDropDesc] = useState('Ocorrência prioritária lançada pela Cadeira do Operador.');
  const [dropCategory, setDropCategory] = useState<DbCategory>('combat');
  const [dropThreat, setDropThreat] = useState<ThreatLevel>(3);
  const [dropPos, setDropPos] = useState<LatLng>(RECIFE_CENTER);

  // Novo aviso do letreiro
  const [newAlert, setNewAlert] = useState('');

  const notify = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback((cur) => (cur === msg ? null : cur)), 2200);
  };

  const reloadAdminData = async () => {
    const [sData, tData] = await Promise.all([
      fetchAdminSightingsAndReports(),
      adminFetchAllTickerAlerts(),
    ]);
    setSightings(sData.sightings);
    setReportedIds(sData.reportedIds);
    setTickerList(tData);
  };

  useEffect(() => {
    void reloadAdminData();
  }, []);

  return (
    <div className="fixed inset-0 z-[5500] flex flex-col bg-[#050b14]">
      {/* Cabeçalho */}
      <header className="flex shrink-0 items-center justify-between border-b-2 border-[#ffb703] bg-[#0a1e38] px-3 py-2.5">
        <div>
          <p className="font-pixel text-[9px] text-[#ffb703]">⚡ CADEIRA DO OPERADOR (ADMIN)</p>
          <p className="mt-0.5 font-mono-tech text-[10px] text-[#39ff14]">CONTROLE TÁTICO EM TEMPO REAL</p>
        </div>
        <button
          type="button"
          onClick={() => {
            retroAudio.click();
            onClose();
          }}
          className="border border-[#ff2e4d] bg-[#050b14] px-2.5 py-1.5 font-pixel text-[7px] text-[#ff2e4d]"
        >
          FECHAR
        </button>
      </header>

      {/* 3 Abas */}
      <div className="grid shrink-0 grid-cols-3 gap-1 border-b border-[#1e4b85] bg-[#0a1e38] p-2">
        {(
          [
            ['sinais', 'SINAIS'],
            ['drop', 'DROP RELÂMPAGO'],
            ['letreiro', 'LETREIRO'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              retroAudio.click();
              setTab(id);
            }}
            className={`border py-2 font-pixel text-[7px] ${
              tab === id
                ? 'border-[#ffb703] bg-[#ffb703] text-[#050b14]'
                : 'border-[#1e4b85] bg-[#050b14] text-[#3ab8ff]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {feedback && (
        <div className="border-b border-[#39ff14] bg-[#39ff14]/15 px-3 py-1.5 text-center font-mono-tech text-[11px] text-[#39ff14]">
          {feedback}
        </div>
      )}

      {/* Conteúdo */}
      <div className="min-h-0 flex-1 overflow-y-auto p-3 no-scrollbar">
        {tab === 'sinais' && (
          <div className="mx-auto max-w-xl space-y-2.5">
            {sightings.length === 0 ? (
              <p className="border border-[#1e4b85] bg-[#081529] p-4 text-center font-mono-tech text-xs text-[#7ea8d6]">
                Nenhum sinal encontrado no Supabase.
              </p>
            ) : (
              sightings.map((s) => {
                const isReported = reportedIds.has(s.id);
                return (
                  <div
                    key={s.id}
                    className="space-y-2 border bg-[#081529] p-3"
                    style={{ borderColor: isReported ? '#ff2e4d' : '#1e4b85' }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-pixel text-[8px] text-white">{s.title}</p>
                        <p className="mt-1 font-mono-tech text-[11px] text-[#7ea8d6]">
                          {s.neighborhood ?? 'Recife'} · {s.category} · status: <span className="text-[#39ff14]">{s.status}</span>
                        </p>
                      </div>
                      {isReported && (
                        <span className="bg-[#ff2e4d] px-1.5 py-0.5 font-pixel text-[6px] text-white">
                          DENUNCIADO
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          retroAudio.confirm();
                          await adminUpdateSighting(s.id, { status: 'approved' });
                          await reloadAdminData();
                          onDataChanged();
                          notify('Sinal aprovado.');
                        }}
                        className="border border-[#39ff14] px-2 py-1 font-pixel text-[6px] text-[#39ff14]"
                      >
                        APROVAR
                      </button>

                      <button
                        type="button"
                        onClick={async () => {
                          retroAudio.deny();
                          await adminUpdateSighting(s.id, { status: 'flagged' });
                          await reloadAdminData();
                          onDataChanged();
                          notify('Sinal removido.');
                        }}
                        className="border border-[#ff2e4d] px-2 py-1 font-pixel text-[6px] text-[#ff2e4d]"
                      >
                        REMOVER
                      </button>

                      {([1, 2, 3] as const).map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={async () => {
                            retroAudio.click();
                            await adminUpdateSighting(s.id, { threat_level: lvl });
                            await reloadAdminData();
                            onDataChanged();
                            notify(`Ameaça ajustada para Nível ${lvl}.`);
                          }}
                          className={`border px-2 py-1 font-pixel text-[6px] ${
                            s.threat_level === lvl
                              ? 'border-[#ffb703] bg-[#ffb703] text-[#050b14]'
                              : 'border-[#1e4b85] text-[#7ea8d6]'
                          }`}
                        >
                          NV {lvl}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {tab === 'drop' && (
          <div className="mx-auto max-w-xl space-y-3">
            <p className="font-mono-tech text-xs text-[#9ec5eb]">
              Toque no mapa para escolher o ponto e lance um sinal especial imediato para todos os olheiros.
            </p>

            <div className="h-52 w-full overflow-hidden border-2 border-[#ffb703]">
              <MapContainer center={[dropPos.lat, dropPos.lng]} zoom={13} zoomControl={false} className="h-full w-full">
                <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
                <DropPointPicker onPick={setDropPos} />
                <Marker
                  position={[dropPos.lat, dropPos.lng]}
                  icon={createSpiderIcon(dropCategory === 'combat' ? 'combat' : 'cosplay', true, false)}
                />
              </MapContainer>
            </div>

            <p className="font-mono-tech text-[11px] text-[#39ff14]">Coordenada: {formatCoord(dropPos)}</p>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={dropCategory}
                onChange={(e) => setDropCategory(e.target.value as DbCategory)}
                className="border border-[#1e4b85] bg-[#081529] px-2 py-2 font-mono-tech text-xs text-white"
              >
                <option value="combat">Combate (Vermelho)</option>
                <option value="confirmed">Evento / Cosplay (Verde)</option>
                <option value="art">Ponto Especial (Azul)</option>
              </select>

              <select
                value={dropThreat}
                onChange={(e) => setDropThreat(Number(e.target.value) as ThreatLevel)}
                className="border border-[#1e4b85] bg-[#081529] px-2 py-2 font-mono-tech text-xs text-[#ffb703]"
              >
                <option value={1}>Ameaça Nível 1 (150 XP)</option>
                <option value={2}>Ameaça Nível 2 (250 XP)</option>
                <option value={3}>Ameaça Nível 3 (400 XP)</option>
              </select>
            </div>

            <input
              value={dropTitle}
              onChange={(e) => setDropTitle(e.target.value)}
              placeholder="Título do sinal relâmpago"
              className="w-full border border-[#1e4b85] bg-[#081529] px-2.5 py-2 font-mono-tech text-xs text-white"
            />

            <input
              value={dropArea}
              onChange={(e) => setDropArea(e.target.value)}
              placeholder="Bairro"
              className="w-full border border-[#1e4b85] bg-[#081529] px-2.5 py-2 font-mono-tech text-xs text-white"
            />

            <textarea
              value={dropDesc}
              onChange={(e) => setDropDesc(e.target.value)}
              rows={2}
              className="w-full border border-[#1e4b85] bg-[#081529] px-2.5 py-2 font-mono-tech text-xs text-white"
            />

            <button
              type="button"
              onClick={async () => {
                retroAudio.alert();
                const ok = await adminCreateDrop({
                  userId: adminUserId,
                  title: dropTitle.trim() || 'SINAL RELÂMPAGO',
                  neighborhood: dropArea.trim() || 'Recife',
                  description: dropDesc.trim(),
                  category: dropCategory,
                  threatLevel: dropThreat,
                  lat: dropPos.lat,
                  lng: dropPos.lng,
                });
                if (ok) {
                  await reloadAdminData();
                  onDataChanged();
                  notify('Sinal relâmpago lançado no mapa!');
                } else {
                  notify('Erro ao lançar sinal (verifique permissões admin).');
                }
              }}
              className="w-full border border-[#ffb703] bg-[#ff2e4d] py-3 font-pixel text-[8px] text-white"
            >
              ⚡ LANÇAR SINAL RELÂMPAGO
            </button>
          </div>
        )}

        {tab === 'letreiro' && (
          <div className="mx-auto max-w-xl space-y-3">
            <form
              className="flex gap-2"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newAlert.trim()) return;
                retroAudio.confirm();
                const created = await adminAddTickerAlert(newAlert);
                if (created) {
                  setNewAlert('');
                  await reloadAdminData();
                  onDataChanged();
                  notify('Aviso publicado no letreiro!');
                }
              }}
            >
              <input
                value={newAlert}
                onChange={(e) => setNewAlert(e.target.value)}
                placeholder="Novo aviso para o letreiro verde..."
                className="min-w-0 flex-1 border border-[#1e4b85] bg-[#081529] px-2.5 py-2 font-mono-tech text-xs text-[#39ff14]"
              />
              <button
                type="submit"
                className="border border-[#39ff14] bg-[#39ff14] px-3 font-pixel text-[7px] text-[#050b14]"
              >
                ADD
              </button>
            </form>

            <div className="space-y-2">
              {tickerList.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between gap-2 border border-[#1e4b85] bg-[#081529] p-2.5"
                >
                  <p className={`min-w-0 flex-1 font-mono-tech text-xs ${a.is_active ? 'text-[#39ff14]' : 'text-[#557a9e] line-through'}`}>
                    {a.message}
                  </p>
                  <button
                    type="button"
                    onClick={async () => {
                      retroAudio.click();
                      await adminToggleTickerAlert(a.id, !a.is_active);
                      await reloadAdminData();
                      onDataChanged();
                    }}
                    className={`shrink-0 border px-2 py-1 font-pixel text-[6px] ${
                      a.is_active
                        ? 'border-[#39ff14] text-[#39ff14]'
                        : 'border-[#557a9e] text-[#557a9e]'
                    }`}
                  >
                    {a.is_active ? 'ATIVO' : 'INATIVO'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
