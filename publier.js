/* Parquet : publier en quelques touches. L'app écrit le texte à partir de l'agenda, des scores et des cases cochées. */
const pinned = n => n.pin && (!n.until || n.until >= nowS());
const low = s => s.charAt(0).toLowerCase() + s.slice(1);
const dayAt = e => dLong(e.start) + ' à ' + hm(e.start);
const placeTxt = p => gymName(p) + (by('gyms', p) ? ', ' + gymAddr(p) : '');
const nextOf = (type, n = 3) => t => agenda(at(0).slice(0, 10), at(35).slice(0, 10), [t]).filter(e => type.includes(e.type) && !e.off && e.start > nowS() && (!e.m || e.m.status === 'prevu')).slice(0, n);
const finals = (d = 10) => S.matches.filter(m => m.status === 'final' && dayDiff(m.dt) >= -d).sort((a, b) => b.dt.localeCompare(a.dt) || 0).map(matchEv);
const weekMatches = () => agenda(at(0).slice(0, 10), at(7).slice(0, 10)).filter(e => e.type === 'match' && !e.off && e.m.status === 'prevu' && e.start > nowS());
const silent = e => roster(e.team).filter(p => !attOf(e.id, p.id)).length;
const byDay = (l, f) => { let d = ''; return l.map(e => { const k = e.start.slice(0, 10), h = k !== d ? (d ? '\n' : '') + cap1(dLong(e.start)) + '\n' : ''; d = k; return h + f(e); }).join('\n'); };
const WHEN = { 'Aujourd\'hui': 0, 'Demain': 1, 'Ce week-end': 3, 'Toute la semaine': 7 };

/* ev : rendez-vous d'une équipe ; list : choix direct ; one : une réponse ; many : cases à cocher ; inputs : champs ; teams : destinataires au choix */
const MODELS = {
  rappel: { i: 'trophy', t: 'Rappel de match', d: 'Heure, lieu, affaires', ev: nextOf(['match']), many: ['Maillot blanc', 'Maillot vert', 'Arriver en tenue', 'Licence', 'Gourde', 'Goûter à partager'], manyL: 'À prévoir',
    make: p => { const m = p.e.m, n = silent(p.e); return { title: team(m.team).name + ' : match ' + low(rel(m.dt)) + ' à ' + hm(m.dt), body: (m.home ? 'On reçoit ' : 'On se déplace à ') + m.opp + ' ' + dayAt(p.e) + '.\nRendez-vous à ' + hm(minus(m.dt, m.rdv)) + ' : ' + placeTxt(m.place) + '.' + (p.many.length ? '\nÀ prévoir : ' + p.many.map(low).join(', ') + '.' : '') + (n ? '\nPensez à répondre Présent ou Absent dans l\'app.' : ''), tag: 'Info pratique', aud: [m.team], pin: true, until: p.e.end, src: 'rap:' + m.id }; } },
  reponses: { i: 'users', t: 'Il manque des réponses', d: 'Relancer les familles', ev: nextOf(['match']),
    make: p => { const n = silent(p.e); return { title: team(p.e.team).name + ' : qui vient ' + low(rel(p.e.start)) + ' ?', body: (n ? 'Il manque encore ' + plur(n, 'réponse') : 'Merci pour vos réponses') + ' pour le match ' + (p.e.m.home ? 'contre ' : 'à ') + p.e.m.opp + ', ' + dayAt(p.e) + '.\nTouchez Présent ou Absent sur l\'accueil : le coach prépare l\'équipe avec vos réponses.', tag: 'Info pratique', aud: [p.e.team], pin: true, until: p.e.start, src: 'rep:' + p.e.id }; } },
  annule: { i: 'ban', t: 'Annuler une séance', d: 'L\'agenda se met à jour', ev: nextOf(['train', 'match'], 4), one: ['Gymnase indisponible', 'Coach absent', 'Trop peu de joueurs', 'Météo', 'Terrain occupé'], oneL: 'Raison', cta: 'Annuler et prévenir',
    make: p => { const nx = !p.e.m && nextOf(['train'])(p.e.team).find(e => e.start > p.e.start); return { title: (p.e.m ? 'Match annulé' : 'Entraînement annulé') + ' : ' + team(p.e.team).name + ', ' + dM(p.e.start), body: (p.e.m ? 'Le match ' + (p.e.m.home ? 'contre ' : 'à ') + p.e.m.opp : 'L\'entraînement') + ' prévu ' + dayAt(p.e) + ' est annulé.\nRaison : ' + low(p.one) + '.' + (nx ? '\nProchaine séance : ' + dayAt(nx) + '.' : ''), tag: 'Info pratique', aud: [p.e.team], urgent: true, until: p.e.end, note: 'Le rendez-vous sera barré dans l\'agenda des familles.', act: () => { if (p.e.m) Object.assign(by('matches', p.e.id), { status: 'annule', reason: p.one }); else S.cancelled[p.e.id] = p.one; } }; } },
  deplace: { i: 'clock', t: 'Match déplacé', d: 'Nouvelle date ou heure', ev: nextOf(['match']), inputs: p => [['date', 'Nouvelle date', 'date', p.e?.start.slice(0, 10)], ['time', 'Nouvelle heure', 'time', p.e?.start.slice(11, 16)]], cta: 'Déplacer et prévenir',
    make: p => { const dt = p.v.date + 'T' + p.v.time, same = dt === p.e.start, e = { start: dt }; return { err: !p.v.date || !p.v.time ? 'Indiquez la date et l\'heure.' : same ? 'Changez la date ou l\'heure du match.' : '', title: 'Changement : ' + team(p.e.team).name + ', ' + (same ? dM(dt) : low(rel(dt)) + ' à ' + hm(dt)), body: 'Le match ' + (p.e.m.home ? 'contre ' : 'à ') + p.e.m.opp + ' prévu ' + dayAt(p.e) + ' se jouera ' + dayAt(e) + '.\nNouveau rendez-vous à ' + hm(minus(dt, p.e.m.rdv)) + ' : ' + placeTxt(p.e.place) + '.\nMerci de répondre à nouveau dans l\'app.', tag: 'Info pratique', aud: [p.e.team], urgent: true, until: dt, note: 'L\'agenda est mis à jour et les réponses sont remises à zéro.', act: () => { by('matches', p.e.id).dt = dt; S.att[p.e.id] = {}; } }; } },
  resultat: { i: 'flag', t: 'Résultat d\'un match', d: 'Le score est déjà là', list: () => finals(), one: p => p.e.m.sf > p.e.m.sa ? ['Belle victoire d\'équipe', 'Victoire au bout du suspense', 'Match maîtrisé', 'Quelle défense'] : ['Tout le monde s\'est battu', 'Match serré jusqu\'au bout', 'On progresse à chaque match', 'On fera mieux la prochaine fois'], oneL: 'En un mot', many: ['Merci aux parents', 'Bravo au coach', 'Merci à la table de marque', 'Merci à l\'arbitre'], manyL: 'Ajouter',
    make: p => { const m = p.e.m, w = m.sf > m.sa; return { title: team(m.team).name + ' : ' + (w ? 'victoire' : 'défaite') + ' ' + m.sf + '-' + m.sa, body: p.one + ' ' + dLong(m.dt) + (m.home ? ', à domicile contre ' : ', en déplacement à ') + m.opp + '.' + (p.many.length ? '\n' + p.many.join('. ') + '.' : ''), tag: 'Résultat', aud: [], src: 'res:' + m.id }; } },
  programme: { i: 'cal', t: 'Programme des matchs', d: 'Toute la semaine d\'un coup', many: ['Venez encourager les équipes', 'Buvette ouverte', 'Portez du vert'], manyL: 'Ajouter',
    make: p => { const l = weekMatches(); return { err: l.length ? '' : 'Aucun match dans les sept prochains jours.', title: 'Les matchs de la semaine', body: byDay(l, e => hm(e.start) + ' : ' + team(e.team).name + (e.m.home ? ' reçoit ' : ' à ') + e.m.opp) + (p.many.length ? '\n\n' + p.many.join('. ') + '.' : ''), tag: 'Vie du club', aud: [], until: l.at(-1)?.end, pin: true, src: 'prog:' + (l[0]?.start.slice(0, 10) || '') }; } },
  bilan: { i: 'list', t: 'Résultats du week-end', d: 'Tous les scores d\'un coup', many: ['Merci aux bénévoles', 'Merci aux parents', 'Bravo à toutes les équipes'], manyL: 'Ajouter',
    make: p => { const l = finals(6).reverse(), w = l.filter(e => e.m.sf > e.m.sa).length; return { err: l.length ? '' : 'Aucun score saisi ces six derniers jours.', title: 'Les résultats : ' + plur(w, 'victoire') + ' sur ' + plur(l.length, 'match', 'matchs'), body: byDay(l, e => team(e.team).name + ' : ' + e.m.sf + '-' + e.m.sa + (e.m.sf > e.m.sa ? ', victoire' : ', défaite') + (e.m.home ? ' contre ' : ' à ') + e.m.opp) + (p.many.length ? '\n\n' + p.many.join('. ') + '.' : ''), tag: 'Résultat', aud: [], src: 'bil:' + (l.at(-1)?.start.slice(0, 10) || '') }; } },
  gymnase: { i: 'building', t: 'Info gymnase', d: 'Fermé, froid, parking', teams: true, one: ['Gymnase fermé', 'Chauffage en panne', 'Parking réduit', 'Vestiaires indisponibles', 'Entrée par l\'arrière'], oneL: 'Que se passe-t-il ?', two: Object.keys(WHEN), twoL: 'Quand ?',
    make: p => ({ title: p.one + ' ' + low(p.two), body: { 'Gymnase fermé': 'Le gymnase est fermé. Regardez l\'agenda avant de vous déplacer.', 'Chauffage en panne': 'Les séances sont maintenues. Prévoyez un sweat et un pantalon de survêtement.', 'Parking réduit': 'Il y aura moins de places que d\'habitude. Venez un peu plus tôt ou à plusieurs.', 'Vestiaires indisponibles': 'Merci de venir déjà en tenue, avec des chaussures propres dans le sac.', 'Entrée par l\'arrière': 'L\'entrée principale est fermée. Passez par l\'arrière du bâtiment.' }[p.one], tag: 'Info pratique', aud: p.aud, urgent: true, until: at(WHEN[p.two], '23:59') }) },
  vacances: { i: 'moon', t: 'Pas d\'entraînement', d: 'Vacances, jour férié', teams: true, inputs: () => [['from', 'Du', 'date', at(0).slice(0, 10)], ['to', 'Au', 'date', at(7).slice(0, 10)]], one: ['Vacances scolaires', 'Jour férié', 'Gymnase réservé'], oneL: 'Raison', cta: 'Annuler les séances et prévenir',
    make: p => { const ok = p.v.from && p.v.to && p.v.to >= p.v.from && (new Date(p.v.to) - new Date(p.v.from)) < 70 * 864e5, l = ok ? agenda(p.v.from, p.v.to, p.aud.length ? p.aud : null).filter(e => e.type === 'train' && !e.off && e.start > nowS()) : [], one = p.v.from === p.v.to; return { err: !ok ? 'Vérifiez les dates.' : !l.length ? 'Aucune séance prévue sur ces dates.' : '', title: 'Pas d\'entraînement ' + (ok ? (one ? dM(p.v.from + 'T12:00') : 'du ' + dM(p.v.from + 'T12:00') + ' au ' + dM(p.v.to + 'T12:00')) : ''), body: p.one + ' : les entraînements s\'arrêtent ' + (ok ? (one ? dLong(p.v.from + 'T12:00') : 'du ' + dLong(p.v.from + 'T12:00') + ' au ' + dLong(p.v.to + 'T12:00')) : '') + '.\nReprise aux horaires habituels. Les matchs prévus restent dans l\'agenda.', tag: 'Info pratique', aud: p.aud, pin: true, until: p.v.to + 'T23:59', note: plur(l.length, 'séance sera annulée', 'séances seront annulées') + ' dans l\'agenda.', act: () => l.forEach(e => S.cancelled[e.id] = p.one) }; } },
  stage: { i: 'tent', t: 'Stage ou fête', d: 'Places restantes à jour', list: () => S.events.filter(e => e.start > nowS()).sort((a, b) => a.start.localeCompare(b.start)).map(e => evById(e.id)), one: ['Les inscriptions sont ouvertes', 'Il reste des places', 'Dernières places', 'C\'est bientôt'], oneL: 'Le message',
    make: p => { const e = p.e.e, left = e.cap ? e.cap - e.regs.length : 0, multi = e.start.slice(0, 10) !== e.end.slice(0, 10); return { title: e.title + ' : ' + low(p.one), body: (multi ? 'Du ' + dLong(e.start) + ' au ' + dLong(e.end) : cap1(dayAt(e))) + ', ' + gymName(e.place) + '.\n' + (e.ages ? 'Pour : ' + e.ages + '. ' : '') + (+e.price ? 'Tarif : ' + e.price + ' €.' : 'C\'est gratuit.') + (left > 0 ? '\nEncore ' + plur(left, 'place') + '.' : '') + '\nInscription dans l\'app : Club, puis Stages et fêtes.', tag: 'Vie du club', aud: [], src: 'stg:' + e.id }; } },
  sondage: { i: 'poll', t: 'Question rapide', d: 'Réponses en un toucher', teams: true, inputs: () => [['q', 'Votre question', 'text', '', 'On organise un goûter samedi ?']], one: ['Oui / Non', 'Oui / Non / Peut-être', 'Samedi / Dimanche', 'Matin / Après-midi / Soir'], oneL: 'Réponses proposées',
    make: p => ({ err: p.v.q?.trim() ? '' : 'Écrivez votre question.', title: p.v.q?.trim() || 'Votre question', body: 'Touchez votre réponse, le résultat s\'affiche tout de suite.', tag: 'Sondage', aud: p.aud, poll: { opts: p.one.split(' / ').map(t => ({ t, n: 0 })) } }) }
};

/* Ce que l'app propose d'annoncer, sans rien avoir à chercher */
function suggest(max = 4) {
  const done = new Set(S.news.map(n => n.src).filter(Boolean)), out = [], wk = weekMatches(), fin = finals(4), mine = S.me.pubTeam, first = l => l.sort((a, b) => (b.team === mine) - (a.team === mine));
  const add = (k, id, src, i, a, b) => { if (!done.has(src)) out.push({ h: 'pub-' + k + (id ? '~' + id : ''), i, a, b }); };
  if (fin.length > 2) add('bilan', '', 'bil:' + finals(6)[0].start.slice(0, 10), 'list', 'Résultats du week-end', plur(finals(6).length, 'score prêt', 'scores prêts')); 
  if (wk.length > 2) add('programme', '', 'prog:' + wk[0].start.slice(0, 10), 'cal', 'Programme des matchs', plur(wk.length, 'match', 'matchs') + ' à annoncer');
  first(fin).slice(0, 2).forEach(e => add('resultat', e.id, 'res:' + e.id, 'flag', team(e.team).name + ' ' + e.m.sf + '-' + e.m.sa, 'Annoncer le résultat'));
  first(wk.filter(e => dayDiff(e.start) < 4)).forEach(e => { const n = silent(e); n > 2 ? add('reponses', e.id, 'rep:' + e.id, 'users', team(e.team).name + ', ' + low(rel(e.start)), plur(n, 'réponse manque', 'réponses manquent')) : add('rappel', e.id, 'rap:' + e.id, 'trophy', team(e.team).name + ', ' + low(rel(e.start)), 'Rappeler le match'); });
  return out.slice(0, max);
}
const suggestPanel = (max, title) => { const l = suggest(max); return l.length ? `<h${title === 'À annoncer' ? 2 : 3}>${title}</h${title === 'À annoncer' ? 2 : 3}><div class="panel">${l.map(x => `<a class="line" href="#${x.h}"><span class="disc">${ic(x.i)}</span><span><b>${esc(x.a)}</b><small>${esc(x.b)}</small></span>${ic('next')}</a>`).join('')}</div>` : ''; };

let PUB = null, PRE = null;
function pubState(a) {
  const [k, id = ''] = a.split('~'), M = MODELS[k];
  if (PUB?.a !== a) { const e = id && evById(id); PUB = { a, k, team: e?.team || '', id, one: '', two: '', many: [], aud: [], v: {}, edit: false }; }
  const p = PUB;
  if (M.ev) { p.teams = S.teams.filter(t => M.ev(t.id).length || t.id === p.team).map(t => t.id); if (!p.teams.includes(p.team)) p.team = p.teams.includes(S.me.pubTeam) ? S.me.pubTeam : p.teams[0] || ''; p.evs = p.team ? M.ev(p.team) : []; if (p.id && !p.evs.some(e => e.id === p.id)) { const e = evById(p.id); if (e && e.team === p.team && !e.off) p.evs.unshift(e); } }
  else if (M.list) { p.evs = M.list(); const e = p.id && !p.evs.some(x => x.id === p.id) && evById(p.id); if (e && !e.off) p.evs.unshift(e); } else p.evs = null;
  if (p.evs) { p.e = p.evs.find(e => e.id === p.id) || p.evs[0]; p.id = p.e?.id || ''; if (!p.e) return { M, p }; }
  p.ones = typeof M.one === 'function' ? M.one(p) : M.one; if (p.ones && !p.ones.includes(p.one)) p.one = p.ones[0]; if (M.two && !p.two) p.two = M.two[0];
  p.fields = M.inputs?.(p) || []; p.fields.forEach(([n, , , d]) => p.v[n] ??= d || '');
  const r = M.make(p), nb = x => x.replace(/ ([:?!])/g, '\u00a0$1'); r.title = nb(r.title); r.body = nb(r.body); if (p.edit) { r.title = p.title; r.body = p.body; if (!p.title.trim() || !p.body.trim()) r.err = 'Il faut un titre et un message.'; }
  return { M, p, r };
}
H.pub = a => {
  if (!isStaff()) return empty('lock', 'Réservé au club.');
  if (!MODELS[a.split('~')[0]]) {
    const old = S.news.filter(n => !n.src).sort((x, y) => y.date.localeCompare(x.date)).slice(0, 4), tpl = S.me.tpl || [];
    return `<h2 class="st">Que voulez-vous annoncer ?</h2><p>Choisissez, cochez, c'est publié. Le texte s'écrit tout seul.</p>${suggestPanel(3, 'Prêt à publier')}
    <h3>Modèles</h3><div class="make">${Object.entries(MODELS).map(([k, m]) => `<a href="#pub-${k}">${ic(m.i)}<b>${m.t}</b><small>${m.d}</small></a>`).join('')}<a class="free" href="#f-actu">${ic('edit')}<b>Écrire librement</b><small>Votre propre texte</small></a></div>
    ${tpl.length ? `<h3>Mes modèles</h3><div class="panel flat">${tpl.map((t, i) => `<div class="line"><span><b>${esc(t.title)}</b><small class="one">${esc(t.body)}</small></span><button class="mini" data-a="tpldel" data-v="${i}">Retirer</button><button class="mini on" data-a="tpluse" data-v="${i}">Utiliser</button></div>`).join('')}</div>` : ''}
    ${old.length ? `<h3>Reprendre une actu passée</h3><div class="panel flat">${old.map(n => `<button class="line" data-a="reuse" data-id="${n.id}"><span><b>${esc(n.title)}</b><small>${ago(n.date)}</small></span>${ic('copy')}</button>`).join('')}</div>` : ''}`;
  }
  const { M, p, r } = pubState(a), chips = (k, l, opts, on, cls = '') => `<fieldset><legend>${l}</legend><div class="chips wrap ${cls}">${opts.map(([v, t]) => `<button class="chip" data-a="pub" data-k="${k}" data-v="${esc(v)}" aria-pressed="${on(v)}">${esc(t)}</button>`).join('')}</div></fieldset>`;
  const same = l => l.map(x => [x, x]);
  if (r?.err && !p.fields.length && !p.edit) return `<h2 class="st">${M.t}</h2>${empty(M.i, r.err)}`;
  if (!r) return `<h2 class="st">${M.t}</h2>${empty(M.i, M.ev ? 'Aucun rendez-vous à venir pour ce modèle.' : 'Rien à annoncer pour le moment.', '<a class="btn" href="#f-actu">Écrire librement</a>')}`;
  return `<h2 class="st">${M.t}</h2><div class="pub">
    ${M.ev ? chips('team', 'Équipe', p.teams.map(t => [t, team(t).name]), v => v === p.team, 'slide') : ''}
    ${p.evs && p.evs.length > 1 ? chips('id', M.ev ? 'Lequel ?' : 'Choisir', p.evs.slice(0, 12).map(e => [e.id, M.ev ? (e.type === 'match' ? e.m.opp + ', ' : 'Entraînement, ') + low(rel(e.start)) + ' ' + hm(e.start) : e.m ? team(e.team).name + ' ' + e.m.sf + '-' + e.m.sa : e.title]), v => v === p.id, 'slide') : ''}
    ${p.fields.length ? `<div class="pf">${p.fields.map(([n, l, t, , ph]) => `<div><label for="p_${n}">${l}</label><input id="p_${n}" data-p="${n}" type="${t}" value="${esc(p.v[n])}" ${ph ? `placeholder="${esc(ph)}" maxlength="90"` : ''}></div>`).join('')}</div>` : ''}
    ${p.ones ? chips('one', M.oneL, same(p.ones), v => v === p.one) : ''}${M.two ? chips('two', M.twoL, same(M.two), v => v === p.two) : ''}${M.many ? chips('many', M.manyL, same(M.many), v => p.many.includes(v)) : ''}
    ${M.teams ? chips('aud', 'Pour qui ?', [['', 'Tout le club'], ...S.teams.map(t => [t.id, t.name])], v => v ? p.aud.includes(v) : !p.aud.length, 'slide') : ''}
    <div class="pv"><div class="pvh"><b>Aperçu</b><button class="mini" data-a="pubedit">${p.edit ? 'Texte automatique' : 'Modifier le texte'}</button></div>
    ${p.edit ? `<label class="sr" for="p_title">Titre</label><input id="p_title" data-p="title" value="${esc(p.title)}"><label class="sr" for="p_body">Message</label><textarea id="p_body" data-p="body" rows="6">${esc(p.body)}</textarea>` : `<h3>${esc(r.title)}</h3><p>${esc(r.body)}</p>${r.poll ? `<div class="poll">${r.poll.opts.map(o => `<span class="bar">${esc(o.t)}</span>`).join('')}</div>` : ''}`}
    <small>${esc(audName(r.aud))}${r.urgent ? ', bandeau orange sur l\'accueil' : r.pin ? ', épinglé sur l\'accueil' : ''}</small></div>
    ${r.note ? `<p class="hint">${ic('cal')}${esc(r.note)}</p>` : ''}<p class="err" role="alert">${esc(p.tried ? r.err : '')}</p>
    <div class="gobar"><button class="btn go" data-a="pubgo">${M.cta || 'Publier'}</button></div></div>`;
};
const rePub = () => openSheet('pub', parse()[1], false);
Object.assign(A, {
  pub: d => { const p = PUB, v = d.v; if (d.k === 'many') p.many = p.many.includes(v) ? p.many.filter(x => x !== v) : [...p.many, v]; else if (d.k === 'aud') p.aud = !v ? [] : p.aud.includes(v) ? p.aud.filter(x => x !== v) : [...p.aud, v]; else { p[d.k] = v; if (d.k === 'team') p.id = ''; if (d.k === 'team' || d.k === 'id') { p.v = {}; document.querySelectorAll('.pf input').forEach(i => i.remove()); } } rePub(); },
  pubedit: () => { const { p, r } = pubState(parse()[1]); p.edit = !p.edit; if (p.edit) { p.title = r.title; p.body = r.body; } rePub(); if (p.edit) $('#p_body')?.focus(); },
  pubgo: () => {
    const { M, p, r } = pubState(parse()[1]); p.tried = true; if (!r || r.err) { rePub(); return; }
    const u = snap(), id = uid(); r.act?.(); if (p.team) S.me.pubTeam = p.team;
    S.news.unshift({ id, title: r.title.trim(), body: r.body.trim(), tag: r.tag, aud: r.aud, pin: !!(r.pin || r.urgent), urgent: !!r.urgent, until: r.until || '', date: nowS(), author: S.me.name, likes: 0, ...(r.poll ? { poll: r.poll } : {}), ...(r.src ? { src: r.src } : {}) });
    notify((r.urgent ? 'Info urgente : ' : r.poll ? 'Nouveau sondage : ' : '') + r.title.trim(), 'actu-' + id, r.aud, r.urgent ? 'urgent' : p.k === 'resultat' ? '' : ['rappel', 'reponses'].includes(p.k) ? 'match' : 'club');
    PUB = null; store.save(); Sync.soon(); leave(cur.page + (cur.arg ? '-' + cur.arg : '')); toast('Publié pour ' + (r.aud.length ? audName(r.aud) : 'tout le club') + '.', u);
  },
  pubteam: d => { S.me.pubTeam = d.id; store.save(); go('pub'); },
  reuse: d => { const n = by('news', d.id); PRE = { title: n.title, body: n.body, tag: n.tag, aud: [...n.aud], urgent: n.urgent, pin: n.pin, poll: n.poll }; go('f-actu~~modele'); },
  tpluse: d => { PRE = { ...S.me.tpl[+d.v] }; go('f-actu~~modele'); },
  tpldel: d => { S.me.tpl.splice(+d.v, 1); store.save(); rePub(); }
});
document.addEventListener('input', e => { const k = e.target.dataset.p; if (!k || !PUB) return; if (k === 'title' || k === 'body') PUB[k] = e.target.value; else { PUB.v[k] = e.target.value; rePub(); } });

start();
