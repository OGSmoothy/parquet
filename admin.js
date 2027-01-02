/* Parquet : espace coach et admin */
const opt = (l, v) => l.map(([k, t]) => `<option value="${esc(k)}" ${String(k) === String(v ?? '') ? 'selected' : ''}>${esc(t)}</option>`).join('');
const teamOpts = () => S.teams.map(t => [t.id, t.name]), gymOpts = () => S.gyms.map(g => [g.id, g.name]);
const DAYS = [['1', 'Lundi'], ['2', 'Mardi'], ['3', 'Mercredi'], ['4', 'Jeudi'], ['5', 'Vendredi'], ['6', 'Samedi'], ['0', 'Dimanche']];
const lines = s => String(s || '').split('\n').map(x => x.trim()).filter(Boolean);

/* Champs : [clé, libellé, type, options] */
const FORMS = {
  actu: {
    t: ['Publier une actu', 'Modifier l\'actu'], staff: 1, list: 'news', fields: () => [['title', 'Titre', 'text', { req: 1, ph: 'Gymnase fermé samedi' }], ['body', 'Message', 'area', { req: 1 }], ['aud', 'Pour qui ?', 'teams', { h: 'Sans choix, tout le club la reçoit.' }], ['tag', 'Rubrique', 'select', { o: ['Info pratique', 'Résultat', 'Vie du club', 'Bénévoles', 'Sondage'].map(x => [x, x]) }], ['urgent', 'Info urgente', 'check', { h: 'Bandeau orange sur l\'accueil.' }], ['pin', 'Épingler en haut', 'check'], ['opts', 'Réponses d\'un sondage', 'area', { h: 'Une réponse par ligne. Laissez vide s\'il n\'y a pas de sondage.', rows: 3 }]],
    get: (n, pre) => ({ ...(n || { aud: pre ? [pre] : [] }), opts: n?.poll?.opts.map(o => o.t).join('\n') }),
    save(v, n) { const o = lines(v.opts), old = n?.poll?.opts || []; const r = { ...(n || { id: uid(), date: nowS(), author: S.me.name, likes: 0 }), title: v.title, body: v.body, aud: v.aud, tag: v.tag, urgent: v.urgent, pin: v.pin || v.urgent }; if (o.length > 1) { r.poll = { opts: o.map(t => ({ t, n: old.find(x => x.t === t)?.n || 0 })) }; if (old.map(x => x.t).join() !== o.join()) delete S.me.votes[r.id]; } else delete r.poll; put('news', r); if (!n) notify((v.urgent ? 'Info urgente : ' : o.length > 1 ? 'Nouveau sondage : ' : '') + v.title, 'actu-' + r.id, v.aud); return n ? 'Actu modifiée.' : 'Publié pour ' + (v.aud.length ? audName(v.aud) : 'tout le club') + '.'; }
  },
  match: {
    t: ['Ajouter un match', 'Modifier le match'], staff: 1, list: 'matches', fields: () => [['team', 'Équipe', 'select', { o: teamOpts(), req: 1 }], ['opp', 'Adversaire', 'text', { req: 1, list: [...new Set(S.teams.flatMap(t => t.table.map(r => r.name)))] }], ['date', 'Date', 'date', { req: 1, half: 1 }], ['time', 'Début', 'time', { req: 1, half: 1 }], ['home', 'Lieu du match', 'radio', { o: [['1', 'À domicile'], ['', 'À l\'extérieur']] }], ['gym', 'Notre gymnase', 'select', { o: gymOpts(), h: 'Utilisé pour un match à domicile.' }], ['addr', 'Adresse à l\'extérieur', 'text', { ph: 'Gymnase, ville' }], ['rdv', 'Rendez-vous, minutes avant', 'number'], ['champ', 'Compte pour le classement', 'check'], ['note', 'Le mot du coach', 'area', { rows: 3 }]],
    get: m => m ? { ...m, date: m.dt.slice(0, 10), time: m.dt.slice(11), home: m.home ? '1' : '', gym: m.home ? m.place : '', addr: m.home ? '' : m.place } : { rdv: 45, champ: true, home: '1', time: '14:00' },
    save(v, m) { const dt = v.date + 'T' + v.time, r = { ...(m || { id: uid(), status: 'prevu', sf: 0, sa: 0, q: 1, log: [], duties: {}, cars: [] }), team: v.team, opp: v.opp, dt, home: !!v.home, place: v.home ? v.gym : v.addr || 'Gymnase de ' + v.opp, rdv: +v.rdv || 0, champ: v.champ, note: v.note }; put('matches', r); const mv = m && (m.dt !== dt || m.place !== r.place); if (!m || mv) notify((m ? 'Match modifié : ' : 'Nouveau match : ') + matchEv(r).title + ', ' + dM(dt) + ' à ' + hm(dt), 'evt-' + r.id, [v.team]); return m ? 'Match modifié.' : 'Match ajouté à l\'agenda.'; }
  },
  evenement: {
    t: ['Créer un stage ou une fête', 'Modifier'], staff: 1, list: 'events', fields: () => [['kind', 'Type', 'radio', { o: [['stage', 'Stage'], ['event', 'Événement']] }], ['title', 'Titre', 'text', { req: 1 }], ['d1', 'Du', 'date', { req: 1, half: 1 }], ['d2', 'Au', 'date', { half: 1 }], ['h1', 'Début', 'time', { req: 1, half: 1 }], ['h2', 'Fin', 'time', { req: 1, half: 1 }], ['place', 'Lieu', 'select', { o: gymOpts() }], ['price', 'Prix en euros', 'number', { half: 1 }], ['cap', 'Nombre de places', 'number', { half: 1 }], ['ages', 'Pour qui ?', 'text', { ph: 'U9 à U13' }], ['desc', 'Description', 'area'], ['program', 'Programme', 'area', { h: 'Une étape par ligne.', rows: 3 }]],
    get: e => e ? { ...e, d1: e.start.slice(0, 10), d2: e.end.slice(0, 10), h1: e.start.slice(11), h2: e.end.slice(11), program: e.program.join('\n') } : { kind: 'stage', h1: '09:00', h2: '17:00', price: 0 },
    check: v => v.d2 && v.d2 < v.d1 ? 'La date de fin est avant la date de début.' : (v.d2 || v.d1) === v.d1 && v.h2 <= v.h1 ? 'L\'heure de fin est avant l\'heure de début.' : '',
    save(v, e) { const r = { ...(e || { id: uid(), regs: [] }), kind: v.kind, title: v.title, start: v.d1 + 'T' + v.h1, end: (v.d2 || v.d1) + 'T' + v.h2, place: v.place, price: +v.price || 0, cap: +v.cap || 0, ages: v.ages, desc: v.desc, program: lines(v.program), needs: e?.needs || [] }; put('events', r); if (!e) notify((v.kind === 'stage' ? 'Nouveau stage : ' : 'Nouvel événement : ') + v.title, 'evt-' + r.id); return e ? 'Modifié.' : 'Publié, les inscriptions sont ouvertes.'; }
  },
  joueur: {
    t: ['Ajouter un joueur', 'Modifier la fiche'], list: 'players', fields: () => [['first', 'Prénom', 'text', { req: 1, half: 1 }], ['last', 'Nom', 'text', { req: 1, half: 1 }], ['team', 'Équipe', 'select', { o: teamOpts(), req: 1, half: 1 }], ['num', 'Numéro', 'number', { half: 1, max: 99 }], ['naiss', 'Date de naissance', 'date', { h: 'Elle permet à la famille de se connecter. Seuls les admins la voient.' }], ...Object.entries(DOCN).map(([k, l]) => ['doc_' + k, cap1(l), 'check'])],
    get: (p, pre) => p ? { ...p, ...Object.fromEntries(Object.keys(DOCN).map(k => ['doc_' + k, p.doc[k]])) } : { team: pre },
    save(v, p) { put('players', { ...(p || { id: uid() }), first: v.first, last: v.last, team: v.team, num: v.num === '' ? 0 : +v.num, naiss: v.naiss, doc: Object.fromEntries(Object.keys(DOCN).map(k => [k, v['doc_' + k]])) }); return p ? 'Fiche modifiée.' : v.first + ' rejoint ' + team(v.team).name + '.'; },
    del(p) { S.me.kids = S.me.kids.filter(k => k !== p.id); Object.values(S.att).forEach(a => delete a[p.id]); S.events.forEach(e => e.regs = e.regs.filter(r => r !== p.id)); }
  },
  equipe: {
    t: ['Créer une équipe', 'Modifier l\'équipe'], list: 'teams', fields: () => [['name', 'Nom', 'text', { req: 1, ph: 'U13 Filles' }], ['level', 'Championnat', 'text', { ph: 'Départemental 1' }], ['coaches', 'Coachs', 'multi', { o: S.coaches.map(c => [c.id, c.name]) }], ...[0, 1, 2].flatMap(i => [['d' + i, 'Entraînement ' + (i + 1), 'select', { o: [['', 'Aucun'], ...DAYS], half: 1 }], ['g' + i, 'Gymnase', 'select', { o: gymOpts(), half: 1 }], ['s' + i, 'Début', 'time', { half: 1 }], ['e' + i, 'Fin', 'time', { half: 1 }]])],
    get: t => t ? { ...t, ...Object.fromEntries(t.slots.flatMap((s, i) => [['d' + i, s.d], ['g' + i, s.g], ['s' + i, s.s], ['e' + i, s.e]])) } : {},
    check: v => [0, 1, 2].some(i => v['d' + i] !== '' && (!v['s' + i] || !v['e' + i] || v['e' + i] <= v['s' + i])) ? 'Indiquez un début et une fin pour chaque entraînement.' : '',
    save(v, t) { const slots = [0, 1, 2].filter(i => v['d' + i] !== '').map(i => ({ d: +v['d' + i], s: v['s' + i], e: v['e' + i], g: v['g' + i] })); const r = { ...(t || { id: uid(), table: [] }), name: v.name, level: v.level, coaches: v.coaches, slots }; put('teams', r); if (t && JSON.stringify(t.slots) !== JSON.stringify(slots)) notify('Nouveaux horaires d\'entraînement : ' + v.name, 'equipe-' + r.id, [r.id]); return t ? 'Équipe modifiée.' : 'Équipe créée.'; },
    guard: t => roster(t.id).length ? 'Déplacez d\'abord les joueurs de cette équipe.' : '', del(t) { S.matches = S.matches.filter(m => m.team !== t.id); S.news.forEach(n => n.aud = n.aud.filter(a => a !== t.id)); }, after: 'equipes'
  },
  coach: {
    t: ['Ajouter un coach', 'Modifier le coach'], list: 'coaches', fields: () => [['name', 'Prénom et nom', 'text', { req: 1 }], ['role', 'Rôle', 'text', { ph: 'Coach principal' }], ['phone', 'Téléphone', 'tel', { h: 'Visible par les familles.' }], ['mail', 'E-mail', 'email'], ['bio', 'Présentation', 'area', { rows: 3 }]],
    save(v, c) { put('coaches', { ...(c || { id: uid() }), ...v }); return c ? 'Fiche modifiée.' : 'Coach ajouté.'; }, del(c) { S.teams.forEach(t => t.coaches = t.coaches.filter(x => x !== c.id)); }
  },
  gymnase: { t: ['Ajouter un gymnase', 'Modifier le gymnase'], list: 'gyms', fields: () => [['name', 'Nom', 'text', { req: 1 }], ['addr', 'Adresse', 'text', { req: 1 }]], save(v, g) { put('gyms', { ...(g || { id: uid() }), ...v }); return 'Gymnase enregistré.'; }, guard: g => S.teams.some(t => t.slots.some(s => s.g === g.id)) || S.matches.some(m => m.place === g.id) || S.events.some(e => e.place === g.id) ? 'Ce gymnase est encore utilisé dans l\'agenda.' : '' },
  doc: { t: ['Ajouter un document', 'Modifier le document'], list: 'docs', fields: () => [['title', 'Titre', 'text', { req: 1 }], ['body', 'Texte', 'area'], ['url', 'Lien vers un fichier', 'url', { ph: 'https://' }]], save(v, d) { put('docs', { ...(d || { id: uid() }), ...v }); return 'Document enregistré.'; } },
  club: {
    t: ['Mon club', 'Mon club'], single: 1, fields: () => [['name', 'Nom du club', 'text', { req: 1 }], ['short', 'Sigle', 'text', { req: 1, half: 1, len: 4 }], ['season', 'Saison', 'text', { half: 1 }], ['city', 'Ville', 'text'], ['theme', 'Couleur du club', 'theme']],
    get: () => S.club, save(v) { S.club = { ...S.club, ...v, short: v.short.toUpperCase() }; paint(); return 'Club enregistré.'; }
  },
  classement: {
    t: ['Les équipes de la poule', 'Les équipes de la poule'], fields: () => [['rows', '', 'rank']], get: (_, pre) => ({ rows: team(pre).table, tid: pre }),
    intro: 'Saisissez les résultats des autres équipes sans compter leurs matchs contre vous : ils s\'ajoutent tout seuls.', save(v, _, pre) { team(pre).table = v.rows; return 'Classement mis à jour.'; }
  },
  annuler: {
    t: ['Annuler ce rendez-vous', ''], staff: 1, fields: () => [['why', 'Raison', 'text', { req: 1, ph: 'Gymnase indisponible' }], ['tell', 'Publier une info urgente pour l\'équipe', 'check']], get: () => ({ tell: true }), cta: 'Annuler le rendez-vous',
    save(v, _, pre) { const e = evById(pre); if (e.m) Object.assign(e.m, { status: 'annule', reason: v.why }); else S.cancelled[pre] = v.why; const t = (e.m ? 'Match annulé' : 'Entraînement annulé') + ' : ' + team(e.team).name + ', ' + dM(e.start); let to = 'evt-' + pre; if (v.tell) { const id = uid(); S.news.unshift({ id, title: t, body: v.why, tag: 'Info pratique', aud: [e.team], pin: true, urgent: true, date: nowS(), author: S.me.name, likes: 0 }); to = 'actu-' + id; } notify(t, to, [e.team]); return 'Rendez-vous annulé.'; }
  },
  import: {
    t: ['Importer les licenciés', ''], cta: 'Importer', intro: 'Copiez les colonnes depuis votre tableur : prénom, nom, numéro, équipe, date de naissance (jour/mois/année). Les équipes inconnues sont créées.', fields: () => [['csv', 'Une ligne par joueur', 'area', { req: 1, rows: 8, ph: 'Lina ; Martin ; 8 ; U13 Filles ; 21/05/2014' }]],
    check: v => lines(v.csv).some(l => l.split(/\s*[;\t]\s*/).length >= 4) ? '' : 'Il faut quatre colonnes : prénom, nom, numéro, équipe.',
    save(v) { let n = 0, dup = 0; lines(v.csv).forEach(l => { const [first, last, num, tn, nd = ''] = l.split(/\s*[;\t]\s*/); if (!first || !last || !tn || /^pr[ée]nom$/i.test(first)) return; let t = S.teams.find(t => t.name.toLowerCase() === tn.toLowerCase()); if (!t) { t = { id: uid(), name: tn, level: '', coaches: [], slots: [], table: [] }; S.teams.push(t); } if (S.players.some(p => p.team === t.id && p.first.toLowerCase() === first.toLowerCase() && p.last.toLowerCase() === last.toLowerCase())) { dup++; return; } S.players.push({ id: uid(), first, last, num: +num || 0, team: t.id, naiss: nd.replace(/^(\d\d?)\/(\d\d?)\/(\d{4})$/, (_, a, b, c) => c + '-' + pad(b) + '-' + pad(a)).match(/^\d{4}-\d\d-\d\d$/)?.[0] || '', doc: { licence: false, sante: false, image: false, cotis: false } }); n++; }); return plur(n, 'joueur ajouté', 'joueurs ajoutés') + (dup ? ', ' + plur(dup, 'doublon ignoré', 'doublons ignorés') : '') + '.'; }
  },
  restaurer: { t: ['Restaurer une sauvegarde', ''], cta: 'Remplacer mes données', intro: 'Le contenu du fichier remplace tout ce qui est dans l\'app.', fields: () => [['file', 'Fichier de sauvegarde', 'file', { req: 1 }]], async save(v) { const o = JSON.parse(await v.file.text()); const e = emptyState(); if (o.v !== 1 || Object.keys(e).some(k => Array.isArray(e[k]) && !Array.isArray(o[k])) || !o.club || !o.me) throw 0; S = { ...e, ...o, club: { ...e.club, ...o.club }, me: S.me }; delete S.msgs; paint(); return 'Sauvegarde restaurée.'; } },
  mdp: {
    t: ['Changer un mot de passe', ''], cta: 'Changer le mot de passe', intro: 'Les autres appareils connectés avec ce mot de passe devront se reconnecter.', fields: () => [['now', 'Mot de passe admin actuel', 'password', { req: 1 }], ['role', 'Mot de passe à changer', 'radio', { o: [['coach', 'Coachs'], ['admin', 'Admins']] }], ['next', 'Nouveau mot de passe', 'password', { req: 1, h: 'Dix caractères au minimum.' }]], get: () => ({ role: 'coach' }),
    check: v => v.next.length < 10 ? 'Le nouveau mot de passe doit faire dix caractères au minimum.' : '',
    async save(v) { const e = await Sync.password(v.now, v.role, v.next).catch(() => 'net'); if (e) throw { msg: { inconnu: 'Le mot de passe actuel n\'est pas le bon.', attente: ERR.attente, mdp: 'Choisissez un mot de passe différent des deux actuels.' }[e] || 'Pas de connexion. Réessayez dans un instant.' }; return 'Mot de passe changé.'; }
  },
  vider: { t: ['Commencer avec mon club', ''], cta: 'Effacer l\'exemple', intro: 'Les équipes, joueurs et messages d\'exemple disparaissent pour tout le monde, et les familles connectées devront s\'identifier à nouveau. Vous partez d\'une app vide.', fields: () => [['name', 'Nom du club', 'text', { req: 1 }], ['short', 'Sigle', 'text', { req: 1, len: 4, half: 1 }], ['city', 'Ville', 'text', { half: 1 }], ['theme', 'Couleur du club', 'theme']], get: () => ({ theme: 'grenat' }), save(v) { const me = S.me; S = emptyState(); S.club = { ...S.club, ...v, short: v.short.toUpperCase() }; Object.assign(S.me, { name: me.name, role: me.role, mode: me.mode, size: me.size }); paint(); return 'C\'est parti. Créez votre première équipe.'; }, after: 'admin' }
};
function put(l, r) { const i = S[l].findIndex(x => x.id === r.id); i < 0 ? S[l].push(r) : S[l][i] = r; }
function formCtx(a) { const [k, x = '', id] = a.split('~'), F = FORMS[k], pre = k === 'actu' ? id || '' : k === 'joueur' || ['classement', 'annuler'].includes(k) ? x : '', rid = k === 'actu' ? x : id || (pre || k === 'joueur' ? '' : x); return { k, F, pre, rec: F?.list && rid ? by(F.list, rid) : null }; }
const allowed = F => F.open || isAdmin() || (F.staff && isStaff());

H.f = a => {
  const { k, F, pre, rec } = formCtx(a); if (!F || !allowed(F)) return empty('shield', 'Cette action est réservée au club.');
  const v = (F.get ? F.get(rec, pre) : rec) || {}, grp = (l, h, c) => `<fieldset><legend>${esc(l)}</legend>${h ? `<small>${esc(h)}</small>` : ''}${c}</fieldset>`;
  const row = (r = {}) => `<div class="rkrow"><input name="r_name" aria-label="Équipe" placeholder="Équipe" value="${esc(r.name)}">${[['w', 'G'], ['l', 'P'], ['pf', 'Pts +'], ['pa', 'Pts −']].map(([c, l]) => `<label>${l}<input name="r_${c}" type="number" inputmode="numeric" min="0" value="${esc(r[c] ?? 0)}"></label>`).join('')}</div>`;
  const fld = ([n, l, t, o = {}]) => {
    const id = 'i_' + n, x = v[n] ?? '', at = `id="${id}" name="${n}" ${o.req ? 'required' : ''} ${o.ph ? `placeholder="${esc(o.ph)}"` : ''}`, lab = `<label for="${id}">${esc(l)}</label>`, hint = o.h ? `<small>${esc(o.h)}</small>` : '';
    let c;
    if (t === 'check') return `<label class="sw"><span>${esc(l)}${hint}</span><input type="checkbox" name="${n}" ${x ? 'checked' : ''}><i></i></label>`;
    if (t === 'radio') return grp(l, o.h, `<div class="seg">${o.o.map(([a, b]) => `<label><input type="radio" name="${n}" value="${a}" ${a === x ? 'checked' : ''}><span>${esc(b)}</span></label>`).join('')}</div>`);
    if (t === 'teams' || t === 'multi') return grp(l, o.h, `<div class="chips wrap">${(o.o || teamOpts()).map(([a, b]) => `<label class="chip"><input type="checkbox" name="${n}" value="${esc(a)}" ${(x || []).includes(a) ? 'checked' : ''}>${esc(b)}</label>`).join('') || '<small>Rien à choisir pour l\'instant.</small>'}</div>`);
    if (t === 'theme') return grp(l, '', `<div class="sws">${Object.entries(THEMES).map(([a, b]) => `<label style="--c:${b.c}"><input type="radio" name="${n}" value="${a}" ${a === x ? 'checked' : ''}><i></i><span>${b.l}</span></label>`).join('')}</div>`);
    if (t === 'rank') return `<div id="rk">${(x.length ? x : [{}, {}, {}]).map(row).join('')}</div><button type="button" class="btn soft" data-a="rkadd">${ic('plus')}Ajouter une équipe</button>`;
    if (t === 'area') c = `<textarea ${at} rows="${o.rows || 5}">${esc(x)}</textarea>`;
    else if (t === 'select') c = `<select ${at}>${opt(o.o, x)}</select>`;
    else if (t === 'file') c = `<input ${at} type="file" accept=".json,application/json">`;
    else c = `<input ${at} type="${t}" value="${esc(x)}" ${t === 'number' ? `inputmode="numeric" min="${o.min ?? 0}" ${o.max ? `max="${o.max}"` : ''}` : ''} ${o.len ? `maxlength="${o.len}"` : ''} ${o.list ? 'list="dl"' : ''}>${o.list ? `<datalist id="dl">${o.list.map(i => `<option value="${esc(i)}">`).join('')}</datalist>` : ''}`;
    return `<div class="fld ${o.half ? 'half' : ''}">${lab}${hint}${c}</div>`;
  };
  F.row = row;
  return `<h2 class="st">${F.t[rec ? 1 : 0]}</h2>${F.intro ? `<p>${F.intro}</p>` : ''}<form data-f="form" data-k="${esc(a)}" novalidate>${F.fields().map(fld).join('')}<p class="err" role="alert"></p><button class="btn">${F.cta || (rec || F.single || k === 'classement' ? 'Enregistrer' : k === 'actu' || k === 'evenement' ? 'Publier' : 'Ajouter')}</button>${rec && F.list && k !== 'match' || rec && k === 'match' ? `<button type="button" class="btn del" data-a="del" data-k="${esc(a)}">${ic('trash')}Supprimer</button>` : ''}</form>`;
};
async function submitForm(f) {
  const { F, pre, rec } = formCtx(f.dataset.k), er = $('.err', f); if (!allowed(F)) return;
  const bad = [...f.elements].find(e => e.willValidate && !e.validity.valid); er.textContent = '';
  if (bad) { er.textContent = bad.validity.valueMissing ? 'Remplissez « ' + (f.querySelector(`label[for="${bad.id}"]`)?.textContent || 'ce champ') + ' ».' : 'Vérifiez « ' + (f.querySelector(`label[for="${bad.id}"]`)?.textContent || 'ce champ') + ' ».'; bad.focus(); return; }
  const d = new FormData(f), v = {};
  F.fields().forEach(([n, , t]) => v[n] = t === 'check' ? d.has(n) : t === 'teams' || t === 'multi' ? d.getAll(n) : t === 'file' ? d.get(n) : t === 'rank' ? d.getAll('r_name').map((x, i) => ({ name: x.trim(), ...Object.fromEntries(['w', 'l', 'pf', 'pa'].map(k => [k, +d.getAll('r_' + k)[i] || 0])) })).filter(r => r.name) : t === 'password' ? String(d.get(n) ?? '') : String(d.get(n) ?? '').trim());
  const c = F.check?.(v); if (c) { er.textContent = c; return; }
  const undo = snap(), k0 = f.dataset.k.split('~')[0];
  try { const m = await F.save(v, rec, pre); delete DRAFT[f.dataset.k]; store.save(); Sync.soon(); leave(rec ? '' : F.after || (F.list ? cur.page + (cur.arg ? '-' + cur.arg : '') : '')); toast(m, k0 === 'mdp' ? null : undo); } catch (e) { er.textContent = e?.msg || 'Ce fichier n\'est pas une sauvegarde de l\'app.'; }
}
/* Ferme le formulaire ; la page dessous se redessine avec les nouvelles données */
function leave(to) { draw(cur.page, cur.arg, true); if (to) go(to); else shut(); }

H.creer = () => !isStaff() ? empty('lock', 'Réservé au club.') : `<h2 class="st">Que voulez-vous ajouter ?</h2><div class="make">${[['f-actu', 'club', 'Une actu', 'Info, sondage, urgence'], ['f-match', 'trophy', 'Un match', 'L\'équipe est prévenue'], ['f-evenement', 'tent', 'Un stage ou une fête', 'Avec inscriptions'], ...(isAdmin() ? [['f-joueur', 'user', 'Un joueur', 'Fiche et dossier'], ['f-equipe', 'team', 'Une équipe', 'Coachs et horaires'], ['f-doc', 'file', 'Un document', 'Texte ou lien']] : [])].map(([h, i, a, b]) => `<a href="#${h}">${ic(i)}<b>${a}</b><small>${b}</small></a>`).join('')}</div>`;

P.admin = () => {
  const today = at(0).slice(0, 10), up = agenda(today, at(7).slice(0, 10)).filter(e => e.type === 'match' && !e.off && e.m.status !== 'final'), adm = isAdmin();
  const late = S.matches.filter(m => m.status === 'prevu' && m.dt < nowS()), inc = S.players.filter(p => Object.values(p.doc).some(v => !v)), wait = up.reduce((n, e) => n + roster(e.team).filter(p => !attOf(e.id, p.id)).length, 0);
  const link = (h, i, a, b) => `<a class="line" href="#${h}"><span class="disc">${ic(i)}</span><span><b>${a}</b><small>${b}</small></span>${ic('next')}</a>`;
  return topbar(adm ? 'Espace admin' : 'Espace coach', `<a class="round hot" href="#creer" aria-label="Ajouter">${ic('plus')}</a>`, false) + `<div class="body">
  ${!S.teams.length ? `<h2>Pour démarrer</h2><div class="panel">${link('f-club', 'shield', 'Nom et couleurs du club', 'Une minute')}${link('f-gymnase', 'pin', 'Ajouter un gymnase', 'Il servira pour les horaires')}${link('f-coach', 'users', 'Ajouter un coach', 'Avec ses coordonnées')}${link('f-equipe', 'team', 'Créer une équipe', 'Les entraînements remplissent l\'agenda')}${link('f-import', 'up', 'Importer les licenciés', 'Copier-coller depuis un tableur')}</div>` : `
  <div class="trio ink"><a href="#gestion-joueurs"><b class="big">${S.players.length}</b>licenciés</a><a href="#gestion-dossiers"><b class="big">${inc.length}</b>dossiers incomplets</a><a href="#agenda"><b class="big">${wait}</b>réponses attendues</a></div>
  <div class="quick"><a href="#f-actu">${ic('club')}Publier</a><a href="#f-match">${ic('trophy')}Match</a><a href="#f-evenement">${ic('tent')}Stage</a></div>
  ${late.length ? `<h2>Scores à saisir</h2><div class="panel">${late.map(m => `<a class="line" href="#marque-${m.id}">${ic('alert')}<span><b>${esc(matchEv(m).title)}</b><small>${esc(rel(m.dt))}</small></span>${ic('next')}</a>`).join('')}</div>` : ''}
  <h2>Matchs de la semaine</h2><div class="panel">${up.map(e => { const ps = roster(e.team), n = ps.filter(p => ['in', 'late'].includes(attOf(e.id, p.id))).length, q = ps.filter(p => !attOf(e.id, p.id)).length; return `<a class="line" href="#evt-${e.id}"><span class="disc ${n < 5 ? 'warn' : ''}">${n}</span><span><b>${esc(e.title)}</b><small>${esc(rel(e.start))}, ${hm(e.start)}. ${q ? q + ' sans réponse' : 'Tout le monde a répondu'}</small></span>${ic('next')}</a>`; }).join('') || empty('trophy', 'Aucun match dans les sept jours.')}</div>`}
  ${adm ? `<h2>Gérer le club</h2><div class="panel">${link('gestion-joueurs', 'user', 'Licenciés', plur(S.players.length, 'joueur'))}${link('equipes', 'team', 'Équipes', plur(S.teams.length, 'équipe'))}${link('gestion-coachs', 'users', 'Coachs', plur(S.coaches.length, 'coach', 'coachs'))}${link('gestion-gymnases', 'building', 'Gymnases', plur(S.gyms.length, 'lieu', 'lieux'))}${link('gestion-documents', 'file', 'Documents', plur(S.docs.length, 'document'))}${link('f-club', 'gear', 'Nom et couleurs', esc(S.club.name))}</div>
  <h2>Sécurité</h2><div class="panel">${link('gestion-acces', 'shield', 'Qui est connecté ?', 'Voir et retirer des accès')}${link('f-mdp', 'key', 'Changer un mot de passe', 'Coachs ou admins')}</div><h2>Données</h2><div class="panel"><button class="line" data-a="csv">${ic('down')}<span><b>Exporter les licenciés</b><small>Fichier pour tableur</small></span></button><button class="line" data-a="backup">${ic('down')}<span><b>Télécharger une sauvegarde</b><small>Tout le contenu de l'app</small></span></button><a class="line" href="#f-restaurer">${ic('up')}<span><b>Restaurer une sauvegarde</b></span></a>${S.club.demo ? `<a class="line" href="#f-vider">${ic('play')}<span><b>Commencer avec mon club</b><small>Efface les données d'exemple</small></span></a>` : `<button class="line" data-a="demo">${ic('refresh')}<span><b>Recharger l'exemple</b><small>Remplace le contenu actuel</small></span></button>`}</div>` : ''}</div>`;
};
async function loadAccess(id) { try { UI.acces = await Sync.access(id) || []; } catch { UI.acces = 'off'; } if (cur.page === 'gestion' && cur.arg === 'acces') draw(cur.page, cur.arg, true); }
H.familles = () => !isAdmin() ? empty('lock', 'Réservé aux admins.') : `<h2 class="st">Déconnecter toutes les familles ?</h2><p>Utile en début de saison, après la mise à jour des licenciés. Chaque famille devra s'identifier à nouveau.</p><button class="btn" data-a="kickall">Déconnecter les familles</button><button class="btn soft" data-a="close">Annuler</button>`;
P.gestion = k => {
  if (!isAdmin()) return topbar('Gestion') + empty('shield', 'Cette page est réservée aux admins.');
  const G = { joueurs: ['Licenciés', 'f-joueur'], dossiers: ['Dossiers incomplets', ''], coachs: ['Coachs', 'f-coach'], gymnases: ['Gymnases', 'f-gymnase'], documents: ['Documents', 'f-doc'], acces: ['Qui est connecté ?', ''] }[k] || ['Gestion', ''];
  const ln = (h, a, b) => `<a class="line" href="#${h}"><span><b>${esc(a)}</b><small>${esc(b)}</small></span>${ic('edit')}</a>`; let c = '';
  if (k === 'joueurs') c = `<a class="btn soft" href="#f-import">${ic('up')}Importer une liste</a>` + S.teams.map(t => `<h2>${esc(t.name)}<a href="#f-joueur~${t.id}">Ajouter</a></h2><div class="panel">${roster(t.id).map(p => `<a class="line" href="#joueur-${p.id}"><span class="disc">${esc(p.num)}</span><span><b>${esc(p.first)} ${esc(p.last)}</b><small>${!p.naiss ? 'Date de naissance manquante, la famille ne peut pas se connecter' : Object.values(p.doc).every(Boolean) ? 'Dossier complet' : esc(missing(p))}</small></span>${ic('next')}</a>`).join('') || '<p class="hint">Aucun joueur.</p>'}</div>`).join('');
  if (k === 'dossiers') { const l = S.players.filter(p => Object.values(p.doc).some(v => !v)); c = `<p>Touchez un joueur pour cocher ce qu'il a remis.</p><div class="panel">${l.map(p => `<a class="line" href="#joueur-${p.id}">${ic('alert')}<span><b>${esc(p.first)} ${esc(p.last)}</b><small>${esc(team(p.team).name)}. ${esc(missing(p))}</small></span>${ic('next')}</a>`).join('') || empty('check', 'Tous les dossiers sont complets.')}</div>${l.length ? `<button class="btn soft" data-a="relance">${ic('club')}Relancer les familles</button>` : ''}`; }
  if (k === 'acces') {
    const l = UI.acces ?? null; if (UI.acces === null) { UI.acces = undefined; loadAccess(); }
    const who = r => r.joueurs.map(j => by('players', j)?.first).filter(Boolean).join(', ');
    c = l === null ? '<p class="hint">Chargement.</p>' : l === 'off' ? empty('shield', 'Pas de connexion. Revenez dans un instant.') : [['admin', 'Admins'], ['coach', 'Coachs'], ['parent', 'Parents'], ['joueur', 'Licenciés']].map(([r, t]) => { const g = l.filter(x => x.role === r); return g.length ? `<h2>${t}</h2><div class="panel">${g.map(x => `<div class="line"><span class="disc">${esc(x.nom.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase())}</span><span><b>${esc(x.nom)}</b><small>${who(x) ? esc(who(x)) + ', ' : ''}vu ${ago(x.vu)}</small></span>${x.moi ? '<small>Vous</small>' : `<button class="mini" data-a="kick" data-id="${esc(x.id)}">Retirer</button>`}</div>`).join('')}</div>` : ''; }).join('') + '<a class="btn soft" href="#familles">Déconnecter toutes les familles</a>';
  }
  if (k === 'coachs') c = `<div class="panel">${S.coaches.map(x => ln('f-coach~' + x.id, x.name, x.role)).join('') || empty('users', 'Aucun coach.')}</div>`;
  if (k === 'gymnases') c = `<div class="panel">${S.gyms.map(x => ln('f-gymnase~' + x.id, x.name, x.addr)).join('') || empty('pin', 'Aucun gymnase.')}</div>`;
  if (k === 'documents') c = `<div class="panel">${S.docs.map(x => ln('f-doc~' + x.id, x.title, x.url || 'Texte')).join('') || empty('file', 'Aucun document.')}</div>`;
  return topbar(G[0], G[1] ? `<a class="round hot" href="#${G[1]}" aria-label="Ajouter">${ic('plus')}</a>` : '') + `<div class="body">${c}</div>`;
};

/* Table de marque */
P.marque = id => {
  const m = by('matches', id); if (!m) return topbar('Score') + empty('trophy', 'Ce match n\'existe plus.');
  const side = (k, n, c) => `<div class="mk ${k}"><span>${c}<b>${esc(n)}</b></span><b class="big">${m[k]}</b><div>${[1, 2, 3].map(p => `<button data-a="pt" data-id="${id}" data-k="${k}" data-v="${p}" aria-label="${p} point${p > 1 ? 's' : ''} pour ${esc(n)}">+${p}</button>`).join('')}</div></div>`;
  return `<section class="marker">${topbar(m.status === 'final' ? 'Corriger le score' : 'Table de marque')}<div class="qs" role="group" aria-label="Période">${[1, 2, 3, 4, 5].map(q => `<button data-a="q" data-id="${id}" data-v="${q}" aria-pressed="${m.q === q}">${q > 4 ? 'Prol.' : 'QT' + q}</button>`).join('')}</div>
  ${side('sf', team(m.team).name, crest('', true))}${side('sa', m.opp, crest(m.opp))}
  <div class="acts"><button class="btn light" data-a="ptundo" data-id="${id}" ${m.log.length ? '' : 'disabled'}>${ic('undo')}Annuler le dernier</button><button class="btn hotb" data-a="end" data-id="${id}">${ic('flag')}${m.status === 'final' ? 'Enregistrer' : 'Fin du match'}</button></div></section>`;
};
Object.assign(A, {
  kick: async d => { await loadAccess(d.id); toast('Accès retiré.'); },
  kickall: async () => { await loadAccess('familles'); shut(); toast('Les familles sont déconnectées.'); },
  pt: d => { const m = by('matches', d.id); if (m.status !== 'final' && m.status !== 'live') { m.status = 'live'; notify('C\'est parti : ' + matchEv(m).title, 'evt-' + m.id, [m.team]); } m[d.k] += +d.v; m.log.push([d.k, +d.v]); navigator.vibrate?.(10); commit(); },
  ptundo: d => { const m = by('matches', d.id), l = m.log.pop(); if (l) m[l[0]] -= l[1]; commit(); },
  q: d => { by('matches', d.id).q = +d.v; commit(); },
  end: d => { const m = by('matches', d.id); if (m.sf === m.sa) return toast('Égalité : au basket, on joue la prolongation.'); const u = snap(), was = m.status; m.status = 'final'; m.log = []; if (was !== 'final') notify((m.sf > m.sa ? 'Victoire' : 'Défaite') + ' ' + m.sf + '-' + m.sa + ' : ' + team(m.team).name + ' contre ' + m.opp, 'evt-' + m.id, [m.team]); store.save(); Sync.soon(); location.replace('#accueil'); setTimeout(() => { hops = 0; go('evt-' + m.id); }, 80); toast('Score final enregistré.', u); },
  restore: d => { const e = evById(d.id); if (e.m) e.m.status = 'prevu'; else delete S.cancelled[d.id]; notify('Finalement maintenu : ' + e.title + ', ' + dM(e.start), 'evt-' + d.id, [e.team]); commit(); toast('Rendez-vous rétabli.'); },
  doc: d => { const p = by('players', d.id); p.doc[d.k] = !p.doc[d.k]; commit(); },
  del: d => { const { F, rec } = formCtx(d.k), g = F.guard?.(rec); if (g) return toast(g); const u = snap(); S[F.list] = S[F.list].filter(x => x.id !== rec.id); S.notifs = S.notifs.filter(n => !n.to.endsWith('-' + rec.id)); F.del?.(rec); store.save(); Sync.soon(); hops = 0; const gone = cur.arg === rec.id; cur.page = gone ? '' : cur.page; go(gone ? 'equipes' : cur.page + (cur.arg ? '-' + cur.arg : '')); if (!gone) draw(cur.page, cur.arg, true); toast('Supprimé.', u); },
  rkadd: () => $('#rk').insertAdjacentHTML('beforeend', FORMS.classement.row()),
  relance: () => { const aud = [...new Set(S.players.filter(p => Object.values(p.doc).some(v => !v)).map(p => p.team))]; const id = uid(); S.news.unshift({ id, title: 'Dossiers de licence à compléter', body: 'Il manque encore des documents à certaines familles. Ouvrez la fiche de votre enfant pour voir ce qu\'il reste à remettre.', tag: 'Info pratique', aud, pin: false, urgent: false, date: nowS(), author: S.me.name, likes: 0 }); notify('Dossiers de licence à compléter', 'actu-' + id, aud); commit(); toast('Actu publiée pour les équipes concernées, sans citer de nom.'); },
  csv: () => { const q = v => '"' + String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""') + '"'; saveFile('licencies.csv', '\ufeff' + [['Prénom', 'Nom', 'Numéro', 'Équipe', ...Object.values(DOCN).map(cap1)], ...S.players.map(p => [p.first, p.last, p.num, team(p.team).name, ...Object.keys(DOCN).map(k => p.doc[k] ? 'oui' : 'non')])].map(r => r.map(q).join(';')).join('\r\n'), 'text/csv'); },
  backup: () => saveFile('sauvegarde-club-' + at(0).slice(0, 10) + '.json', JSON.stringify(S), 'application/json'),
  demo: () => { const u = snap(), me = S.me; S = demoState(); Object.assign(S.me, { name: me.name, role: me.role, mode: me.mode, size: me.size }); paint(); commit(); toast('Exemple rechargé.', u); }
});

start();
