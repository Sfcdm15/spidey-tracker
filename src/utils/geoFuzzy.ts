/**
 * Utilitários geográficos.
 * - fuzzLocation: desvio aleatório de 150 m–300 m para nunca publicar a posição exata.
 * - distanceMeters: distância haversine (usada no filtro de proximidade de 10 km).
 */
export interface LatLng {
  lat: number;
  lng: number;
}

export interface FuzzyOptions {
  minMeters?: number;
  maxMeters?: number;
  /** Semente opcional: mesma semente → mesmo desvio. */
  seed?: string;
}

const METERS_PER_DEG_LAT = 111_320;
const EARTH_RADIUS = 6_371_000;

/** PRNG determinístico (xmur3 + mulberry32). */
export function seededRandom(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function fuzzLocation(
  lat: number,
  lng: number,
  { minMeters = 150, maxMeters = 300, seed }: FuzzyOptions = {},
): LatLng & { offsetMeters: number } {
  const rand = seed ? seededRandom(seed) : Math.random;
  const bearing = rand() * Math.PI * 2;
  // sqrt → distribuição uniforme pela área do anel
  const distance = Math.sqrt(rand() * (maxMeters ** 2 - minMeters ** 2) + minMeters ** 2);

  const dLat = (distance * Math.cos(bearing)) / METERS_PER_DEG_LAT;
  const dLng = (distance * Math.sin(bearing)) / (METERS_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180));

  return { lat: lat + dLat, lng: lng + dLng, offsetMeters: Math.round(distance) };
}

export function distanceMeters(a: LatLng, b: LatLng): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS * Math.asin(Math.sqrt(h));
}

export function formatCoord({ lat, lng }: LatLng, digits = 4): string {
  const ns = lat < 0 ? 'S' : 'N';
  const ew = lng < 0 ? 'W' : 'E';
  return `${Math.abs(lat).toFixed(digits)}°${ns} ${Math.abs(lng).toFixed(digits)}°${ew}`;
}
