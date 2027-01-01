-- Parquet v2. Familles reconnues par licencié + date de naissance, coachs et admins par mot de passe.
-- Chaque appareil reçoit un jeton ; tous les droits sont vérifiés ici, jamais dans l'app.
drop function if exists public.parquet_creer(text,text,text);
drop function if exists public.parquet_lire(text,bigint);
drop function if exists public.parquet_ecrire(text,jsonb);
drop function if exists public.parquet_supprimer(text);
drop table if exists public.parquet_fiches;
drop table if exists public.parquet_espaces;

create schema if not exists parquet_prive;
revoke all on schema parquet_prive from public, anon, authenticated;

create table public.parquet_espaces (
  id uuid primary key default gen_random_uuid(),
  cle_install text, mdp_admin text, mdp_coach text,
  rev bigint not null default 0,
  created_at timestamptz not null default now()
);
create table public.parquet_fiches (
  espace uuid not null references public.parquet_espaces(id) on delete cascade,
  chemin text not null, data jsonb, rev bigint not null,
  primary key (espace, chemin)
);
create index parquet_fiches_rev on public.parquet_fiches (espace, rev);
create table public.parquet_sessions (
  id uuid primary key default gen_random_uuid(),
  espace uuid not null references public.parquet_espaces(id) on delete cascade,
  jeton text not null unique,
  role text not null check (role in ('parent','joueur','coach','admin')),
  nom text not null, joueurs text[] not null default '{}',
  cree timestamptz not null default now(), vu timestamptz not null default now()
);
create index parquet_sessions_espace on public.parquet_sessions (espace);
create table public.parquet_essais (
  espace uuid not null references public.parquet_espaces(id) on delete cascade,
  genre text not null, ip text not null, t timestamptz not null default now()
);
create index parquet_essais_idx on public.parquet_essais (espace, t);
alter table public.parquet_espaces enable row level security;
alter table public.parquet_fiches enable row level security;
alter table public.parquet_sessions enable row level security;
alter table public.parquet_essais enable row level security;
revoke all on public.parquet_espaces, public.parquet_fiches, public.parquet_sessions, public.parquet_essais from public, anon, authenticated;

create function parquet_prive.hache(t text) returns text language sql immutable set search_path to '' as $$ select encode(sha256(convert_to(t, 'UTF8')), 'hex') $$;
create function parquet_prive.norme(t text) returns text language sql immutable set search_path to '' as $$
  select regexp_replace(translate(replace(lower(coalesce(t, '')), 'œ', 'oe'), 'àâäáãåçéèêëíìîïñóòôöõúùûüýÿ', 'aaaaaaceeeeiiiinooooouuuuyy'), '[^a-z]', '', 'g') $$;
create function parquet_prive.ip() returns text language sql stable set search_path to '' as $$
  select coalesce(nullif(current_setting('request.headers', true), '')::json->>'cf-connecting-ip', '?') $$;
-- Essais ratés : 8 par quart d'heure et par connexion, plus un plafond par cible, toutes connexions confondues
create function parquet_prive.bloque(e uuid, g text, maxi int, duree interval) returns boolean language plpgsql set search_path to '' as $$
begin
  perform pg_advisory_xact_lock(hashtext(e::text || g));
  delete from public.parquet_essais where t < now() - interval '2 days';
  return (select count(*) from public.parquet_essais where espace = e and ip = parquet_prive.ip() and t > now() - interval '15 minutes') >= 8
    or (select count(*) from public.parquet_essais where espace = e and genre = g and t > now() - duree) >= maxi;
end $$;
create function parquet_prive.rate(e uuid, g text) returns void language sql set search_path to '' as $$
  insert into public.parquet_essais (espace, genre, ip) values (e, g, parquet_prive.ip()) $$;
create function parquet_prive.ouvre(e uuid, r text, n text, j text[]) returns jsonb language plpgsql set search_path to '' as $$
declare k text := encode(extensions.gen_random_bytes(32), 'hex'); s uuid;
begin
  insert into public.parquet_sessions (espace, jeton, role, nom, joueurs) values (e, parquet_prive.hache(k), r, n, j) returning id into s;
  return jsonb_build_object('jeton', k, 'role', r, 'nom', n, 'pid', s, 'joueurs', j);
end $$;
-- Les valeurs ajoutées ou retirées d'une liste font-elles toutes partie de v ?
create function parquet_prive.seuls(a jsonb, b jsonb, v text[]) returns boolean language sql immutable set search_path to '' as $$
  with x as (select jsonb_array_elements_text(coalesce(a, '[]')) y), z as (select jsonb_array_elements_text(coalesce(b, '[]')) y)
  select not exists (select 1 from ((select y from x except select y from z) union (select y from z except select y from x)) t where y <> all(v))
    and (select count(*) = count(distinct y) from z) $$;

-- Ce qu'une famille peut changer dans une fiche
create function parquet_prive.famille_ok(k text, a jsonb, b jsonb, s public.parquet_sessions) returns boolean language plpgsql set search_path to '' as $$
declare x record; moi text[] := array[s.nom]; d int; tot int := 0;
begin
  if k = 'ads' then
    if a is null then return b is not null and b->>'pid' = s.id::text and b->>'by' = s.nom and b->'ok' = 'false'::jsonb and coalesce(b->'inter', '[]') = '[]'::jsonb and length(b::text) < 1500; end if;
    if b is null then return a->>'pid' = s.id::text; end if;
    return a->'ok' = 'true'::jsonb and (a - 'inter') = (b - 'inter') and parquet_prive.seuls(a->'inter', b->'inter', moi);
  end if;
  if a is null or b is null then return false; end if;
  if k = 'matches' then
    if (a - array['duties','cars']) <> (b - array['duties','cars']) then return false; end if;
    for x in select t.key from jsonb_object_keys((a->'duties') || (b->'duties')) t(key) where a->'duties'->>t.key is distinct from b->'duties'->>t.key loop
      if x.key not in ('gouter','table','chrono','maillots') or coalesce(a->'duties'->>x.key, s.nom) <> s.nom or coalesce(b->'duties'->>x.key, s.nom) <> s.nom then return false; end if;
    end loop;
    if jsonb_array_length(b->'cars') > 30 then return false; end if;
    for x in select p.o, q.n from (select value o from jsonb_array_elements(a->'cars')) p full join (select value n from jsonb_array_elements(b->'cars')) q on p.o->>'id' = q.n->>'id' loop
      if x.o is null then
        if x.n->>'by' is distinct from s.nom or x.n->>'id' is null or x.n->'taken' is distinct from '[]'::jsonb or length(x.n::text) > 400 then return false; end if;
      elsif x.n is null then
        if x.o->>'by' <> s.nom then return false; end if;
      elsif (x.o - 'taken') <> (x.n - 'taken') or not parquet_prive.seuls(x.o->'taken', x.n->'taken', moi)
        or (jsonb_array_length(x.n->'taken') > jsonb_array_length(x.o->'taken') and jsonb_array_length(x.n->'taken') > (x.o->>'seats')::int) then return false;
      end if;
    end loop;
    return true;
  end if;
  if k = 'events' then
    if (a - array['regs','needs']) <> (b - array['regs','needs']) or not parquet_prive.seuls(a->'regs', b->'regs', s.joueurs || s.id::text) then return false; end if;
    if jsonb_array_length(b->'regs') > jsonb_array_length(a->'regs') and coalesce((a->>'cap')::int, 0) > 0 and jsonb_array_length(b->'regs') > (a->>'cap')::int then return false; end if;
    if jsonb_array_length(a->'needs') <> jsonb_array_length(b->'needs') then return false; end if;
    for x in select a->'needs'->i o, b->'needs'->i n from generate_series(0, jsonb_array_length(a->'needs') - 1) i loop
      if (x.o - 'who') <> (x.n - 'who') or not parquet_prive.seuls(x.o->'who', x.n->'who', moi)
        or (jsonb_array_length(x.n->'who') > jsonb_array_length(x.o->'who') and jsonb_array_length(x.n->'who') > (x.o->>'max')::int) then return false; end if;
    end loop;
    return true;
  end if;
  if k = 'news' then
    if (a - array['likes','poll']) <> (b - array['likes','poll']) or abs((a->>'likes')::int - (b->>'likes')::int) > 1 then return false; end if;
    if a->'poll' is null then return b->'poll' is null; end if;
    if jsonb_array_length(a->'poll'->'opts') is distinct from jsonb_array_length(b->'poll'->'opts') or ((a->'poll') - 'opts') <> ((b->'poll') - 'opts') then return false; end if;
    for x in select a->'poll'->'opts'->i o, b->'poll'->'opts'->i n from generate_series(0, jsonb_array_length(a->'poll'->'opts') - 1) i loop
      d := (x.n->>'n')::int - (x.o->>'n')::int; tot := tot + d;
      if (x.o - 'n') <> (x.n - 'n') or abs(d) > 1 then return false; end if;
    end loop;
    return tot between 0 and 1;
  end if;
  return false;
exception when others then return false;
end $$;

-- Première mise en route, avec une clé à usage unique
create function public.parquet_installer(p_espace uuid, p_cle text, p_nom text, p_admin text, p_coach text) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare e public.parquet_espaces;
begin
  select * into e from public.parquet_espaces where id = p_espace for update;
  if not found or e.cle_install is null then return jsonb_build_object('erreur', 'deja'); end if;
  if parquet_prive.bloque(e.id, 'install', 20, '1 hour') then return jsonb_build_object('erreur', 'attente'); end if;
  if e.cle_install <> parquet_prive.hache(p_cle) then perform parquet_prive.rate(e.id, 'install'); return jsonb_build_object('erreur', 'cle'); end if;
  if octet_length(p_admin) not between 10 and 72 or octet_length(p_coach) not between 10 and 72 or p_admin = p_coach or length(trim(p_nom)) not between 2 and 60 then return jsonb_build_object('erreur', 'mdp'); end if;
  update public.parquet_espaces set cle_install = null, mdp_admin = extensions.crypt(p_admin, extensions.gen_salt('bf', 10)), mdp_coach = extensions.crypt(p_coach, extensions.gen_salt('bf', 10)) where id = e.id;
  return parquet_prive.ouvre(e.id, 'admin', trim(p_nom), '{}');
end $$;

-- Coach ou admin : le mot de passe donne le rôle
create function public.parquet_staff(p_espace uuid, p_nom text, p_mdp text) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare e public.parquet_espaces; r text;
begin
  select * into e from public.parquet_espaces where id = p_espace;
  if not found or e.mdp_admin is null then return jsonb_build_object('erreur', 'ferme'); end if;
  if length(trim(p_nom)) not between 2 and 60 then return jsonb_build_object('erreur', 'nom'); end if;
  if parquet_prive.bloque(e.id, 'staff', 60, '1 hour') then return jsonb_build_object('erreur', 'attente'); end if;
  p_mdp := left(p_mdp, 72);
  r := case when extensions.crypt(p_mdp, e.mdp_admin) = e.mdp_admin then 'admin' when extensions.crypt(p_mdp, e.mdp_coach) = e.mdp_coach then 'coach' end;
  if r is null then perform parquet_prive.rate(e.id, 'staff'); return jsonb_build_object('erreur', 'inconnu'); end if;
  return parquet_prive.ouvre(e.id, r, trim(p_nom), '{}');
end $$;

-- Parent ou joueur : reconnu si un licencié porte ce nom et cette date de naissance. Avec un jeton de parent, ajoute un enfant.
create function public.parquet_famille(p_espace uuid, p_role text, p_nom text, p_prenom text, p_famille text, p_naissance date, p_jeton text default null) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare ids text[]; s public.parquet_sessions; g text;
begin
  if p_role not in ('parent','joueur') or not exists (select 1 from public.parquet_espaces where id = p_espace and mdp_admin is not null) then return jsonb_build_object('erreur', 'ferme'); end if;
  g := 'f:' || parquet_prive.hache(parquet_prive.norme(p_prenom) || '|' || parquet_prive.norme(p_famille));
  if parquet_prive.bloque(p_espace, g, 12, '1 day') then return jsonb_build_object('erreur', 'attente'); end if;
  select array_agg(data->>'id') into ids from public.parquet_fiches where espace = p_espace and chemin like 'players/%' and data is not null
    and parquet_prive.norme(data->>'first') = parquet_prive.norme(p_prenom) and parquet_prive.norme(data->>'last') = parquet_prive.norme(p_famille)
    and parquet_prive.norme(p_prenom) <> '' and data->>'naiss' = p_naissance::text;
  if ids is null then perform parquet_prive.rate(p_espace, g); return jsonb_build_object('erreur', 'inconnu'); end if;
  if p_jeton is not null then
    update public.parquet_sessions set joueurs = (select array_agg(distinct x) from unnest(joueurs || ids) x)
      where jeton = parquet_prive.hache(p_jeton) and espace = p_espace and role = 'parent' and cardinality(joueurs) < 10 returning * into s;
    if not found then return jsonb_build_object('erreur', 'inconnu'); end if;
    return jsonb_build_object('role', s.role, 'nom', s.nom, 'pid', s.id, 'joueurs', s.joueurs);
  end if;
  if p_role = 'joueur' then
    select trim((data->>'first') || ' ' || (data->>'last')) into p_nom from public.parquet_fiches where espace = p_espace and chemin = 'players/' || ids[1];
  end if;
  if length(trim(coalesce(p_nom, ''))) not between 2 and 60 then return jsonb_build_object('erreur', 'nom'); end if;
  return parquet_prive.ouvre(p_espace, p_role, trim(p_nom), ids);
end $$;

-- Lecture : chaque rôle ne reçoit que ce qui le concerne
create function public.parquet_lire(p_jeton text, p_depuis bigint default 0) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare s public.parquet_sessions; eq text[]; r bigint; l jsonb;
begin
  update public.parquet_sessions set vu = now() where jeton = parquet_prive.hache(p_jeton) returning * into s;
  if not found then return null; end if;
  select rev into r from public.parquet_espaces where id = s.espace;
  if s.role in ('parent','joueur') then
    select array_agg(distinct data->>'team') into eq from public.parquet_fiches
      where espace = s.espace and chemin in (select 'players/' || x from unnest(s.joueurs) x) and data is not null;
    if eq is null then delete from public.parquet_sessions where id = s.id; return null; end if;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('p', chemin, 'd', v, 'r', rev) order by rev), '[]') into l from (
    select chemin, rev, case
      when data is null or s.role = 'admin' then data
      when s.role = 'coach' then case when k = 'players' then data - 'naiss' else data end
      when k = 'players' then case when data->>'id' = any(s.joueurs) then data - 'naiss'
        when data->>'team' = any(eq) then jsonb_build_object('id', data->'id', 'first', data->'first', 'last', left(data->>'last', 1), 'num', data->'num', 'team', data->'team', 'doc', '{}'::jsonb) end
      when k = 'ads' then case when data->'ok' = 'true'::jsonb or data->>'pid' = s.id::text then data end
      when k in ('news','notifs') then case when coalesce(data->'aud', '[]') = '[]'::jsonb or (data->'aud') ?| eq then data end
      when k = 'att' then (select coalesce(jsonb_object_agg(case when key = any(s.joueurs) then key else 'x' || n end, value), '{}')
        from (select key, value, row_number() over (order by value, key) n from jsonb_each(data)) z)
      else data end v
    from (select *, split_part(chemin, '/', 1) k from public.parquet_fiches where espace = s.espace and rev > p_depuis) f
  ) t where p_depuis > 0 or v is not null;
  return jsonb_build_object('role', s.role, 'nom', s.nom, 'pid', s.id, 'joueurs', s.joueurs, 'rev', r, 'fiches', l);
end $$;

create function public.parquet_ecrire(p_jeton text, p_ops jsonb) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare s public.parquet_sessions; e public.parquet_espaces; cur public.parquet_fiches; op jsonb; kind text; ch text; d jsonb; ok boolean; fam boolean;
  faits jsonb := '[]'; conflits jsonb := '[]'; refus jsonb := '[]';
begin
  select * into s from public.parquet_sessions where jeton = parquet_prive.hache(p_jeton);
  if not found then raise exception 'session inconnue'; end if;
  fam := s.role in ('parent','joueur');
  select * into e from public.parquet_espaces where id = s.espace for update;
  if jsonb_typeof(p_ops) <> 'array' or jsonb_array_length(p_ops) > 500 then raise exception 'envoi invalide'; end if;
  for op in select * from jsonb_array_elements(p_ops) loop
    ch := op->>'p'; d := nullif(op->'d', 'null'::jsonb); kind := split_part(ch, '/', 1);
    if ch is null or ch !~ '^(club|(gyms|coaches|teams|players|matches|events|news|docs|ads|notifs|att|cancelled)/[A-Za-z0-9_:.-]{1,80})$'
      or (d is not null and (jsonb_typeof(d) <> 'object' or length(d::text) > 40000)) then raise exception 'fiche invalide'; end if;
    select * into cur from public.parquet_fiches where espace = e.id and chemin = ch;
    if fam and kind = 'att' and d is not null then
      -- Une famille ne change que la réponse de ses licenciés ; le reste de l'appel est conservé
      d := (coalesce(cur.data, '{}') - s.joueurs) || (select coalesce(jsonb_object_agg(key, value), '{}') from jsonb_each(d) where key = any(s.joueurs) and value in ('"in"', '"out"', '"late"'));
      ok := true;
    else
      -- Une famille ne reçoit jamais ici une fiche qu'elle n'a pas le droit de lire
      if coalesce(cur.rev, 0) <> coalesce((op->>'b')::bigint, 0) then
        if fam and kind not in ('matches','events') then refus := refus || jsonb_build_object('p', ch, 'relire', true);
        else conflits := conflits || jsonb_build_object('p', ch, 'd', case when s.role <> 'admin' and kind = 'players' then cur.data - 'naiss' else cur.data end, 'r', coalesce(cur.rev, 0)); end if;
        continue;
      end if;
      ok := case s.role when 'admin' then true when 'coach' then kind in ('matches','events','news','notifs','docs','ads','att','cancelled') else parquet_prive.famille_ok(kind, cur.data, d, s) end;
    end if;
    if not coalesce(ok, false) then
      refus := refus || jsonb_build_object('p', ch);
    else
      e.rev := e.rev + 1;
      insert into public.parquet_fiches (espace, chemin, data, rev) values (e.id, ch, d, e.rev) on conflict (espace, chemin) do update set data = excluded.data, rev = excluded.rev;
      faits := faits || jsonb_build_object('p', ch, 'r', e.rev);
    end if;
  end loop;
  if (select count(*) from public.parquet_fiches where espace = e.id) > 10000 then raise exception 'espace plein'; end if;
  update public.parquet_espaces set rev = e.rev where id = e.id;
  return jsonb_build_object('faits', faits, 'conflits', conflits, 'refus', refus);
end $$;

-- Gestion des accès, réservée aux admins
create function public.parquet_acces(p_jeton text, p_retirer text default null) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare s public.parquet_sessions;
begin
  select * into s from public.parquet_sessions where jeton = parquet_prive.hache(p_jeton) and role = 'admin';
  if not found then return null; end if;
  if p_retirer = 'familles' then delete from public.parquet_sessions where espace = s.espace and role in ('parent','joueur');
  elsif p_retirer is not null then delete from public.parquet_sessions where espace = s.espace and id::text = p_retirer and id <> s.id; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'role', role, 'nom', nom, 'joueurs', joueurs, 'vu', vu, 'moi', id = s.id) order by role, nom), '[]') from public.parquet_sessions where espace = s.espace);
end $$;
create function public.parquet_mdp(p_jeton text, p_actuel text, p_role text, p_nouveau text) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare s public.parquet_sessions; e public.parquet_espaces;
begin
  select * into s from public.parquet_sessions where jeton = parquet_prive.hache(p_jeton) and role = 'admin';
  if not found or p_role not in ('admin','coach') then return jsonb_build_object('erreur', 'inconnu'); end if;
  select * into e from public.parquet_espaces where id = s.espace for update;
  if parquet_prive.bloque(e.id, 'staff', 60, '1 hour') then return jsonb_build_object('erreur', 'attente'); end if;
  if extensions.crypt(left(p_actuel, 72), e.mdp_admin) <> e.mdp_admin then perform parquet_prive.rate(e.id, 'staff'); return jsonb_build_object('erreur', 'inconnu'); end if;
  if octet_length(p_nouveau) not between 10 and 72 or extensions.crypt(p_nouveau, e.mdp_admin) = e.mdp_admin or extensions.crypt(p_nouveau, e.mdp_coach) = e.mdp_coach then return jsonb_build_object('erreur', 'mdp'); end if;
  if p_role = 'admin' then update public.parquet_espaces set mdp_admin = extensions.crypt(p_nouveau, extensions.gen_salt('bf', 10)) where id = e.id;
  else update public.parquet_espaces set mdp_coach = extensions.crypt(p_nouveau, extensions.gen_salt('bf', 10)) where id = e.id; end if;
  delete from public.parquet_sessions where espace = e.id and role = p_role and id <> s.id;
  return jsonb_build_object('ok', true);
end $$;
create function public.parquet_quitter(p_jeton text) returns boolean language plpgsql security definer set search_path to '' as $$
begin delete from public.parquet_sessions where jeton = parquet_prive.hache(p_jeton); return found; end $$;

revoke all on all functions in schema parquet_prive from public, anon, authenticated;
revoke all on function public.parquet_installer(uuid,text,text,text,text), public.parquet_staff(uuid,text,text), public.parquet_famille(uuid,text,text,text,text,date,text), public.parquet_lire(text,bigint), public.parquet_ecrire(text,jsonb), public.parquet_acces(text,text), public.parquet_mdp(text,text,text,text), public.parquet_quitter(text) from public;
grant execute on function public.parquet_installer(uuid,text,text,text,text), public.parquet_staff(uuid,text,text), public.parquet_famille(uuid,text,text,text,text,date,text), public.parquet_lire(text,bigint), public.parquet_ecrire(text,jsonb), public.parquet_acces(text,text), public.parquet_mdp(text,text,text,text), public.parquet_quitter(text) to anon, authenticated;
