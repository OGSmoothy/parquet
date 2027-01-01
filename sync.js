/* Parquet : club partagé entre téléphones (Supabase, phase de test).
   Chaque lien contient un code ; le serveur n'en garde que l'empreinte et vérifie les droits du rôle.
   On envoie seulement les fiches modifiées. Si deux personnes changent la même fiche, on fusionne. */
const Sync = (() => {
  const URL_ = 'https://vuqgzjuavptpatxfpwdi.supabase.co/rest/v1/rpc/parquet_', KEY_ = 'sb_publishable_S9LVWWI59VbhCG5E_i9S-A_Q-TcmVcQ', LS = 'parquet.sync.v1';
  const LISTS = ['gyms', 'coaches', 'teams', 'players', 'matches', 'events', 'news', 'docs', 'msgs', 'ads', 'notifs'];
  let st = null, busy = false, again = false, timer = 0, state = '';
  try { st = JSON.parse(localStorage.getItem(LS)); } catch { }
  const keep = () => { try { st ? localStorage.setItem(LS, JSON.stringify(st)) : localStorage.removeItem(LS); } catch { } };
  const canon = v => Array.isArray(v) ? '[' + v.map(canon).join() + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join() + '}' : JSON.stringify(v ?? null);
  const eq = (a, b) => canon(a) === canon(b), copy = v => v == null ? null : JSON.parse(JSON.stringify(v));
  const hash = async c => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('parquet:' + c)))].map(b => b.toString(16).padStart(2, '0')).join('');
  const code = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => 'abcdefghjkmnpqrstuvwxyz23456789012'[b % 32]).join('');
  async function rpc(fn, body, keepalive) {
    const r = await fetch(URL_ + fn, { method: 'POST', keepalive, signal: AbortSignal.timeout(20000), headers: { apikey: KEY_, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw Error((await r.json().catch(() => ({}))).message || r.status); return r.json();
  }
  function docs() {
    const o = { club: S.club }; LISTS.forEach(l => S[l].forEach(x => o[l + '/' + x.id] = x));
    Object.entries(S.att).forEach(([k, v]) => { if (Object.keys(v).length || st?.base['att/' + k]) o['att/' + k] = v; });
    Object.entries(S.cancelled).forEach(([k, v]) => o['cancelled/' + k] = { why: v }); return o;
  }
  function set(p, d) {
    const i = p.indexOf('/'), l = p.slice(0, i), id = p.slice(i + 1); d = copy(d);
    if (p === 'club') { if (d) S.club = d; } else if (l === 'att') d ? S.att[id] = d : delete S.att[id]; else if (l === 'cancelled') d ? S.cancelled[id] = d.why : delete S.cancelled[id];
    else { const n = S[l].findIndex(x => x.id === id); if (!d) n >= 0 && S[l].splice(n, 1); else n < 0 ? S[l].push(d) : S[l][n] = d; }
  }
  /* b : version commune, m : la mienne, t : celle du serveur */
  function merge(b, m, t, k) {
    if (eq(m, b)) return t; if (eq(t, b)) return m;
    if ((k === 'n' || k === 'likes') && typeof b === 'number') return t + m - b; /* deux votes identiques comptent pour deux */
    if ((typeof m !== 'object' || typeof t !== 'object') && eq(m, t)) return m; if (m == null || t == null) return null;
    if (typeof m === 'number' && typeof t === 'number' && typeof b === 'number') return t + m - b;
    if (Array.isArray(m) && Array.isArray(t)) {
      const B = Array.isArray(b) ? b : [];
      if ([...m, ...t].every(x => x?.id)) { const g = (l, id) => l.find(x => x.id === id), ids = [...new Set([...t, ...m].map(x => x.id))]; return ids.map(id => merge(g(B, id), g(m, id), g(t, id))).filter(Boolean); }
      if ([...m, ...t].every(x => typeof x !== 'object')) return [...t.filter(x => m.includes(x) || !B.includes(x)), ...m.filter(x => !t.includes(x) && !B.includes(x))];
      return m.length === t.length ? m.map((x, i) => merge(B[i], x, t[i])) : m;
    }
    if (typeof m === 'object' && typeof t === 'object') { const o = {}; new Set([...Object.keys(t), ...Object.keys(m)]).forEach(k => { const v = merge(b?.[k], m[k], t[k], k); if (v != null) o[k] = v; }); return o; }
    return m;
  }
  function tidy() {
    const rk = t => +(/^U(\d+)/.exec(t.name)?.[1] || 50); S.teams.sort((a, b) => rk(a) - rk(b) || a.name.localeCompare(b.name));
    S.msgs.sort((a, b) => a.t.localeCompare(b.t)); S.notifs.sort((a, b) => b.t.localeCompare(a.t)); S.ads.sort((a, b) => b.t.localeCompare(a.t));
  }
  /* Une fiche reçue : on garde ce qui n'est pas encore envoyé d'ici */
  function receive(f, force) {
    const old = st.base[f.p]?.d ?? null, mine = docs()[f.p] ?? null, out = force ? f.d : merge(old, mine, f.d);
    if (f.d == null && !f.r) delete st.base[f.p]; else st.base[f.p] = { d: copy(f.d), r: f.r };
    if (!eq(out, mine)) { set(f.p, out); return true; } return false;
  }
  const waiting = () => { const now = docs(), ops = []; for (const p in now) if (!eq(now[p], st.base[p]?.d ?? null)) ops.push({ p, d: now[p], b: st.base[p]?.r || 0 }); for (const p in st.base) if (!(p in now) && st.base[p].d != null) ops.push({ p, d: null, b: st.base[p].r }); return ops; };
  const done = ch => { tidy(); store.save(); keep(); if (ch) { paint(); refresh(); } };
  async function run() {
    if (!st) return; if (busy) { again = true; return; } busy = true; let ch = false, bad = false;
    try {
      const r = await rpc('lire', { p_code: st.hash, p_depuis: st.rev });
      if (!r) { const was = st.role; st = null; keep(); state = ''; if (was !== 'admin') toast('Ce club n\'est plus partagé. Vous gardez une copie sur cet appareil.'); refresh(); return; }
      r.fiches.forEach(f => { if ((st.base[f.p]?.r || 0) < f.r) ch = receive(f) || ch; }); st.rev = r.rev;
      for (let n = 0; n < 12; n++) {
        const ops = waiting().slice(0, 200); if (!ops.length) break; const sent = JSON.parse(JSON.stringify(ops));
        const w = await rpc('ecrire', { p_code: st.hash, p_ops: sent });
        w.faits.forEach(f => st.base[f.p] = { d: sent.find(o => o.p === f.p).d, r: f.r });
        w.conflits.forEach(f => ch = receive(f) || ch); w.refus.forEach(f => { bad = true; ch = receive(f, true) || ch; });
      }
      state = 'ok'; done(ch); if (bad) toast('Votre rôle ne permet pas ce changement. Il a été annulé.');
    } catch { state = 'off'; keep(); } finally { busy = false; badge(); if (again) { again = false; soon(50); } }
  }
  function soon(ms = 500) { if (!st) return; clearTimeout(timer); timer = setTimeout(loop, ms); }
  async function loop() { clearTimeout(timer); if (!document.hidden) await run(); if (st) timer = setTimeout(loop, S.matches.some(m => m.status === 'live') ? 4000 : 10000); }
  const badge = () => { const e = document.querySelector('#netstate'); if (e) e.textContent = label(); };
  const label = () => state === 'off' ? 'Pas de connexion, l\'envoi reprendra tout seul' : state === 'ok' ? 'Synchronisé' : 'Connexion en cours';
  return {
    on: () => !!st, role: () => st?.role, links: () => st?.links, label, soon, merge,
    can: !window.claude,
    async create() {
      const c = { parent: code(), coach: code(), admin: code() }, h = { parent: await hash(c.parent), coach: await hash(c.coach), admin: await hash(c.admin) };
      await rpc('creer', { p_admin: h.admin, p_coach: h.coach, p_parent: h.parent });
      const l = k => location.origin + location.pathname + '#rejoindre-' + c[k];
      st = { hash: h.admin, role: 'admin', links: { parent: l('parent'), coach: l('coach'), admin: l('admin') }, rev: 0, base: {} }; keep(); await run();
    },
    async join(c) {
      const h = await hash(c), r = await rpc('lire', { p_code: h, p_depuis: 0 }); if (!r) return null;
      const me = S.me; S = emptyState(); S.me = { ...S.me, name: me.name, mode: me.mode, size: me.size, role: r.role };
      st = { hash: h, role: r.role, rev: r.rev, base: {} }; r.fiches.forEach(f => { set(f.p, f.d); st.base[f.p] = { d: f.d, r: f.r }; });
      state = 'ok'; done(false); paint(); soon(8000); return r.role;
    },
    async stop() { await rpc('supprimer', { p_code: st.hash }); st = null; clearTimeout(timer); keep(); },
    leave() { st = null; clearTimeout(timer); keep(); },
    start() { document.addEventListener('visibilitychange', () => { if (!document.hidden) soon(0); else if (st && waiting().length) run(); }); addEventListener('online', () => soon(0)); if (st) soon(0); }
  };
})();
