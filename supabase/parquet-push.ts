// Parquet : envoi des notifications (Web Push, RFC 8291 et 8292), sans dépendance.
// Appelée seulement par la base, avec un secret vérifié ci-dessous.
const URL_ = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}").default;
const te = new TextEncoder();
const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const un64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const cat = (...a: Uint8Array[]) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };

async function rpc(fn: string, body: unknown = {}) {
  const headers: Record<string, string> = { apikey: KEY, "Content-Type": "application/json" };
  if (KEY.startsWith("ey")) headers.Authorization = "Bearer " + KEY;
  const r = await fetch(`${URL_}/rest/v1/rpc/parquet_${fn}`, { method: "POST", headers, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
  const t = await r.text(); return t ? JSON.parse(t) : null;
}
async function config() {
  let c = await rpc("push_config");
  if (!c.vapid_public) {
    const k = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]) as CryptoKeyPair;
    await rpc("push_init", { p_public: b64(await crypto.subtle.exportKey("raw", k.publicKey)), p_prive: JSON.stringify(await crypto.subtle.exportKey("jwk", k.privateKey)) });
    c = await rpc("push_config");
  }
  return c;
}
async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, n: number) {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, n * 8));
}
async function encrypt(text: string, p256dh: string, auth: string) {
  const ua = un64(p256dh), eph = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as CryptoKeyPair;
  const as = new Uint8Array(await crypto.subtle.exportKey("raw", eph.publicKey)), pub = await crypto.subtle.importKey("raw", ua, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: pub }, eph.privateKey, 256));
  const ikm = await hkdf(un64(auth), secret, cat(te.encode("WebPush: info\0"), ua, as), 32), salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, te.encode("Content-Encoding: aes128gcm\0"), 16), iv = await hkdf(salt, ikm, te.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, cat(te.encode(text), new Uint8Array([2]))));
  return cat(salt, new Uint8Array([0, 0, 16, 0, 65]), as, body);
}
async function send(espace: string, id: string, wait: number) {
  await new Promise((r) => setTimeout(r, wait)); // le temps du bouton « Annuler »
  const m = await rpc("push_cibles", { p_espace: espace, p_id: id });
  if (!m || !m.abos.length) return;
  const c = await config(), key = await crypto.subtle.importKey("jwk", JSON.parse(c.vapid_prive), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const jwts = new Map<string, string>(), jwt = async (aud: string) => {
    if (!jwts.has(aud)) {
      const t = b64(te.encode('{"typ":"JWT","alg":"ES256"}')) + "." + b64(te.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 43200, sub: "https://ogsmoothy.github.io/parquet/" })));
      jwts.set(aud, t + "." + b64(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, te.encode(t))));
    }
    return jwts.get(aud)!;
  };
  const text = JSON.stringify({ t: m.titre, c: m.corps, l: m.lien, id }), dead: string[] = []; let ok = 0;
  for (let i = 0; i < m.abos.length; i += 25) {
    await Promise.all(m.abos.slice(i, i + 25).map(async (a: Record<string, string>) => {
      try {
        const r = await fetch(a.endpoint, { method: "POST", body: await encrypt(text, a.p256dh, a.auth), headers: { "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "43200", Urgency: m.urgent ? "high" : "normal", Authorization: `vapid t=${await jwt(new URL(a.endpoint).origin)}, k=${c.vapid_public}` } });
        if (r.status === 404 || r.status === 410) dead.push(a.id); else if (r.ok) ok++; else console.error("refus", r.status, new URL(a.endpoint).host, (await r.text()).slice(0, 200));
      } catch (e) { console.error("envoi", String(e).slice(0, 200)); }
    }));
  }
  if (dead.length) await rpc("push_mort", { p_ids: dead });
  console.log(`notification ${id} : ${ok} sur ${m.abos.length}`);
}
Deno.serve(async (req) => {
  try {
    const c = await config();
    if (req.method !== "POST" || req.headers.get("x-cle") !== c.push_secret) return new Response("refusé", { status: 403 });
    const { espace, id } = await req.json();
    if (espace && id) {
      const job = send(String(espace), String(id), 12000).catch((e) => console.error(String(e).slice(0, 200)));
      // @ts-ignore fourni par Supabase
      if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(job); else await job;
    }
    return Response.json({ ok: true });
  } catch (e) { console.error(String(e).slice(0, 200)); return new Response("erreur", { status: 500 }); }
});
