/* Parquet : espace parents. Aucune étape de build. */
const KEY = 'parquet.v2';
let S;
const $ = (q, r = document) => r.querySelector(q);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ic = (n, c = '') => `<svg class="ic ${c}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const by = (l, id) => S[l].find(x => x.id === id);
const plur = (n, s, p) => n + ' ' + (n > 1 ? p || s + 's' : s);
const store = {
  load() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } },
  clear() { try { localStorage.removeItem(KEY); } catch { } },
  save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { toast('Mémoire pleine : vos derniers changements ne sont pas enregistrés.'); } }
};

/* ---------- Dates ---------- */
const fmt = (o) => { const f = new Intl.DateTimeFormat('fr-FR', o); return d => f.format(new Date(d)); };
const dLong = fmt({ weekday: 'long', day: 'numeric', month: 'long' }), dShort = fmt({ weekday: 'short', day: 'numeric', month: 'short' }), dMonth = fmt({ month: 'long', year: 'numeric' }), dDay = fmt({ weekday: 'short' }), dM = fmt({ day: 'numeric', month: 'short' });
const cap1 = s => s.charAt(0).toUpperCase() + s.slice(1);
const hm = d => { const [h, m] = d.slice(11, 16).split(':'); return +h + ' h' + (m === '00' ? '' : ' ' + m); };
const minus = (dt, min) => { const d = new Date(new Date(dt) - min * 6e4); return ymd(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const dayDiff = dt => Math.round((new Date(dt.slice(0, 10) + 'T12:00') - new Date(ymd(new Date()) + 'T12:00')) / 864e5);
const rel = dt => { const n = dayDiff(dt); return n === 0 ? 'Aujourd\'hui' : n === 1 ? 'Demain' : n === -1 ? 'Hier' : n > 1 && n < 7 ? cap1(fmt({ weekday: 'long' })(dt)) : cap1(dShort(dt)); };
const ago = t => { const m = (Date.now() - new Date(t)) / 6e4; return m < 2 ? 'à l\'instant' : m < 60 ? 'il y a ' + Math.round(m) + ' min' : dayDiff(t) === 0 ? 'à ' + hm(t) : dayDiff(t) === -1 ? 'hier' : dM(t); };
const nowS = () => at(0, pad(new Date().getHours()) + ':' + pad(new Date().getMinutes()));

/* ---------- Données dérivées ---------- */
const isStaff = () => S.me.role === 'coach' || S.me.role === 'admin', isAdmin = () => S.me.role === 'admin';
const team = id => by('teams', id) || { id, name: 'Équipe supprimée', level: '', coaches: [], slots: [], table: [] };
const roster = id => S.players.filter(p => p.team === id).sort((a, b) => a.num - b.num);
const myKids = () => S.players.filter(p => S.me.kids.includes(p.id));
const myTeams = () => [...new Set(myKids().map(p => p.team))];
const focusTeams = () => { const f = S.me.filter, k = f && by('players', f); return k ? [k.team] : myTeams(); };
const pname = p => isStaff() || S.me.kids.includes(p.id) ? p.first + ' ' + p.last : p.first + ' ' + p.last[0] + '.';
const gymName = id => by('gyms', id)?.name || id || 'Lieu à préciser';
const gymAddr = id => by('gyms', id)?.addr || id || '';
const concerns = aud => !aud?.length || isStaff() || aud.some(t => myTeams().includes(t));
const audName = aud => !aud?.length ? 'Tout le club' : aud.map(t => team(t).name).join(', ');

function matchEv(m) { return { id: m.id, type: 'match', start: m.dt, end: minus(m.dt, -100), team: m.team, title: m.home ? team(m.team).name + ' reçoit ' + m.opp : team(m.team).name + ' à ' + m.opp, place: m.place, off: m.status === 'annule' && (m.reason || 'Match annulé'), m }; }
function trainEv(id) {
  const [, tid, day, i] = id.split('_'), t = by('teams', tid), s = t?.slots[+i];
  return s && { id, type: 'train', start: day + 'T' + s.s, end: day + 'T' + s.e, team: tid, title: 'Entraînement ' + t.name, place: s.g, off: S.cancelled[id] };
}
function evById(id) {
  if (id.startsWith('t_')) return trainEv(id);
  const m = by('matches', id); if (m) return matchEv(m);
  const e = by('events', id); return e && { ...e, type: e.kind, e };
}
function agenda(from, to, teams) {
  const out = [], ok = t => !teams || teams.includes(t);
  for (let d = new Date(from + 'T12:00'); ymd(d) <= to; d = addDays(d, 1)) S.teams.forEach(t => ok(t.id) && t.slots.forEach((s, i) => { if (+s.d === d.getDay()) out.push(trainEv('t_' + t.id + '_' + ymd(d) + '_' + i)); }));
  S.matches.forEach(m => ok(m.team) && m.dt.slice(0, 10) >= from && m.dt.slice(0, 10) <= to && out.push(matchEv(m)));
  S.events.forEach(e => e.end.slice(0, 10) >= from && e.start.slice(0, 10) <= to && out.push({ ...e, type: e.kind, e }));
  return out.sort((a, b) => a.start.localeCompare(b.start));
}
function standings(t) {
  const us = { name: S.club.name, us: true, w: 0, l: 0, pf: 0, pa: 0 }, rows = [us, ...t.table.map(r => ({ ...r }))];
  S.matches.filter(m => m.team === t.id && m.champ && m.status === 'final').forEach(m => {
    const o = rows.find(r => r.name === m.opp); us.pf += m.sf; us.pa += m.sa; m.sf > m.sa ? us.w++ : us.l++;
    if (o) { o.pf += m.sa; o.pa += m.sf; m.sa > m.sf ? o.w++ : o.l++; }
  });
  return rows.map(r => ({ ...r, j: r.w + r.l, pts: r.w * 2 + r.l, diff: r.pf - r.pa })).sort((a, b) => b.pts - a.pts || b.diff - a.diff);
}
const rank = t => { const i = standings(t).findIndex(r => r.us) + 1; return i === 1 ? '1er' : i + 'e'; };
const attOf = (ev, p) => S.att[ev]?.[p];
const pending = () => { const r = []; agenda(at(0).slice(0, 10), at(9).slice(0, 10), myTeams()).forEach(e => e.type === 'match' && !e.off && e.m.status === 'prevu' && myKids().filter(k => k.team === e.team && !attOf(e.id, k.id)).forEach(k => r.push({ e, k }))); return r; };
/* k : envoi sur les téléphones, « urgent », « match » ou « club ». Sans k, la notification reste dans l'app. */
function notify(txt, to, aud = [], k = '') { S.notifs.unshift({ id: uid(), t: nowS(), txt, to, aud, k, by: Sync.pid() }); S.notifs.length = Math.min(S.notifs.length, 80); }
const unread = () => S.notifs.filter(n => concerns(n.aud) && !S.me.read[n.id]);

/* ---------- Morceaux d'interface ---------- */
const crest = (n, us) => us && S.club.logo ? `<img class="crest logo" src="${esc(S.club.logo)}" alt="${esc(S.club.short)}">` : `<span class="crest ${us ? 'us' : ''}">${esc(us ? S.club.short : n.split(/[\s-]+/).map(w => w[0]).join('').slice(0, 3).toUpperCase())}</span>`;
const jersey = (n, c = '') => `<span class="jersey ${c}"><svg viewBox="0 0 48 52" aria-hidden="true"><path d="M13 2h6c1 5 9 5 10 0h6c0 9 2 13 8 15v31c0 1-1 2-2 2H7c-1 0-2-1-2-2V17c6-2 8-6 8-15z"/></svg><b>${esc(n)}</b></span>`;
const seg = (act, cur, opts) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button data-a="${act}" data-v="${esc(v)}" aria-pressed="${v === cur}">${esc(l)}</button>`).join('')}</div>`;
const topbar = (title, right = '', back = true) => `<header class="top">${back ? `<button class="round" data-a="back" aria-label="Retour">${ic('back')}</button>` : ''}<h1>${esc(title)}</h1><div class="right">${right}</div></header>`;
const empty = (i, t, cta = '') => `<div class="empty">${ic(i)}<p>${t}</p>${cta}</div>`;
const kidChips = () => { const k = myKids(); return k.length < 2 ? '' : `<div class="chips" role="group" aria-label="Filtrer par enfant">${[['', 'Tous'], ...k.map(p => [p.id, p.first])].map(([v, l]) => `<button class="chip" data-a="kid" data-v="${v}" aria-pressed="${S.me.filter === v}">${esc(l)}</button>`).join('')}</div>`; };
const typeIc = { match: 'trophy', train: 'dumb', stage: 'tent', event: 'party' }, typeName = { match: 'Match', train: 'Entraînement', stage: 'Stage', event: 'Événement' };

const court = `<svg class="court" viewBox="0 0 400 330" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
<rect class="key" x="146" y="-90" width="108" height="272"/>
<g class="ln"><path d="M146-90V182H254V-90"/><path d="M158 182a42 42 0 0 0 84 0"/><path d="M18-90V182A182 90 0 0 0 382 182V-90"/><path d="M168 34a32 32 0 0 0 64 0"/><path d="M180 20h40"/></g>
<circle class="hoop" cx="200" cy="34" r="12"/></svg><i class="ball" aria-hidden="true"></i>`;

function yesNo(ev, k) {
  const v = attOf(ev.id, k.id);
  return `<div class="yn"><span>${esc(k.first)}</span><div class="pair">
  <button data-a="att" data-ev="${ev.id}" data-p="${k.id}" data-v="in" class="in" aria-pressed="${v === 'in' || v === 'late'}">${ic('check')}Présent</button>
  <button data-a="att" data-ev="${ev.id}" data-p="${k.id}" data-v="out" class="out" aria-pressed="${v === 'out'}">${ic('x')}Absent</button></div></div>`;
}
function evRow(e, showDay) {
  const kids = myKids().filter(k => k.team === e.team), m = e.m, mine = kids.map(k => attOf(e.id, k.id));
  let side = '';
  if (e.off) side = '<span class="tagx off">Annulé</span>';
  else if (m?.status === 'final') side = `<span class="score ${m.sf > m.sa ? 'win' : ''}">${m.sf}<i>${m.sa}</i></span>`;
  else if (m?.status === 'live') side = `<span class="tagx live">Direct ${m.sf}-${m.sa}</span>`;
  else if (kids.length && e.type === 'match' && e.start >= at(0)) side = mine.some(v => !v) ? '<span class="tagx todo">À répondre</span>' : ic('check', 'okc');
  const multi = e.e && e.start.slice(0, 10) !== e.end.slice(0, 10);
  return `<a class="ev ${e.type} ${e.off ? 'isoff' : ''}" href="#evt-${e.id}"><span class="when">${showDay ? `<b>${esc(rel(e.start))}</b>` : ''}<span>${hm(e.start)}</span></span>
  <span class="what"><b>${esc(e.title)}</b><small>${multi ? 'Jusqu\'au ' + dM(e.end) + ', ' : ''}${esc(gymName(e.place))}</small></span>${side}</a>`;
}
function newsItem(n, full) {
  const liked = S.me.likes[n.id], voted = S.me.votes[n.id];
  let poll = '';
  if (n.poll) {
    const tot = n.poll.opts.reduce((a, o) => a + o.n, 0) || 1;
    poll = `<div class="poll">${n.poll.opts.map((o, i) => voted != null || n.closed ? `<button class="bar" data-a="vote" data-id="${n.id}" data-v="${i}" aria-pressed="${voted === i}"><i style="width:${Math.round(o.n / tot * 100)}%"></i><span>${esc(o.t)}</span><b>${Math.round(o.n / tot * 100)} %</b></button>` : `<button class="bar" data-a="vote" data-id="${n.id}" data-v="${i}"><span>${esc(o.t)}</span></button>`).join('')}<small>${plur(n.poll.opts.reduce((a, o) => a + o.n, 0), 'vote')}${voted != null ? ', touchez une autre réponse pour changer' : ''}</small></div>`;
  }
  return `<article class="news ${n.urgent ? 'urgent' : ''}"><div class="meta"><span>${pinned(n) ? ic('pinned') : ''}${esc(n.tag || 'Actu')}</span><time>${ago(n.date)}</time></div>
  <h3>${full ? esc(n.title) : `<a href="#actu-${n.id}">${esc(n.title)}</a>`}</h3><p>${esc(full || n.body.length < 190 ? n.body : n.body.slice(0, 170).replace(/\s\S*$/, '') + '…')}</p>${poll}
  <footer><span>${esc(n.author)}${n.aud.length ? ', pour ' + esc(audName(n.aud)) : ''}</span><button class="like" data-a="like" data-id="${n.id}" aria-pressed="${!!liked}" aria-label="J'aime">${ic('heart')}${n.likes}</button></footer></article>`;
}
const visNews = () => S.news.filter(n => concerns(n.aud)).sort((a, b) => !!pinned(b) - !!pinned(a) || b.date.localeCompare(a.date));
const evCard = e => { const left = e.cap ? e.cap - e.regs.length : null, mine = e.regs.some(r => S.me.kids.includes(r) || r === Sync.pid()); return `<a class="camp ${e.kind}" href="#evt-${e.id}"><span class="date"><b>${+e.start.slice(8, 10)}</b>${esc(fmt({ month: 'short' })(e.start))}</span><span class="what"><b>${esc(e.title)}</b><small>${esc(e.ages)}${+e.price ? ', ' + esc(e.price) + ' €' : ', gratuit'}</small>${e.cap ? `<span class="gauge"><i style="width:${Math.min(100, e.regs.length / e.cap * 100)}%"></i></span><small>${mine ? 'Vous êtes inscrits' : left > 0 ? plur(left, 'place') + ' restante' + (left > 1 ? 's' : '') : 'Complet'}</small>` : ''}</span></a>`; };

/* ---------- Pages ---------- */
const UI = { ag: 'mine', month: null, day: null, club: 'actus', acces: null, teamTab: {}, q: '' };
const P = {
  accueil() {
    const teams = focusTeams(), today = at(0).slice(0, 10);
    const list = agenda(today, at(45).slice(0, 10), isStaff() && !teams.length ? null : teams).filter(e => e.end >= nowS() || e.m?.status === 'live');
    const live = S.matches.find(m => m.status === 'live' && (isStaff() || myTeams().includes(m.team)));
    const nx = live ? matchEv(live) : list.find(e => e.type === 'match' && !e.off && e.m.status !== 'final');
    const tr = list.find(e => e.type === 'train' && !e.off), todo = pending().filter(x => x.e.id !== nx?.id && teams.includes(x.e.team));
    const docs = myKids().filter(k => teams.includes(k.team) && Object.values(k.doc).some(v => !v)), un = unread().length;
    const pin = visNews().find(pinned), res = S.matches.filter(m => m.status === 'final' && (teams.includes(m.team) || !teams.length)).sort((a, b) => b.dt.localeCompare(a.dt)).slice(0, 6);
    const stage = S.events.filter(e => e.end >= nowS()).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 2);
    const ks = nx ? myKids().filter(k => k.team === nx.team) : [], m = nx?.m;
    const n = nx ? dayDiff(nx.start) : 0;
    return `<section class="hero"><header class="top">${crest('', true)}<h1>${esc(S.club.name)}</h1><div class="right"><a class="round" href="#recherche" aria-label="Rechercher">${ic('search')}</a><a class="round" href="#notifs" aria-label="Notifications${un ? ', ' + un + ' non lues' : ''}">${ic('bell')}${un ? `<em>${un}</em>` : ''}</a>${isStaff() ? `<a class="round" href="#profil" aria-label="Mon profil">${ic('user')}</a>` : ''}</div></header>
    ${kidChips()}
    ${nx ? `<div class="floor">${court}<a class="duel" href="#evt-${nx.id}"><span class="side">${crest('', true)}<b>${esc(team(nx.team).name)}</b></span>
      <span class="mid">${m.status === 'live' ? `<b class="big">${m.sf}-${m.sa}</b><small>${m.q > 4 ? 'Prolongation' : 'Quart-temps ' + m.q}</small>` : `<b class="big ${n < 2 ? 'long' : ''}">${n === 0 ? hm(nx.start) : n === 1 ? 'Demain' : n + ' j'}</b><small>${n === 0 ? 'aujourd\'hui' : n === 1 ? hm(nx.start) : 'avant le match'}</small>`}</span>
      <span class="side">${crest(m.opp)}<b>${esc(m.opp)}</b></span></a></div>
      <div class="heroinfo"><p><b>${esc(cap1(dLong(nx.start)))}, ${hm(nx.start)}</b><br>${m.home ? 'À domicile' : 'À l\'extérieur'}, ${esc(gymName(nx.place))}<br>Rendez-vous à ${hm(minus(nx.start, m.rdv))}</p>${m.status === 'live' ? '' : ks.map(k => yesNo(nx, k)).join('')}</div>`
      : `<div class="floor none">${court}<p>${S.teams.length ? 'Pas de match prévu pour le moment.' : 'Le terrain est prêt. Commencez par créer vos équipes.'}</p>${isAdmin() ? '<a class="btn light" href="#admin">Ouvrir l\'espace admin</a>' : ''}</div>`}</section>
    <div class="body">
    ${!Sync.family() && !isStaff() ? `<button class="strip viewas" data-a="role" data-v="${Sync.role()}">${ic('eye')}<span><b>Vue parent</b><small>Touchez pour retrouver vos droits</small></span></button>` : ''}
    ${Push.strip()}
    ${pin ? `<a class="strip ${pin.urgent ? 'urgent' : ''}" href="#actu-${pin.id}">${ic(pin.urgent ? 'alert' : 'pinned')}<span><b>${esc(pin.title)}</b><small>${ago(pin.date)}</small></span>${ic('next')}</a>` : ''}
    ${todo.length || docs.length ? `<h2>À faire</h2><div class="panel">${todo.map(({ e, k }) => `<div class="todo"><a href="#evt-${e.id}"><b>${esc(e.m.opp)}, ${esc(rel(e.start).toLowerCase())}</b><small>${esc(team(e.team).name)}, ${hm(e.start)}</small></a>${yesNo(e, k)}</div>`).join('')}${docs.map(k => `<a class="line" href="#joueur-${k.id}">${ic('file')}<span><b>Dossier de ${esc(k.first)}</b><small>${esc(missing(k))}</small></span>${ic('next')}</a>`).join('')}</div>` : ''}
    <div class="bento">${tr ? `<a class="tile wide" href="#evt-${tr.id}"><small>Prochain entraînement</small><b>${esc(rel(tr.start))}, ${hm(tr.start)}</b><span>${esc(team(tr.team).name)}<br>${esc(gymName(tr.place))}</span></a>` : ''}
    ${teams.slice(0, 2).map(t => `<a class="tile rk" href="#equipe-${t}" data-tab="classement"><small>${esc(team(t).name)}</small>${S.matches.some(x => x.team === t && x.champ && x.status === 'final') ? `<b class="big">${rank(team(t))}</b><span>sur ${team(t).table.length + 1}</span>` : '<b>Équipe</b><span>Voir l\'effectif</span>'}</a>`).join('')}</div>
    <h2>Les prochains jours<a href="#agenda">Agenda</a></h2><div class="panel">${list.filter(e => e.id !== nx?.id).slice(0, 5).map(e => evRow(e, true)).join('') || empty('cal', 'Rien de prévu. Profitez-en.')}</div>
    ${res.length ? `<h2>Derniers résultats</h2><div class="rail">${res.map(m => `<a class="res ${m.sf > m.sa ? 'win' : ''}" href="#evt-${m.id}"><small>${esc(team(m.team).name)}, ${dM(m.dt)}</small><span><i>${esc(S.club.short)}</i><b>${m.sf}</b></span><span><i>${esc(m.opp)}</i><b>${m.sa}</b></span></a>`).join('')}</div>` : ''}
    ${stage.length ? `<h2>Stages et événements<a href="#club" data-seg="stages">Tout voir</a></h2><div class="panel">${stage.map(evCard).join('')}</div>` : ''}
    ${S.club.demo ? '<p class="hint demo">Maquette de test, non officielle. Les joueurs, coachs, matchs, stages et résultats sont fictifs.</p>' : ''}</div>`;
  },

  agenda() {
    const teams = UI.ag === 'mine' ? focusTeams() : null, today = at(0).slice(0, 10);
    UI.day ??= today; UI.month ??= today.slice(0, 7);
    const [y, mo] = UI.month.split('-').map(Number), first = new Date(y, mo - 1, 1, 12), start = addDays(first, -((first.getDay() + 6) % 7)), last = new Date(y, mo, 0, 12);
    const weeks = Math.ceil(((first.getDay() + 6) % 7 + last.getDate()) / 7), all = agenda(ymd(start), ymd(addDays(start, weeks * 7 - 1)), teams);
    const on = d => all.filter(e => e.start.slice(0, 10) <= d && e.end.slice(0, 10) >= d);
    let cells = ''; for (let i = 0; i < weeks * 7; i++) { const d = ymd(addDays(start, i)), ev = on(d), types = [...new Set(ev.filter(e => !e.off).map(e => e.type))]; cells += `<button data-a="day" data-v="${d}" class="${d.slice(0, 7) !== UI.month ? 'dim' : ''} ${d === today ? 'now' : ''}" aria-pressed="${d === UI.day}" aria-label="${dLong(d + 'T12:00')}, ${plur(ev.length, 'rendez-vous', 'rendez-vous')}"><span>${+d.slice(8)}</span><i>${types.map(t => `<u class="${t}"></u>`).join('')}</i></button>`; }
    const next = agenda(ymd(addDays(new Date(UI.day + 'T12:00'), 1)), ymd(addDays(new Date(UI.day + 'T12:00'), 10)), teams).filter(e => e.start.slice(0, 10) > UI.day).slice(0, 8);
    return topbar('Agenda', `<button class="round" data-a="icsall" aria-label="Ajouter à mon calendrier">${ic('down')}</button>${isStaff() ? `<a class="round hot" href="#creer" aria-label="Ajouter">${ic('plus')}</a>` : ''}`, false) +
      `<div class="body">${myTeams().length ? seg('ag', UI.ag, [['mine', S.me.role === 'joueur' ? 'Mon équipe' : 'Mes enfants'], ['all', 'Tout le club']]) : ''}${UI.ag === 'mine' ? kidChips() : ''}
      <div class="cal"><div class="calh"><button class="round" data-a="month" data-v="-1" aria-label="Mois précédent">${ic('back')}</button><b>${esc(cap1(dMonth(first)))}</b>${UI.day !== today ? `<button class="mini" data-a="day" data-v="${today}">Aujourd'hui</button>` : ''}<button class="round" data-a="month" data-v="1" aria-label="Mois suivant">${ic('next')}</button></div>
      <div class="grid dow">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(x => `<span>${x}</span>`).join('')}</div><div class="grid">${cells}</div>
      <p class="legend"><span><u class="match"></u>Match</span><span><u class="train"></u>Entraînement</span><span><u class="stage"></u>Stage</span><span><u class="event"></u>Événement</span></p></div>
      <div class="calist"><h2>${esc(cap1(dLong(UI.day + 'T12:00')))}</h2><div class="panel">${on(UI.day).map(e => evRow(e)).join('') || empty('cal', 'Rien ce jour-là.')}</div>
      ${next.length ? `<h2>Ensuite</h2><div class="panel">${next.map(e => evRow(e, true)).join('')}</div>` : ''}</div></div>`;
  },

  equipes() {
    const mine = myTeams(), row = t => { const nx = S.matches.filter(m => m.team === t.id && m.status === 'prevu').sort((a, b) => a.dt.localeCompare(b.dt))[0], ps = roster(t.id); return `<a class="teamrow" href="#equipe-${t.id}">${jersey(t.name.split(/[ ,]/)[0].replace('Seniors', 'S'), mine.includes(t.id) ? 'us' : '')}<span class="what"><b>${esc(t.name)}</b><small>${esc(t.level)}${ps.length ? ', ' + plur(ps.length, 'joueur') : ''}</small>${nx ? `<small>${esc(rel(nx.dt))} : ${nx.home ? 'reçoit' : 'à'} ${esc(nx.opp)}</small>` : ''}</span>${ic('next')}</a>`; };
    return topbar('Équipes', isAdmin() ? `<a class="round hot" href="#f-equipe" aria-label="Créer une équipe">${ic('plus')}</a>` : '', false) + `<div class="body">
    ${!S.teams.length ? empty('team', 'Aucune équipe pour le moment.', isAdmin() ? '<a class="btn" href="#f-equipe">Créer une équipe</a>' : '') : ''}
    ${mine.length ? `<h2>${S.me.role === 'joueur' ? 'Mon équipe' : 'Mes enfants'}</h2><div class="panel">${mine.map(t => row(team(t))).join('')}</div>` : ''}
    ${S.teams.some(t => !mine.includes(t.id)) ? `<h2>${mine.length ? 'Les autres équipes' : 'Toutes les équipes'}</h2><div class="panel">${S.teams.filter(t => !mine.includes(t.id)).map(row).join('')}</div>` : ''}
    ${S.coaches.length ? `<h2>Les coachs</h2><div class="panel two">${S.coaches.map(coachRow).join('')}</div>` : ''}</div>`;
  },

  equipe(id) {
    const mine = myTeams(), t = by('teams', id); if (!t) return topbar('Équipe') + empty('team', 'Cette équipe n\'existe plus.');
    const tab = UI.teamTab[id] || 'effectif', ms = S.matches.filter(m => m.team === id).sort((a, b) => a.dt.localeCompare(b.dt)), fin = ms.filter(m => m.status === 'final'), w = fin.filter(m => m.sf > m.sa).length;
    let c = '';
    if (tab === 'effectif') c = `<h2>Coachs</h2><div class="panel">${t.coaches.map(x => by('coaches', x)).filter(Boolean).map(coachRow).join('') || empty('users', 'Aucun coach désigné.')}</div>
      <h2>Entraînements</h2><div class="panel">${t.slots.map(s => `<div class="line">${ic('clock')}<span><b>${cap1(fmt({ weekday: 'long' })(addDays(new Date(2024, 0, 7, 12), +s.d)))}, ${hm('0000-00-00T' + s.s)} à ${hm('0000-00-00T' + s.e)}</b><small>${esc(gymName(s.g))}</small></span></div>`).join('') || empty('clock', 'Aucun créneau.')}</div>
      <h2>Effectif${isAdmin() ? `<a href="#f-joueur~${id}">Ajouter</a>` : ''}</h2>${!isStaff() && !mine.includes(id) ? `<div class="panel">${empty('lock', 'L\'effectif est visible par les familles de cette équipe.')}</div>` : `<div class="bench">${roster(id).map(p => `<a href="#joueur-${p.id}">${jersey(p.num, S.me.kids.includes(p.id) ? 'us' : '')}<span>${esc(pname(p))}</span></a>`).join('')}</div>`}`;
    if (tab === 'matchs') c = `<div class="panel">${ms.filter(m => m.status !== 'final').map(m => evRow(matchEv(m), true)).join('') || empty('cal', 'Aucun match à venir.')}</div>${fin.length ? `<h2>Résultats</h2><div class="panel">${fin.reverse().map(m => evRow(matchEv(m), true)).join('')}</div>` : ''}`;
    if (tab === 'classement') {
      const st = standings(t), last = ms.filter(m => m.status === 'final').slice(-6), mx = Math.max(1, ...last.map(m => Math.max(m.sf, m.sa)));
      c = t.table.length ? `<table class="rank"><thead><tr><th scope="col" class="p">#</th><th scope="col">Équipe</th><th scope="col">J</th><th scope="col">G</th><th scope="col">P</th><th scope="col">Diff.</th><th scope="col">Pts</th></tr></thead><tbody>${st.map((r, i) => `<tr class="${r.us ? 'us' : ''}"><td class="p">${i + 1}</td><th scope="row">${esc(r.name)}</th><td>${r.j}</td><td>${r.w}</td><td>${r.l}</td><td>${r.diff > 0 ? '+' : ''}${r.diff}</td><td><b>${r.pts}</b></td></tr>`).join('')}</tbody></table><p class="hint">Victoire 2 points, défaite 1 point. Le classement suit les scores saisis par le club ; celui de la fédération fait foi.</p>${isAdmin() ? `<a class="btn soft" href="#f-classement~${id}">${ic('edit')}Modifier les autres équipes</a>` : ''}
        ${last.length ? `<h2>Points marqués et encaissés</h2><div class="panel bars">${last.map(m => `<a href="#evt-${m.id}"><small>${esc(m.opp)}</small><span><i class="f" style="width:${m.sf / mx * 82}%"></i><b>${m.sf}</b></span><span><i style="width:${m.sa / mx * 82}%"></i><b>${m.sa}</b></span></a>`).join('')}</div>` : ''}` : empty('trophy', 'Pas de classement pour cette équipe.', isAdmin() ? `<a class="btn" href="#f-classement~${id}">Ajouter les équipes de la poule</a>` : '');
    }
    return `<section class="hero slim">${court}${topbar(t.name, isAdmin() ? `<a class="round" href="#f-equipe~${id}" aria-label="Modifier l'équipe">${ic('edit')}</a>` : '')}<p class="lvl">${esc(t.level)}</p><div class="trio"><span><b class="big">${t.table.length && fin.length ? rank(t) : '–'}</b>classement</span><span><b class="big">${w}</b>${w > 1 ? 'victoires' : 'victoire'}</span><span><b class="big">${fin.length - w}</b>${fin.length - w > 1 ? 'défaites' : 'défaite'}</span></div></section>
    <div class="body">${seg('ttab:' + id, tab, [['effectif', 'Effectif'], ['matchs', 'Matchs'], ['classement', 'Classement']])}${c}${isStaff() ? `<button class="btn soft" data-a="pubteam" data-id="${id}">${ic('club')}Publier pour l\'équipe</button>` : ''}</div>`;
  },

  club() {
    const t = UI.club, staff = isStaff(); let c;
    if (t === 'actus') c = `<h2 class="sr">Actus</h2><div class="feed">${visNews().map(n => newsItem(n)).join('') || empty('club', 'Pas encore d\'actu.', staff ? '<a class="btn" href="#pub">Publier la première</a>' : '')}</div>`;
    else if (t === 'stages') { const up = S.events.filter(e => e.end >= nowS()).sort((a, b) => a.start.localeCompare(b.start)), g = k => up.filter(e => e.kind === k); c = [['stage', 'Stages'], ['event', 'Événements']].map(([k, l]) => `<h2>${l}</h2><div class="panel">${g(k).map(evCard).join('') || empty(typeIc[k], 'Rien de prévu pour l\'instant.')}</div>`).join(''); }
    else c = `<h2>Gymnases</h2><div class="panel">${S.gyms.map(g => `<a class="line" target="_blank" rel="noopener" href="${mapUrl(g.addr)}">${ic('pin')}<span><b>${esc(g.name)}</b><small>${esc(g.addr)}</small></span>${ic('link')}</a>`).join('') || empty('pin', 'Aucun gymnase.')}</div>
      <h2>Documents</h2><div class="panel">${S.docs.map(d => `<a class="line" href="#doc-${d.id}">${ic('file')}<span><b>${esc(d.title)}</b></span>${ic('next')}</a>`).join('') || empty('file', 'Aucun document.')}</div>
      ${S.club.mail || S.club.links?.length ? `<h2>Le club</h2><div class="panel">${S.club.mail ? `<a class="line" href="mailto:${esc(S.club.mail)}">${ic('mail')}<span><b>${esc(S.club.mail)}</b><small>Écrire au club</small></span></a>` : ''}${(S.club.links || []).filter(l => /^https:/.test(l[1])).map(([n, u]) => `<a class="line" target="_blank" rel="noopener" href="${esc(u)}">${ic('link')}<span><b>${esc(n)}</b></span></a>`).join('')}</div>` : ''}
      <h2>Les coachs</h2><div class="panel two">${S.coaches.map(coachRow).join('')}</div>`;
    return topbar('Vie du club', staff ? `<a class="round hot" href="#creer" aria-label="Publier">${ic('plus')}</a>` : '', false) + `<div class="body">${seg('club', t, [['actus', 'Actus'], ['stages', 'Stages et fêtes'], ['infos', 'Infos']])}${c}</div>`;
  },

  entree(k) {
    const kid = k === 'joueur' ? 'Votre' : 'Son', f = (n, l, t, x = '') => `<div class="fld"><label for="e_${n}">${l}</label><input id="e_${n}" name="${n}" type="${t}" required ${x}></div>`;
    const head = (t, d) => `<section class="hero gate small">${court}<header class="top"><button class="round" data-a="back" aria-label="Retour">${ic('back')}</button><h1>${t}</h1></header><p>${d}</p></section>`;
    if (k === 'parent' || k === 'joueur') return head(k === 'parent' ? 'Je suis parent' : 'Je suis licencié', k === 'parent' ? 'Le club retrouve votre enfant dans la liste de ses licenciés.' : 'Le club vous retrouve dans la liste de ses licenciés.') + `<div class="body"><form data-f="entree" data-k="${k}" novalidate>
      ${k === 'parent' ? f('nom', 'Votre prénom et votre nom', 'text', 'autocomplete="name" maxlength="60"') + '<h2>Votre enfant</h2>' : ''}${f('first', kid + ' prénom', 'text', 'autocomplete="off" maxlength="40"')}${f('last', kid + ' nom', 'text', 'autocomplete="off" maxlength="40"')}${f('naiss', k === 'joueur' ? 'Votre date de naissance' : 'Sa date de naissance', 'date', `max="${at(0).slice(0, 10)}"`)}
      <p class="err" role="alert"></p><button class="btn">${k === 'parent' ? 'Retrouver mon enfant' : 'Me retrouver'}</button></form><p class="hint">Ces informations servent seulement à vérifier la licence. La date de naissance n'est jamais affichée aux autres familles.</p></div>`;
    if (k === 'staff') return head('Coachs et admins', 'Le mot de passe du club ouvre les bons droits.') + `<div class="body"><form data-f="entree" data-k="staff" novalidate>${f('nom', 'Votre prénom et votre nom', 'text', 'autocomplete="name" maxlength="60"')}${f('mdp', 'Mot de passe', 'password', 'autocomplete="current-password" maxlength="72"')}<p class="err" role="alert"></p><button class="btn">Se connecter</button></form></div>`;
    return `<section class="hero gate">${court}<div class="gatein"><img src="icons/club.png" alt="" width="132" height="136"><h1>Celtic La Riche Basket</h1><p>Entraînements, matchs et vie du club, sur votre téléphone.</p></div></section>
      <div class="body doors"><a class="door" href="#entree-parent">${ic('users')}<span><b>Je suis parent</b><small>D'un ou plusieurs licenciés</small></span>${ic('next')}</a><a class="door" href="#entree-joueur">${ic('team')}<span><b>Je suis licencié</b><small>Joueur ou joueuse du club</small></span>${ic('next')}</a><a class="staffdoor" href="#entree-staff">${ic('lock')}Accès coachs et admins</a>${installCard()}<p class="hint demo">Maquette de test, non officielle.</p></div>`;
  },

  installer(k) {
    const f = (n, l, t, x) => `<div class="fld"><label for="e_${n}">${l}</label><input id="e_${n}" name="${n}" type="${t}" required ${x}></div>`;
    return `<section class="hero gate small">${court}<header class="top"><h1>Mise en route</h1></header><p>Choisissez les mots de passe du club. Ce lien ne sert qu'une fois.</p></section><div class="body"><form data-f="entree" data-k="install" data-cle="${esc(k)}" novalidate>${f('nom', 'Votre prénom et votre nom', 'text', 'autocomplete="name" maxlength="60"')}${f('admin', 'Mot de passe des admins', 'password', 'autocomplete="new-password" minlength="10" maxlength="72"')}${f('coach', 'Mot de passe des coachs', 'password', 'autocomplete="new-password" minlength="10" maxlength="72"')}<p class="hint">Dix caractères au minimum, et deux mots de passe différents. Trois ou quatre mots au hasard se retiennent bien.</p><p class="err" role="alert"></p><button class="btn">Ouvrir le club</button></form></div>`;
  },

  notifs() {
    const l = S.notifs.filter(n => concerns(n.aud)), h = topbar('Notifications') + `<div class="body"><div class="panel">${l.map(n => `<a class="line ${S.me.read[n.id] ? '' : 'new'}" href="#${n.to}"><span><b>${esc(n.txt)}</b><small>${ago(n.t)}</small></span>${ic('next')}</a>`).join('') || empty('bell', 'Tout est lu.')}</div></div>`;
    return h;
  },

  recherche() { return topbar('Rechercher') + `<div class="body"><label class="sr" for="q">Rechercher</label><input id="q" type="search" data-i="q" value="${esc(UI.q)}" placeholder="Un joueur, un coach, un adversaire, une actu"><div id="found">${found()}</div></div>`; },

  profil() {
    const m = S.me, real = Sync.role(), fam = Sync.family(), player = real === 'joueur';
    return topbar('Mon profil', '', isStaff()) + `<div class="body"><div class="idcard"><span class="disc xl">${esc(m.name.split(' ').map(x => x[0]).join('').slice(0, 2).toUpperCase())}</span><div><h2 class="st">${esc(m.name)}</h2><p>${ROLE[real]}</p></div></div>
    <h2>${player ? 'Ma fiche' : 'Mes enfants'}${player ? '' : fam ? '<a href="#enfant">Ajouter</a>' : '<a href="#enfants">Modifier</a>'}</h2><div class="panel">${myKids().map(k => `<a class="line" href="#joueur-${k.id}">${jersey(k.num, 'us')}<span><b>${esc(k.first)} ${esc(k.last)}</b><small>${esc(team(k.team).name)}</small></span>${ic('next')}</a>`).join('') || empty('users', 'Vos enfants jouent au club ? Ajoutez-les pour voir leurs matchs en premier.')}</div>
    <h2>Affichage</h2><div class="panel form"><span class="lb">Apparence</span>${seg('mode', m.mode, [['auto', 'Auto'], ['light', 'Clair'], ['dark', 'Sombre']])}<span class="lb">Taille du texte</span>${seg('size', String(m.size), [['1', 'Normale'], ['1.1', 'Grande'], ['1.22', 'Très grande']])}</div>
    ${fam ? '' : `<h2>Affichage de l'app</h2><div class="panel form">${seg('role', m.role, [[real, 'Vue ' + real], ['parent', 'Vue parent']])}</div>${isStaff() ? `<a class="btn" href="#admin">${ic('gear')}Ouvrir l'espace ${m.role}</a>` : ''}`}
    ${Push.card()}
    <h2>Mon accès</h2><div class="panel"><div class="line">${ic('shield')}<span><b>Connecté sur cet appareil</b><small id="netstate">${Sync.label()}</small></span></div><button class="line" data-a="leave">${ic('out')}<span><b>Se déconnecter</b><small>Efface les données du club de cet appareil</small></span></button></div>${installCard()}</div>`;
  }
};
let installer = null;
const installed = () => matchMedia('(display-mode:standalone)').matches || navigator.standalone;
const installCard = () => installed() ? '' : installer ? `<button class="btn soft" data-a="install">${ic('down')}Installer l'app sur ce téléphone</button>` : /iPhone|iPad/.test(navigator.userAgent) ? `<p class="hint ios">${ic('share')}<span>Pour l'installer : bouton Partager de Safari, puis « Sur l'écran d'accueil ».</span></p>` : '';
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installer = e; if (['entree', 'profil'].includes(cur.page) && !cur.arg) draw(cur.page, cur.arg, true); });
addEventListener('appinstalled', () => { installer = null; });
const ROLE = { parent: 'Parent', joueur: 'Licencié', coach: 'Coach', admin: 'Admin' };
const DOCN = { licence: 'licence signée', sante: 'questionnaire de santé', image: 'autorisation photo', cotis: 'cotisation' };
const missing = p => 'Il manque : ' + Object.keys(DOCN).filter(k => !p.doc[k]).map(k => DOCN[k]).join(', ');
const coachRow = c => `<a class="line" href="#coach-${c.id}"><span class="disc">${esc(c.name.split(' ').map(x => x[0]).join('').slice(0, 2))}</span><span><b>${esc(c.name)}</b><small>${esc(S.teams.filter(t => t.coaches.includes(c.id)).map(t => t.name).join(', ') || c.role)}</small></span>${ic('next')}</a>`;
const mapUrl = a => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(a);
function found() {
  const norm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), q = norm(UI.q.trim()); if (q.length < 2) return '<p class="hint">Tapez au moins deux lettres.</p>';
  const hit = (...a) => a.some(x => norm(x).includes(q)), line = (h, i, a, b) => `<a class="line" href="#${h}">${ic(i)}<span><b>${esc(a)}</b><small>${esc(b)}</small></span>${ic('next')}</a>`;
  const r = [...S.teams.filter(t => hit(t.name, t.level)).map(t => line('equipe-' + t.id, 'team', t.name, t.level)), ...S.players.filter(p => hit(pname(p))).map(p => line('joueur-' + p.id, 'user', pname(p), team(p.team).name)), ...S.coaches.filter(c => hit(c.name)).map(c => line('coach-' + c.id, 'users', c.name, c.role)), ...S.matches.filter(m => hit(m.opp)).map(m => line('evt-' + m.id, 'trophy', matchEv(m).title, rel(m.dt))), ...S.events.filter(e => hit(e.title, e.desc)).map(e => line('evt-' + e.id, typeIc[e.kind], e.title, dM(e.start))), ...visNews().filter(n => hit(n.title, n.body)).map(n => line('actu-' + n.id, 'club', n.title, ago(n.date))), ...S.docs.filter(d => hit(d.title, d.body)).map(d => line('doc-' + d.id, 'file', d.title, 'Document'))].slice(0, 30);
  return r.length ? `<div class="panel">${r.join('')}</div>` : empty('search', 'Aucun résultat pour « ' + esc(UI.q) + ' ».');
}

/* ---------- Fiches ---------- */
const H = {
  evt(id) {
    const e = evById(id); if (!e) return empty('cal', 'Ce rendez-vous n\'existe plus.');
    if (e.e) return campSheet(e.e);
    const m = e.m, ps = roster(e.team), a = S.att[id] || {}, cnt = v => Object.values(a).filter(x => x === v).length, yes = cnt('in') + cnt('late'), kids = myKids().filter(k => k.team === e.team), past = e.end < nowS(), staff = isStaff();
    return `${m ? `<div class="board ${m.status}"><span>${crest('', true)}<small>${esc(team(m.team).name)}</small></span><b class="big">${m.status === 'prevu' || m.status === 'annule' ? hm(m.dt) : m.sf + '-' + m.sa}</b><span>${crest(m.opp)}<small>${esc(m.opp)}</small></span></div>` : ''}
    <h2 class="st">${esc(m ? (m.status === 'final' ? (m.sf > m.sa ? 'Victoire' : 'Défaite') : m.status === 'live' ? 'En direct' : m.home ? 'Match à domicile' : 'Match à l\'extérieur') : e.title)}</h2>
    ${e.off ? `<div class="strip urgent">${ic('ban')}<span><b>${m ? 'Match annulé' : 'Séance annulée'}</b><small>${esc(e.off)}</small></span></div>` : ''}
    <div class="facts"><p>${ic('cal')}<span><b>${esc(cap1(dLong(e.start)))}</b><small>${hm(e.start)}${m ? ', rendez-vous à ' + hm(minus(e.start, m.rdv)) : ' à ' + hm(e.end)}</small></span></p><p>${ic('pin')}<span><b>${esc(gymName(e.place))}</b>${by('gyms', e.place) ? `<small>${esc(gymAddr(e.place))}</small>` : ''}</span></p></div>
    <div class="acts"><a class="btn soft" target="_blank" rel="noopener" href="${mapUrl(gymAddr(e.place))}">${ic('pin')}Itinéraire</a><button class="btn soft" data-a="ics" data-id="${id}">${ic('cal')}Calendrier</button>${m ? `<a class="btn soft" href="#affiche-${id}">${ic('image')}Affiche</a>` : ''}</div>
    ${m?.note ? `<div class="note"><b>Le mot du coach</b><p>${esc(m.note)}</p></div>` : ''}
    ${!past && !e.off && m?.status !== 'final' && kids.length ? `<h3>Votre réponse</h3>${kids.map(k => yesNo(e, k)).join('')}` : ''}
    <h3>${staff ? (past ? 'Faire l\'appel' : 'Présences') : 'L\'équipe'}<span>${yes} ${yes > 1 ? 'présents' : 'présent'}${ps.length ? ' sur ' + ps.length : ''}</span></h3>${ps.length ? `<div class="gauge big"><i style="width:${Math.min(100, yes / ps.length * 100)}%"></i></div>` : ''}
    ${staff ? `<div class="roll">${ps.map(p => `<div><b class="n">${esc(p.num)}</b><span>${esc(pname(p))}</span><div>${[['in', 'Présent', 'check'], ['late', 'Retard', 'clock'], ['out', 'Absent', 'x']].map(([v, l, i]) => `<button data-a="att" data-ev="${id}" data-p="${p.id}" data-v="${v}" class="${v}" aria-pressed="${a[p.id] === v}" aria-label="${esc(p.first)} : ${l}">${ic(i)}</button>`).join('')}</div></div>`).join('')}</div><button class="btn soft" data-a="allin" data-id="${id}">${ic('check')}Tous les autres sont présents</button>` : ''}
    ${staff ? `<h3>Gérer</h3><div class="acts">${m && !e.off && (m.status === 'final' || m.status === 'prevu' && !past) ? `<a class="btn soft" href="#pub-${m.status === 'final' ? 'resultat' : 'rappel'}~${id}">${ic('club')}${m.status === 'final' ? 'Annoncer le résultat' : 'Annoncer le match'}</a>` : ''}${m && m.status !== 'annule' ? `<a class="btn" href="#marque-${id}">${ic('play')}${m.status === 'final' ? 'Corriger le score' : 'Marquer le score'}</a><a class="btn soft" href="#f-match~${id}">${ic('edit')}Modifier</a>` : ''}${e.off ? `<button class="btn soft" data-a="restore" data-id="${id}">${ic('undo')}Rétablir</button>` : m?.status === 'final' ? '' : `<a class="btn soft" href="#pub-annule~${id}">${ic('ban')}Annuler</a>`}</div>` : ''}`;
  },
  joueur(id) {
    const p = by('players', id); if (!p) return empty('user', 'Ce joueur n\'est plus dans l\'effectif.');
    const t = team(p.team), priv = isStaff() || S.me.kids.includes(id); let inn = 0, tot = 0, streak = 0;
    Object.keys(S.att).map(evById).filter(e => e && e.end < nowS() && S.att[e.id][id]).sort((a, b) => a.start.localeCompare(b.start)).forEach(e => { tot++; if (S.att[e.id][id] !== 'out') { inn++; streak++; } else streak = 0; });
    return `<div class="who">${jersey(p.num, 'us xl')}<div><h2 class="st">${esc(pname(p))}</h2><p><a href="#equipe-${t.id}">${esc(t.name)}</a>, ${esc(t.level)}</p></div></div>
    ${priv ? `<div class="trio ink"><span><b class="big">${tot ? Math.round(inn / tot * 100) + ' %' : '–'}</b>assiduité</span><span><b class="big">${inn}</b>présences</span><span><b class="big">${streak}</b>de suite</span></div>
    <h3>Dossier de licence</h3><div class="checks">${Object.entries(DOCN).map(([k, l]) => `<${isAdmin() ? `button data-a="doc" data-id="${id}" data-k="${k}" aria-pressed="${!!p.doc[k]}"` : 'div'} class="${p.doc[k] ? 'ok' : 'ko'}">${ic(p.doc[k] ? 'check' : 'alert')}<span>${cap1(l)}</span><small>${p.doc[k] ? 'Reçu' : 'À remettre'}</small></${isAdmin() ? 'button' : 'div'}>`).join('')}</div>` : '<p class="hint">Les informations du dossier sont visibles par sa famille et par le club.</p>'}
    ${isAdmin() ? `<a class="btn soft" href="#f-joueur~~${id}">${ic('edit')}Modifier la fiche</a>` : ''}`;
  },
  coach(id) {
    const c = by('coaches', id); if (!c) return empty('user', 'Cette fiche n\'existe plus.');
    return `<div class="who"><span class="disc xl">${esc(c.name.split(' ').map(x => x[0]).join('').slice(0, 2))}</span><div><h2 class="st">${esc(c.name)}</h2><p>${esc(c.role)}</p></div></div><p>${esc(c.bio)}</p>
    <div class="panel flat">${c.phone ? `<a class="line" href="tel:${esc(c.phone.replace(/\s/g, ''))}">${ic('phone')}<span><b>${esc(c.phone)}</b></span></a>` : ''}${c.mail ? `<a class="line" href="mailto:${esc(c.mail)}">${ic('mail')}<span><b>${esc(c.mail)}</b></span></a>` : ''}</div>
    <h3>Équipes</h3><div class="panel flat">${S.teams.filter(t => t.coaches.includes(id)).map(t => `<a class="line" href="#equipe-${t.id}">${ic('team')}<span><b>${esc(t.name)}</b><small>${esc(t.level)}</small></span>${ic('next')}</a>`).join('') || '<p class="hint">Aucune équipe cette saison.</p>'}</div>${isAdmin() ? `<a class="btn soft" href="#f-coach~${id}">${ic('edit')}Modifier</a>` : ''}`;
  },
  actu(id) { const n = by('news', id); return n ? newsItem(n, true) + (isStaff() ? `<div class="acts"><a class="btn soft" href="#f-actu~${id}">${ic('edit')}Modifier</a></div>` : '') : empty('club', 'Cette actu a été retirée.'); },
  doc(id) { const d = by('docs', id); return d ? `<h2 class="st">${esc(d.title)}</h2><div class="prose">${d.body.split('\n').filter(Boolean).map(l => `<p>${esc(l)}</p>`).join('')}</div>${/^https:\/\//.test(d.url) ? `<a class="btn" target="_blank" rel="noopener" href="${esc(d.url)}">${ic('link')}Ouvrir le document</a>` : ''}${isAdmin() ? `<a class="btn soft" href="#f-doc~${id}">${ic('edit')}Modifier</a>` : ''}` : empty('file', 'Ce document a été retiré.'); },
  enfant() { return Sync.role() !== 'parent' ? empty('lock', 'Réservé aux parents.') : `<h2 class="st">Ajouter un enfant</h2><form data-f="entree" data-k="plus" novalidate><div class="fld"><label for="e_first">Son prénom</label><input id="e_first" name="first" required autocomplete="off"></div><div class="fld"><label for="e_last">Son nom</label><input id="e_last" name="last" required autocomplete="off"></div><div class="fld"><label for="e_naiss">Sa date de naissance</label><input id="e_naiss" name="naiss" type="date" required></div><p class="err" role="alert"></p><button class="btn">Ajouter</button></form>`; },
  enfants() { return Sync.family() ? empty('lock', 'Réservé au club.') : `<h2 class="st">Mes enfants</h2><p>Touchez leur nom. L'accueil et l'agenda s'adaptent.</p>${S.teams.map(t => `<h3>${esc(t.name)}</h3><div class="chips wrap">${roster(t.id).map(p => `<button class="chip" data-a="mykid" data-id="${p.id}" aria-pressed="${S.me.kids.includes(p.id)}">${esc(p.first)} ${esc(p.last[0])}.</button>`).join('')}</div>`).join('') || empty('users', 'Le club n\'a pas encore ajouté de joueurs.')}<button class="btn" data-a="close">Terminé</button>`; },
  affiche(id) { return `<h2 class="st">Affiche à partager</h2><canvas id="poster" width="1080" height="1350" role="img" aria-label="Affiche du match"></canvas><div class="acts"><button class="btn" data-a="poster" data-id="${id}">${ic('share')}Partager l'affiche</button></div>`; }
};
function campSheet(e) {
  const left = e.cap ? e.cap - e.regs.length : 99, kids = myKids(), stage = e.kind === 'stage', multi = e.start.slice(0, 10) !== e.end.slice(0, 10), past = e.end < nowS();
  const names = e.regs.map(r => by('players', r)).filter(Boolean);
  return `<h2 class="st">${esc(e.title)}</h2><div class="facts"><p>${ic('cal')}<span><b>${multi ? 'Du ' + dLong(e.start) + ' au ' + dLong(e.end) : esc(cap1(dLong(e.start)))}</b><small>${hm(e.start)} à ${hm(e.end)}</small></span></p><p>${ic('pin')}<span><b>${esc(gymName(e.place))}</b><small>${esc(gymAddr(e.place))}</small></span></p><p>${ic('users')}<span><b>${esc(e.ages || 'Tout le monde')}</b><small>${+e.price ? esc(e.price) + ' € par personne' : 'Gratuit'}</small></span></p></div><p>${esc(e.desc)}</p>
  ${e.program.length ? `<h3>Programme</h3><ul class="prog">${e.program.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
  ${past ? '' : `<h3>Inscription<span>${e.cap ? `${e.regs.length} sur ${e.cap}` : plur(e.regs.length, 'inscrit')}</span></h3>${e.cap ? `<div class="gauge big"><i style="width:${Math.min(100, e.regs.length / e.cap * 100)}%"></i></div>` : ''}
  ${(stage ? kids.map(k => [k.id, k.first]) : [[Sync.pid(), S.me.role === 'joueur' ? 'Moi' : 'Ma famille']]).map(([id, n]) => { const on = e.regs.includes(id); return `<button class="reg" data-a="reg" data-id="${e.id}" data-p="${id}" aria-pressed="${on}" ${!on && left <= 0 ? 'disabled' : ''}><span>${esc(n)}</span><b>${on ? ic('check') + 'Inscrit, annuler ?' : left > 0 ? 'Inscrire' : 'Complet'}</b></button>`; }).join('') || '<p class="hint">Choisissez vos enfants dans votre profil pour les inscrire.</p>'}${stage && +e.price ? '<p class="hint">Le règlement se fait auprès du club. Rien n\'est débité ici.</p>' : ''}`}
  <div class="acts"><button class="btn soft" data-a="ics" data-id="${e.id}">${ic('cal')}Calendrier</button><a class="btn soft" target="_blank" rel="noopener" href="${mapUrl(gymAddr(e.place))}">${ic('pin')}Itinéraire</a>${isStaff() ? `<a class="btn soft" href="#f-evenement~${e.id}">${ic('edit')}Modifier</a>` : ''}</div>${isStaff() && names.length ? `<h3>Inscrits parmi vos licenciés</h3><p>${names.map(p => esc(pname(p))).join(', ')}</p>` : ''}`;
}

/* ---------- Navigation : chaque écran a son adresse, le bouton retour du téléphone fonctionne ---------- */
const TABS = () => [['accueil', 'home', 'Accueil'], ['agenda', 'cal', 'Agenda'], ['equipes', 'team', 'Équipes'], ['club', 'club', 'Club'], isStaff() ? ['admin', 'gear', 'Gérer'] : ['profil', 'user', 'Profil']];
const UP = { equipe: 'equipes', entree: 'entree', installer: 'entree', notifs: 'accueil', recherche: 'accueil', profil: 'accueil', admin: 'accueil', gestion: 'admin', marque: 'agenda' };
let cur = { page: '', arg: '' }, sheetAt = '', hops = 0, lastFocus = null; const scrolls = {};
function parse() { const h = decodeURIComponent(location.hash.slice(1)), i = h.indexOf('-'); return i < 0 ? [h, ''] : [h.slice(0, i), h.slice(i + 1)]; }
function go(h) { if (location.hash === '#' + h) route(); else location.hash = h; }
function back(fallback) { if (hops > 0) { hops -= 2; history.back(); } else go(fallback || UP[cur.page] || 'accueil'); }
function route() {
  let [n, a] = parse();
  if (!Sync.on()) { closeSheet(); return draw(n === 'installer' ? n : 'entree', n === 'installer' || n === 'entree' ? a : ''); }
  if (n === 'entree' || n === 'installer') n = 'accueil';
  if (H[n]) {
    if (!cur.page) draw('accueil', '');
    const fresh = sheetAt !== n + a; sheetAt = n + a; openSheet(n, a, fresh); return;
  }
  closeSheet(); if (n === 'gestion') UI.acces = null;
  if (!P[n] || ((n === 'admin' || n === 'gestion' || n === 'marque') && !isStaff())) { n = 'accueil'; a = ''; }
  draw(n, a);
}
/* Met à jour seulement ce qui a changé : pas de clignotement, le focus et les textes saisis restent en place */
function patch(x, y) {
  if (x.isEqualNode(y)) return;
  if (x.nodeType !== 1) { x.nodeValue = y.nodeValue; return; }
  for (const { name } of [...x.attributes]) if (!y.hasAttribute(name)) x.removeAttribute(name);
  for (const { name, value } of [...y.attributes]) if (x.getAttribute(name) !== value) x.setAttribute(name, value);
  children(x, y);
}
function children(a, b) {
  let x = a.firstChild;
  for (const y of [...b.childNodes]) {
    if (!x) { a.append(y); continue; }
    const nx = x.nextSibling;
    if (x.nodeType === y.nodeType && x.nodeName === y.nodeName && x.id === y.id) patch(x, y); else x.replaceWith(y);
    x = nx;
  }
  while (x) { const nx = x.nextSibling; x.remove(); x = nx; }
}
function morph(el, html) { const t = document.createElement('template'); t.innerHTML = html; children(el, t.content); }
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const depth = n => TABS().some(t => t[0] === n) || n === 'entree' ? 0 : n === 'gestion' || n === 'marque' ? 2 : 1;
function draw(n, a, keep) {
  const pg = $('#page'), same = cur.page === n && cur.arg === a, html = P[n](a);
  if (same) { morph(pg, html); tabs(); }
  else {
    const from = cur.page, d = from ? depth(n) - depth(from) || (n === 'entree' ? (a ? 1 : -1) : 0) : 0, nav = d > 0 ? 'fwd' : d < 0 ? 'back' : 'tab';
    if (from) scrolls[from + cur.arg] = scrollY; cur = { page: n, arg: a };
    const render = () => { pg.className = 'p-' + n; pg.innerHTML = html; tabs(); scrollTo(0, nav === 'fwd' ? 0 : scrolls[n + a] || 0); };
    if (from && !keep && document.startViewTransition && !calm()) { document.documentElement.dataset.nav = nav; const v = document.startViewTransition(render); v.ready.catch(() => { }); v.updateCallbackDone.then(() => entered(n)); } else { render(); entered(n); }
  }
  if (n === 'notifs') { S.notifs.forEach(x => S.me.read[x.id] = 1); store.save(); }
}
function entered(n) { if (n === 'recherche') $('#q')?.focus(); }
function tabs() {
  const gate = !Sync.on(); document.body.classList.toggle('gated', gate); if (gate) { $('#tabs').innerHTML = ''; return; }
  let on = cur.page; while (!TABS().some(t => t[0] === on)) on = UP[on] || 'accueil';
  morph($('#tabs'), TABS().map(([h, i, l]) => `<a href="#${h}" ${on === h ? 'aria-current="page"' : ''}>${ic(i)}<span>${l}</span></a>`).join(''));
}
let sheetOn = false, byeT = 0; const DRAFT = {};
function openSheet(n, a, fresh) {
  const s = $('#sheet'), was = sheetOn, body = H[n](a);
  clearTimeout(byeT); s.classList.remove('bye'); $('#scrim').classList.remove('bye');
  if (was && !fresh) { morph($('.inner', s), body); return; }
  if (!was) lastFocus = document.activeElement;
  if (!$('#toast button')) $('#toast').className = '';
  s.innerHTML = `<div class="grab"><i></i><button class="round" data-a="close" aria-label="Fermer">${ic('x')}</button></div><div class="inner">${body}</div>`;
  s.style.transform = s.style.transition = ''; s.setAttribute('aria-label', $('.st,h3', s)?.textContent || 'Détail');
  s.hidden = $('#scrim').hidden = false; sheetOn = true; $('#page').inert = $('#tabs').inert = true; document.body.classList.add('lock');
  if (was && !calm()) $('.inner', s).animate([{ opacity: 0, transform: 'translateX(18px)' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: 'ease-out' });
  if (n === 'f') draft(a);
  s.focus({ preventScroll: true }); if (n === 'affiche') poster(a);
}
function closeSheet() {
  sheetAt = ''; if (!sheetOn) return; sheetOn = false;
  const s = $('#sheet'), c = $('#scrim'), end = () => { s.hidden = c.hidden = true; s.innerHTML = ''; s.style.transform = s.style.transition = ''; s.classList.remove('bye'); c.classList.remove('bye'); };
  $('#page').inert = $('#tabs').inert = false; document.body.classList.remove('lock');
  if (lastFocus?.isConnected) lastFocus.focus({ preventScroll: true });
  if (calm()) return end(); s.style.transition = s.style.transform = ''; s.classList.add('bye'); c.classList.add('bye'); byeT = setTimeout(end, 230);
}
/* Un formulaire fermé par erreur se retrouve tel quel (jamais les mots de passe) */
function draft(key) {
  const d = DRAFT[key], f = $('#sheet form'); if (!d || !f) return;
  for (const e of f.elements) { if (!e.name || e.type === 'password' || e.type === 'file') continue; const v = d.filter(x => x[0] === e.name).map(x => x[1]); if (e.type === 'checkbox' || e.type === 'radio') e.checked = v.includes(e.value); else if (v.length) e.value = v[0]; }
  f.insertAdjacentHTML('afterbegin', `<p class="draft">${ic('edit')}<span>Votre brouillon est repris.</span><button type="button" class="mini" data-a="nodraft" data-k="${esc(key)}">Repartir de zéro</button></p>`);
}
const shut = () => { if (hops > 0) back(); else go(cur.page + (cur.arg ? '-' + cur.arg : '')); };
function commit() { store.save(); Sync.soon(); if (cur.page) draw(cur.page, cur.arg, true); const [n, a] = parse(); if (H[n] && sheetOn) openSheet(n, a, false); }
/* Redessine après une mise à jour reçue, sans toucher à ce que la personne est en train d'écrire */
function refresh() {
  if ($('#toast button')) $('#toast').className = '';
  if (cur.page && !['recherche', 'entree', 'installer'].includes(cur.page)) draw(cur.page, cur.arg, true);
  const [n, x] = parse(); if (H[n] && sheetOn && !$('#sheet form') && n !== 'affiche') openSheet(n, x, false);
}
let tt; function toast(t, undo, label, act) {
  const el = $('#toast'); el.textContent = t;
  if (undo) { label = 'Annuler'; act = () => { const me = S.me; S = JSON.parse(undo); S.me = me; paint(); commit(); }; }
  if (act) { const b = document.createElement('button'); b.textContent = label; b.onclick = e => { e.stopPropagation(); el.className = ''; act(); }; el.append(b); }
  el.className = 'on'; clearTimeout(tt); tt = setTimeout(() => el.className = '', act ? 7000 : 2800);
}
const snap = () => JSON.stringify(S);
function paint() {
  const t = THEMES[S.club.theme] || THEMES.celtic, r = document.documentElement;
  r.style.setProperty('--club', t.c); r.style.setProperty('--deep', t.d); r.style.setProperty('--soft', t.s);
  r.dataset.mode = S.me.mode; r.style.fontSize = 16 * S.me.size + 'px'; $('meta[name=theme-color]').content = t.c;
}

/* ---------- Fichiers ---------- */
async function saveFile(name, data, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  if (window.claude?.use) { try { const d = await claude.use('downloads'); if (!d) return toast('L\'enregistrement n\'est pas disponible dans cet aperçu.'); await d.save({ filename: name, data: blob }); } catch { toast('Fichier non enregistré.'); } return; }
  const f = new File([blob], name, { type: blob.type });
  if (navigator.canShare?.({ files: [f] }) && /image/.test(blob.type)) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function ics(evs) {
  const z = d => new Date(d).toISOString().replace(/[-:]|\.\d+/g, ''), x = s => String(s).replace(/([\\,;])/g, '\\$1').replace(/\n/g, '\\n');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Parquet//FR', ...evs.flatMap(e => ['BEGIN:VEVENT', 'UID:' + e.id + '@parquet', 'DTSTAMP:' + z(Date.now()), 'DTSTART:' + z(e.start), 'DTEND:' + z(e.end), 'SUMMARY:' + x(e.title), 'LOCATION:' + x(gymName(e.place) + (by('gyms', e.place) ? ', ' + gymAddr(e.place) : '')), 'BEGIN:VALARM', 'TRIGGER:-PT2H', 'ACTION:DISPLAY', 'DESCRIPTION:' + x(e.title), 'END:VALARM', 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n');
}
async function poster(id) {
  const m = by('matches', id), c = $('#poster'); if (!m || !c) return; await Promise.all([document.fonts.load('800 200px "Sofia XC"'), document.fonts.load('600 40px Sofia')]).catch(() => { });
  const g = c.getContext('2d'), t = THEMES[S.club.theme] || THEMES.celtic, W = 1080, fin = m.status === 'final', txt = (s, x, y, px, w = 800, col = '#fff', max = 1000, f = '"Sofia XC"') => { g.fillStyle = col; do { g.font = w + ' ' + px + 'px ' + f + ', sans-serif'; } while (g.measureText(s).width > max && (px -= 4) > 20); g.fillText(s, x, y); };
  g.fillStyle = t.c; g.fillRect(0, 0, W, 1350); g.fillStyle = t.d; g.fillRect(375, 0, 330, 560);
  g.strokeStyle = 'rgba(255,255,255,.34)'; g.lineWidth = 6; g.strokeRect(375, -10, 330, 570); g.beginPath(); g.arc(540, 560, 125, 0, 7); g.stroke(); g.beginPath(); g.moveTo(50, 0); g.lineTo(50, 200); g.bezierCurveTo(90, 940, 990, 940, 1030, 200); g.lineTo(1030, 0); g.stroke();
  if (!S.club.logo) { g.strokeStyle = '#ff7a1a'; g.lineWidth = 12; g.beginPath(); g.arc(540, 110, 38, 0, 7); g.stroke(); }
  if (S.club.logo) { const im = new Image(); im.src = S.club.logo; try { await im.decode(); g.drawImage(im, 540 - 97, 18, 194, 200); } catch { } }
  g.textAlign = 'center'; txt(fin ? (m.sf > m.sa ? 'VICTOIRE' : 'FIN DE MATCH') : 'JOUR DE MATCH', 540, 330, 150, 800, t.s, 900);
  txt(fin ? m.sf + ' - ' + m.sa : hm(m.dt), 540, 660, 330, 800, '#fff', 960);
  txt(team(m.team).name, 540, 850, 110, 800); txt(m.home ? 'reçoit' : 'se déplace à', 540, 910, 44, 500, t.s, 900, 'Sofia'); txt(m.opp, 540, 1010, 110, 800);
  g.fillStyle = '#fff'; g.fillRect(0, 1090, W, 260); txt(cap1(dLong(m.dt)) + (fin ? '' : ', ' + hm(m.dt)), 540, 1180, 62, 700, t.c, 980, 'Sofia'); txt(gymName(m.place), 540, 1242, 42, 500, '#333', 980, 'Sofia'); txt(S.club.name, 540, 1308, 42, 700, t.c, 980, 'Sofia');
}

/* ---------- Le panier : « Présent » envoie le ballon dans le cercle ---------- */
function shoot(btn) {
  const b = $('.hero .ball'), f = $('.floor'); if (!b || !f || !btn.closest('.hero') || matchMedia('(prefers-reduced-motion:reduce)').matches) return 0;
  const r = f.getBoundingClientRect(), q = btn.getBoundingClientRect(), h = $('.hoop', f).getBoundingClientRect();
  const x0 = q.left + q.width / 2 - r.left, y0 = q.top - r.top, x1 = h.left + h.width / 2 - r.left, y1 = h.top + h.height / 2 - r.top;
  b.animate([{ opacity: 1, transform: `translate(${x0}px,${y0}px) scale(1)` }, { opacity: 1, transform: `translate(${(x0 + x1) / 2}px,${(y0 + y1) / 2}px) scale(2.1) rotate(200deg)`, offset: .55 }, { opacity: 1, transform: `translate(${x1}px,${y1}px) scale(.8) rotate(360deg)`, offset: .9 }, { opacity: 0, transform: `translate(${x1}px,${y1}px) scale(.35) rotate(380deg)` }], { duration: 620, easing: 'cubic-bezier(.3,.1,.5,1)' });
  return 600;
}

/* ---------- Actions ---------- */
const A = {
  close: shut, back: () => back(),
  kid: d => { S.me.filter = d.v; commit(); }, ag: d => { UI.ag = d.v; commit(); }, club: d => { UI.club = d.v; commit(); }, ech: d => { UI.ech = d.v; commit(); },
  day: d => { UI.day = d.v; UI.month = d.v.slice(0, 7); commit(); },
  month: d => { const [y, m] = UI.month.split('-').map(Number), n = new Date(y, m - 1 + +d.v, 1, 12); UI.month = ymd(n).slice(0, 7); UI.day = UI.month === at(0).slice(0, 7) ? at(0).slice(0, 10) : ymd(n); commit(); },
  mode: d => { S.me.mode = d.v; paint(); commit(); }, size: d => { S.me.size = +d.v; paint(); commit(); },
  role: d => { S.me.role = d.v; commit(); toast(d.v === 'parent' ? 'Vous voyez l\'app comme un parent.' : 'Vous retrouvez vos droits.'); },
  mykid: d => { const k = S.me.kids, i = k.indexOf(d.id); i < 0 ? k.push(d.id) : k.splice(i, 1); S.me.filter = ''; commit(); },
  att: (d, el) => {
    const o = S.att[d.ev] ??= {}, was = o[d.p]; if (was === d.v) { delete o[d.p]; return commit(); } o[d.p] = d.v; store.save(); Sync.soon();
    el.parentElement.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === el)); navigator.vibrate?.(12);
    setTimeout(() => { commit(); if (!isStaff()) toast(by('players', d.p)?.first + (d.v === 'in' ? ' sera là.' : ' ne sera pas là. Le coach le voit.')); }, d.v === 'in' ? shoot(el) : 0);
  },
  allin: d => { const e = evById(d.id), o = S.att[d.id] ??= {}; roster(e.team).forEach(p => o[p.id] ??= 'in'); commit(); },
  like: d => { const n = by('news', d.id), on = S.me.likes[d.id]; n.likes += on ? -1 : 1; S.me.likes[d.id] = !on; commit(); },
  vote: d => { const n = by('news', d.id), o = S.me.votes[d.id], v = +d.v; if (o === v) return; if (o != null) n.poll.opts[o].n--; n.poll.opts[v].n++; S.me.votes[d.id] = v; commit(); },
  reg: d => { const e = by('events', d.id), i = e.regs.indexOf(d.p); i < 0 ? e.regs.push(d.p) : e.regs.splice(i, 1); commit(); toast(i < 0 ? 'Inscription enregistrée.' : 'Inscription annulée.'); },
  nodraft: d => { delete DRAFT[d.k]; openSheet('f', d.k, true); },
  install: async () => { const e = installer; if (!e) return; installer = null; e.prompt(); await e.userChoice.catch(() => { }); draw(cur.page, cur.arg, true); },
  ics: d => saveFile('rendez-vous.ics', ics([evById(d.id)]), 'text/calendar'),
  icsall: () => { const l = agenda(at(0).slice(0, 10), at(90).slice(0, 10), UI.ag === 'mine' ? focusTeams() : null).filter(e => !e.off); saveFile('agenda-club.ics', ics(l), 'text/calendar'); },
  leave: async (d, el) => { el.disabled = true; await Push.drop(); await Sync.leave(); },
  push: async (d, el) => { el.disabled = true; await (Push.on() ? Push.disable() : Push.enable()); if (el.isConnected) el.disabled = false; },
  pushno: () => { S.me.pushNo = true; commit(); toast('Vous pourrez les activer depuis votre profil.'); },
  pushpref: d => { const l = Push.prefs(); S.me.push = { on: true, prefs: l.includes(d.v) ? l.filter(x => x !== d.v) : [...l, d.v] }; commit(); Push.register().catch(() => toast('Réglage non enregistré. Vérifiez la connexion.')); },
  poster: d => $('#poster').toBlob(b => saveFile('affiche-' + by('matches', d.id).opp.replace(/\W+/g, '-').toLowerCase() + '.png', b), 'image/png')
};
document.addEventListener('click', e => {
  const l = e.target.closest('a[data-tab],a[data-seg]'); if (l?.dataset.tab) UI.teamTab[l.getAttribute('href').split('-').slice(1).join('-')] = l.dataset.tab; if (l?.dataset.seg) UI.club = l.dataset.seg;
  const t = e.target.closest('#tabs a[aria-current]'); if (t && t.hash === location.hash) scrollTo({ top: 0, behavior: 'smooth' });
  const el = e.target.closest('[data-a]'); if (!el || el.disabled) return;
  const [a, x] = el.dataset.a.split(':'); if (a === 'ttab') { UI.teamTab[x] = el.dataset.v; return commit(); }
  A[a]?.(el.dataset, el);
});
document.addEventListener('input', e => { const f = e.target.form; if (f?.dataset.f === 'form' && !/^(mdp|classement|restaurer)/.test(f.dataset.k)) DRAFT[f.dataset.k] = [...new FormData(f)].filter(x => typeof x[1] === 'string'); if (e.target.dataset.i === 'q') { UI.q = e.target.value; $('#found').innerHTML = found(); } });
document.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target;
  if (f.dataset.f === 'entree') enterForm(f);
  else if (f.dataset.f === 'form') submitForm(f);
});
document.addEventListener('keydown', e => {
  if (!sheetOn) return;
  if (e.key === 'Escape') shut();
});
/* Glisser la fiche vers le bas pour la fermer, depuis la poignée ou depuis le haut du contenu */
{ const s = $('#sheet'); let y0 = null, x0 = 0, t0 = 0, dy = 0, on = false;
  const down = (x, y, t) => { y0 = null; if (!sheetOn || t.closest('input,textarea,select,canvas,button.round')) return; if (!t.closest('.grab') && ($('.inner', s)?.scrollTop || 0) > 0) return; y0 = y; x0 = x; t0 = performance.now(); dy = 0; on = false; };
  const move = (x, y, e) => { if (y0 == null) return; dy = y - y0; if (!on) { if (dy < -4 || Math.abs(x - x0) > Math.abs(dy) + 4) { y0 = null; return; } if (dy < 8) return; on = true; s.style.transition = 'none'; } if (e.cancelable) e.preventDefault(); s.style.transform = `translateY(${Math.max(0, dy)}px)`; };
  const up = () => { if (y0 == null) return; y0 = null; if (!on) return; on = false; if (dy > 120 || dy / (performance.now() - t0) > .55) { shut(); } else { s.style.transition = ''; s.style.transform = ''; } };
  s.addEventListener('touchstart', e => e.touches.length === 1 && down(e.touches[0].clientX, e.touches[0].clientY, e.target), { passive: true });
  s.addEventListener('touchmove', e => move(e.touches[0].clientX, e.touches[0].clientY, e), { passive: false });
  s.addEventListener('touchend', up); s.addEventListener('touchcancel', up);
  s.addEventListener('mousedown', e => e.target.closest('.grab') && down(e.clientX, e.clientY, e.target)); addEventListener('mousemove', e => move(e.clientX, e.clientY, e)); addEventListener('mouseup', up);
}
/* Balayer le calendrier pour changer de mois */
{ let x0 = null, y0 = 0; document.addEventListener('touchstart', e => { x0 = e.target.closest('.cal') ? e.touches[0].clientX : null; y0 = e.touches[0].clientY; }, { passive: true });
  document.addEventListener('touchend', e => { if (x0 == null) return; const t = e.changedTouches[0], dx = t.clientX - x0; x0 = null; if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(t.clientY - y0)) A.month({ v: dx < 0 ? 1 : -1 }); });
}
addEventListener('hashchange', () => { hops++; route(); });

/* Écrans d'entrée */
const ERR = { inconnu: 'Nous ne trouvons pas ce licencié. Vérifiez l\'orthographe et la date de naissance, ou demandez au club.', attente: 'Trop d\'essais. Réessayez dans quinze minutes.', ferme: 'Le club n\'a pas encore ouvert l\'app.', nom: 'Indiquez votre prénom et votre nom.', deja: 'Ce lien a déjà servi. Passez par l\'accès coachs et admins.', cle: 'Ce lien d\'installation n\'est pas le bon.', mdp: 'Il faut deux mots de passe différents, de dix caractères au minimum.' };
async function enterForm(f) {
  const er = $('.err', f), b = $('button.btn', f), t = b.textContent, k = f.dataset.k, v = Object.fromEntries(new FormData(f)), bad = [...f.elements].find(e => e.willValidate && !e.validity.valid); er.textContent = '';
  if (bad) { er.textContent = (bad.validity.valueMissing ? 'Remplissez « ' : bad.validity.tooShort ? 'Trop court : « ' : 'Vérifiez « ') + $(`label[for="${bad.id}"]`, f).textContent + ' ».'; bad.focus(); return; }
  b.disabled = true; b.textContent = 'Vérification';
  try {
    const e = k === 'staff' ? await Sync.staff(v.nom, v.mdp) : k === 'install' ? await Sync.install(f.dataset.cle, v.nom, v.admin, v.coach) : await Sync.kid(k === 'joueur' ? 'joueur' : 'parent', v.nom || null, v.first, v.last, v.naiss);
    if (e) er.textContent = k === 'staff' && e === 'inconnu' ? 'Ce mot de passe n\'est pas le bon.' : ERR[e] || 'Vérifiez vos informations.';
    else if (k === 'plus') { shut(); toast(v.first + ' est dans votre profil.'); } else { location.replace('#accueil'); hops = -1; draw('accueil', ''); toast('Bienvenue ' + S.me.name.split(' ')[0] + '.'); }
  } catch { er.textContent = 'Pas de connexion. Réessayez dans un instant.'; }
  if (b.isConnected) { b.disabled = false; b.textContent = t; }
}

function start() {
  try { localStorage.removeItem('parquet.v1'); localStorage.removeItem('parquet.sync.v1'); } catch { }
  S = Sync.on() && store.load() || emptyState(); paint(); route(); Sync.start(); Push.start();
  setInterval(() => { if (cur.page === 'accueil' && !sheetOn && !document.hidden) draw('accueil', '', true); }, 6e4);
  if ('serviceWorker' in navigator && !window.claude && /^https:|localhost/.test(location.href)) {
    const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').then(r => document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => { }); })).catch(() => { });
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) toast('Une nouvelle version est prête.', null, 'Actualiser', () => location.reload()); });
  }
}
