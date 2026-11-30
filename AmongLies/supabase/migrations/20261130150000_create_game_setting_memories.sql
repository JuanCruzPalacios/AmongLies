-- Cómo configura cada cuenta cada juego según la cantidad de jugadores.
-- Lo escribe el servidor (con la clave secreta) al empezar un juego; se usa para
-- configurar la sala sola la próxima vez que esa cuenta es admin con ese juego y
-- esa cantidad de jugadores. Sólo se guarda lo que difiere del ajuste inteligente.
create table public.game_setting_memories (
  user_id uuid not null references public.profiles (id) on delete cascade,
  game_id text not null check (char_length(game_id) between 1 and 32),
  player_count smallint not null check (player_count between 1 and 100),
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object'),
  updated_at timestamptz not null default now(),
  primary key (user_id, game_id, player_count)
);

alter table public.game_setting_memories enable row level security;

-- Cada uno puede ver lo suyo; escribir, sólo el servidor.
create policy "Cada usuario ve sus configuraciones guardadas"
  on public.game_setting_memories for select
  to authenticated
  using ((select auth.uid()) = user_id);
