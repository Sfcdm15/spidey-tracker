import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(
  url &&
    anonKey &&
    url.startsWith('http') &&
    !url.includes('seu-projeto.supabase.co') &&
    !anonKey.includes('sua-anon-key-aqui') &&
    !anonKey.includes('sua_chave_anon_aqui'),
);

/**
 * Instância única do client Supabase.
 * Fica `null` quando as variáveis de ambiente não estão configuradas,
 * permitindo que o app rode 100% em modo offline/mock sem erros.
 */
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url!, anonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;
