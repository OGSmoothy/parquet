-- Parquet : notifications sur téléphone. Une notification écrite dans parquet_fiches déclenche la fonction parquet-push.
create table parquet_prive.config (cle text primary key, valeur text not null);
alter table parquet_prive.config enable row level security;
insert into parquet_prive.config values ('push_secret', encode(extensions.gen_random_bytes(32), 'hex')), ('push_url', 'https://vuqgzjuavptpatxfpwdi.supabase.co/functions/v1/parquet-push');
create table public.parquet_abos (
  id uuid primary key default gen_random_uuid(),
  session uuid not null unique references public.parquet_sessions(id) on delete cascade,
  endpoint text not null unique, p256dh text not null, auth text not null,
  prefs text[] not null default '{urgent,match,club}', cree timestamptz not null default now()
);
alter table public.parquet_abos enable row level security;
revoke all on public.parquet_abos from public, anon, authenticated;

create function public.parquet_push_cle() returns text language sql stable security definer set search_path to '' as $$ select valeur from parquet_prive.config where cle = 'vapid_public' $$;
create function public.parquet_abonner(p_jeton text, p_endpoint text, p_p256dh text, p_auth text, p_prefs text[]) returns boolean
language plpgsql security definer set search_path to '' as $$
declare s uuid;
begin
  select id into s from public.parquet_sessions where jeton = parquet_prive.hache(p_jeton);
  if s is null then return false; end if;
  -- Seuls les services de notification des navigateurs sont acceptés
  if length(p_endpoint) > 1000 or p_endpoint !~ '^https://(fcm\.googleapis\.com|[a-z0-9.-]+\.push\.services\.mozilla\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)/'
    or p_p256dh !~ '^[A-Za-z0-9_-]{87}$' or p_auth !~ '^[A-Za-z0-9_-]{22}$' or not p_prefs <@ array['urgent','match','club'] then return false; end if;
  delete from public.parquet_abos where endpoint = p_endpoint and session <> s;
  insert into public.parquet_abos (session, endpoint, p256dh, auth, prefs) values (s, p_endpoint, p_p256dh, p_auth, p_prefs)
    on conflict (session) do update set endpoint = excluded.endpoint, p256dh = excluded.p256dh, auth = excluded.auth, prefs = excluded.prefs;
  return true;
end $$;
create function public.parquet_desabonner(p_jeton text) returns boolean language plpgsql security definer set search_path to '' as $$
begin delete from public.parquet_abos where session in (select id from public.parquet_sessions where jeton = parquet_prive.hache(p_jeton)); return found; end $$;

-- Réservé à la fonction d'envoi (service_role)
create function public.parquet_push_config() returns jsonb language sql stable security definer set search_path to '' as $$ select jsonb_object_agg(cle, valeur) from parquet_prive.config $$;
create function public.parquet_push_init(p_public text, p_prive text) returns boolean language plpgsql security definer set search_path to '' as $$
begin
  if exists (select 1 from parquet_prive.config where cle = 'vapid_public') then return false; end if;
  insert into parquet_prive.config values ('vapid_public', p_public), ('vapid_prive', p_prive); return true;
end $$;
create function public.parquet_push_cibles(p_espace uuid, p_id text) returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare n jsonb; aud jsonb; corps text;
begin
  select data into n from public.parquet_fiches where espace = p_espace and chemin = 'notifs/' || p_id;
  if n is null then return null; end if; -- publication annulée entre-temps
  aud := coalesce(n->'aud', '[]');
  select case when n->>'to' like 'actu-%' then (select left(regexp_replace(data->>'body', '\s+', ' ', 'g'), 180) from public.parquet_fiches where espace = p_espace and chemin = 'news/' || substr(n->>'to', 6)) end into corps;
  return jsonb_build_object('titre', left(regexp_replace(n->>'txt', '^Info urgente : ', ''), 120), 'corps', coalesce(corps, (select data->>'name' from public.parquet_fiches where espace = p_espace and chemin = 'club'), ''), 'lien', '#' || (n->>'to'), 'urgent', n->>'k' = 'urgent',
    'abos', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'endpoint', a.endpoint, 'p256dh', a.p256dh, 'auth', a.auth)), '[]')
      from public.parquet_abos a join public.parquet_sessions s on s.id = a.session
      where s.espace = p_espace and n->>'k' = any(a.prefs) and s.id::text is distinct from n->>'by'
        and (aud = '[]'::jsonb or (s.role in ('coach','admin') and n->>'k' = 'urgent')
          or exists (select 1 from public.parquet_fiches f where f.espace = p_espace and f.chemin in (select 'players/' || j from unnest(s.joueurs) j) and aud ? (f.data->>'team')))));
end $$;
create function public.parquet_push_mort(p_ids uuid[]) returns void language sql security definer set search_path to '' as $$ delete from public.parquet_abos where id = any(p_ids) $$;

create function parquet_prive.pousse() returns trigger language plpgsql security definer set search_path to '' as $$
begin
  if exists (select 1 from public.parquet_abos) and abs(extract(epoch from (now() at time zone 'Europe/Paris') - (new.data->>'t')::timestamp)) < 900 then
    perform net.http_post(url := (select valeur from parquet_prive.config where cle = 'push_url'), body := jsonb_build_object('espace', new.espace, 'id', new.data->>'id'),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cle', (select valeur from parquet_prive.config where cle = 'push_secret')));
  end if;
  return null;
exception when others then return null; -- un envoi raté ne bloque jamais une publication
end $$;
create trigger parquet_pousse after insert on public.parquet_fiches for each row
  when (new.chemin like 'notifs/%' and new.data->>'k' in ('urgent','match','club')) execute function parquet_prive.pousse();

revoke all on function parquet_prive.pousse(), public.parquet_push_cle(), public.parquet_abonner(text,text,text,text,text[]), public.parquet_desabonner(text), public.parquet_push_config(), public.parquet_push_init(text,text), public.parquet_push_cibles(uuid,text), public.parquet_push_mort(uuid[]) from public, anon, authenticated;
grant execute on function public.parquet_push_cle(), public.parquet_abonner(text,text,text,text,text[]), public.parquet_desabonner(text) to anon, authenticated;
grant execute on function public.parquet_push_config(), public.parquet_push_init(text,text), public.parquet_push_cibles(uuid,text), public.parquet_push_mort(uuid[]) to service_role;
