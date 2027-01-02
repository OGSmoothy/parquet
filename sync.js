/* Parquet : accès et synchronisation (Supabase, phase de test).
   L'app ne contient aucune donnée du club. Chaque appareil reçoit un jeton après s'être identifié ;
   le serveur vérifie les droits à chaque demande et n'envoie que ce que le rôle peut voir. */
const Sync = (() => {
  const URL_ = 'https://vuqgzjuavptpatxfpwdi.supabase.co/rest/v1/rpc/parquet_', KEY_ = 'sb_publishable_S9LVWWI59VbhCG5E_i9S-A_Q-TcmVcQ';
  const ESPACE = '7d0c1a52-6f5e-4c1b-9a33-5b2e8c4f1971', LS = 'parquet.sync.v2';
  const LISTS = ['gyms', 'coaches', 'teams', 'players', 'matches', 'events', 'news', 'docs', 'notifs'];
  let st = null, busy = false, again = false, timer = 0, state = '', gen = 0;
  try { st = JSON.parse(localStorage.getItem(LS)); } catch { }
  const keep = () => { try { st ? localStorage.setItem(LS, JSON.stringify(st)) : localStorage.removeItem(LS); } catch { } };
  const canon = v => Array.isArray(v) ? '[' + v.map(canon).join() + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join() + '}' : JSON.stringify(v ?? null);
  const eq = (a, b) => canon(a) === canon(b), copy = v => v == null ? null : JSON.parse(JSON.stringify(v));
  async function rpc(fn, body) {
    const r = await fetch(URL_ + fn, { method: 'POST', signal: AbortSignal.timeout(20000), headers: { apikey: KEY_, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw Error(r.status); return r.json();
  }
  function docs() {
    const o = { club: S.club }; LISTS.forEach(l => S[l].forEach(x => o[l + '/' + x.id] = x));
    Object.entries(S.att).forEach(([k, v]) => { if (Object.keys(v).length || st?.base['att/' + k]) o['att/' + k] = v; });
    Object.entries(S.cancelled).forEach(([k, v]) => o['cancelled/' + k] = { why: v }); return o;
  }
  function set(p, d) {
    const i = p.indexOf('/'), l = p.slice(0, i), id = p.slice(i + 1); d = copy(d);
    if (p === 'club') { if (d) S.club = d; } else if (l === 'att') d ? S.att[id] = d : delete S.att[id]; else if (l === 'cancelled') d ? S.cancelled[id] = d.why : delete S.cancelled[id];
    else if (LISTS.includes(l)) { const n = S[l].findIndex(x => x.id === id); if (!d) n >= 0 && S[l].splice(n, 1); else n < 0 ? S[l].push(d) : S[l][n] = d; }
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
    S.notifs.sort((a, b) => b.t.localeCompare(a.t));
  }
  /* Une fiche reçue : on garde ce qui n'est pas encore envoyé d'ici */
  function receive(f) {
    const old = st.base[f.p]?.d ?? null, mine = docs()[f.p] ?? null;
    /* Présences vues par une famille : les autres réponses sont anonymes et renumérotées, seules les miennes se fusionnent */
    let out = f.d;
    if (!st.base[f.p]) { /* première réception : la version du club */ } else if (family() && f.p.startsWith('att/') && f.d) { out = { ...f.d }; st.joueurs.forEach(j => { const v = merge(old?.[j], mine?.[j], f.d[j]); v ? out[j] = v : delete out[j]; }); } else out = merge(old, mine, f.d);
    if (f.d == null && !f.r) delete st.base[f.p]; else st.base[f.p] = { d: copy(f.d), r: f.r };
    if (!eq(out, mine)) { set(f.p, out); return true; } return false;
  }
  const family = () => st?.role === 'parent' || st?.role === 'joueur';
  const waiting = () => { const now = docs(), ops = []; for (const p in now) if (!eq(now[p], st.base[p]?.d ?? null)) ops.push({ p, d: now[p], b: st.base[p]?.r || 0 }); for (const p in st.base) if (!(p in now) && p !== 'club' && st.base[p].d != null) ops.push({ p, d: null, b: st.base[p].r }); return ops; };
  const done = ch => { tidy(); store.save(); keep(); if (ch) { paint(); refresh(); } };
  function out(why) { st = null; clearTimeout(timer); gen++; keep(); S = emptyState(); store.clear(); state = ''; paint(); hops = 0; cur = { page: '', arg: '' }; location.hash = 'entree'; route(); if (why) toast(why); }
  const identity = r => { st.role = r.role; st.nom = r.nom; st.pid = r.pid; st.joueurs = r.joueurs; S.me.name = r.nom; if (family()) { S.me.kids = r.joueurs; S.me.role = r.role; } else if (S.me.role !== 'parent') S.me.role = r.role; };
  async function run() {
    if (!st) return; if (busy) { again = true; return; } busy = true; const g = gen; let ch = false, bad = false, reload = false;
    try {
      const r = await rpc('lire', { p_jeton: st.jeton, p_depuis: st.rev }); if (g !== gen) return;
      if (!r) return out('Votre accès a été retiré ou a changé. Identifiez-vous à nouveau.');
      const was = canon([st.role, st.joueurs]); identity(r); if (was !== canon([st.role, st.joueurs])) ch = true;
      r.fiches.forEach(f => { if ((st.base[f.p]?.r || 0) < f.r) ch = receive(f) || ch; });
      if (!st.rev) { const got = new Set(r.fiches.map(f => f.p)); for (const p in st.base) if (!got.has(p)) { set(p, null); delete st.base[p]; ch = true; } }
      st.rev = r.rev;
      for (let n = 0; n < 12; n++) {
        const ops = waiting().slice(0, 200); if (!ops.length) break; const sent = JSON.parse(JSON.stringify(ops));
        const w = await rpc('ecrire', { p_jeton: st.jeton, p_ops: sent }); if (g !== gen) return;
        w.faits.forEach(f => st.base[f.p] = { d: sent.find(o => o.p === f.p).d, r: f.r });
        w.conflits.forEach(f => ch = receive(f) || ch);
        /* Refusé : on revient à la dernière version connue. « relire » : la fiche a changé entre-temps, on recharge tout */
        w.refus.forEach(f => { const b = st.base[f.p]; set(f.p, b?.d ?? null); ch = true; if (f.relire) { reload = true; st.rev = 0; for (const p in st.base) st.base[p].r = 0; again = true; } else bad = true; });
        if (reload) break;
      }
      state = 'ok'; done(ch); if (bad) toast('Ce changement n\'est pas autorisé. Il a été annulé.');
    } catch { if (g === gen) { state = 'off'; keep(); } } finally { busy = false; badge(); if (again && st) { again = false; soon(300); } }
  }
  function soon(ms = 500) { if (!st) return; clearTimeout(timer); timer = setTimeout(loop, ms); }
  async function loop() { clearTimeout(timer); if (!document.hidden) await run(); if (st) { clearTimeout(timer); timer = setTimeout(loop, S.matches.some(m => m.status === 'live') ? 4000 : 12000); } }
  const label = () => state === 'off' ? 'Pas de connexion, l\'envoi reprendra tout seul' : state === 'ok' ? 'À jour' : 'Connexion en cours';
  const badge = () => { document.body.classList.toggle('offline', !!st && state === 'off'); const e = document.querySelector('#netstate'); if (e) e.textContent = label(); };
  async function enter(r, seed) {
    if (r.erreur) return r.erreur;
    const me = S.me; S = seed ? demoState() : emptyState(); Object.assign(S.me, { mode: me.mode, size: me.size, name: r.nom, role: r.role, kids: seed ? S.me.kids : [] });
    st = { jeton: r.jeton, role: r.role, nom: r.nom, pid: r.pid, joueurs: r.joueurs, rev: 0, base: {} }; gen++; busy = false; keep(); store.save(); paint(); await run(); soon(8000); return '';
  }
  return {
    on: () => !!st, role: () => st?.role, pid: () => st?.pid, family, label, soon, merge,
    staff: async (nom, mdp) => enter(await rpc('staff', { p_espace: ESPACE, p_nom: nom, p_mdp: mdp })),
    install: async (cle, nom, a, c) => enter(await rpc('installer', { p_espace: ESPACE, p_cle: cle, p_nom: nom, p_admin: a, p_coach: c }), true),
    kid: async (role, nom, first, last, naiss) => {
      const more = st?.role === 'parent', r = await rpc('famille', { p_espace: ESPACE, p_role: role, p_nom: nom, p_prenom: first, p_famille: last, p_naissance: naiss, p_jeton: more ? st.jeton : null });
      if (!more) return enter(r); if (r.erreur) return r.erreur;
      st.joueurs = r.joueurs; S.me.kids = r.joueurs; st.rev = 0; for (const p in st.base) st.base[p].r = 0; await run(); return '';
    },
    call: (fn, body = {}, me) => rpc(fn, me ? { p_jeton: st.jeton, ...body } : body),
    access: id => rpc('acces', { p_jeton: st.jeton, p_retirer: id || null }),
    password: async (now, role, next) => (await rpc('mdp', { p_jeton: st.jeton, p_actuel: now, p_role: role, p_nouveau: next })).erreur || '',
    async leave() { try { await rpc('quitter', { p_jeton: st.jeton }); } catch { } out('Vous êtes déconnecté de cet appareil.'); },
    start() { document.addEventListener('visibilitychange', () => { if (!st) return; if (!document.hidden) soon(0); else if (waiting().length) run(); }); addEventListener('online', () => soon(0)); if (st) soon(0); }
  };
})();
