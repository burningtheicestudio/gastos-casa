// Función "avisos" de Supabase: manda las notificaciones al móvil.
// Se pega tal cual en Supabase > Edge Functions, con el nombre  avisos  y "Verify JWT" desactivado:
// la propia función comprueba quién llama.
const env = (k) => Deno.env.get(k) || "";
const URL_ = env("SUPABASE_URL");
let KEY = env("SUPABASE_SERVICE_ROLE_KEY");
try { KEY = JSON.parse(env("SUPABASE_SECRET_KEYS")).default || KEY; } catch { /* proyecto con claves antiguas */ }
const APP = "https://burningtheicestudio.github.io/gastos-casa/";
const NOMBRE = { ivan: "Iván", alicia: "Alicia" };
const otro = (p) => (p === "ivan" ? "alicia" : "ivan");
const euros = (n) => new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(Number(n));
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });

async function db(ruta, init = {}) {
  const r = await fetch(`${URL_}/rest/v1/${ruta}`, {
    ...init,
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json", ...(init.headers || {}) },
  });
  if (!r.ok) throw new Error(`${ruta.split("?")[0]}: ${r.status} ${await r.text()}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

/* ---- cifrado de notificaciones web (RFC 8291 y 8292) ---- */
const te = new TextEncoder();
const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const un64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const une = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
async function hkdf(salt, ikm, info, n) {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, n * 8));
}
async function cifrar(texto, p256dh, auth) {
  const suya = un64(p256dh), salt = crypto.getRandomValues(new Uint8Array(16));
  const par = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const mia = new Uint8Array(await crypto.subtle.exportKey("raw", par.publicKey));
  const pub = await crypto.subtle.importKey("raw", suya, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const comun = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: pub }, par.privateKey, 256));
  const ikm = await hkdf(un64(auth), comun, une(te.encode("WebPush: info\0"), suya, mia), 32);
  const cek = await hkdf(salt, ikm, te.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, te.encode("Content-Encoding: nonce\0"), 12);
  const k = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, k, une(te.encode(texto), new Uint8Array([2]))));
  return une(salt, new Uint8Array([0, 0, 16, 0, mia.length]), mia, c);
}
let claves = null;
async function vapid() { // las claves se crean solas la primera vez
  if (claves) return claves;
  let f = await db("interno?clave=eq.vapid&select=valor");
  if (!f.length) {
    const par = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const valor = JSON.stringify({ pub: b64(await crypto.subtle.exportKey("raw", par.publicKey)), jwk: await crypto.subtle.exportKey("jwk", par.privateKey) });
    await db("interno?on_conflict=clave", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates" }, body: JSON.stringify({ clave: "vapid", valor }) });
    f = await db("interno?clave=eq.vapid&select=valor");
  }
  return claves = JSON.parse(f[0].valor);
}
async function firma(endpoint) {
  const { pub, jwk } = await vapid();
  const k = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const t = b64(te.encode(JSON.stringify({ typ: "JWT", alg: "ES256" }))) + "." +
    b64(te.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 43200, sub: APP })));
  const f = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, k, te.encode(t));
  return `vapid t=${t}.${b64(f)}, k=${pub}`;
}
async function avisar(persona, titulo, cuerpo, tag) {
  const subs = await db(`suscripciones?persona=eq.${persona}`);
  const texto = JSON.stringify({ t: titulo, b: cuerpo, tag });
  const r = await Promise.all(subs.map(async (s) => {
    try {
      const x = await fetch(s.endpoint, {
        method: "POST",
        headers: { TTL: "86400", Urgency: "normal", "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", Authorization: await firma(s.endpoint) },
        body: await cifrar(texto, s.p256dh, s.auth),
      });
      if (x.status === 404 || x.status === 410) await db(`suscripciones?endpoint=eq.${encodeURIComponent(s.endpoint)}`, { method: "DELETE" });
      if (!x.ok) console.error("push", x.status, await x.text());
      return x.ok;
    } catch (e) { console.error("push", e); return false; }
  }));
  return r.filter(Boolean).length;
}

/* ---- qué se avisa ---- */
const leToca = (g, p) => Number(g.importe) * (p === "ivan" ? g.pct_ivan : 100 - g.pct_ivan) / 100;
const madrid = (d = new Date()) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" }).format(d);

async function nuevo(ids, uid, yo) {
  const ok = (Array.isArray(ids) ? ids : []).filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 50);
  if (!ok.length) return 0;
  const l = await db(`gastos?id=in.(${ok.join(",")})&creado_por=eq.${uid}`);
  if (!l.length) return 0;
  const q = NOMBRE[yo], g = l[0], para = otro(yo);
  if (l.length > 1) return avisar(para, `${q} ha apuntado ${l.length} cosas`, `En total, ${euros(l.reduce((a, x) => a + Number(x.importe), 0))}`, "nuevo");
  if (g.tipo === "pago") return avisar(para, `${q} ha saldado ${euros(g.importe)}`, `${NOMBRE[g.de]} → ${NOMBRE[g.a]}`, g.id);
  if (g.tipo === "ahorro") return avisar(para, "Ahorro apuntado", `${q} ha marcado ${euros(g.importe)} como transferidos`, g.id);
  if (g.tipo === "aporte") return avisar(para, "Bote común", `${q} ha apuntado ${euros(g.importe)}`, g.id);
  const parte = g.pagador === "bote" ? "Sale del bote" : `Tu parte: ${euros(leToca(g, para))}`;
  return avisar(para, `${q}: ${g.concepto} · ${euros(g.importe)}`, g.fecha > madrid() ? `${parte}. Contará el ${Number(g.fecha.slice(8))}` : parte, g.id);
}
async function diario() {
  const hoy = madrid(), mes = hoy.slice(0, 7), dia = Number(hoy.slice(8)), ult = new Date(Date.UTC(+hoy.slice(0, 4), +hoy.slice(5, 7), 0)).getUTCDate();
  const ya = await db("interno?clave=eq.diario&select=valor");
  if (ya[0]?.valor === hoy) return 0;
  await db("interno?on_conflict=clave", { method: "POST", headers: { Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ clave: "diario", valor: hoy }) });
  let n = 0;
  // gastos programados que empiezan a contar hoy
  const l = (await db(`gastos?tipo=eq.gasto&fecha=eq.${hoy}`)).filter((g) => (g.pagador === "ivan" || g.pagador === "alicia") && madrid(new Date(g.creado)) < hoy);
  for (const g of l) {
    const debe = otro(g.pagador), x = leToca(g, debe);
    if (x < 0.01) continue;
    n += await avisar(debe, `Hoy cuenta: ${g.concepto}`, `Le debes ${euros(x)} a ${NOMBRE[g.pagador]}`, g.id);
    n += await avisar(g.pagador, `Hoy cuenta: ${g.concepto}`, `${NOMBRE[debe]} te debe ${euros(x)}`, g.id);
  }
  if (dia === ult) {
    const a = (await db("ajustes?clave=eq.ahorro&select=valor"))[0]?.valor;
    const metas = (a?.metas || (a?.mensual > 0 ? [{ id: "m1", ...a }] : [])).filter((x) => x.mensual > 0 && (x.desde || mes) <= mes);
    const h = await db(`gastos?tipo=eq.ahorro&nota=like.${mes}*`);
    const faltan = metas.filter((x) => !h.some((g) => ((g.nota || "").split("|")[1] || "m1") === x.id));
    if (faltan.length) for (const p of ["ivan", "alicia"]) n += await avisar(p, "Acaba el mes: toca ahorrar", `Pasad ${euros(faltan.reduce((s, x) => s + x.mensual, 0))} a la cuenta de ahorro y marcadlo`, "ahorro");
  }
  if (dia === 1) for (const p of ["ivan", "alicia"]) n += await avisar(p, "Cierre de mes listo", "Mirad cómo ha ido y dejad las cuentas a 0", "cierre");
  return n;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const b = await req.json().catch(() => ({}));
    if (b.tipo === "diario") {
      const c = await db("interno?clave=eq.cron&select=valor");
      if (!c.length || req.headers.get("x-clave") !== c[0].valor) return json({ error: "no autorizado" }, 401);
      return json({ enviados: await diario() });
    }
    const u = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: KEY, Authorization: req.headers.get("Authorization") || "" } });
    const uid = u.ok ? (await u.json()).id : null;
    const m = uid ? await db(`miembros?user_id=eq.${uid}`) : [];
    if (!m.length) return json({ error: "no autorizado" }, 401);
    const yo = m[0].persona;
    if (b.tipo === "clave") return json({ clave: (await vapid()).pub });
    if (b.tipo === "prueba") return json({ enviados: await avisar(yo, "Avisos activados", `Te avisaremos de lo que apunte ${NOMBRE[otro(yo)]}`, "prueba") });
    if (b.tipo === "nuevo") return json({ enviados: await nuevo(b.ids, uid, yo) });
    return json({ error: "tipo desconocido" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: String(e.message || e) }, 500);
  }
});
