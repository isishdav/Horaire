-- Horaire cloud workspace schema
-- Run this entire script in Supabase Dashboard -> SQL Editor.
create table if not exists public.horaire_workspaces (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.horaire_workspaces enable row level security;

-- Each signed-in user can only read their own workspace.
drop policy if exists "Users can read their own Horaire workspace" on public.horaire_workspaces;
create policy "Users can read their own Horaire workspace"
  on public.horaire_workspaces for select
  to authenticated
  using (auth.uid() = user_id);

-- Each signed-in user can create their own workspace.
drop policy if exists "Users can create their own Horaire workspace" on public.horaire_workspaces;
create policy "Users can create their own Horaire workspace"
  on public.horaire_workspaces for insert
  to authenticated
  with check (auth.uid() = user_id);

-- Each signed-in user can update only their own workspace.
drop policy if exists "Users can update their own Horaire workspace" on public.horaire_workspaces;
create policy "Users can update their own Horaire workspace"
  on public.horaire_workspaces for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update on public.horaire_workspaces to authenticated;
