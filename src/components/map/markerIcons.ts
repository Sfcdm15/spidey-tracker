import L from 'leaflet';
import { CATEGORY_COLOR, TYPE_META, type PinType } from '../../data/mockData';

/**
 * Ícones customizados de aranha em SVG pixel art (grade 16×16):
 * - Verde (#39ff14): confirmado / cosplay
 * - Azul (#3ab8ff): arte urbana / ponto temático
 * - Vermelha pulsante (#ff2e4d): rumor ou ocorrência de combate ativa
 */
function spiderSvg(color: string, size: number, isCombat: boolean): string {
  const accent = isCombat ? '#ffb703' : '#050b14';
  return `
    <svg viewBox="0 0 16 16" width="${size}" height="${size}" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">
      <!-- Borda/sombra preta para leitura no mapa escuro -->
      <rect x="6" y="3" width="4" height="10" fill="#050b14" />
      <rect x="5" y="5" width="6" height="6" fill="#050b14" />
      <!-- Pernas esquerda -->
      <rect x="3" y="2" width="2" height="2" fill="${color}" />
      <rect x="5" y="4" width="1" height="2" fill="${color}" />
      <rect x="1" y="5" width="2" height="2" fill="${color}" />
      <rect x="3" y="6" width="2" height="1" fill="${color}" />
      <rect x="1" y="9" width="2" height="2" fill="${color}" />
      <rect x="3" y="9" width="2" height="1" fill="${color}" />
      <rect x="3" y="12" width="2" height="2" fill="${color}" />
      <rect x="5" y="11" width="1" height="2" fill="${color}" />
      <!-- Pernas direita -->
      <rect x="11" y="2" width="2" height="2" fill="${color}" />
      <rect x="10" y="4" width="1" height="2" fill="${color}" />
      <rect x="13" y="5" width="2" height="2" fill="${color}" />
      <rect x="11" y="6" width="2" height="1" fill="${color}" />
      <rect x="13" y="9" width="2" height="2" fill="${color}" />
      <rect x="11" y="9" width="2" height="1" fill="${color}" />
      <rect x="11" y="12" width="2" height="2" fill="${color}" />
      <rect x="10" y="11" width="1" height="2" fill="${color}" />
      <!-- Corpo -->
      <rect x="7" y="4" width="2" height="2" fill="${color}" />
      <rect x="6" y="6" width="4" height="5" fill="${color}" />
      <rect x="7" y="11" width="2" height="1" fill="${color}" />
      <!-- Olhos / emblema -->
      <rect x="7" y="7" width="2" height="2" fill="${accent}" />
    </svg>
  `;
}

export function createSpiderIcon(
  type: PinType,
  selected: boolean,
  explored: boolean,
  neutralized = false,
): L.DivIcon {
  const category = neutralized ? 'confirmed' : TYPE_META[type].category;
  const color = CATEGORY_COLOR[category];
  const pulsing = category === 'rumor' && !neutralized;
  const size = selected ? 42 : 32;

  return L.divIcon({
    className: 'spidey-marker',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `
      <div class="${pulsing ? 'marker-pulse' : ''}" style="position:relative;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;${
        selected ? `outline:2px solid ${color};background:rgba(5,11,20,0.85);` : ''
      }${explored && !selected ? 'opacity:0.88;' : ''}">
        ${spiderSvg(color, size - 4, type === 'combat' && !neutralized)}
      </div>
    `,
  });
}

export function createUserGpsIcon(): L.DivIcon {
  return L.divIcon({
    className: 'spidey-marker',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `
      <div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;">
        <span class="gps-pulse-ring" style="position:absolute;inset:2px;border-radius:9999px;border:2px solid #00f0ff;background:rgba(0,240,255,0.18);"></span>
        <span style="position:relative;width:10px;height:10px;border-radius:9999px;background:#00f0ff;border:2px solid #ffffff;box-shadow:0 0 10px #00f0ff;"></span>
      </div>
    `,
  });
}
