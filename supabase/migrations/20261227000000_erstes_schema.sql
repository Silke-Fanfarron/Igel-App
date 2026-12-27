-- Igel-Pflegebuch: Tabellen, Zugriffsschutz, Fotospeicher
create schema if not exists private;

-- Nur wer hier eingetragen ist, darf Daten sehen oder ändern
create table public.mitglieder (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  created_at timestamptz not null default now()
);

create function private.ist_mitglied() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.mitglieder where user_id = (select auth.uid())) $$;
revoke all on function private.ist_mitglied() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.ist_mitglied() to authenticated;

create table public.igel (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 200),
  status text not null default 'pflege' check (status in ('pflege','winter','ausgewildert','verstorben')),
  aufnahme date not null,
  geschlecht text, alter_gruppe text, fundort text, umstaende text, merkmale text,
  ende_datum date, ende_ort text, ende_notiz text,
  foto_pfad text,
  termin_datum date, termin_praxis text, termin_eintrag uuid,
  created_at timestamptz not null default now()
);

create table public.eintraege (
  id uuid primary key default gen_random_uuid(),
  igel_id uuid not null references public.igel(id) on delete cascade,
  typ text not null check (typ in ('gewicht','tagebuch','tierarzt','foto')),
  zeit timestamp not null,               -- Ortszeit, wie eingegeben
  g integer check (g between 10 and 3000),
  notiz text, fressen text, kot text, temp numeric(4,1),
  praxis text, befund text, behandlung text, probe text, wieder date,
  foto_pfad text,
  erstellt_von uuid default auth.uid() references public.mitglieder(user_id) on delete set null,
  created_at timestamptz not null default now(),
  check (typ <> 'gewicht' or g is not null),
  check (typ <> 'foto' or foto_pfad is not null)
);
create index on public.eintraege (igel_id, typ, zeit desc);
create index on public.eintraege (erstellt_von);

create table public.medikamente (
  id uuid primary key default gen_random_uuid(),
  igel_id uuid not null references public.igel(id) on delete cascade,
  name text not null, dosis text not null,
  zeiten text[] not null check (cardinality(zeiten) between 1 and 4),
  intervall integer not null default 1 check (intervall between 1 and 60),
  start_datum date not null, ende_datum date,
  hinweis text,
  beendet boolean not null default false,
  created_at timestamptz not null default now(),
  check (ende_datum is null or beendet or ende_datum >= start_datum)
);
create index on public.medikamente (igel_id);

-- Der Primärschlüssel verhindert, dass dieselbe Gabe zweimal erfasst wird
create table public.gaben (
  medikament_id uuid not null references public.medikamente(id) on delete cascade,
  datum date not null,
  zeit text not null check (zeit ~ '^[0-2][0-9]:[0-5][0-9]$'),
  status text not null check (status in ('gegeben','ausgelassen')),
  erfasst_am timestamptz not null default now(),
  von uuid default auth.uid() references public.mitglieder(user_id) on delete set null,
  primary key (medikament_id, datum, zeit)
);
create index on public.gaben (datum);
create index on public.gaben (von);

-- Die zwei neuesten Gewichte je Igel für Liste und Startseite
create view public.letzte_gewichte with (security_invoker = true) as
select igel_id, zeit, g, rang from (
  select igel_id, zeit, g, row_number() over (partition by igel_id order by zeit desc, created_at desc) as rang
  from public.eintraege where typ = 'gewicht'
) x where rang <= 2;

alter table public.mitglieder enable row level security;
alter table public.igel enable row level security;
alter table public.eintraege enable row level security;
alter table public.medikamente enable row level security;
alter table public.gaben enable row level security;

revoke all on public.mitglieder, public.igel, public.eintraege, public.medikamente, public.gaben, public.letzte_gewichte from anon, authenticated;
grant select on public.mitglieder, public.letzte_gewichte to authenticated;
grant select, insert, update, delete on public.igel, public.eintraege, public.medikamente to authenticated;
grant select, insert, delete on public.gaben to authenticated;

create policy mitglieder_lesen on public.mitglieder for select to authenticated using ((select private.ist_mitglied()));
create policy igel_alle on public.igel for all to authenticated using ((select private.ist_mitglied())) with check ((select private.ist_mitglied()));
create policy eintraege_alle on public.eintraege for all to authenticated using ((select private.ist_mitglied())) with check ((select private.ist_mitglied()));
create policy medikamente_alle on public.medikamente for all to authenticated using ((select private.ist_mitglied())) with check ((select private.ist_mitglied()));
create policy gaben_lesen on public.gaben for select to authenticated using ((select private.ist_mitglied()));
create policy gaben_neu on public.gaben for insert to authenticated with check ((select private.ist_mitglied()) and von = (select auth.uid()));
create policy gaben_loeschen on public.gaben for delete to authenticated using ((select private.ist_mitglied()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 5242880, array['image/jpeg']);
create policy fotos_lesen on storage.objects for select to authenticated using (bucket_id = 'fotos' and (select private.ist_mitglied()));
create policy fotos_neu on storage.objects for insert to authenticated with check (bucket_id = 'fotos' and (select private.ist_mitglied()));
create policy fotos_loeschen on storage.objects for delete to authenticated using (bucket_id = 'fotos' and (select private.ist_mitglied()));
