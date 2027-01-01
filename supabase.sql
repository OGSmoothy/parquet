-- Parquet (app club de basket) : phase de test. Isolé des autres apps par le préfixe parquet_.
-- Accès uniquement par fonctions ; le rôle découle du code (empreinte SHA-256) et est vérifié ici.
create table public.parquet_espaces (
  id uuid primary key default gen_random_uuid(),
  h_admin text not null unique check (h_admin ~ '^[0-9a-f]{64}$'),
  h_coach text not null unique check (h_coach ~ '^[0-9a-f]{64}$'),
  h_parent text not null unique check (h_parent ~ '^[0-9a-f]{64}$'),
  rev bigint not null default 0,
  created_at timestamptz not null default now()
);
create table public.parquet_fiches (
  espace uuid not null references public.parquet_espaces(id) on delete cascade,
  chemin text not null,
  data jsonb,
  rev bigint not null,
  primary key (espace, chemin)
);
create index parquet_fiches_rev on public.parquet_fiches (espace, rev);
alter table public.parquet_espaces enable row level security;
alter table public.parquet_fiches enable row level security;
revoke all on public.parquet_espaces, public.parquet_fiches from public, anon, authenticated;

create function public.parquet_creer(p_admin text, p_coach text, p_parent text) returns boolean
language plpgsql security definer set search_path to '' as $$
begin
  if (select count(*) from public.parquet_espaces) >= 10 then raise exception 'limite atteinte'; end if;
  insert into public.parquet_espaces (h_admin, h_coach, h_parent) values (p_admin, p_coach, p_parent);
  return true;
end $$;

create function public.parquet_lire(p_code text, p_depuis bigint default 0) returns jsonb
language sql stable security definer set search_path to '' as $$
  select jsonb_build_object(
    'role', case p_code when e.h_admin then 'admin' when e.h_coach then 'coach' else 'parent' end,
    'rev', e.rev,
    'fiches', coalesce((select jsonb_agg(jsonb_build_object('p', f.chemin, 'd', f.data, 'r', f.rev) order by f.rev)
      from public.parquet_fiches f where f.espace = e.id and f.rev > p_depuis and (p_depuis > 0 or f.data is not null)), '[]'::jsonb))
  from public.parquet_espaces e where p_code in (e.h_admin, e.h_coach, e.h_parent);
$$;

create function public.parquet_ecrire(p_code text, p_ops jsonb) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare
  e public.parquet_espaces; cur public.parquet_fiches; op jsonb; v_role text; kind text; ch text; d jsonb; ok boolean;
  faits jsonb := '[]'; conflits jsonb := '[]'; refus jsonb := '[]';
  libres constant text[] := array['duties','cars','regs','needs','likes','poll'];
begin
  select * into e from public.parquet_espaces where p_code in (h_admin, h_coach, h_parent) for update;
  if not found then raise exception 'code inconnu'; end if;
  v_role := case p_code when e.h_admin then 'admin' when e.h_coach then 'coach' else 'parent' end;
  if jsonb_typeof(p_ops) <> 'array' or jsonb_array_length(p_ops) > 500 then raise exception 'envoi invalide'; end if;
  for op in select * from jsonb_array_elements(p_ops) loop
    ch := op->>'p'; d := nullif(op->'d', 'null'::jsonb); kind := split_part(ch, '/', 1);
    if ch is null or ch !~ '^(club|(gyms|coaches|teams|players|matches|events|news|docs|msgs|ads|notifs|att|cancelled)/[A-Za-z0-9_:.-]{1,80})$'
      or (d is not null and (jsonb_typeof(d) <> 'object' or length(d::text) > 40000)) then raise exception 'fiche invalide'; end if;
    select * into cur from public.parquet_fiches where espace = e.id and chemin = ch;
    ok := case v_role
      when 'admin' then true
      when 'coach' then kind in ('matches','events','news','notifs','msgs','ads','att','cancelled')
      else kind in ('msgs','ads','att') or (kind in ('matches','events','news') and cur.data is not null and d is not null and (cur.data - libres) = (d - libres))
    end;
    if coalesce(cur.rev, 0) <> coalesce((op->>'b')::bigint, 0) then
      conflits := conflits || jsonb_build_object('p', ch, 'd', cur.data, 'r', coalesce(cur.rev, 0));
    elsif not ok then
      refus := refus || jsonb_build_object('p', ch, 'd', cur.data, 'r', coalesce(cur.rev, 0));
    else
      e.rev := e.rev + 1;
      insert into public.parquet_fiches (espace, chemin, data, rev) values (e.id, ch, d, e.rev)
      on conflict (espace, chemin) do update set data = excluded.data, rev = excluded.rev;
      faits := faits || jsonb_build_object('p', ch, 'r', e.rev);
    end if;
  end loop;
  if (select count(*) from public.parquet_fiches where espace = e.id) > 10000 then raise exception 'espace plein'; end if;
  update public.parquet_espaces set rev = e.rev where id = e.id;
  return jsonb_build_object('faits', faits, 'conflits', conflits, 'refus', refus);
end $$;

create function public.parquet_supprimer(p_code text) returns boolean
language plpgsql security definer set search_path to '' as $$
begin delete from public.parquet_espaces where h_admin = p_code; return found; end $$;

revoke all on function public.parquet_creer(text,text,text), public.parquet_lire(text,bigint), public.parquet_ecrire(text,jsonb), public.parquet_supprimer(text) from public;
grant execute on function public.parquet_creer(text,text,text), public.parquet_lire(text,bigint), public.parquet_ecrire(text,jsonb), public.parquet_supprimer(text) to anon, authenticated;