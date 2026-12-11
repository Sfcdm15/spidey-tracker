import { useEffect } from 'react';
import { Circle, MapContainer, Marker, TileLayer, Tooltip, useMap } from 'react-leaflet';
import { PROXIMITY_RADIUS_M, RECIFE_CENTER, type Pin } from '../../data/mockData';
import type { LatLng } from '../../utils/geoFuzzy';
import { createSpiderIcon, createUserGpsIcon } from './markerIcons';

export interface FlyTarget {
  pos: LatLng;
  zoom?: number;
  seq: number;
}

interface Props {
  pins: Pin[];
  selectedId: string | null;
  exploredIds: Set<string>;
  userPos: LatLng | null;
  radarCenter: LatLng;
  proximityFilter: boolean;
  sonarPulseKey: number;
  flyTarget: FlyTarget | null;
  gpsLoading: boolean;
  gpsActive: boolean;
  gpsBlocked: boolean;
  isDaytime: boolean;
  onRequestGps: () => void;
  onSelectPin: (pin: Pin) => void;
  onMapClick: () => void;
}

function MapController({
  flyTarget,
  onMapClick,
}: {
  flyTarget: FlyTarget | null;
  onMapClick: () => void;
}) {
  const map = useMap();

  // Garante cálculo correto de dimensões do container após montar
  useEffect(() => {
    map.invalidateSize();
    const timer = window.setTimeout(() => map.invalidateSize(), 250);
    return () => clearTimeout(timer);
  }, [map]);

  useEffect(() => {
    if (flyTarget) {
      const targetZoom = flyTarget.zoom ?? Math.max(map.getZoom(), 14);
      map.flyTo([flyTarget.pos.lat, flyTarget.pos.lng], targetZoom, { duration: 0.7 });
    }
  }, [map, flyTarget]);

  useEffect(() => {
    map.on('click', onMapClick);
    return () => {
      map.off('click', onMapClick);
    };
  }, [map, onMapClick]);

  return null;
}

export function MapView({
  pins,
  selectedId,
  exploredIds,
  userPos,
  radarCenter,
  proximityFilter,
  sonarPulseKey,
  flyTarget,
  gpsLoading,
  gpsActive,
  gpsBlocked,
  isDaytime,
  onRequestGps,
  onSelectPin,
  onMapClick,
}: Props) {
  return (
    <div
      className={`relative h-full w-full ${isDaytime ? 'map-day' : ''}`}
      style={{ height: '100%', width: '100%' }}
    >
      <MapContainer
        center={[RECIFE_CENTER.lat, RECIFE_CENTER.lng]}
        zoom={13}
        minZoom={10}
        maxZoom={18}
        zoomControl={false}
        style={{ height: '100%', width: '100%' }}
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapController flyTarget={flyTarget} onMapClick={onMapClick} />

        {/* Raio do filtro de proximidade de 10 km */}
        {proximityFilter && (
          <Circle
            center={[radarCenter.lat, radarCenter.lng]}
            radius={PROXIMITY_RADIUS_M}
            pathOptions={{
              color: '#39ff14',
              weight: 1.5,
              dashArray: '6 6',
              fillColor: '#39ff14',
              fillOpacity: 0.05,
            }}
            interactive={false}
          />
        )}

        {/* Marcador exclusivo da posição real do usuário */}
        {userPos && (
          <Marker position={[userPos.lat, userPos.lng]} icon={createUserGpsIcon()}>
            <Tooltip direction="top" offset={[0, -14]} className="gps-tooltip">
              SINAL LOCAL (VOCÊ)
            </Tooltip>
          </Marker>
        )}

        {/* Marcadores de ocorrências / avistamentos */}
        {pins.map((pin) => (
          <Marker
            key={`${pin.id}-${pin.id === selectedId}-${exploredIds.has(pin.id)}-${!!pin.neutralized}`}
            position={[pin.lat, pin.lng]}
            icon={createSpiderIcon(pin.type, pin.id === selectedId, exploredIds.has(pin.id), !!pin.neutralized)}
            eventHandlers={{
              click: () => onSelectPin(pin),
            }}
          />
        ))}
      </MapContainer>

      {/* Pulso circular verde disparado ao tocar no radar */}
      {sonarPulseKey > 0 && (
        <div
          key={sonarPulseKey}
          aria-hidden
          className="animate-sonar-wave pointer-events-none absolute left-1/2 top-1/2 z-[1040] h-[85vmin] w-[85vmin] rounded-full border-2 border-[#39ff14]"
          style={{
            background: 'radial-gradient(circle, rgba(57,255,20,0) 55%, rgba(57,255,20,0.22) 100%)',
          }}
        />
      )}

      {/* Botão de GPS no canto superior direito do mapa */}
      <button
        type="button"
        onClick={onRequestGps}
        aria-label="Centralizar na minha posição GPS"
        className={`absolute right-3 top-3 z-[1060] flex items-center gap-1.5 border px-2.5 py-2 font-pixel text-[7px] shadow-md transition-colors active:translate-y-0.5 sm:right-6 ${
          gpsActive
            ? 'border-[#00f0ff] bg-[#0a1e38]/95 text-[#00f0ff] shadow-[0_0_10px_rgba(0,240,255,0.4)]'
            : gpsBlocked
              ? 'border-[#ff2e4d] bg-[#0a1e38]/95 text-[#ff2e4d]'
              : 'border-[#3ab8ff] bg-[#0a1e38]/95 text-[#3ab8ff]'
        }`}
      >
        <span
          className={`inline-block h-2 w-2 ${
            gpsLoading
              ? 'animate-blink bg-[#ffb703]'
              : gpsActive
                ? 'bg-[#00f0ff]'
                : gpsBlocked
                  ? 'bg-[#ff2e4d]'
                  : 'bg-[#39ff14]'
          }`}
        />
        {gpsLoading ? 'BUSCANDO...' : gpsActive ? 'GPS: ON' : 'GPS'}
      </button>

      {/* Aviso discreto quando o navegador/iframe bloqueia a geolocalização */}
      {gpsBlocked && (
        <div className="pointer-events-none absolute bottom-3 left-3 z-[1060] max-w-[230px] border border-[#ff2e4d]/80 bg-[#050b14]/90 px-2.5 py-1.5 font-mono-tech text-[10px] leading-snug text-[#ff8fa3] sm:left-6">
          GPS BLOQUEADO PELO NAVEGADOR — ATIVE A PERMISSÃO DE LOCALIZAÇÃO
        </div>
      )}

      {/* Legenda compacta no canto superior esquerdo */}
      <div className="pointer-events-none absolute left-3 top-3 z-[1060] flex flex-col gap-1 border border-[#1e4b85] bg-[#050b14]/85 px-2 py-1.5 font-mono-tech text-[9px] sm:left-6">
        <span className="flex items-center gap-1.5 text-[#39ff14]">
          <span className="inline-block h-2 w-2 bg-[#39ff14]" /> Confirmado / Cosplay
        </span>
        <span className="flex items-center gap-1.5 text-[#3ab8ff]">
          <span className="inline-block h-2 w-2 bg-[#3ab8ff]" /> Arte / Temático
        </span>
        <span className="flex items-center gap-1.5 text-[#ff2e4d]">
          <span className="inline-block h-2 w-2 bg-[#ff2e4d]" /> Rumor / Combate
        </span>
        <span className="mt-0.5 border-t border-[#1e4b85] pt-1 text-[#7ea8d6]">
          {isDaytime ? '☀ MODO DIA (06h–18h)' : '☾ MODO NOITE (18h–06h)'}
        </span>
      </div>
    </div>
  );
}
