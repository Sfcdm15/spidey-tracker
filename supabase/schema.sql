-- Spidey Tracker · Fase 3 (Supabase PostgreSQL + RLS + Triggers)
-- Execute este script no SQL Editor do seu projeto Supabase.

-- 1. Perfis dos Olheiros
create table if not exists public.profiles (
  id uuid references auth.users on delete cascade primary key,
  username text unique not null,
  xp int default 0 not null,
  rank text default 'Cidadão Comum' not null,
  role text default 'user' check (role in ('user', 'cosplayer', 'mod', 'admin')),
  trust_level int default 0 not null,
  is_banned boolean default false not null,
  created_at timestamptz default now()
);

-- 2. Avistamentos e Ocorrências no Mapa
create table if not exists public.sightings (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles(id) on delete set null,
  category text not null check (category in ('confirmed', 'art', 'rumor', 'combat', 'live_cosplay')),
  threat_level int default 1 check (threat_level between 1 and 3),
  title text not null,
  description text,
  neighborhood text,
  photo_url text,
  lat_fuzzy double precision not null,
  lng_fuzzy double precision not null,
  status text default 'approved' check (status in ('pending', 'approved', 'flagged', 'neutralized')),
  confirmations_count int default 0 not null,
  expires_at timestamptz,
  created_at timestamptz default now()
);

-- 3. Votos "Eu Vi Também" (1 por usuário por pino)
create table if not exists public.sighting_confirmations (
  user_id uuid references public.profiles(id) on delete cascade,
  sighting_id uuid references public.sightings(id) on delete cascade,
  created_at timestamptz default now(),
  primary key (user_id, sighting_id)
);

-- 4. Registro de Combates Vencidos (evita farm infinito de XP)
create table if not exists public.encounter_completions (
  user_id uuid references public.profiles(id) on delete cascade,
  sighting_id uuid references public.sightings(id) on delete cascade,
  score int default 0,
  xp_earned int default 0,
  completed_at timestamptz default now(),
  primary key (user_id, sighting_id)
);

-- 5. Denúncias da Comunidade
create table if not exists public.reports (
  id uuid default gen_random_uuid() primary key,
  target_type text not null check (target_type in ('sighting', 'message')),
  target_id uuid not null,
  reporter_id uuid references public.profiles(id) on delete cascade,
  reason text not null,
  status text default 'open' check (status in ('open', 'resolved')),
  created_at timestamptz default now(),
  unique (target_type, target_id, reporter_id)
);

-- Ativar Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.sightings enable row level security;
alter table public.sighting_confirmations enable row level security;
alter table public.encounter_completions enable row level security;
alter table public.reports enable row level security;

-- Políticas de leitura e escrita
create policy "Perfis visíveis para todos" on public.profiles for select using (true);
create policy "Usuário atualiza próprio perfil" on public.profiles for update using (auth.uid() = id);
create policy "Usuário cria próprio perfil" on public.profiles for insert with check (auth.uid() = id);

create policy "Pinos aprovados visíveis" on public.sightings for select using (status in ('approved', 'neutralized'));
create policy "Usuários autenticados criam pinos" on public.sightings for insert with check (auth.uid() = user_id);

create policy "Confirmações visíveis" on public.sighting_confirmations for select using (true);
create policy "Usuário confirma pino" on public.sighting_confirmations for insert with check (auth.uid() = user_id);

create policy "Histórico próprio de combates" on public.encounter_completions for select using (auth.uid() = user_id);
create policy "Registra vitória própria" on public.encounter_completions for insert with check (auth.uid() = user_id);

create policy "Usuário envia denúncia" on public.reports for insert with check (auth.uid() = reporter_id);

-- Triggers automáticos para manter confirmations_count e XP sincronizados
create or replace function public.handle_new_confirmation()
returns trigger language plpgsql security definer as $$
declare
  new_xp int;
  new_rank text;
begin
  update public.sightings
    set confirmations_count = confirmations_count + 1
    where id = new.sighting_id;

  update public.profiles
    set xp = xp + 15
    where id = new.user_id
    returning xp into new_xp;

  new_rank := case
    when new_xp >= 1500 then 'Operador da Cadeira'
    when new_xp >= 600 then 'Olheiro da Teia'
    when new_xp >= 200 then 'Fotógrafo Freelancer'
    else 'Cidadão Comum'
  end;
  update public.profiles set rank = new_rank where id = new.user_id;
  return new;
end;
$$;

drop trigger if exists on_sighting_confirmation on public.sighting_confirmations;
create trigger on_sighting_confirmation
  after insert on public.sighting_confirmations
  for each row execute function public.handle_new_confirmation();

create or replace function public.handle_encounter_completion()
returns trigger language plpgsql security definer as $$
declare
  new_xp int;
  new_rank text;
begin
  update public.profiles
    set xp = xp + coalesce(new.xp_earned, 150)
    where id = new.user_id
    returning xp into new_xp;

  new_rank := case
    when new_xp >= 1500 then 'Operador da Cadeira'
    when new_xp >= 600 then 'Olheiro da Teia'
    when new_xp >= 200 then 'Fotógrafo Freelancer'
    else 'Cidadão Comum'
  end;
  update public.profiles set rank = new_rank where id = new.user_id;
  return new;
end;
$$;

drop trigger if exists on_encounter_completion on public.encounter_completions;
create trigger on_encounter_completion
  after insert on public.encounter_completions
  for each row execute function public.handle_encounter_completion();

-- Bucket público de fotos dos avistamentos
insert into storage.buckets (id, name, public)
values ('sighting-photos', 'sighting-photos', true)
on conflict (id) do nothing;

create policy "Leitura pública de fotos"
on storage.objects for select using (bucket_id = 'sighting-photos');

create policy "Upload autenticado de fotos"
on storage.objects for insert with check (
  bucket_id = 'sighting-photos' and auth.role() = 'authenticated'
);

-- 6. Mensagens do Rádio (Chat Tático)
create table if not exists public.radio_messages (
  id uuid default gen_random_uuid() primary key,
  room text not null check (room in ('global', 'cinema', 'cosplay')),
  user_id uuid references public.profiles(id) on delete cascade,
  username text not null,
  rank text not null,
  content text not null check (char_length(content) <= 240),
  is_hidden boolean default false not null,
  created_at timestamptz default now()
);

-- 7. Letreiro Verde Dinâmico
create table if not exists public.ticker_alerts (
  id uuid default gen_random_uuid() primary key,
  message text not null,
  is_active boolean default true not null,
  created_at timestamptz default now()
);

-- 8. Fichas do Dossiê (Observação da Teia)
create table if not exists public.dossier_entries (
  id uuid default gen_random_uuid() primary key,
  codename text not null,
  section text not null check (section in ('villain', 'variant')),
  threat_level text not null,
  summary text not null,
  is_secret boolean default false not null,
  unlock_xp int default 0 not null
);

alter table public.radio_messages enable row level security;
alter table public.ticker_alerts enable row level security;
alter table public.dossier_entries enable row level security;

create policy "Mensagens visíveis" on public.radio_messages for select using (is_hidden = false);
create policy "Enviar mensagem autenticada" on public.radio_messages for insert with check (auth.uid() = user_id);
create policy "Admin modera rádio" on public.radio_messages for update using (
  exists (select 1 from public.profiles where id = auth.uid() and role in ('admin', 'mod'))
);

create policy "Letreiro visível" on public.ticker_alerts for select using (is_active = true);
create policy "Admin edita letreiro" on public.ticker_alerts for all using (
  exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
);

create policy "Admin gerencia pinos" on public.sightings for all using (
  exists (select 1 from public.profiles where id = auth.uid() and role in ('admin', 'mod'))
);

create policy "Dossiê visível" on public.dossier_entries for select using (true);

insert into public.ticker_alerts (message) values
  ('REDE DE OLHEIROS ONLINE — ENVIE AVISTAMENTOS E VALIDE SINAIS PRÓXIMOS'),
  ('ALERTA TÁTICO: NOVAS OCORRÊNCIAS DETECTADAS NA REGIÃO METROPOLITANA');

-- Habilitar Realtime nas tabelas ao vivo
alter publication supabase_realtime add table public.sightings;
alter publication supabase_realtime add table public.radio_messages;
alter publication supabase_realtime add table public.ticker_alerts;
