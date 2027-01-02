/* Parquet : notifications sur ce téléphone */
const KINDS = [['urgent', 'Annulations et urgences'], ['match', 'Matchs et scores'], ['club', 'Actus et stages']];
const Push = {
  ok: 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window,
  on: () => !!S.me.push?.on && Push.ok && Notification.permission === 'granted',
  prefs: () => S.me.push?.prefs || KINDS.map(k => k[0]),
  async register() {
    const reg = await navigator.serviceWorker.ready, key = await Sync.call('push_cle'); if (!key) throw Error('cle');
    const raw = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    let sub = await reg.pushManager.getSubscription();
    if (sub && sub.options?.applicationServerKey && String(new Uint8Array(sub.options.applicationServerKey)) !== String(raw)) { await sub.unsubscribe(); sub = null; }
    sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw });
    const j = sub.toJSON(), done = await Sync.call('abonner', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_prefs: Push.prefs() }, true);
    if (!done) throw Error('refus');
  },
  async enable() {
    const p = await Notification.requestPermission();
    if (p !== 'granted') { S.me.pushNo = true; commit(); toast(p === 'denied' ? 'Notifications bloquées. Autorisez-les dans les réglages du téléphone.' : 'Vous pourrez les activer depuis votre profil.'); return; }
    try { await Push.register(); S.me.push = { on: true, prefs: Push.prefs() }; commit(); toast('Notifications activées sur ce téléphone.'); }
    catch { toast('L\'activation n\'a pas abouti. Vérifiez la connexion et réessayez.'); commit(); }
  },
  async drop() { try { const s = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription(); await s?.unsubscribe(); } catch { } },
  async disable() { await Push.drop(); Sync.call('desabonner', {}, true).catch(() => { }); S.me.push = { on: false, prefs: Push.prefs() }; commit(); toast('Notifications coupées sur ce téléphone.'); },
  seen() { if (!document.hidden) navigator.clearAppBadge?.().catch(() => { }); },
  start() {
    Push.seen(); document.addEventListener('visibilitychange', Push.seen);
    if (!Push.ok) return; navigator.serviceWorker.addEventListener('message', e => { if (Sync.on() && typeof e.data?.go === 'string') { Sync.soon(0); go(e.data.go.slice(1)); } });
    if (Sync.on() && Push.on()) Push.register().catch(() => { });
  },
  card() {
    const ios = /iPhone|iPad/.test(navigator.userAgent);
    if (!Push.ok) return `<h2>Notifications</h2><div class="panel form"><p>${ios && !installed() ? 'Installez d\'abord l\'app : bouton Partager de Safari, puis « Sur l\'écran d\'accueil ». Ouvrez-la ensuite depuis son icône pour activer les notifications.' : 'Ce navigateur ne gère pas les notifications. Essayez avec Chrome, ou Safari sur iPhone.'}</p></div>`;
    if (Notification.permission === 'denied') return '<h2>Notifications</h2><div class="panel form"><p>Elles sont bloquées pour cette app. Autorisez-les dans les réglages du téléphone, puis revenez ici.</p></div>';
    const on = Push.on();
    return `<h2>Notifications</h2><div class="panel form"><button class="sw swb" role="switch" aria-checked="${on}" data-a="push"><span>Recevoir les infos du club<small>Même quand l'app est fermée</small></span><i></i></button>${on ? `<div class="chips wrap">${KINDS.map(([k, l]) => `<button class="chip" data-a="pushpref" data-v="${k}" aria-pressed="${Push.prefs().includes(k)}">${l}</button>`).join('')}</div>` : ''}</div>`;
  },
  strip: () => Push.ok && Notification.permission === 'default' && !S.me.push && !S.me.pushNo ? `<div class="strip ask">${ic('bell')}<span><b>Séance annulée ? Soyez prévenu</b><small>Recevez les infos du club</small></span><button class="mini on" data-a="push">Activer</button><button class="round" data-a="pushno" aria-label="Plus tard">${ic('x')}</button></div>` : ''
};
