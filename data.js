/* Données d'exemple. Les dates sont calculées à partir d'aujourd'hui. Tout est fictif. */
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const at = (n, h = '00:00') => ymd(addDays(new Date(), n)) + 'T' + h;

const THEMES = {
  celtic: { l: 'Celtic', c: '#07603a', d: '#044328', s: '#c2ead4' },
  grenat: { l: 'Grenat', c: '#7a1633', d: '#5a0c23', s: '#ffd0da' },
  cobalt: { l: 'Cobalt', c: '#1d3fbf', d: '#132c8f', s: '#cfdcff' },
  violet: { l: 'Violet', c: '#4f2a8c', d: '#381a69', s: '#e2d3ff' },
  rouge: { l: 'Rouge', c: '#b3161c', d: '#860c12', s: '#ffd2d0' },
  noir: { l: 'Noir', c: '#26262b', d: '#131316', s: '#dedee6' }
};

function emptyState() {
  return {
    v: 1, created: at(0),
    club: { name: 'Mon club', short: 'MC', city: '', season: '', theme: 'grenat' },
    gyms: [], coaches: [], teams: [], players: [], matches: [], events: [], news: [], docs: [], msgs: [], ads: [], notifs: [],
    att: {}, cancelled: {},
    me: { name: 'Parent', role: 'admin', kids: [], votes: {}, likes: {}, read: {}, seen: '', filter: '', mode: 'auto', size: 1 }
  };
}

function demoState() {
  const S = emptyState();

  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = a => a[Math.floor(rnd() * a.length)], int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const now = new Date(), y = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
  S.club = { name: 'Celtic La Riche Basket', short: 'CLRB', city: 'La Riche', season: y + '-' + (y + 1), theme: 'celtic', demo: true, logo: 'icons/club.png', mail: 'celticlariche@gmail.com', links: [['Instagram', 'https://www.instagram.com/celticlarichebasket/'], ['Facebook', 'https://www.facebook.com/CelticLaRicheBasket']] };
  S.me = { ...S.me, name: 'Camille Morel', role: 'parent' };

  S.gyms = [{ id: 'g1', name: 'Complexe Jean-Marie Bialy', addr: '6 rue du Petit Plessis, 37520 La Riche' }];
  S.coaches = [
    ['c1', 'Inès Barbier', 'Coach principale', 'Ancienne meneuse du club. Elle mise sur le jeu rapide et la confiance.'],
    ['c2', 'Karim Haddad', 'Coach principal', 'Éducateur depuis douze ans. Il apprend la défense sans jamais élever la voix.'],
    ['c3', 'Léa Fontaine', 'Coach et école de basket', 'S\'occupe des plus petits : motricité, jeux et premiers paniers.'],
    ['c4', 'Thomas Rey', 'Coach principal', 'Joue encore en seniors. Il prépare les U18 au jeu adulte.'],
    ['c5', 'Nadia Lopes', 'Assistante', 'Gère les échauffements et les remplacements.']
  ].map(([id, name, role, bio], i) => ({ id, name, role, bio, phone: '06 39 98 0' + (i + 1) + ' 1' + i, mail: name.split(' ')[0].normalize('NFD').replace(/[^a-z]/gi, '').toLowerCase() + '@club.example' }));

  const T = [
    ['u7', 'U7 Mixte', 'Mini-basket', ['c3'], [[3, '16:00', '16:45', 'g1']], 8],
    ['u9f', 'U9 Filles', 'Mini-basket', ['c3'], [[3, '16:45', '17:45', 'g1']], 7],
    ['u9m', 'U9 Garçons', 'Mini-basket', ['c3'], [[3, '17:45', '18:30', 'g1']], 9],
    ['u11f', 'U11 Filles', 'Mini-basket', ['c1', 'c5'], [[2, '17:00', '18:15', 'g1'], [5, '17:00', '18:00', 'g1']], 9],
    ['u11m', 'U11 Garçons', 'Mini-basket', ['c1'], [[4, '17:00', '18:15', 'g1']], 10],
    ['u13f', 'U13 Filles', 'Départemental', ['c5'], [[2, '18:15', '19:30', 'g1'], [5, '18:00', '19:00', 'g1']], 9],
    ['u13m', 'U13 Garçons', 'Départemental', ['c2'], [[1, '18:00', '19:15', 'g1'], [4, '18:15', '19:15', 'g1']], 10],
    ['u15f', 'U15 Filles', 'Départemental', ['c4'], [[3, '19:30', '20:00', 'g1'], [5, '19:00', '20:00', 'g1']], 9],
    ['u15m', 'U15 Garçons', 'Départemental', ['c2', 'c5'], [[1, '19:15', '20:30', 'g1'], [4, '19:15', '20:00', 'g1']], 10],
    ['u17m', 'U17 Garçons', 'Départemental', ['c4'], [[2, '19:30', '20:30', 'g1']], 10],
    ['dm1', 'DM3, équipe 1', 'Départementale masculine 3', ['c4'], [[2, '20:30', '22:45', 'g1'], [4, '20:00', '21:30', 'g1']], 10],
    ['dm2', 'DM3, équipe 2', 'Départementale masculine 3', ['c2'], [[4, '21:30', '23:00', 'g1']], 10],
    ['sa', 'Sport Adapté', 'Vivre ensemble', ['c3'], [[3, '18:30', '19:30', 'g1']], 9]
  ];
  const F = 'Jade Lina Louise Emma Zoé Anna Inaya Rose Chloé Maya Lou Sarah Nina Alice Manon Léna'.split(' ');
  const G = 'Malo Noah Adam Jules Ilyes Hugo Sacha Nolan Gabin Yanis Tom Ethan Naël Louis Mathis Rayan Axel Paul'.split(' ');
  const N = 'Morel Bernard Diallo Petit Nguyen Roux Garnier Benali Faure Lambert Costa Mercier Blanc Traoré Simon Perrin Da Silva Renaud Caron Moreau Lemoine Picard Haddou Girard'.split(/ (?!Silva)/);
  const OPP = ['Rivière BC', 'Saint-Aubin', 'Montclair', 'La Garenne', 'Port-Neuf', 'Trois-Chênes', 'Belle-Rive'];
  const base = [0, 16, 20, 30, 34, 42, 46, 48, 58, 64, 68, 62, 0];

  T.forEach(([id, name, level, coaches, slots, size], ti) => {
    const pts = base[ti], table = pts <= 40 ? [] : OPP.map(n => ({ name: n, w: 0, l: 0, pf: 0, pa: 0 }));
    if (table.length) for (let a = 0; a < 7; a++) for (let b = a + 1; b < 7; b++) {
      if ((a + b) % 2) continue;
      let x = pts + int(-12, 12), z = pts + int(-12, 12); if (x === z) x++;
      const A = table[a], B = table[b]; A.pf += x; A.pa += z; B.pf += z; B.pa += x; x > z ? (A.w++, B.l++) : (B.w++, A.l++);
    }
    S.teams.push({ id, name, level, coaches, slots: slots.map(([d, s, e, g]) => ({ d, s, e, g })), table });
    const firsts = (/Filles/.test(name) ? F : /Mixte|Adapté/.test(name) ? F.slice(8).concat(G.slice(9)) : G).slice().sort(() => rnd() - .5);
    const nums = []; while (nums.length < size) { const n = int(4, 33); if (!nums.includes(n)) nums.push(n); }
    for (let i = 0; i < size; i++) {
      const ok = () => rnd() > .1;
      S.players.push({ id: id + '-' + i, first: firsts[i], last: pick(N), num: nums[i], team: id, doc: { licence: ok(), sante: ok(), image: ok(), cotis: ok() } });
    }
    // Matchs : samedis passés et à venir
    const toSat = (6 - now.getDay() + 7) % 7 || 7;
    const order = OPP.slice().sort(() => rnd() - .5);
    [-28, -21, -14, -7, 0, 14, 21, 28].forEach((off, k) => {
      if (!pts || (pts < 25 && k % 2)) return;
      const past = off < 0, home = k % 2 === 0, hour = ['', '09:30', '10:15', '11:00', '11:45', '13:00', '14:15', '15:30', '16:30', '18:00', '20:30', '20:30'][ti];
      const lag = id === 'u15m' ? 9 : 0; let sf = pts + int(-6, 14) - lag, sa = pts + int(-10, 8); if (sf === sa) sf += 2;
      S.matches.push({ id: id + 'm' + k, team: id, opp: order[k % 7], home, dt: at(toSat + off, hour), rdv: home ? 45 : 75, place: home ? 'g1' : 'Gymnase municipal, ' + order[k % 7], champ: pts > 40, status: past ? 'final' : 'prevu', sf: past ? sf : 0, sa: past ? sa : 0, q: past ? 4 : 1, log: [], note: '', duties: {}, cars: [] });
    });
  });

  const jade = S.players.find(p => p.team === 'u11f'), malo = S.players.find(p => p.team === 'u15m');
  Object.assign(jade, { first: 'Jade', last: 'Morel', num: 7, doc: { licence: true, sante: true, image: true, cotis: true } });
  Object.assign(malo, { first: 'Malo', last: 'Morel', num: 12, doc: { licence: true, sante: false, image: true, cotis: true } });
  S.players.filter(p => p.team === 'u11f' && p !== jade && p.first === 'Jade').forEach(p => p.first = 'Elsa');
  S.players.filter(p => p.team === 'u15m' && p !== malo && p.first === 'Malo').forEach(p => p.first = 'Basile');
  S.me.kids = [jade.id, malo.id];

  // Présences déjà saisies, sauf celles de Jade et Malo pour les prochains matchs
  const fill = (ev, team, future) => { const o = S.att[ev] = {}; S.players.filter(p => p.team === team).forEach(p => { if (future && (S.me.kids.includes(p.id) || rnd() < .25)) return; const r = rnd(); o[p.id] = r < .84 ? 'in' : r < .93 ? 'out' : future ? 'in' : 'late'; }); };
  S.matches.forEach(m => fill(m.id, m.team, m.status === 'prevu'));
  S.teams.forEach(t => t.slots.forEach((s, i) => { for (let d = -28; d < 0; d++) { const day = addDays(now, d); if (day.getDay() === s.d) fill('t_' + t.id + '_' + ymd(day) + '_' + i, t.id, false); } }));

  const next = id => S.matches.find(m => m.team === id && m.status === 'prevu');
  Object.assign(next('u11f'), { duties: { gouter: 'Sofia Diallo' }, note: 'Maillots blancs. On arrive déjà en tenue, le vestiaire est petit.', cars: [{ id: 'k1', by: 'Sofia Diallo', from: 'Parking du complexe Bialy', seats: 3, taken: ['Marc Petit'] }] });
  Object.assign(next('u15m'), { duties: { table: 'Marc Petit', chrono: 'Aïcha Benali' }, home: false, place: 'Gymnase municipal, ' + next('u15m').opp, rdv: 75, note: 'Départ groupé à l\'heure pile. Pensez à la licence.', cars: [{ id: 'k2', by: 'Aïcha Benali', from: 'Mairie de La Riche', seats: 4, taken: ['Marc Petit', 'Julie Roux'] }] });

  S.events = [
    { id: 'e1', kind: 'stage', title: 'Stage d\'hiver, adresse et jeu rapide', start: at(37, '09:00'), end: at(40, '17:00'), place: 'g1', price: 75, cap: 24, ages: 'U9 à U13', desc: 'Quatre jours de basket encadrés par Inès et Léa. Repas du midi à apporter, goûter offert. Apporter deux paires de chaussures.', program: ['9 h : accueil et échauffement', '10 h : ateliers adresse par niveau', '14 h : matchs à thème', '16 h 30 : goûter et fin de journée'], regs: Array.from({ length: 17 }, (_, i) => 'x' + i), needs: [] },
    { id: 'e2', kind: 'stage', title: 'Stage meneurs et intérieurs', start: at(44, '10:00'), end: at(45, '16:30'), place: 'g1', price: 40, cap: 16, ages: 'U15 et U18', desc: 'Deux jours pour travailler son poste avec Karim et Thomas : lecture du pick and roll, appuis dos au panier, tirs sous fatigue.', program: ['Jour 1 : fondamentaux du poste', 'Jour 2 : situations de match et tournoi 3 contre 3'], regs: Array.from({ length: 14 }, (_, i) => 'y' + i), needs: [] },
    { id: 'e3', kind: 'event', title: 'Galette du club', start: at(15, '18:30'), end: at(15, '21:00'), place: 'g1', price: 0, cap: 120, ages: 'Toutes les familles', desc: 'On partage la galette après les matchs du samedi. Chaque famille apporte une boisson. Concours de lancers francs parents contre enfants.', program: [], regs: Array.from({ length: 46 }, (_, i) => 'z' + i), needs: [{ t: 'Installer les tables (17 h 30)', max: 4, who: ['Marc Petit', 'Julie Roux'] }, { t: 'Tenir la buvette', max: 3, who: ['Sofia Diallo'] }, { t: 'Ranger la salle', max: 5, who: [] }] },
    { id: 'e4', kind: 'event', title: 'Tournoi 3 contre 3 des familles', start: at(71, '10:00'), end: at(71, '17:00'), place: 'g1', price: 5, cap: 64, ages: 'Dès 7 ans', desc: 'Une équipe, c\'est un parent, un enfant et un invité. Lots pour tout le monde, barbecue le midi.', program: [], regs: Array.from({ length: 21 }, (_, i) => 'w' + i), needs: [{ t: 'Arbitrer un terrain', max: 4, who: ['Thomas Rey'] }, { t: 'Barbecue', max: 3, who: [] }] }
  ];
  S.news = [
    { id: 'n1', title: 'Samedi, venez un peu plus tôt', body: 'Les matchs s\'enchaînent toute la journée au complexe Bialy. Merci d\'arriver en avance et de garder les deux paires de chaussures dans le sac.', tag: 'Info pratique', aud: [], pin: true, urgent: true, date: at(0, '08:40'), author: 'Bureau du club', likes: 6 },
    { id: 'n2', title: 'Quelle couleur pour les nouveaux sweats ?', body: 'La commande part à la fin du mois. Dites-nous ce que vous préférez, le bureau suivra le vote.', tag: 'Sondage', aud: [], pin: false, urgent: false, date: at(-1, '18:10'), author: 'Nadia Lopes', likes: 14, poll: { opts: [{ t: 'Vert, logo blanc', n: 31 }, { t: 'Gris chiné, logo vert', n: 24 }, { t: 'Noir, logo vert', n: 12 }] } },
    { id: 'n3', title: 'Les U11 Filles enchaînent', body: 'Belle défense et beaucoup de passes samedi dernier. Bravo à toutes les joueuses, et merci aux parents pour le bruit en tribune.', tag: 'Résultat', aud: ['u11f'], pin: false, urgent: false, date: at(-5, '20:15'), author: 'Inès Barbier', likes: 22 },
    { id: 'n4', title: 'On cherche deux officiels de table', body: 'Une formation d\'une heure suffit pour tenir la feuille de match électronique. Le club offre le café et les crêpes. Parlez-en à Karim ou écrivez dans le salon des parents.', tag: 'Bénévoles', aud: [], pin: false, urgent: false, date: at(-8, '12:00'), author: 'Bureau du club', likes: 9 }
  ];
  S.docs = [
    { id: 'd0', title: 'Créneaux du club', body: 'Enfants : lundi 18 h à 20 h 30, mardi 17 h à 20 h 30, mercredi 16 h à 20 h, jeudi et vendredi 17 h à 20 h.\nAdultes : mardi 20 h 30 à 23 h, jeudi 20 h à 23 h.\nVivre ensemble, horaires adaptés : mercredi 18 h 30 à 19 h 30.\nCréneaux repris de la page du club sur ville-lariche.fr, à vérifier pour cette saison. La répartition par équipe dans l\'app est un exemple.', url: 'https://www.ville-lariche.fr/associations/celtic-la-riche-basket/' },
    { id: 'd1', title: 'Règles de vie du club', body: 'Arriver cinq minutes avant la séance.\nPrévenir de toute absence depuis l\'agenda.\nRespecter l\'arbitre, l\'adversaire et le matériel.\nLes parents restent en tribune pendant les matchs.', url: '' },
    { id: 'd2', title: 'Que mettre dans le sac ?', body: 'Chaussures propres réservées à la salle, gourde marquée au nom de l\'enfant, tenue de rechange, serviette.\nLes soirs de match : maillot du club et sweat.', url: '' },
    { id: 'd3', title: 'Lire un classement', body: 'Une victoire rapporte 2 points, une défaite 1 point, un forfait 0 point.\nÀ égalité, on regarde d\'abord les matchs entre les équipes concernées. L\'app classe à la différence de points : le classement officiel de la fédération fait foi.', url: '' }
  ];
  const msg = (ch, by, d, h, txt, staff) => S.msgs.push({ id: 'q' + S.msgs.length, ch, by, staff: !!staff, t: at(d, h), txt });
  msg('parents', 'Marc Petit', -2, '19:02', 'Quelqu\'un a trouvé une gourde bleue mercredi au gymnase ?');
  msg('parents', 'Julie Roux', -2, '19:20', 'Oui, elle est posée dans le local ballon.');
  msg('parents', 'Aïcha Benali', -1, '12:45', 'Je peux emmener deux enfants à la galette, départ centre-ville à 18 h.');
  msg('u11f', 'Inès Barbier', -3, '20:05', 'Bonsoir à tous. Samedi on travaille la relance : n\'oubliez pas les maillots blancs.', true);
  msg('u11f', 'Sofia Diallo', -3, '20:31', 'Je m\'occupe du goûter. J\'ai encore deux places en voiture.');
  msg('u11f', 'Inès Barbier', 0, '09:15', 'Merci Sofia ! Il me manque quelques réponses pour samedi, tout se passe dans l\'agenda.', true);
  msg('u15m', 'Karim Haddad', -1, '21:10', 'Déplacement samedi : rendez-vous à la salle, on part ensemble.', true);
  msg('u15m', 'Aïcha Benali', -1, '21:24', 'Quatre places dans ma voiture.');
  S.ads = [
    { id: 'a1', kind: 'don', title: 'Chaussures de salle', size: '34', price: '', by: 'Julie Roux', t: at(-1, '10:00'), txt: 'Portées une demi-saison, semelles en bon état.' },
    { id: 'a2', kind: 'vente', title: 'Sweat du club', size: '12 ans', price: '15', by: 'Marc Petit', t: at(-4, '18:30'), txt: 'Ancien modèle, comme neuf.' },
    { id: 'a3', kind: 'cherche', title: 'Short vert', size: '10 ans', price: '', by: 'Sofia Diallo', t: at(-6, '09:30'), txt: 'Pour dépanner jusqu\'à la prochaine commande.' }
  ];
  S.notifs = [
    { id: 'o1', t: at(0, '08:40'), txt: 'Info urgente : samedi, venez un peu plus tôt', to: 'actu-n1', aud: [] },
    { id: 'o2', t: at(-1, '18:10'), txt: 'Nouveau sondage : la couleur des sweats', to: 'actu-n2', aud: [] },
    { id: 'o3', t: at(-2, '17:00'), txt: 'Le stage d\'hiver est ouvert aux inscriptions', to: 'evt-e1', aud: [] }
  ];
  return S;
}
