import { useState, type ChangeEvent } from 'react';
import { Circle, MapContainer, Marker, TileLayer, useMapEvents } from 'react-leaflet';
import {
  CATEGORY_COLOR,
  TYPE_META,
  type Pin,
  type PinType,
} from '../../data/mockData';
import { registerSighting } from '../../services/trackerService';
import { formatCoord, fuzzLocation, type LatLng } from '../../utils/geoFuzzy';
import { retroAudio } from '../../utils/retroAudio';
import { createSpiderIcon } from './markerIcons';

interface Props {
  initialCenter: LatLng;
  userId?: string;
  isDaytime?: boolean;
  onCancel: () => void;
  onSubmit: (pin: Pin) => void;
}

const CATEGORIES: { type: PinType; hint: string }[] = [
  { type: 'cosplay', hint: 'Sinal verde — avistamento confirmado' },
  { type: 'street-art', hint: 'Sinal azul — grafite, mural ou lambe' },
  { type: 'thematic', hint: 'Sinal azul — loja, banca ou ponto fã' },
  { type: 'rumor', hint: 'Sinal vermelho — relato não confirmado' },
  { type: 'combat', hint: 'Sinal vermelho — ocorrência ativa' },
];

function PointPicker({ onPick }: { onPick: (pos: LatLng) => void }) {
  useMapEvents({
    click(e) {
      retroAudio.click();
      onPick({ lat: e.latlng.lat, lng: e.latlng.lng });
    },
  });
  return null;
}

/** Fluxo de 3 passos (+ REGISTRAR): 1) Categoria, 2) Foto local, 3) Ponto com geoFuzzy 150–300 m. */
export function RegisterModal({ initialCenter, userId, isDaytime = false, onCancel, onSubmit }: Props) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [type, setType] = useState<PinType>('cosplay');
  const [title, setTitle] = useState('');
  const [neighborhood, setNeighborhood] = useState('Boa Vista');
  const [description, setDescription] = useState('');
  const [photo, setPhoto] = useState<string | undefined>(undefined);
  const [photoFile, setPhotoFile] = useState<File | undefined>(undefined);
  const [publishing, setPublishing] = useState(false);
  const [pickedPos, setPickedPos] = useState<LatLng>(initialCenter);
  const [fuzzyPreview, setFuzzyPreview] = useState(() =>
    fuzzLocation(initialCenter.lat, initialCenter.lng),
  );

  const handleFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhoto(reader.result);
        retroAudio.confirm();
      }
    };
    reader.readAsDataURL(file);
  };

  const selectPosition = (pos: LatLng) => {
    setPickedPos(pos);
    setFuzzyPreview(fuzzLocation(pos.lat, pos.lng));
  };

  const handlePublish = async () => {
    if (publishing) return;
    setPublishing(true);
    try {
      const fallbackTitle = title.trim() || TYPE_META[type].label;
      const newPin = await registerSighting({
        userId,
        type,
        title: fallbackTitle,
        neighborhood: neighborhood.trim() || 'Recife',
        description:
          description.trim() ||
          `Registro enviado pela rede local (desvio de privacidade: ${fuzzyPreview.offsetMeters} m).`,
        rawLat: pickedPos.lat,
        rawLng: pickedPos.lng,
        photoSource: photoFile ?? photo,
      });
      retroAudio.confirm();
      onSubmit(newPin);
    } finally {
      setPublishing(false);
    }
  };

  const color = CATEGORY_COLOR[TYPE_META[type].category];

  return (
    <div className="flex h-full flex-col bg-[#050b14]">
      {/* Cabeçalho do fluxo */}
      <div className="flex items-center justify-between border-b-2 border-[#1e4b85] bg-[#0a1e38] px-3 py-2.5">
        <div>
          <p className="font-pixel text-[8px] text-[#39ff14]">+ REGISTRAR SINAL</p>
          <p className="mt-1 font-mono-tech text-[11px] text-[#7ea8d6]">PASSO {step} DE 3</p>
        </div>
        <button
          type="button"
          onClick={() => {
            retroAudio.click();
            onCancel();
          }}
          className="border border-[#ff2e4d] px-2 py-1 font-pixel text-[7px] text-[#ff2e4d]"
        >
          CANCELAR
        </button>
      </div>

      {/* Barra de progresso */}
      <div className="grid grid-cols-3 gap-1 bg-[#0a1e38] px-3 pb-2">
        {[1, 2, 3].map((n) => (
          <div key={n} className={`h-1.5 ${n <= step ? 'bg-[#39ff14]' : 'bg-[#13335c]'}`} />
        ))}
      </div>

      {/* Conteúdo do passo atual */}
      <div className="min-h-0 flex-1 overflow-y-auto p-3 no-scrollbar">
        {step === 1 && (
          <div className="mx-auto max-w-md space-y-3">
            <p className="font-pixel text-[8px] text-[#3ab8ff]">1. SELECIONE A CATEGORIA</p>

            <div className="space-y-2">
              {CATEGORIES.map((c) => {
                const cColor = CATEGORY_COLOR[TYPE_META[c.type].category];
                const active = c.type === type;
                return (
                  <button
                    key={c.type}
                    type="button"
                    onClick={() => {
                      retroAudio.click();
                      setType(c.type);
                    }}
                    className={`flex w-full items-center justify-between border p-2.5 text-left ${
                      active ? 'bg-[#0a1e38]' : 'border-[#1e4b85] bg-[#081529]'
                    }`}
                    style={{ borderColor: active ? cColor : undefined }}
                  >
                    <div>
                      <p className="font-pixel text-[8px]" style={{ color: cColor }}>
                        {TYPE_META[c.type].label}
                      </p>
                      <p className="mt-1 font-mono-tech text-[11px] text-[#9ec5eb]">{c.hint}</p>
                    </div>
                    <span className="font-pixel text-[10px]" style={{ color: cColor }}>
                      {active ? '●' : '○'}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2 pt-1">
              <label className="block font-mono-tech text-[11px] text-[#7ea8d6]">
                TÍTULO DO AVISTAMENTO
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={60}
                  placeholder="Ex: Cosplay perto da Ponte Maurício de Nassau"
                  className="mt-1 w-full border border-[#1e4b85] bg-[#081529] px-2.5 py-2 font-mono-tech text-xs text-white outline-none focus:border-[#39ff14]"
                />
              </label>

              <label className="block font-mono-tech text-[11px] text-[#7ea8d6]">
                BAIRRO
                <input
                  value={neighborhood}
                  onChange={(e) => setNeighborhood(e.target.value)}
                  maxLength={40}
                  className="mt-1 w-full border border-[#1e4b85] bg-[#081529] px-2.5 py-2 font-mono-tech text-xs text-white outline-none focus:border-[#39ff14]"
                />
              </label>

              <label className="block font-mono-tech text-[11px] text-[#7ea8d6]">
                DESCRIÇÃO RÁPIDA
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                  maxLength={160}
                  placeholder="Detalhes visuais ou contexto..."
                  className="mt-1 w-full border border-[#1e4b85] bg-[#081529] px-2.5 py-2 font-mono-tech text-xs text-white outline-none focus:border-[#39ff14]"
                />
              </label>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="mx-auto max-w-md space-y-4">
            <p className="font-pixel text-[8px] text-[#3ab8ff]">2. EVIDÊNCIA FOTOGRÁFICA (LOCAL)</p>
            <p className="font-mono-tech text-xs leading-relaxed text-[#9ec5eb]">
              Selecione uma imagem do aparelho para pré-visualizar no dossiê do pino. Na Fase 1 a foto fica apenas no seu dispositivo.
            </p>

            <label className="flex cursor-pointer flex-col items-center justify-center border-2 border-dashed border-[#3ab8ff] bg-[#081529] p-5 text-center hover:bg-[#0a1e38]">
              <span className="font-pixel text-[8px] text-[#3ab8ff]">
                {photo ? 'TROCAR IMAGEM' : 'ESCOLHER FOTO DO APARELHO'}
              </span>
              <span className="mt-2 font-mono-tech text-[11px] text-[#7ea8d6]">PNG, JPG ou WebP</span>
              <input type="file" accept="image/*" onChange={handleFile} className="hidden" />
            </label>

            {photo ? (
              <div className="space-y-2 border border-[#39ff14] bg-[#081529] p-2">
                <img src={photo} alt="Pré-visualização" className="h-44 w-full object-cover" />
                <div className="flex items-center justify-between font-mono-tech text-[11px]">
                  <span className="text-[#39ff14]">✔ Preview carregado</span>
                  <button
                    type="button"
                    onClick={() => {
                      retroAudio.click();
                      setPhoto(undefined);
                      setPhotoFile(undefined);
                    }}
                    className="text-[#ff2e4d]"
                  >
                    Remover
                  </button>
                </div>
              </div>
            ) : (
              <div className="border border-[#1e4b85] bg-[#081529] p-3 font-mono-tech text-[11px] text-[#7ea8d6]">
                Sem foto anexada — será usado o cartão tático padrão da categoria.
              </div>
            )}
          </div>
        )}

        {step === 3 && (
          <div className="mx-auto flex h-full max-w-md flex-col gap-3">
            <div>
              <p className="font-pixel text-[8px] text-[#3ab8ff]">3. MARCAR PONTO NO MAPA</p>
              <p className="mt-1 font-mono-tech text-[11px] text-[#9ec5eb]">
                Toque no mapa para escolher o local. O sistema aplica automaticamente o desvio{' '}
                <span className="text-[#39ff14]">geoFuzzy (150–300 m)</span> antes de publicar.
              </p>
            </div>

            <div className={`relative h-56 w-full shrink-0 overflow-hidden border-2 border-[#1e4b85] sm:h-64 ${isDaytime ? 'map-day' : ''}`}>
              <MapContainer
                center={[pickedPos.lat, pickedPos.lng]}
                zoom={14}
                zoomControl={false}
                className="h-full w-full"
              >
                <TileLayer
                  attribution="&copy; OpenStreetMap"
                  url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <PointPicker onPick={selectPosition} />
                <Circle
                  center={[pickedPos.lat, pickedPos.lng]}
                  radius={300}
                  pathOptions={{
                    color: '#39ff14',
                    weight: 1,
                    dashArray: '4 4',
                    fillColor: '#39ff14',
                    fillOpacity: 0.08,
                  }}
                />
                <Marker
                  position={[fuzzyPreview.lat, fuzzyPreview.lng]}
                  icon={createSpiderIcon(type, true, false)}
                />
              </MapContainer>
            </div>

            <div className="space-y-1 border border-[#1e4b85] bg-[#081529] p-2.5 font-mono-tech text-[11px]">
              <div className="flex justify-between">
                <span className="text-[#7ea8d6]">Ponto marcado:</span>
                <span className="text-white">{formatCoord(pickedPos)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#7ea8d6]">Posição publicada (fuzzy):</span>
                <span className="text-[#39ff14]">{formatCoord(fuzzyPreview)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#7ea8d6]">Desvio aplicado:</span>
                <span style={{ color }}>{fuzzyPreview.offsetMeters} m</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                retroAudio.click();
                selectPosition(pickedPos);
              }}
              className="border border-[#3ab8ff] py-1.5 font-pixel text-[7px] text-[#3ab8ff]"
            >
              ↻ RECALCULAR DESVIO ALEATÓRIO
            </button>
          </div>
        )}
      </div>

      {/* Rodapé de navegação entre passos */}
      <div className="flex gap-2 border-t-2 border-[#1e4b85] bg-[#0a1e38] p-2.5">
        {step > 1 && (
          <button
            type="button"
            onClick={() => {
              retroAudio.click();
              setStep((s) => (s === 3 ? 2 : 1));
            }}
            className="border border-[#3ab8ff] bg-[#050b14] px-4 py-2.5 font-pixel text-[8px] text-[#3ab8ff]"
          >
            ◀ VOLTAR
          </button>
        )}

        {step < 3 ? (
          <button
            type="button"
            onClick={() => {
              retroAudio.click();
              setStep((s) => (s === 1 ? 2 : 3));
            }}
            className="flex-1 border border-[#39ff14] bg-[#39ff14] py-2.5 font-pixel text-[8px] text-[#050b14]"
          >
            PRÓXIMO ▶
          </button>
        ) : (
          <button
            type="button"
            disabled={publishing}
            onClick={() => void handlePublish()}
            className="flex-1 border border-[#39ff14] bg-[#39ff14] py-2.5 font-pixel text-[8px] text-[#050b14] disabled:opacity-60"
          >
            {publishing ? 'ENVIANDO...' : '✔ PUBLICAR SINAL (+25 XP)'}
          </button>
        )}
      </div>
    </div>
  );
}
