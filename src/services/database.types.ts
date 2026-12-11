export type DbCategory = 'confirmed' | 'art' | 'rumor' | 'combat' | 'live_cosplay';
export type DbSightingStatus = 'pending' | 'approved' | 'flagged' | 'neutralized';
export type DbRole = 'user' | 'cosplayer' | 'mod' | 'admin';

export interface ProfileRow {
  id: string;
  username: string;
  xp: number;
  rank: string;
  role: DbRole;
  trust_level: number;
  is_banned: boolean;
  created_at: string;
}

export interface SightingRow {
  id: string;
  user_id: string | null;
  category: DbCategory;
  threat_level: 1 | 2 | 3;
  title: string;
  description: string | null;
  neighborhood: string | null;
  photo_url: string | null;
  lat_fuzzy: number;
  lng_fuzzy: number;
  status: DbSightingStatus;
  confirmations_count: number;
  expires_at: string | null;
  created_at: string;
}

export interface SightingConfirmationRow {
  user_id: string;
  sighting_id: string;
  created_at: string;
}

export interface EncounterCompletionRow {
  user_id: string;
  sighting_id: string;
  score: number;
  xp_earned: number;
  completed_at: string;
}

export interface ReportRow {
  id: string;
  target_type: 'sighting' | 'message';
  target_id: string;
  reporter_id: string | null;
  reason: string;
  status: 'open' | 'resolved';
  created_at: string;
}

export type RadioRoom = 'global' | 'cinema' | 'cosplay';

export interface RadioMessageRow {
  id: string;
  room: RadioRoom;
  user_id: string | null;
  username: string;
  rank: string;
  content: string;
  is_hidden: boolean;
  created_at: string;
}

export interface TickerAlertRow {
  id: string;
  message: string;
  is_active: boolean;
  created_at: string;
}

export interface DossierEntryRow {
  id: string;
  codename: string;
  section: 'villain' | 'variant';
  threat_level: string;
  summary: string;
  is_secret: boolean;
  unlock_xp: number;
}
