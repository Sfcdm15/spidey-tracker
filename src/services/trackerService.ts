import {
  ALERTS,
  MOCK_PINS,
  RADIO_INITIAL,
  XP,
  XP_BY_THREAT,
  getRank,
  type Pin,
  type PinType,
  type RadioMessage,
  type ThreatLevel,
} from '../data/mockData';
import { fuzzLocation } from '../utils/geoFuzzy';
import type {
  DbCategory,
  DossierEntryRow,
  ProfileRow,
  RadioMessageRow,
  RadioRoom,
  SightingRow,
  TickerAlertRow,
} from './database.types';
import { supabase } from './supabaseClient';

const PHOTO_BUCKET = 'sighting-photos';

const CATEGORY_TO_PIN_TYPE: Record<DbCategory, PinType> = {
  confirmed: 'cosplay',
  live_cosplay: 'cosplay',
  art: 'street-art',
  rumor: 'rumor',
  combat: 'combat',
};

const PIN_TYPE_TO_CATEGORY: Record<PinType, DbCategory> = {
  cosplay: 'confirmed',
  'street-art': 'art',
  thematic: 'art',
  rumor: 'rumor',
  combat: 'combat',
};

function generateCodename(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `OLHEIRO-#${num}`;
}

function formatRelativeTime(iso: string): string {
  const diffMin = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
  if (diffMin < 1) return 'agora';
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `há ${diffH} h`;
  return `há ${Math.floor(diffH / 24)} dias`;
}

export function rowToPin(row: SightingRow, completedCombatIds?: Set<string>): Pin {
  const threat = (row.threat_level ?? 1) as ThreatLevel;
  const completedByUser = completedCombatIds?.has(row.id) ?? false;
  return {
    id: row.id,
    title: row.title,
    type: CATEGORY_TO_PIN_TYPE[row.category] ?? 'rumor',
    lat: row.lat_fuzzy,
    lng: row.lng_fuzzy,
    neighborhood: row.neighborhood ?? 'Recife',
    description: row.description ?? '',
    confirmations: row.confirmations_count ?? 0,
    reportedAt: formatRelativeTime(row.created_at),
    threatLevel: threat,
    xpReward: XP_BY_THREAT[threat],
    photo: row.photo_url ?? undefined,
    neutralized: row.status === 'neutralized' || completedByUser,
  };
}

/**
 * Inicializa a sessão automaticamente via signInAnonymously() na primeira entrada
 * e cria/carrega o registro em `public.profiles` com codinome gerado (ex: "OLHEIRO-#4821").
 */
export async function initSessionAndProfile(): Promise<ProfileRow | null> {
  if (!supabase) return null;

  const { data: sessionData } = await supabase.auth.getSession();
  let userId = sessionData.session?.user?.id;

  if (!userId) {
    const { data: anonData, error: anonErr } = await supabase.auth.signInAnonymously();
    if (anonErr || !anonData.user) return null;
    userId = anonData.user.id;
  }

  const { data: existing } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (existing) return existing as ProfileRow;

  const codename = generateCodename();
  const { data: created, error } = await supabase
    .from('profiles')
    .insert({
      id: userId,
      username: codename,
      xp: 0,
      rank: getRank(0).title,
    })
    .select('*')
    .single();

  if (error) return null;
  return created as ProfileRow;
}

/** Personaliza o codinome do olheiro em `public.profiles`. */
export async function updateCodename(userId: string, username: string): Promise<ProfileRow | null> {
  if (!supabase) return null;
  const clean = username.trim().slice(0, 24);
  if (!clean) return null;

  const { data, error } = await supabase
    .from('profiles')
    .update({ username: clean })
    .eq('id', userId)
    .select('*')
    .single();

  if (error) return null;
  return data as ProfileRow;
}

/**
 * Busca todos os `sightings` aprovados e marca quais ocorrências de combate
 * o usuário atual já concluiu (`encounter_completions`), além das confirmações já feitas.
 */
export async function fetchSightingsWithUserState(userId?: string): Promise<{
  pins: Pin[];
  confirmedIds: Set<string>;
  completedIds: Set<string>;
  fromSupabase: boolean;
}> {
  if (!supabase) {
    return {
      pins: MOCK_PINS,
      confirmedIds: new Set(),
      completedIds: new Set(),
      fromSupabase: false,
    };
  }

  const [sightingsRes, completionsRes, confirmationsRes] = await Promise.all([
    supabase
      .from('sightings')
      .select('*')
      .in('status', ['approved', 'neutralized'])
      .order('created_at', { ascending: false })
      .limit(100),
    userId
      ? supabase.from('encounter_completions').select('sighting_id').eq('user_id', userId)
      : Promise.resolve({ data: [] as { sighting_id: string }[] }),
    userId
      ? supabase.from('sighting_confirmations').select('sighting_id').eq('user_id', userId)
      : Promise.resolve({ data: [] as { sighting_id: string }[] }),
  ]);

  if (sightingsRes.error || !sightingsRes.data) {
    return {
      pins: MOCK_PINS,
      confirmedIds: new Set(),
      completedIds: new Set(),
      fromSupabase: false,
    };
  }

  const completedIds = new Set(
    ((completionsRes.data ?? []) as { sighting_id: string }[]).map((r) => r.sighting_id),
  );
  const confirmedIds = new Set(
    ((confirmationsRes.data ?? []) as { sighting_id: string }[]).map((r) => r.sighting_id),
  );

  const rows = sightingsRes.data as SightingRow[];
  return {
    pins: rows.length > 0 ? rows.map((r) => rowToPin(r, completedIds)) : MOCK_PINS,
    confirmedIds,
    completedIds,
    fromSupabase: true,
  };
}

/**
 * Comprime uma imagem no navegador usando `<canvas>` (máx. 1080px, WebP qualidade 0.78).
 */
export async function compressPhotoToWebP(
  source: File | string,
  maxSide = 1080,
  quality = 0.78,
): Promise<Blob> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Falha ao carregar imagem para compressão'));
    if (typeof source === 'string') {
      el.src = source;
    } else {
      const reader = new FileReader();
      reader.onload = () => {
        el.src = String(reader.result);
      };
      reader.onerror = () => reject(new Error('Falha ao ler arquivo'));
      reader.readAsDataURL(source);
    }
  });

  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponível');
  ctx.drawImage(img, 0, 0, width, height);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Falha ao gerar WebP'));
      },
      'image/webp',
      quality,
    );
  });
}

export interface RegisterSightingInput {
  userId?: string;
  type: PinType;
  title: string;
  neighborhood: string;
  description: string;
  rawLat: number;
  rawLng: number;
  photoSource?: File | string;
}

/**
 * Registra novo avistamento:
 * - Comprime foto para WebP (máx. 1080px, qualidade 0.78) e envia ao bucket `sighting-photos`
 * - Aplica `geoFuzzy` (150m–300m) nas coordenadas
 * - Insere na tabela `sightings`
 */
export async function registerSighting(input: RegisterSightingInput): Promise<Pin> {
  const fuzzy = fuzzLocation(input.rawLat, input.rawLng, { minMeters: 150, maxMeters: 300 });
  const threat: ThreatLevel = input.type === 'combat' ? 2 : 1;

  let photoUrl: string | undefined = typeof input.photoSource === 'string' ? input.photoSource : undefined;

  if (supabase && input.userId) {
    if (input.photoSource) {
      try {
        const webpBlob = await compressPhotoToWebP(input.photoSource, 1080, 0.78);
        const path = `${input.userId}/${Date.now()}.webp`;
        const { error: uploadErr } = await supabase.storage
          .from(PHOTO_BUCKET)
          .upload(path, webpBlob, { contentType: 'image/webp', upsert: false });

        if (!uploadErr) {
          const { data: pub } = supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path);
          photoUrl = pub.publicUrl;
        }
      } catch {
        /* fallback mantém preview local se upload falhar */
      }
    }

    const { data, error } = await supabase
      .from('sightings')
      .insert({
        user_id: input.userId,
        category: PIN_TYPE_TO_CATEGORY[input.type],
        threat_level: threat,
        title: input.title,
        description: input.description,
        neighborhood: input.neighborhood,
        photo_url: photoUrl ?? null,
        lat_fuzzy: fuzzy.lat,
        lng_fuzzy: fuzzy.lng,
        status: 'approved',
      })
      .select('*')
      .single();

    if (!error && data) {
      return rowToPin(data as SightingRow);
    }
  }

  return {
    id: `pin-usr-${Date.now()}`,
    title: input.title,
    type: input.type,
    lat: fuzzy.lat,
    lng: fuzzy.lng,
    neighborhood: input.neighborhood,
    description: input.description,
    confirmations: 1,
    reportedAt: 'agora',
    threatLevel: threat,
    xpReward: XP_BY_THREAT[threat],
    photo: photoUrl,
    userCreated: true,
  };
}

/**
 * Registra voto "Eu Vi Também" em `sighting_confirmations` (1 por usuário por pino)
 * e soma +15 XP no perfil.
 */
export async function confirmSightingVote(
  sightingId: string,
  userId?: string,
): Promise<{ ok: boolean; xpAdded: number }> {
  if (!supabase || !userId) {
    return { ok: true, xpAdded: XP.CONFIRM };
  }

  const { error } = await supabase
    .from('sighting_confirmations')
    .insert({ sighting_id: sightingId, user_id: userId });

  if (error) return { ok: false, xpAdded: 0 };
  return { ok: true, xpAdded: XP.CONFIRM };
}

/**
 * Registra vitória no combate em `encounter_completions`.
 * Credita o `xpReward` da ocorrência apenas na primeira conclusão daquele pino.
 */
export async function completeCombatEncounter(
  sightingId: string,
  userId: string | undefined,
  score: number,
  xpReward: number,
): Promise<{ firstCompletion: boolean; xpAdded: number }> {
  if (!supabase || !userId) {
    return { firstCompletion: true, xpAdded: xpReward };
  }

  const { data: existing } = await supabase
    .from('encounter_completions')
    .select('sighting_id')
    .eq('user_id', userId)
    .eq('sighting_id', sightingId)
    .maybeSingle();

  if (existing) {
    return { firstCompletion: false, xpAdded: 0 };
  }

  const { error } = await supabase.from('encounter_completions').insert({
    user_id: userId,
    sighting_id: sightingId,
    score,
    xp_earned: xpReward,
  });

  if (error) return { firstCompletion: false, xpAdded: 0 };
  return { firstCompletion: true, xpAdded: xpReward };
}

/** Envia denúncia para `public.reports`. */
export async function submitReport(
  targetType: 'sighting' | 'message',
  targetId: string,
  reporterId: string | undefined,
  reason = 'Conteúdo impróprio ou sinal falso',
): Promise<boolean> {
  if (!supabase || !reporterId) return true;
  const { error } = await supabase.from('reports').insert({
    target_type: targetType,
    target_id: targetId,
    reporter_id: reporterId,
    reason,
  });
  return !error;
}

/** Inscreve-se em atualizações em tempo real na tabela `public.sightings`. */
export function subscribeToSightings(
  onChange: (pin: Pin) => void,
  completedIds?: Set<string>,
): () => void {
  if (!supabase) return () => {};

  const channel = supabase
    .channel('spidey-sightings-live')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'sightings' },
      (payload) => {
        const row = payload.new as SightingRow | undefined;
        if (row && (row.status === 'approved' || row.status === 'neutralized')) {
          onChange(rowToPin(row, completedIds));
        }
      },
    )
    .subscribe();

  return () => {
    void supabase?.removeChannel(channel);
  };
}

// ------------------------------------------------------------------ Letreiro
export async function fetchTickerAlerts(): Promise<string[]> {
  if (!supabase) return ALERTS;
  const { data, error } = await supabase
    .from('ticker_alerts')
    .select('*')
    .eq('is_active', true)
    .order('created_at', { ascending: false });

  if (error || !data || data.length === 0) return ALERTS;
  return (data as TickerAlertRow[]).map((a) => a.message);
}

export function subscribeToTickerAlerts(onChange: (alerts: string[]) => void): () => void {
  if (!supabase) return () => {};
  const channel = supabase
    .channel('spidey-ticker-live')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'ticker_alerts' },
      () => {
        void fetchTickerAlerts().then(onChange);
      },
    )
    .subscribe();

  return () => {
    void supabase?.removeChannel(channel);
  };
}

// ------------------------------------------------------------------ Rádio (Chat Tático)
function rowToRadioMsg(row: RadioMessageRow, currentUserId?: string): RadioMessage {
  const time = new Date(row.created_at).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return {
    id: row.id,
    from: `${row.username} (${row.rank})`,
    text: row.content,
    time,
    self: currentUserId ? row.user_id === currentUserId : false,
  };
}

export async function fetchRadioMessages(
  room: RadioRoom,
  currentUserId?: string,
): Promise<{ messages: RadioMessage[]; fromSupabase: boolean }> {
  if (!supabase) return { messages: RADIO_INITIAL, fromSupabase: false };

  const { data, error } = await supabase
    .from('radio_messages')
    .select('*')
    .eq('room', room)
    .eq('is_hidden', false)
    .order('created_at', { ascending: true })
    .limit(60);

  if (error || !data) return { messages: RADIO_INITIAL, fromSupabase: false };
  return {
    messages: (data as RadioMessageRow[]).map((r) => rowToRadioMsg(r, currentUserId)),
    fromSupabase: true,
  };
}

export async function sendRadioMessage(
  room: RadioRoom,
  userId: string,
  username: string,
  rank: string,
  content: string,
): Promise<RadioMessage | null> {
  if (!supabase) return null;
  const clean = content.trim().slice(0, 240);
  if (!clean) return null;

  const { data, error } = await supabase
    .from('radio_messages')
    .insert({
      room,
      user_id: userId,
      username,
      rank,
      content: clean,
    })
    .select('*')
    .single();

  if (error || !data) return null;
  return rowToRadioMsg(data as RadioMessageRow, userId);
}

export function subscribeToRadioMessages(
  room: RadioRoom,
  currentUserId: string | undefined,
  onNewMessage: (msg: RadioMessage) => void,
): () => void {
  if (!supabase) return () => {};

  const channel = supabase
    .channel(`spidey-radio-${room}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'radio_messages',
        filter: `room=eq.${room}`,
      },
      (payload) => {
        const row = payload.new as RadioMessageRow | undefined;
        if (row && !row.is_hidden) {
          onNewMessage(rowToRadioMsg(row, currentUserId));
        }
      },
    )
    .subscribe();

  return () => {
    void supabase?.removeChannel(channel);
  };
}

// ------------------------------------------------------------------ Dossiê
export async function fetchDossierEntries(): Promise<DossierEntryRow[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('dossier_entries')
    .select('*')
    .order('unlock_xp', { ascending: true });

  if (error || !data) return [];
  return data as DossierEntryRow[];
}

// ------------------------------------------------------------------ Admin (Cadeira do Operador)
export async function fetchAdminSightingsAndReports(): Promise<{
  sightings: SightingRow[];
  reportedIds: Set<string>;
}> {
  if (!supabase) return { sightings: [], reportedIds: new Set() };
  const [sRes, rRes] = await Promise.all([
    supabase.from('sightings').select('*').order('created_at', { ascending: false }).limit(50),
    supabase.from('reports').select('target_id').eq('target_type', 'sighting').eq('status', 'open'),
  ]);
  const sightings = (sRes.data ?? []) as SightingRow[];
  const reportedIds = new Set(((rRes.data ?? []) as { target_id: string }[]).map((r) => r.target_id));
  return { sightings, reportedIds };
}

export async function adminUpdateSighting(
  id: string,
  patch: Partial<Pick<SightingRow, 'status' | 'threat_level'>>,
): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.from('sightings').update(patch).eq('id', id);
  return !error;
}

export async function adminCreateDrop(input: {
  userId: string;
  title: string;
  neighborhood: string;
  description: string;
  category: DbCategory;
  threatLevel: ThreatLevel;
  lat: number;
  lng: number;
}): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.from('sightings').insert({
    user_id: input.userId,
    category: input.category,
    threat_level: input.threatLevel,
    title: input.title,
    description: input.description,
    neighborhood: input.neighborhood,
    lat_fuzzy: input.lat,
    lng_fuzzy: input.lng,
    status: 'approved',
  });
  return !error;
}

export async function adminFetchAllTickerAlerts(): Promise<TickerAlertRow[]> {
  if (!supabase) return [];
  const { data } = await supabase
    .from('ticker_alerts')
    .select('*')
    .order('created_at', { ascending: false });
  return (data ?? []) as TickerAlertRow[];
}

export async function adminAddTickerAlert(message: string): Promise<TickerAlertRow | null> {
  if (!supabase) return null;
  const clean = message.trim();
  if (!clean) return null;
  const { data, error } = await supabase
    .from('ticker_alerts')
    .insert({ message: clean, is_active: true })
    .select('*')
    .single();
  if (error || !data) return null;
  return data as TickerAlertRow;
}

export async function adminToggleTickerAlert(id: string, isActive: boolean): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.from('ticker_alerts').update({ is_active: isActive }).eq('id', id);
  return !error;
}
