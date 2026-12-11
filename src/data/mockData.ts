/**
 * Dados mockados da Fase 1 (serão substituídos pelo Supabase na Fase 3).
 * Coordenadas já representam posições "publicadas" (com desvio aplicado).
 */

export type PinCategory = 'confirmed' | 'art' | 'rumor';
export type PinType = 'cosplay' | 'street-art' | 'thematic' | 'rumor' | 'combat';
export type ThreatLevel = 1 | 2 | 3;

export const XP_BY_THREAT: Record<ThreatLevel, number> = {
  1: 150,
  2: 250,
  3: 400,
};

export const THREAT_ROMAN: Record<ThreatLevel, string> = {
  1: 'I',
  2: 'II',
  3: 'III',
};

export interface Pin {
  id: string;
  title: string;
  type: PinType;
  lat: number;
  lng: number;
  neighborhood: string;
  description: string;
  confirmations: number;
  reportedAt: string;
  threatLevel?: ThreatLevel;
  xpReward?: number;
  /** dataURL da foto enviada pelo usuário (pinos criados localmente). */
  photo?: string;
  userCreated?: boolean;
  /** Marcado como neutralizado após vencer o mini-game de combate (Fase 2). */
  neutralized?: boolean;
}

export interface DossierEntry {
  id: string;
  codename: string;
  subject: string;
  status: 'ATIVO' | 'MONITORADO' | 'DESAPARECIDO' | 'CLASSIFICADO' | 'BLOQUEADO';
  threat: 1 | 2 | 3;
  area: string;
  lastSeen: string;
  summary: string;
  tags: string[];
  /** Fichas bloqueadas: XP mínimo para liberar. */
  locked?: { requiredXp: number; reason: string };
}

export interface RadioMessage {
  id: string;
  from: string;
  text: string;
  time: string;
  self?: boolean;
}

export const RECIFE_CENTER = { lat: -8.0578, lng: -34.8829 };
export const PROXIMITY_RADIUS_M = 10_000;

export const TYPE_META: Record<PinType, { label: string; category: PinCategory }> = {
  cosplay: { label: 'COSPLAY CONFIRMADO', category: 'confirmed' },
  'street-art': { label: 'ARTE URBANA', category: 'art' },
  thematic: { label: 'PONTO TEMÁTICO', category: 'art' },
  rumor: { label: 'RUMOR', category: 'rumor' },
  combat: { label: 'OCORRÊNCIA DE COMBATE', category: 'rumor' },
};

export const CATEGORY_COLOR: Record<PinCategory, string> = {
  confirmed: '#39ff14',
  art: '#3ab8ff',
  rumor: '#ff2e4d',
};

export const MOCK_PINS: Pin[] = [
  {
    id: 'pin-01',
    title: 'Cosplay do Aranha no Marco Zero',
    type: 'cosplay',
    lat: -8.0628,
    lng: -34.8716,
    neighborhood: 'Recife Antigo',
    description: 'Cosplayer posando para fotos com crianças perto da Rosa dos Ventos. Traje clássico vermelho e azul.',
    confirmations: 14,
    reportedAt: 'há 12 min',
  },
  {
    id: 'pin-02',
    title: 'Mural "Teia do Capibaribe"',
    type: 'street-art',
    lat: -8.0602,
    lng: -34.8893,
    neighborhood: 'Boa Vista',
    description: 'Grafite gigante de uma teia ligando as pontes do rio. Melhor visto ao entardecer.',
    confirmations: 32,
    reportedAt: 'há 2 dias',
  },
  {
    id: 'pin-03',
    title: 'Banca de quadrinhos temática',
    type: 'thematic',
    lat: -8.0465,
    lng: -34.8979,
    neighborhood: 'Graças',
    description: 'Banca decorada com teias e máscaras. O dono troca gibis antigos aos sábados.',
    confirmations: 9,
    reportedAt: 'há 5 dias',
  },
  {
    id: 'pin-04',
    title: 'Vulto escalando prédio na orla',
    type: 'rumor',
    lat: -8.1122,
    lng: -34.8932,
    neighborhood: 'Boa Viagem',
    description: 'Moradores relatam alguém subindo pela fachada às 2h da manhã. Nenhuma foto nítida ainda.',
    confirmations: 3,
    reportedAt: 'há 40 min',
    threatLevel: 1,
    xpReward: 150,
  },
  {
    id: 'pin-05',
    title: 'Assalto interrompido no Derby',
    type: 'combat',
    lat: -8.0569,
    lng: -34.9004,
    neighborhood: 'Derby',
    description: 'Testemunhas falam de dois suspeitos presos em "fios brancos" perto da praça. Ocorrência ativa.',
    confirmations: 6,
    reportedAt: 'há 4 min',
    threatLevel: 2,
    xpReward: 250,
  },
  {
    id: 'pin-06',
    title: 'Mini-aranhas no Parque da Jaqueira',
    type: 'cosplay',
    lat: -8.0368,
    lng: -34.9036,
    neighborhood: 'Jaqueira',
    description: 'Encontro de cosplay infantil no parque. Fantasias caseiras incríveis!',
    confirmations: 21,
    reportedAt: 'há 1 h',
  },
  {
    id: 'pin-07',
    title: 'Lambe-lambe da teia no Alto da Sé',
    type: 'street-art',
    lat: -8.0142,
    lng: -34.8509,
    neighborhood: 'Olinda — Alto da Sé',
    description: 'Série de lambe-lambes com o símbolo da aranha espalhados pelas ladeiras.',
    confirmations: 11,
    reportedAt: 'há 3 dias',
  },
  {
    id: 'pin-08',
    title: 'Confronto de gangue em Candeias',
    type: 'combat',
    lat: -8.1955,
    lng: -34.9196,
    neighborhood: 'Jaboatão — Candeias',
    description: 'Gangue do Mangue cercando comerciantes. Presença do Líder Blindado confirmada.',
    confirmations: 4,
    reportedAt: 'há 9 min',
    threatLevel: 3,
    xpReward: 400,
  },
];

export const DOSSIER: DossierEntry[] = [
  {
    id: 'ds-01',
    codename: 'ARANHA DO CAPIBARIBE',
    subject: 'Vigilante não identificado',
    status: 'ATIVO',
    threat: 1,
    area: 'Centro / Boa Vista',
    lastSeen: 'Hoje, 01:48',
    summary: 'Avistado pulando entre as pontes. Ajuda moradores e desaparece antes da polícia chegar.',
    tags: ['Aliado?', 'Acrobata', 'Noturno'],
  },
  {
    id: 'ds-02',
    codename: 'GANGUE DO MANGUE',
    subject: 'Grupo organizado',
    status: 'MONITORADO',
    threat: 2,
    area: 'Jaboatão / Imbiribeira',
    lastSeen: 'Hoje, 02:20',
    summary: 'Extorsão de comerciantes da orla. Usam motos sem placa e símbolo de caranguejo.',
    tags: ['Extorsão', 'Motos', 'Grupo'],
  },
  {
    id: 'ds-03',
    codename: 'GRAFITEIRO FANTASMA',
    subject: 'Artista anônimo',
    status: 'ATIVO',
    threat: 1,
    area: 'Olinda / Recife Antigo',
    lastSeen: 'Ontem, 23:10',
    summary: 'Deixa murais com teias em locais impossíveis de alcançar. Ninguém nunca o viu trabalhando.',
    tags: ['Arte urbana', 'Mistério'],
  },
  {
    id: 'ds-04',
    codename: 'O CARANGUEJO',
    subject: 'Líder criminoso',
    status: 'DESAPARECIDO',
    threat: 3,
    area: 'Porto do Recife',
    lastSeen: '28/11 — Cais',
    summary: 'Suposto líder da Gangue do Mangue. Armadura improvisada com pinças hidráulicas.',
    tags: ['Blindado', 'Força', 'Prioridade'],
  },
  {
    id: 'ds-05',
    codename: 'ARQUIVO 0x05',
    subject: '██████ ██████',
    status: 'CLASSIFICADO',
    threat: 3,
    area: '████████',
    lastSeen: '██/██',
    summary: 'Conteúdo restrito.',
    tags: ['████'],
    locked: { requiredXp: 100, reason: 'Requer patente NÍVEL 2' },
  },
  {
    id: 'ds-06',
    codename: 'PROJETO MANGUE-TEIA',
    subject: '██████████',
    status: 'BLOQUEADO',
    threat: 3,
    area: '████████',
    lastSeen: '██/██',
    summary: 'Conteúdo restrito.',
    tags: ['████'],
    locked: { requiredXp: 250, reason: 'Requer patente NÍVEL 3' },
  },
];

export const ALERTS: string[] = [
  '▲ ALERTA: Ocorrência de combate ativa no Derby',
  '◉ Maré alta prevista para 04:12 — cuidado nas pontes',
  '✦ Encontro de cosplay no Parque da Jaqueira neste sábado',
  '⚡ Queda de energia parcial em Boa Viagem',
  '☂ Previsão: chuva fraca, 24°C — telhados escorregadios',
  '◆ Gangue do Mangue vista em Candeias',
  '⌖ Lembrete: posições publicadas têm desvio de 150–300 m',
];

export const RADIO_INITIAL: RadioMessage[] = [
  { id: 'r1', from: 'CENTRAL', text: 'Rede da Teia online. Canal 7 criptografado.', time: '02:01' },
  { id: 'r2', from: 'OLHEIRO-12', text: 'Confirmo cosplay no Marco Zero, tá cheio de criança tirando foto 😄', time: '02:07' },
  { id: 'r3', from: 'OLHEIRO-04', text: 'Barulho estranho no Derby, alguém mais perto?', time: '02:15' },
  { id: 'r4', from: 'CENTRAL', text: 'Ocorrência marcada em vermelho. Não se aproximem sozinhos.', time: '02:16' },
];

export const RADIO_REPLIES: string[] = [
  'Copiado, olheiro. Mantenha distância segura.',
  'QSL. Registro recebido na Central.',
  'Entendido. Atualizando o mapa.',
  'Boa! +XP para quem confirmar no local.',
  'Recebido. Lembre-se: nunca publique sua posição exata.',
];

export const RADIO_CHATTER: { from: string; text: string }[] = [
  { from: 'OLHEIRO-09', text: 'Mural novo em Casa Forte? Alguém confirma?' },
  { from: 'CENTRAL', text: 'Sincronizando sinais da rede...' },
  { from: 'OLHEIRO-21', text: 'Chuva apertando em Boa Viagem.' },
  { from: 'OLHEIRO-04', text: 'Derby calmo agora. Viaturas no local.' },
];

export interface Rank {
  title: string;
  level: number;
  minXp: number;
}

export const RANKS: Rank[] = [
  { title: 'Cidadão Comum', level: 1, minXp: 0 },
  { title: 'Fotógrafo Freelancer', level: 2, minXp: 200 },
  { title: 'Olheiro da Teia', level: 3, minXp: 600 },
  { title: 'Operador da Cadeira', level: 4, minXp: 1500 },
];

export function getRank(xp: number): Rank & { next?: Rank } {
  let idx = 0;
  RANKS.forEach((r, i) => {
    if (xp >= r.minXp) idx = i;
  });
  return { ...RANKS[idx], next: RANKS[idx + 1] };
}

export const XP = {
  EXPLORE: 5,
  CONFIRM: 15,
  REGISTER: 25,
  COMBAT: 150,
} as const;
