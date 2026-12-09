-- Run this once in your Supabase project's SQL Editor (Database -> SQL Editor -> New Query)

create table if not exists public.runs (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  mode text not null,
  duration_sec real not null,
  drill_label text,
  wpm integer not null,
  raw_wpm integer not null,
  accuracy real not null,
  consistency integer not null,
  backspaces integer not null default 0,
  avg_iki_ms integer not null default 0,
  avg_word_transition_ms integer not null default 0,
  opening_wpm integer not null default 0,
  closing_wpm integer not null default 0,
  telemetry jsonb not null default '{}'::jsonb
);

create index if not exists runs_user_created_idx
  on public.runs (user_id, created_at desc);

create table if not exists public.user_stats (
  user_id uuid primary key references auth.users(id) on delete cascade,
  pb_15s integer not null default 0,
  all_time_words jsonb not null default '{}'::jsonb,
  all_time_bigrams jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Enable Row-Level Security so users can ONLY read/write their own rows
alter table public.runs enable row level security;
alter table public.user_stats enable row level security;

create policy "Users can view own runs"
  on public.runs for select
  using (auth.uid() = user_id);

create policy "Users can insert own runs"
  on public.runs for insert
  with check (auth.uid() = user_id);

create policy "Users can delete own runs"
  on public.runs for delete
  using (auth.uid() = user_id);

create policy "Users can view own stats"
  on public.user_stats for select
  using (auth.uid() = user_id);

create policy "Users can upsert own stats"
  on public.user_stats for insert
  with check (auth.uid() = user_id);

create policy "Users can update own stats"
  on public.user_stats for update
  using (auth.uid() = user_id);
