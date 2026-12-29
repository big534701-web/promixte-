"use strict";
/* ProMixte — serveur multi-utilisateurs, zéro dépendance.
   node server.js  →  http://localhost:4173
   Comptes, fil partagé, messages, commandes, likes et commentaires.
   Données persistées dans data/db.json. */

const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

// Charge .env s'il existe (sans dépendance).
try {
  const envFile = path.join(__dirname, ".env");
  if (fs.existsSync(envFile)) {
    fs.readFileSync(envFile, "utf8").split(/\r?\n/).forEach((line) => {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    });
  }
} catch (e) {}

const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || "0.0.0.0";
const PUBLIC_DIR = path.join(__dirname, "public");
/* Dossier de stockage persistant : base + fichiers envoyés.
   En production, monter un disque et définir PROMIXTE_DATA_DIR (ex. /var/data). */
const DATA_DIR = path.resolve(process.env.PROMIXTE_DATA_DIR || path.join(__dirname, "data"));
const DB_PATH = process.env.PROMIXTE_DB || path.join(DATA_DIR, "db.json");
const UPLOAD_DIR = path.resolve(process.env.PROMIXTE_UPLOADS || path.join(DATA_DIR, "uploads"));
const PERSISTENT = !!process.env.PROMIXTE_DATA_DIR;
/* ---- Supabase (base + fichiers), optionnel ---- */
const SB_URL = String(
  process.env.SUPABASE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  process.env.SUPABASE_PROJECT_URL ||
  process.env.SB_URL || ""
).replace(/\/+$/, "");
const SB_KEY = String(
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SERVICE_KEY ||
  process.env.SUPABASE_SECRET_KEY ||
  process.env.SUPABASE_KEY ||
  process.env.SUPABASE_ANON_KEY || ""
).trim();
/* un jeton anon ne peut pas écrire : on le signale explicitement */
const SB_IS_ANON = /anon/i.test(Object.keys(process.env).filter((k) => /^SUPABASE/i.test(k)).join(" ")) &&
  !process.env.SUPABASE_SERVICE_ROLE_KEY && !process.env.SUPABASE_SERVICE_KEY && !process.env.SUPABASE_SECRET_KEY;
let SB_BUCKET = process.env.SUPABASE_BUCKET || "promixte";
let REMOTE = !!(SB_URL && SB_KEY);
let SB_TABLE = SB_URL + "/rest/v1/promixte_state";
let SB_PUBLIC = SB_URL + "/storage/v1/object/public/" + SB_BUCKET + "/";
let SB_SOURCE = REMOTE ? "env" : "none";
let sbUrlLive = SB_URL;
let sbKeyLive = SB_KEY;
function sbRecompute(url, key, bucket) {
  sbUrlLive = String(url || "").replace(/\/+$/, "");
  sbKeyLive = String(key || "").trim();
  if (bucket) SB_BUCKET = String(bucket).trim() || "promixte";
  REMOTE = !!(sbUrlLive && sbKeyLive);
  SB_TABLE = sbUrlLive + "/rest/v1/promixte_state";
  SB_PUBLIC = sbUrlLive + "/storage/v1/object/public/" + SB_BUCKET + "/";
}
function sbHeaders(extra) {
  return Object.assign({ apikey: sbKeyLive, authorization: "Bearer " + sbKeyLive }, extra || {});
}
const STRIPE_KEY = process.env.STRIPE_SECRET_KEY || "";
const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || "";
const STRIPE_API = (process.env.STRIPE_API_BASE || "https://api.stripe.com").replace(/\/$/, "");
const USD_RATE = Number(process.env.PAY_USD_RATE || 0); // francs congolais pour 1 USD
const PUBLIC_URL = (process.env.PUBLIC_URL || ("http://localhost:" + PORT)).replace(/\/$/, "");
const DEMO_CARD = /^(1|true|yes)$/i.test(process.env.PAYMENTS_DEMO || "");
const CARD_ENABLED = (!!STRIPE_KEY || DEMO_CARD) && USD_RATE > 0;
const CARD_DEMO = !STRIPE_KEY && DEMO_CARD;
const UPLOAD_MAX = Number(process.env.PROMIXTE_UPLOAD_MAX || 48 * 1024 * 1024);
const UPLOAD_MAX_MB = Math.round(UPLOAD_MAX / (1024 * 1024));
try { fs.mkdirSync(UPLOAD_DIR, { recursive: true }); } catch (e) {}
try { fs.mkdirSync(path.dirname(DB_PATH), { recursive: true }); } catch (e) {}
const SESSION_MAX_AGE = 1000 * 60 * 60 * 24 * 30;

const now = () => Date.now();
const uid = (p) => p + "_" + crypto.randomBytes(4).toString("hex");
const clamp = (s, n) => String(s == null ? "" : s).slice(0, n);
const digits = (s) => String(s || "").replace(/\D/g, "");

function hhmm(ts) {
  const d = new Date(ts);
  return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
}
function relative(ts) {
  const min = Math.max(0, Math.round((now() - ts) / 60000));
  if (min < 1) return "à l'instant";
  if (min < 60) return "il y a " + min + " min";
  const h = Math.round(min / 60);
  if (h < 24) return "il y a " + h + " h";
  return "il y a " + Math.round(h / 24) + " j";
}

/* ---------------- mots de passe ---------------- */
function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), salt, 32).toString("hex");
}
function newSalt() { return crypto.randomBytes(16).toString("hex"); }
function sameHex(a, b) {
  const ba = Buffer.from(String(a), "hex"), bb = Buffer.from(String(b), "hex");
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

/* ---------------- base ---------------- */
let db;

function makeUser(data) {
  const salt = newSalt();
  const base = {
    id: uid("u"), role: "user", status: "active",
    firstName: "", lastName: "", name: "", handle: "",
    phone: "", email: "", city: "", commune: "", address: "", birth: "",
    bio: "", photo: null, hair: "bun",
    wallet: 0, createdAt: now(), lastSeen: now()
  };
  const copy = Object.assign({}, data);
  const password = copy.password || "";
  delete copy.password;
  return Object.assign(base, copy, { salt, passHash: hashPassword(password, salt) });
}

const DEMO_PHONES = ["0810000000", "0810000001", "0810000002", "0810000003", "0810000004", "0810000005", "0810000006"];

function emptyDb() {
  return {
    seedVersion: 2, users: [], posts: [], stories: [], reels: [], products: [], dishes: [],
    messages: [], orders: [], follows: [], transactions: [], calls: [], shops: [], rides: [], challenges: [],
    sessions: {}, payments: [], campaigns: [], audit: []
  };
}
function seed() { return emptyDb(); }

function migrateDb(d) {
  if (!Array.isArray(d.shops)) d.shops = [];
  if (!Array.isArray(d.rides)) d.rides = [];
  if (!d.seedVersion || d.seedVersion < 2) {
    const demo = new Set(DEMO_PHONES);
    const gone = new Set((d.users || []).filter((u) => demo.has(digits(u.phone)) || u.seed).map((u) => u.id));
    d.users = (d.users || []).filter((u) => !gone.has(u.id));
    ["posts", "products", "dishes", "stories", "reels"].forEach((k) => {
      if (Array.isArray(d[k])) d[k] = d[k].filter((x) => !gone.has(x.by) && !gone.has(x.ownerId));
    });
    d.messages = (d.messages || []).filter((m) => !gone.has(m.from) && !gone.has(m.to));
    d.orders = (d.orders || []).filter((o) => !gone.has(o.buyerId) && !gone.has(o.sellerId));
    d.follows = (d.follows || []).filter((f) => !gone.has(f.from) && !gone.has(f.to));
    d.transactions = (d.transactions || []).filter((t) => !gone.has(t.userId));
    d.sessions = {};
    d.seedVersion = 2;
  }
  ["users", "posts", "stories", "reels", "products", "dishes", "messages", "orders", "follows", "transactions", "calls", "payments", "campaigns", "audit"].forEach((k) => {
    if (!Array.isArray(d[k])) d[k] = [];
  });
  if (!d.sessions) d.sessions = {};
  d.users.forEach((u) => {
    if (!u.role) u.role = "user";
    if (!u.status) u.status = "active";
    if (!u.firstName) u.firstName = String(u.name || "").split(" ")[0] || "";
    if (!u.lastName) u.lastName = String(u.name || "").split(" ").slice(1).join(" ");
    if (!u.email) u.email = "";
  });
  return d;
}

function loadDb() {
  try {
    const raw = fs.readFileSync(DB_PATH, "utf8");
    const parsed = JSON.parse(raw);
    if (parsed && parsed.users && parsed.posts) {
      const before = parsed.seedVersion || 0;
      const migrated = migrateDb(parsed);
      if (before < 2) saveDb(migrated);
      return migrated;
    }
  } catch (e) { /* base absente : on initialise */ }
  const fresh = seed();
  saveDb(fresh);
  return fresh;
}
/* à l'arrêt du service, on envoie la dernière version sans attendre */
["SIGTERM", "SIGINT"].forEach((sig) => process.on(sig, async () => {
  try {
    if (REMOTE && db) { clearTimeout(sbPending); await sbPut(db); }
  } catch (e) {}
  process.exit(0);
}));

function saveDb(next) {
  db = next || db;
  saveLocal();
  scheduleRemoteSave();
}
db = null;
let sbPending = null;
let sbBusy = false;
let sbLastError = "";

function saveLocal() {
  try {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    const tmp = DB_PATH + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, DB_PATH);
  } catch (e) { /* disque non inscriptible : Supabase reste la source */ }
}
async function sbGet() {
  const res = await fetch(SB_TABLE + "?id=eq.main&select=data", { headers: sbHeaders() });
  if (!res.ok) throw new Error("lecture Supabase " + res.status);
  const rows = await res.json();
  return rows && rows.length && rows[0].data ? rows[0].data : null;
}
async function sbPut(target) {
  const res = await fetch(SB_TABLE + "?on_conflict=id", {
    method: "POST",
    headers: sbHeaders({ "content-type": "application/json", prefer: "resolution=merge-duplicates,return=minimal" }),
    body: JSON.stringify([{ id: "main", data: target, updated_at: new Date().toISOString() }])
  });
  if (!res.ok) throw new Error("écriture Supabase " + res.status + " " + (await res.text()).slice(0, 120));
}
async function sbFlush() {
  if (!REMOTE || sbBusy) return;
  sbBusy = true;
  const snapshot = db;
  try {
    await sbPut(snapshot);
    sbLastError = "";
  } catch (e) {
    sbLastError = e.message;
    console.error("[Supabase]", e.message);
    try { await new Promise((r) => setTimeout(r, 1500)); await sbPut(db); sbLastError = ""; }
    catch (e2) { sbLastError = e2.message; console.error("[Supabase] nouvel essai échoué :", e2.message); }
  } finally { sbBusy = false; }
}
function scheduleRemoteSave() {
  if (!REMOTE) return;
  if (sbPending) clearTimeout(sbPending);
  sbPending = setTimeout(() => { sbPending = null; sbFlush(); }, 700);
}
function ensureSpaces() { if (!Array.isArray(db.spaces)) db.spaces = []; if (!Array.isArray(db.sounds)) db.sounds = []; }

async function initStorage() {
  if (!REMOTE) { db = loadDb(); return; }
  try {
    const remote = await sbGet();
    if (remote && Array.isArray(remote.users) && Array.isArray(remote.posts)) {
      db = migrateDb(remote);
      remoteLoaded = true;
      saveLocal();
      console.log("[Supabase] base distante chargée (" + db.users.length + " comptes)");
    } else {
      db = loadDb();
      await sbPut(db);
      console.log("[Supabase] base distante initialisée");
    }
  } catch (e) {
    console.error("[Supabase] " + e.message + " → nouvelle tentative à la prochaine requête");
    sbLastError = e.message;
    remoteLoaded = false;
    if (!db || !Array.isArray(db.users) || !db.users.length) db = loadDb();
  }
}
let remoteLoaded = false;
let storageReady = initStorage();

/* Configure Supabase depuis l'application (le propriétaire saisit URL + clé une fois).
   Les valeurs restent dans le navigateur du propriétaire et sont renvoyées à chaque requête. */
function applySbConfig(url, key, bucket) {
  sbRecompute(url, key, bucket);
  SB_SOURCE = REMOTE ? "app" : "none";
  try {
    fs.writeFileSync(path.join(DATA_DIR, "supabase.json"), JSON.stringify({ url: sbUrlLive, key: sbKeyLive, bucket: SB_BUCKET }), { mode: 0o600 });
  } catch (e) {}
  storageReady = initStorage();
  return storageReady;
}

(function restoreSbConfig() {
  try {
    const raw = fs.readFileSync(path.join(DATA_DIR, "supabase.json"), "utf8");
    const c = JSON.parse(raw);
    if (c && c.url && c.key) {
      sbRecompute(c.url, c.key, c.bucket);
      SB_SOURCE = "fichier";
      console.log("[ProMixte] configuration Supabase restaurée depuis le disque");
    }
  } catch (e) {}
})();

/* ---------------- diffusion temps réel ---------------- */
const clients = new Map();
let signalSeq = 1;
const signals = [];
function pruneSignals() {
  const cutoff = now() - 2 * 60000;
  for (let i = signals.length - 1; i >= 0; i--) if (signals[i].at < cutoff) signals.splice(i, 1);
  if (signals.length > 1000) signals.splice(0, signals.length - 1000);
}
function broadcast() {
  const payload = "event: update\ndata: {}\n\n";
  clients.forEach((userId, res) => {
    try { res.write(payload); } catch (e) { clients.delete(res); }
  });
}

/* événement envoyé à un seul utilisateur (en train d'écrire, appel entrant) */
function sendTo(userId, event, data) {
  const payload = "event: " + event + "\ndata: " + JSON.stringify(data) + "\n\n";
  clients.forEach((owner, res) => {
    if (owner !== userId) return;
    try { res.write(payload); } catch (e) { clients.delete(res); }
  });
}
setInterval(() => {
  clients.forEach((userId, res) => { try { res.write(": ping\n\n"); } catch (e) { clients.delete(res); } });
}, 25000).unref();

/* ---------------- vues ---------------- */
function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id, name: u.name, handle: u.handle, bio: u.bio || "",
    city: u.city || "", commune: u.commune || "", country: u.country || "", place: u.place || "",
    online: !!(u.lastSeen && now() - u.lastSeen < 5 * 60000),
    role: u.role || "user",
    hair: u.hair, wrapColor: u.wrapColor, photo: u.photo || null
  };
}
function userById(id) { return db.users.find((u) => u.id === id); }
function userByName(name) {
  const n = String(name || "").toLowerCase();
  return db.users.find((u) => u.name.toLowerCase() === n);
}
function mapPost(p, meId) {
  const likes = p.likes || [], comments = p.comments || [];
  return {
    id: p.id, by: p.by, kind: p.kind, text: p.text, title: p.title, price: p.price,
    art: p.art, seed: p.seed, media: p.media || null, place: p.place || null,
    likes: (p.baseLikes || 0) + likes.length,
    comments: (p.baseComments || 0) + comments.length,
    shares: (p.baseShares || 0) + (p.shares || 0),
    liked: likes.indexOf(meId) > -1,
    saved: (p.saves || []).indexOf(meId) > -1,
    commentsList: comments.map((c) => ({ by: c.by, text: c.text, t: hhmm(c.at) })),
    when: relative(p.createdAt)
  };
}
function mapReel(r, meId) {
  return {
    id: r.id, by: r.by, caption: r.caption, sound: r.sound, art: r.art, seed: r.seed,
    likes: (r.baseLikes || 0) + (r.likes || []).length,
    comments: (r.comments || []).length,
    liked: (r.likes || []).indexOf(meId) > -1,
    saved: false
  };
}
function mapOrder(o) {
  return {
    id: o.id, kind: o.kind, title: o.title, detail: o.detail, amount: o.amount,
    art: o.art, seed: o.seed, status: o.status, payment: o.payment || { status: "unpaid", method: null }, t: hhmm(o.createdAt)
  };
}
function sellerName(o) {
  if (o.sellerId) { const u = userById(o.sellerId); if (u) return u.name; }
  return o.sellerName || "ProMixte";
}

function stateFor(meId) {
  const me = userById(meId);
  const myPosts = db.posts.filter((p) => p.by === meId);
  const followers = db.follows.filter((f) => f.to === meId).length;
  const following = db.follows.filter((f) => f.from === meId).length;
  const likesReceived = myPosts.reduce((s, p) => s + (p.baseLikes || 0) + (p.likes || []).length, 0);

  const threads = {};
  db.messages
    .filter((m) => m.from === meId || m.to === meId)
    .sort((a, b) => a.at - b.at)
    .forEach((m) => {
      const other = m.from === meId ? m.to : m.from;
      if (!userById(other)) return;
      if (!threads[other]) threads[other] = { unread: 0, messages: [] };
      threads[other].messages.push({
        by: m.from === meId ? "me" : m.from,
        text: m.text,
        t: hhmm(m.at),
        audio: m.audio ? m.audio.url : null,
        duration: m.audio ? m.audio.duration : 0
      });
      if (m.to === meId && !m.read) threads[other].unread++;
    });

  const notifications = [];
  myPosts.forEach((p) => {
    (p.comments || []).slice(-2).forEach((c) => {
      if (c.by === meId) return;
      notifications.push({ id: c.id, by: c.by, type: "comment", text: "a commenté : « " + clamp(c.text, 60) + " »", at: c.at });
    });
    (p.likes || []).slice(-2).forEach((by) => {
      if (by === meId) return;
      notifications.push({ id: p.id + by, by, type: "like", text: "a aimé ta publication", at: p.createdAt });
    });
  });
  db.posts.filter((p) => p.by !== meId).slice(-40).forEach((p) => {
    const author = userById(p.by);
    if (!author) return;
    notifications.push({
      id: "post-" + p.id, by: p.by, type: "post", postId: p.id,
      text: "a publié quelque chose", at: p.createdAt
    });
  });
  notifications.sort((a, b) => b.at - a.at);
  notifications.splice(60);
  const seenAt = Number((db.notifRead || {})[meId] || 0);
  const notifUnread = notifications.filter((n) => n.at > seenAt).length;
  const msgUnread = Object.keys(threads).reduce((s2, k) => s2 + (threads[k].unread || 0), 0);

  return {
    me: Object.assign(publicUser(me), {
      firstName: me.firstName || "", lastName: me.lastName || "",
      email: me.email || "", address: me.address || "",
      role: me.role || "user", status: me.status || "active",
      country: me.country || "", place: me.place || ([me.city, me.country].filter(Boolean).join(", ")),
      phone: me.phone, birth: me.birth, createdAt: me.createdAt,
      followers, following, likes: likesReceived,
      wallet: me.wallet || 0
    }),
    transactions: (db.transactions || []).filter((t) => t.userId === meId).slice(-20).reverse().map((t) => ({
      id: t.id, type: t.type, label: t.label, amount: t.amount, t: hhmm(t.at)
    })),
    sounds: (db.sounds || []).slice(0, 80).map((sd) => ({ id: sd.id, name: sd.name, url: sd.url, uses: sd.uses || 0, by: sd.by || "" })),
    spaces: (db.spaces || []).filter((sp) => sp.ownerId === meId).map((sp) => ({
      id: sp.id, type: sp.type, name: sp.name, phone: sp.phone || "", about: sp.about || "",
      media: sp.media || null, followers: (sp.followers || []).length
    })),
    people: db.users.filter((u) => u.id !== meId).map(publicUser),
    posts: db.posts.slice().sort((a, b) => b.createdAt - a.createdAt).map((p) => mapPost(p, meId)),
    reels: db.reels.map((r) => mapReel(r, meId)),
    stories: db.stories.filter((x) => !x.createdAt || now() - x.createdAt < 24 * 3600 * 1000),
    challenges: (db.challenges || []).filter((c) => c.real).map((c) => {
      const entries = (c.entries || []).map((e) => ({
        id: e.id, by: e.by, name: e.name,
        byName: e.by && userById(e.by) ? userById(e.by).name : e.name,
        media: e.media || null,
        votes: (db.votes || []).filter((v) => v.challengeId === c.id && v.entryId === e.id).length,
        mine: e.by === meId
      })).sort((a, b) => b.votes - a.votes);
      const total = entries.reduce((n, e) => n + e.votes, 0);
      const myVote = (db.votes || []).find((v) => v.challengeId === c.id && v.by === meId);
      return {
        id: c.id, name: c.name, kind: c.kind || "musique", prize: c.prize || 0,
        ends: c.ends || "", about: c.about || "", status: c.status || "open",
        by: c.by, byName: c.by && userById(c.by) ? userById(c.by).name : "",
        winnerId: c.winnerId || null, entries, totalVotes: total,
        myVote: myVote ? myVote.entryId : null,
        mine: c.by === meId
      };
    }),
    rideRequests: (db.rides || []).filter((r) => r.status !== "done").slice(-30).map((r) => ({
      id: r.id, from: r.from, to: r.to, phone: r.phone || "", note: r.note || "",
      price: r.price || 0, status: r.status || "open", by: r.by, lat: r.lat || null, lng: r.lng || null,
      byName: r.by && userById(r.by) ? userById(r.by).name : "",
      mine: r.by === meId, accepted: r.acceptedBy ? r.acceptedBy === meId : false,
      at: r.at
    })),
    shops: (db.shops || []).map((sh) => ({
      id: sh.id, name: sh.name, about: sh.about || "", photo: sh.photo || null,
      type: sh.type || "boutique", phone: sh.phone || "", lat: sh.lat || null, lng: sh.lng || null,
      ownerId: sh.ownerId, owner: sh.ownerId && userById(sh.ownerId) ? userById(sh.ownerId).name : "",
      items: db.products.filter((x) => x.shopId === sh.id).length
    })),
    myShop: (() => {
      const sh = (db.shops || []).find((x) => x.ownerId === meId);
      return sh ? { id: sh.id, name: sh.name, about: sh.about || "", photo: sh.photo || null,
        type: sh.type || "boutique", phone: sh.phone || "" } : null;
    })(),
    products: db.products.map((p) => ({
      id: p.id, name: p.name, price: p.price, cat: p.cat, art: p.art, seed: p.seed, media: p.media || null,
      seller: p.ownerId && userById(p.ownerId) ? userById(p.ownerId).name : p.seller,
      commune: p.commune, ownerId: p.ownerId || null,
      shopId: p.shopId || null, about: p.about || "", stock: p.stock || 0
    })),
    dishes: db.dishes.map((d) => ({
      id: d.id, name: d.name, price: d.price, prep: d.prep, art: d.art, seed: d.seed, media: d.media || null,
      seller: d.ownerId && userById(d.ownerId) ? userById(d.ownerId).name : d.seller,
      commune: d.commune, ownerId: d.ownerId || null
    })),
    threads,
    orders: db.orders.filter((o) => o.buyerId === meId).sort((a, b) => b.createdAt - a.createdAt).map((o) =>
      Object.assign(mapOrder(o), { seller: sellerName(o) })),
    sales: db.orders.filter((o) => o.sellerId === meId).sort((a, b) => b.createdAt - a.createdAt).map((o) =>
      Object.assign(mapOrder(o), { seller: "me" })),
    follows: db.follows.filter((f) => f.from === meId).map((f) => f.to),
    notifications: notifications.slice(0, 20).map((n) => ({
      id: n.id, by: n.by, type: n.type, text: n.text, t: relative(n.at),
      at: n.at, postId: n.postId || null
    })),
    notifUnread: notifUnread,
    msgUnread: msgUnread
  };
}

/* ---------------- HTTP ---------------- */
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".weba": "audio/webm",
  ".m4a": "audio/mp4",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".aac": "audio/aac",
  ".webmanifest": "application/manifest+json",
  ".ico": "image/x-icon"
};

function json(res, code, data) {
  const body = JSON.stringify(data);
  res.writeHead(code, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "access-control-allow-origin": "*"
  });
  res.end(body);
}
function fail(res, code, message) { json(res, code, { error: message }); }

function readBody(req, max) {
  const limit = max || 1024 * 1024;
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) { reject(new Error("Corps de requête trop volumineux")); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); }
      catch (e) { reject(new Error("JSON invalide")); }
    });
    req.on("error", reject);
  });
}

function authUser(req, url) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : url.searchParams.get("token");
  if (!token) return null;
  const session = db.sessions[token];
  if (!session) return null;
  const expiresAt = session.exp || (session.at + SESSION_MAX_AGE);
  if (now() > expiresAt) { delete db.sessions[token]; saveDb(); return null; }
  const found = userById(session.userId);
  if (!found) { delete db.sessions[token]; saveDb(); return null; }
  found.lastSeen = now();
  /* session glissante : prolongée au maximum une fois par heure */
  if (now() - (session.at || 0) > 3600000) {
    const days = found.role === "admin" ? 7 : 30;
    session.at = now();
    session.exp = now() + days * 86400000;
    saveDb();
  }
  return found;
}
const MEDIA_FILTERS = ["none", "clair", "chaud", "froid", "nb", "vif"];
function cleanMedia(m) {
  if (!m) return null;
  const url = uploadRef(m.url);
  if (!url) return null;
  const filter = MEDIA_FILTERS.indexOf(m.filter) > -1 ? m.filter : "none";
  const rotate = [0, 90, 180, 270].indexOf(Number(m.rotate)) > -1 ? Number(m.rotate) : 0;
  /* coupe de lecture : début / fin en secondes */
  const clampSec = (v) => {
    const n = Number(v);
    if (!isFinite(n) || n < 0) return 0;
    return Math.min(600, Math.round(n * 10) / 10);
  };
  const start = clampSec(m.start);
  const end = clampSec(m.end);
  return {
    url: url, type: m.type === "video" ? "video" : "image", filter: filter, rotate: rotate,
    start: start, end: end > start ? end : 0
  };
}
function uploadRef(u) {
  if (typeof u !== "string") return null;
  if (/^\/uploads\/[A-Za-z0-9._-]+$/.test(u)) return u;
  if (REMOTE && u.indexOf(SB_PUBLIC) === 0) {
    const rest = u.slice(SB_PUBLIC.length);
    if (/^[A-Za-z0-9._-]+$/.test(rest)) return u;
  }
  return null;
}
function readRaw(req, max) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > max) { reject(new Error("Fichier trop volumineux (" + Math.round(max / (1024 * 1024)) + " Mo maximum)")); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}
function writeToFile(req, dest, max) {
  return new Promise((resolve, reject) => {
    const out = fs.createWriteStream(dest);
    let size = 0;
    let done = false;
    const stop = (err) => {
      if (done) return;
      done = true;
      try { req.unpipe(out); } catch (e) {}
      try { out.destroy(); } catch (e) {}
      const rm = () => fs.unlink(dest, () => {});
      out.once("close", rm);
      setTimeout(rm, 1500);
      try { req.pause(); } catch (e) {}
      reject(err);
    };
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > max) stop(new Error("Fichier trop volumineux (" + Math.round(max / (1024 * 1024)) + " Mo maximum)"));
    });
    req.on("aborted", () => stop(new Error("Envoi interrompu")));
    req.on("error", (e) => stop(e));
    out.on("error", (e) => stop(e));
    out.on("finish", () => {
      if (done) return;
      done = true;
      resolve(size);
    });
    req.pipe(out);
  });
}
async function sbStore(localPath, name, type) {
  const target = sbUrlLive + "/storage/v1/object/" + SB_BUCKET + "/" + name;
  const res = await fetch(target, {
    method: "POST",
    headers: sbHeaders({ "content-type": type, "x-upsert": "true", "cache-control": "max-age=31536000" }),
    body: fs.createReadStream(localPath),
    duplex: "half"
  });
  if (!res.ok) throw new Error("Storage " + res.status + " " + (await res.text()).slice(0, 120));
  fs.unlink(localPath, () => {});
  return SB_PUBLIC + name;
}
function markOrderPaid(orderId, reference, provider) {
  const order = db.orders.find((o) => o.id === orderId);
  if (!order) return false;
  if (order.payment && order.payment.status === "paid") return false;
  order.payment = { status: "paid", method: "card", provider: provider || "stripe", reference: reference || null, at: now() };
  const seller = order.sellerId ? userById(order.sellerId) : null;
  if (seller) {
    seller.wallet = (seller.wallet || 0) + order.amount;
    db.transactions.push({ id: uid("t"), userId: seller.id, type: "sale", label: "Vente carte : " + order.title, amount: order.amount, at: now() });
  }
  db.transactions.push({ id: uid("t"), userId: order.buyerId, type: "payment", label: "Carte : " + order.title, amount: -order.amount, at: now() });
  order.status = order.kind === "ride" ? "Moto assigné" : order.status;
  saveDb(); broadcast();
  return true;
}
function verifyStripeSignature(payload, header, secret) {
  const parts = {};
  String(header || "").split(",").forEach((part) => {
    const i = part.indexOf("=");
    if (i > 0) parts[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  });
  if (!parts.t || !parts.v1) return false;
  if (Math.abs(Math.floor(now() / 1000) - Number(parts.t)) > 300) return false;
  const expected = crypto.createHmac("sha256", secret).update(parts.t + "." + payload).digest("hex");
  const a = Buffer.from(expected, "utf8"), b = Buffer.from(parts.v1, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
async function stripeGet(path) {
  const res = await fetch(STRIPE_API + path, { headers: { authorization: "Bearer " + STRIPE_KEY } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data.error && data.error.message) || "Stripe indisponible");
  return data;
}
function escapeHtml(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function redirect(res, to) {
  res.writeHead(302, { location: to });
  res.end();
}

function payOrder(order, method, user) {
  if (method === "wallet") {
    if ((user.wallet || 0) < order.amount) return "Solde insuffisant";
    user.wallet = (user.wallet || 0) - order.amount;
    db.transactions.push({ id: uid("t"), userId: user.id, type: "payment", label: "Commande : " + order.title, amount: -order.amount, at: now() });
    const seller = order.sellerId ? userById(order.sellerId) : null;
    if (seller) {
      seller.wallet = (seller.wallet || 0) + order.amount;
      db.transactions.push({ id: uid("t"), userId: seller.id, type: "sale", label: "Vente : " + order.title, amount: order.amount, at: now() });
    }
    order.payment = { status: "paid", method: "wallet", at: now() };
  } else {
    order.payment = { status: "cod", method: "cash", at: now() };
  }
  return null;
}

function newSession(userId) {
  const token = crypto.randomBytes(24).toString("hex");
  const u = userById(userId);
  const days = u && u.role === "admin" ? 7 : 30;
  db.sessions[token] = { userId, at: now(), exp: now() + days * 86400000 };
  saveDb();
  return token;
}

function needsSetup() { return !db.users.some((u) => u.role === "admin"); }
function safeEqual(a, b) {
  const ba = Buffer.from(String(a)), bb = Buffer.from(String(b));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}
function readIdentity(body) {
  const firstName = clamp(body.firstName || "", 40).trim();
  const lastName = clamp(body.lastName || "", 40).trim();
  const name = (firstName + " " + lastName).trim() || clamp(body.name || "", 40).trim();
  return {
    firstName, lastName, name,
    phone: digits(body.phone || ""),
    email: String(body.email || "").trim().toLowerCase(),
    city: clamp(body.city || "", 40).trim(),
    commune: clamp(body.commune || "", 40).trim(),
    address: clamp(body.address || "", 120).trim(),
    birth: clamp(body.birth || "", 40).trim(),
    password: String(body.password || "")
  };
}
/* Inscription volontairement courte : prénom, nom, téléphone, mot de passe.
   L'e-mail et les détails d'adresse sont facultatifs (complétés plus tard dans le profil). */
function identityError(id, admin) {
  if (id.firstName.length < 2) return "Le prénom est requis";
  if (id.lastName.length < 2) return "Le nom est requis";
  if (id.phone.length < 8) return "Numéro de téléphone invalide";
  if (id.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(id.email)) return "E-mail invalide";
  if (!id.password) return "Mot de passe requis";
  if (!admin && id.password.length < 6) return "Mot de passe : 6 caractères minimum";
  return null;
}
function uniqueHandle(id) {
  let base = (id.firstName + "." + id.lastName).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9.]/g, "").slice(0, 24) || "membre";
  let handle = base;
  let i = 1;
  while (db.users.some((u) => u.handle.toLowerCase() === handle.toLowerCase())) handle = base + (++i);
  return handle;
}
function adminUser(u) {
  return {
    id: u.id, firstName: u.firstName, lastName: u.lastName, name: u.name,
    handle: u.handle, phone: u.phone, email: u.email, city: u.city, commune: u.commune,
    address: u.address, birth: u.birth, role: u.role, status: u.status,
    createdAt: u.createdAt, lastSeen: u.lastSeen || null, posts: db.posts.filter((p) => p.by === u.id).length
  };
}
function audit(actorId, action, targetId) {
  db.audit.unshift({ id: uid("a"), by: actorId, action, target: targetId, at: now() });
  db.audit = db.audit.slice(0, 200);
}
function deleteUserDeep(id) {
  db.users = db.users.filter((u) => u.id !== id);
  db.posts = db.posts.filter((p) => p.by !== id);
  db.products = db.products.filter((p) => p.ownerId !== id);
  db.dishes = db.dishes.filter((d) => d.ownerId !== id);
  db.stories = db.stories.filter((s) => s.by !== id);
  db.reels = db.reels.filter((r) => r.by !== id);
  db.messages = db.messages.filter((m) => m.from !== id && m.to !== id);
  db.orders = db.orders.filter((o) => o.buyerId !== id && o.sellerId !== id);
  db.follows = db.follows.filter((f) => f.from !== id && f.to !== id);
  db.transactions = db.transactions.filter((t) => t.userId !== id);
  for (const token of Object.keys(db.sessions)) if (db.sessions[token].userId === id) delete db.sessions[token];
  db.posts.forEach((p) => { p.comments = (p.comments || []).filter((c) => c.by !== id); });
}

const loginAttempts = new Map();
function attemptKey(req, login) { return (req.socket.remoteAddress || "") + "|" + login; }
function tooManyAttempts(key) {
  const a = loginAttempts.get(key);
  if (!a || !a.until) return false;
  if (a.until > now()) return true;
  loginAttempts.delete(key);
  return false;
}
function noteFailure(key) {
  const a = loginAttempts.get(key) || { n: 0, until: 0 };
  a.n += 1;
  if (a.n >= 10) { a.until = now() + 30 * 1000; a.n = 0; }
  loginAttempts.set(key, a);
}

async function handleApi(req, res, url) {
  const p = url.pathname;
  const method = req.method;

  /* ---------------- code source complet, en un seul bloc copiable ---------------- */
  if (p === "/api/code" && method === "GET") {
    try {
      let body;
      if (typeof EMBEDDED !== "undefined" && Object.keys(EMBEDDED).length) {
        body = fs.readFileSync(path.join(__dirname, "server.js"), "utf8");
      } else {
        const dirs = [path.join(__dirname, "public"), __dirname];
        const files = ["index.html", "styles.css", "media-cache.js", "data.js", "screens.js", "cloud.js", "rtc.js", "app.js", "sw.js", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png", "favicon.png"];
        const head = ["/* ProMixte - version mono-fichier generee automatiquement */", "const EMBEDDED = {};"];
        for (const f of files) {
          const fp = dirs.map((d) => path.join(d, f)).find((c) => fs.existsSync(c) && fs.statSync(c).isFile());
          if (fp) head.push("EMBEDDED[" + JSON.stringify(f) + "] = \"" + fs.readFileSync(fp).toString("base64") + "\";");
        }
        body = head.join("\n") + "\n" + fs.readFileSync(path.join(__dirname, "server.js"), "utf8");
      }
      res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
      return res.end(body);
    } catch (e) {
      return fail(res, 500, "Lecture impossible : " + e.message);
    }
  }

  if (p === "/code" && method === "GET") {
    const page = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
      + '<title>Code ProMixte</title><style>body{margin:0;font:15px system-ui;background:#0d1117;color:#e6edf3}'
      + 'header{position:sticky;top:0;background:#161b22;padding:12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;border-bottom:1px solid #30363d}'
      + 'button{font:600 14px system-ui;padding:10px 14px;border-radius:10px;border:0;background:#1f6feb;color:#fff}'
      + 'button.alt{background:#30363d}textarea{width:100%;height:calc(100vh - 62px);box-sizing:border-box;border:0;background:#0d1117;color:#9ecbff;font:12px/1.45 ui-monospace,monospace;padding:10px}'
      + 'span{opacity:.75;font-size:12px}</style>'
      + '<header><button id="cp">Copier tout le code</button><button class="alt" id="sel">Tout selectionner</button><span id="st"></span></header>'
      + '<textarea id="ta" readonly spellcheck="false">Chargement du code...</textarea>'
      + '<script>fetch("/api/code",{cache:"no-store"}).then(r=>r.text()).then(t=>{var a=document.getElementById("ta");a.value=t;document.getElementById("st").textContent=Math.round(t.length/1024)+" Ko";});'
      + 'document.getElementById("cp").onclick=function(){var a=document.getElementById("ta");a.focus();a.select();'
      + 'if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(a.value).then(function(){document.getElementById("st").textContent="Copie !"})}else{document.execCommand("copy")}};'
      + 'document.getElementById("sel").onclick=function(){var a=document.getElementById("ta");a.focus();a.select()};</script>';
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    return res.end(page);
  }

  if (p === "/api/version" && method === "GET") {
    return json(res, 200, { version: "9.15.1", setup: needsSetup(), persistent: PERSISTENT });
  }
  if (p === "/api/diag" && method === "GET") {
    const known = [
      "SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_PROJECT_URL", "SB_URL",
      "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SERVICE_KEY", "SUPABASE_SECRET_KEY",
      "SUPABASE_KEY", "SUPABASE_ANON_KEY", "SUPABASE_BUCKET", "PROMIXTE_DATA_DIR",
      "PROMIXTE_UPLOAD_MAX", "PUBLIC_URL", "PAYMENTS_DEMO", "STRIPE_SECRET_KEY"
    ];
    const present = {};
    known.forEach((k) => { present[k] = !!process.env[k]; });
    const out = {
      version: "9.15.1",
      storage: REMOTE ? "supabase" : "local",
      configSource: SB_SOURCE,
      bucket: SB_BUCKET,
      urlHost: REMOTE ? sbUrlLive.replace(/^https?:\/\//, "").split("/")[0] : null,
      keyPresent: !!sbKeyLive,
      anonSuspected: SB_IS_ANON,
      env: present,
      checks: {}
    };
    if (REMOTE) {
      try {
        const r = await fetch(SB_TABLE + "?id=eq.main&select=id", { headers: sbHeaders() });
        out.checks.table = r.ok ? "ok" : ("erreur " + r.status + " " + (await r.text()).slice(0, 120));
      } catch (e) { out.checks.table = "injoignable : " + e.message; }
      try {
        /* la liste des fichiers fonctionne avec une clé publique, contrairement à la fiche du bucket */
        const r2 = await fetch(sbUrlLive + "/storage/v1/object/list/" + SB_BUCKET, {
          method: "POST", headers: sbHeaders({ "content-type": "application/json" }),
          body: JSON.stringify({ prefix: "", limit: 1 })
        });
        if (r2.ok) out.checks.bucket = "ok";
        else {
          const txt = await r2.text();
          out.checks.bucket = /Bucket not found|NoSuchBucket/i.test(txt) ? "introuvable (à créer)" : ("erreur " + r2.status + " " + txt.slice(0, 90));
        }
      } catch (e) { out.checks.bucket = "injoignable : " + e.message; }
      out.checks.lastStorageError = typeof sbLastError !== "undefined" ? sbLastError : null;
    } else {
      out.checks.hint = "Aucune variable Supabase lue par le serveur. Ajoute-les dans Render → Environment, puis Manual Deploy.";
    }
    return json(res, 200, out);
  }

  if (p === "/api/geo/debug" && method === "GET") {
    const lat = Number(url.searchParams.get("lat")), lon = Number(url.searchParams.get("lon"));
    const out = {};
    async function probe(name, fn) {
      const t0 = Date.now();
      try { const v = await fn(); out[name] = { ok: true, ms: Date.now() - t0, value: v }; }
      catch (e) { out[name] = { ok: false, ms: Date.now() - t0, error: String((e && e.message) || e) }; }
    }
    await Promise.all([
      probe("photon", async () => {
        const r = await fetch("https://photon.komoot.io/reverse?lat=" + lat + "&lon=" + lon + "&lang=fr", { headers: { accept: "application/json", "user-agent": "ProMixte/9.6" } });
        return { status: r.status, body: (await r.text()).slice(0, 180) };
      }),
      probe("bigdatacloud", async () => {
        const r = await fetch("https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=" + lat + "&longitude=" + lon + "&localityLanguage=fr", { headers: { accept: "application/json" } });
        return { status: r.status, body: (await r.text()).slice(0, 180) };
      }),
      probe("osm", async () => {
        const r = await fetch("https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&lat=" + lat + "&lon=" + lon, { headers: { "user-agent": "ProMixte/9.6" } });
        return { status: r.status, body: (await r.text()).slice(0, 120) };
      })
    ]);
    return json(res, 200, out);
  }

  if (p === "/api/tts" && method === "GET") {
    const text = String(url.searchParams.get("text") || "").slice(0, 190).trim();
    const lang = String(url.searchParams.get("lang") || "fr").slice(0, 5);
    if (text.length < 2) return fail(res, 400, "Texte trop court");
    const key = lang + "|" + text;
    try {
      let buf = ttsCache.get(key);
      if (!buf) {
        const u = "https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=" + encodeURIComponent(lang) + "&q=" + encodeURIComponent(text);
        const r = await fetch(u, { headers: { "user-agent": "Mozilla/5.0 (Linux; Android 12) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36", "referer": "https://translate.google.com/" } });
        if (!r.ok) return fail(res, 502, "Synthèse indisponible (" + r.status + ")");
        buf = Buffer.from(await r.arrayBuffer());
        if (buf.length < 500) return fail(res, 502, "Synthèse vide");
        if (ttsCache.size > 60) ttsCache.clear();
        ttsCache.set(key, buf);
      }
      res.writeHead(200, { "content-type": "audio/mpeg", "content-length": buf.length, "cache-control": "public, max-age=86400" });
      return res.end(buf);
    } catch (e) {
      return fail(res, 502, "Synthèse échouée : " + e.message);
    }
  }

  if (p === "/api/geo/reverse" && method === "GET") {
    const lat = Number(url.searchParams.get("lat")), lon = Number(url.searchParams.get("lon"));
    if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return fail(res, 400, "Coordonnées invalides");
    try { return json(res, 200, await reverseGeo(lat, lon)); }
    catch (e) { return fail(res, 502, "Localisation introuvable pour le moment"); }
  }

  if (p === "/api/health" && method === "GET") {
    return json(res, 200, {
      ok: true, app: "promixte", users: db.users.length, version: "9.15.1",
      posts: db.posts.length, media: db.posts.filter((x) => x.media).length,
      persistent: REMOTE || PERSISTENT,
      storage: REMOTE ? "supabase" : (PERSISTENT ? "disque" : "local"),
      dataDir: REMOTE ? null : DATA_DIR, uploadMaxMo: UPLOAD_MAX_MB,
      storageError: sbLastError || null
    });
  }

  if (p === "/api/restore" && method === "POST") {
    const who = authUser(req, url);
    if (!needsSetup()) {
      if (!who) return fail(res, 401, "Connexion requise");
      if (who.role !== "admin") return fail(res, 403, "Réservé à l'administrateur");
    }
    let body;
    try { body = await readBody(req, 40 * 1024 * 1024); }
    catch (e) { return fail(res, 400, e.message); }
    const incoming = body && body.db ? body.db : body;
    if (!incoming || !Array.isArray(incoming.users) || !Array.isArray(incoming.posts)) {
      return fail(res, 400, "Sauvegarde invalide");
    }
    if (who) incoming.sessions = db.sessions;
    /* une sauvegarde ne contient pas les fichiers : on retire les médias absents */
    const keepMedia = (list) => (list || []).forEach((x) => {
      const m = x && x.media;
      if (m && typeof m.url === "string" && m.url.indexOf("/uploads/") === 0 && !REMOTE) {
        if (!fs.existsSync(path.join(UPLOAD_DIR, path.basename(m.url)))) x.media = null;
      }
    });
    keepMedia(incoming.posts);
    keepMedia(incoming.stories);
    incoming.users.forEach((u) => { if (!u.id || !u.passHash) throw new Error("Compte invalide"); });
    saveDb(incoming);
    broadcast();
    return json(res, 200, { restored: true, users: db.users.length, posts: db.posts.length });
  }

  if (p === "/api/backup" && method === "GET") {
    const who = authUser(req, url);
    if (!who) return fail(res, 401, "Connexion requise");
    if (who.role !== "admin") return fail(res, 403, "Réservé à l'administrateur");
    const stamp = new Date().toISOString().slice(0, 10);
    res.writeHead(200, {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": 'attachment; filename="promixte-sauvegarde-' + stamp + '.json"',
      "cache-control": "no-store"
    });
    return res.end(JSON.stringify(db, null, 2));
  }

  if (p === "/api/setup/info" && method === "GET") {
    return json(res, 200, {
      needsSetup: needsSetup(),
      requireKey: false
    });
  }
  if (p === "/api/setup/status" && method === "GET") {
    return json(res, 200, { needsSetup: needsSetup() });
  }

  if (p === "/api/setup" && method === "POST") {
    if (!needsSetup()) return fail(res, 409, "Un administrateur existe déjà");
    const body = await readBody(req);
    const id = readIdentity(body);
    const err = identityError(id, true);
    if (err) return fail(res, 400, err);
    if (body.passwordConfirm !== undefined && String(body.passwordConfirm) !== id.password) return fail(res, 400, "Les deux mots de passe ne correspondent pas");
    if (db.users.some((u) => digits(u.phone) === id.phone)) return fail(res, 409, "Ce numéro a déjà un compte");
    if (id.email && db.users.some((u) => u.email && u.email.toLowerCase() === id.email)) return fail(res, 409, "Cet e-mail a déjà un compte");
    const user = makeUser(Object.assign({}, id, {
      role: "admin", handle: uniqueHandle(id), bio: "Administrateur ProMixte"
    }));
    db.users.push(user);
    delete db.setupToken;
    audit(user.id, "admin.created", user.id);
    saveDb();
    const token = newSession(user.id);
    broadcast();
    return json(res, 201, { token, state: stateFor(user.id) });
  }

  if (p === "/api/register" && method === "POST") {
    /* le tout premier compte créé devient automatiquement administrateur :
       plus de blocage "configuration administrateur non terminée". */
    const firstAccount = needsSetup();
    const body = await readBody(req);
    const id = readIdentity(body);
    const err = identityError(id);
    if (err) return fail(res, 400, err);
    if (body.passwordConfirm !== undefined && String(body.passwordConfirm) !== id.password) return fail(res, 400, "Les deux mots de passe ne correspondent pas");
    if (db.users.some((u) => digits(u.phone) === id.phone)) return fail(res, 409, "Ce numéro a déjà un compte");
    if (id.email && db.users.some((u) => u.email && u.email.toLowerCase() === id.email)) return fail(res, 409, "Cet e-mail a déjà un compte");
    const user = makeUser(Object.assign({}, id, {
      role: firstAccount ? "admin" : "user",
      handle: uniqueHandle(id),
      bio: firstAccount ? "Administrateur ProMixte" : "",
      hair: ["bun", "afro", "wrap", "cap", "short"][db.users.length % 5]
    }));
    if (firstAccount) delete db.setupToken;
    db.users.push(user);
    saveDb();
    const token = newSession(user.id);
    broadcast();
    return json(res, 201, { token, state: stateFor(user.id) });
  }

  if (p === "/api/login" && method === "POST") {
    const body = await readBody(req);
    const rawLogin = String(body.login || body.phone || body.email || "").trim();
    const login = rawLogin.indexOf("@") > -1 ? rawLogin.toLowerCase() : digits(rawLogin);
    const key = attemptKey(req, login);
    if (tooManyAttempts(key)) return fail(res, 429, "Trop de tentatives. Réessayez dans 30 secondes.");
    const user = db.users.find((u) =>
      (u.email && u.email.toLowerCase() === login) || (u.phone && digits(u.phone) === login)
    );
    if (!user || !sameHex(hashPassword(String(body.password || ""), user.salt), user.passHash)) {
      noteFailure(key);
      return fail(res, 401, "Identifiants incorrects");
    }
    if (user.status === "suspended") {
      noteFailure(key);
      return fail(res, 403, "Compte suspendu. Contactez l'administrateur.");
    }
    loginAttempts.delete(key);
    const token = newSession(user.id);
    return json(res, 200, { token, state: stateFor(user.id) });
  }

  const user = authUser(req, url);
  if (!user) return fail(res, 401, "Connexion requise");

  if (p.startsWith("/api/admin/")) {
    if (user.role !== "admin") return fail(res, 403, "Accès administrateur requis");

    if (p === "/api/admin/users" && method === "GET") {
      return json(res, 200, { users: db.users.map(adminUser) });
    }
    if (p === "/api/admin/overview" && method === "GET") {
      return json(res, 200, {
        users: db.users.length,
        admins: db.users.filter((u) => u.role === "admin").length,
        suspended: db.users.filter((u) => u.status === "suspended").length,
        posts: db.posts.length,
        orders: db.orders.length,
        audit: (db.audit || []).slice(0, 20)
      });
    }
    const mm = p.match(/^\/api\/admin\/users\/([^/]+)\/status$/);
    if (mm && method === "POST") {
      const target = userById(mm[1]);
      if (!target) return fail(res, 404, "Utilisateur introuvable");
      if (target.id === user.id) return fail(res, 400, "Tu ne peux pas modifier ton propre statut");
      const body = await readBody(req);
      target.status = body.status === "suspended" ? "suspended" : "active";
      audit(user.id, "user." + target.status, target.id);
      saveDb(); broadcast();
      return json(res, 200, { users: db.users.map(adminUser) });
    }
    /* L'administrateur définit un nouveau mot de passe : la personne n'est plus bloquée.
       Les mots de passe sont hachés : on ne peut pas les relire, seulement les remplacer. */
    const mp = p.match(/^\/api\/admin\/users\/([^/]+)\/password$/);
    if (mp && method === "POST") {
      const target = userById(mp[1]);
      if (!target) return fail(res, 404, "Utilisateur introuvable");
      const body = await readBody(req);
      const next = String(body.password || "");
      if (!next) return fail(res, 400, "Mot de passe requis");
      target.salt = newSalt();
      target.passHash = hashPassword(next, target.salt);
      Object.keys(db.sessions).forEach((t) => { if (db.sessions[t].userId === target.id) delete db.sessions[t]; });
      loginAttempts.clear();
      audit(user.id, "user.password", target.id);
      saveDb(); broadcast();
      return json(res, 200, { users: db.users.map(adminUser), unlocked: true });
    }
    const md = p.match(/^\/api\/admin\/users\/([^/]+)$/);
    if (md && method === "DELETE") {
      const target = userById(md[1]);
      if (!target) return fail(res, 404, "Utilisateur introuvable");
      if (target.id === user.id) return fail(res, 400, "Impossible de supprimer ton compte administrateur");
      audit(user.id, "user.deleted", target.id);
      deleteUserDeep(target.id);
      saveDb(); broadcast();
      return json(res, 200, { users: db.users.map(adminUser) });
    }
    return fail(res, 404, "Route administrateur inconnue");
  }

  if (p === "/api/sounds" && method === "POST") {
    ensureSpaces();
    const body = await readBody(req);
    const url = String(body.url || "").slice(0, 400);
    if (!/^https?:\/\//.test(url)) return fail(res, 400, "Son invalide");
    const name = clamp(body.name, 60).trim() || "Son";
    if (db.sounds.length > 300) return fail(res, 400, "Bibliothèque pleine");
    const sd = { id: uid("sd"), name, url, by: user.firstName || "", uses: 0, ownerId: user.id, createdAt: now() };
    db.sounds.unshift(sd);
    saveDb(); broadcast();
    return json(res, 201, { sound: sd, state: stateFor(user.id) });
  }

  const soundDel = p.match(/^\/api\/sounds\/([^/]+)$/);
  if (soundDel && method === "DELETE") {
    ensureSpaces();
    const sd2 = db.sounds.find((x) => x.id === soundDel[1]);
    if (!sd2) return fail(res, 404, "Son introuvable");
    if (sd2.ownerId !== user.id && user.role !== "admin") return fail(res, 403, "Ce son n'est pas à toi");
    db.sounds = db.sounds.filter((x) => x !== sd2);
    saveDb(); broadcast();
    return json(res, 200, { ok: true });
  }

  const soundUse = p.match(/^\/api\/sounds\/([^/]+)\/use$/);
  if (soundUse && method === "POST") {
    ensureSpaces();
    const sd = db.sounds.find((x) => x.id === soundUse[1]);
    if (!sd) return fail(res, 404, "Son introuvable");
    sd.uses = (sd.uses || 0) + 1;
    saveDb();
    return json(res, 200, { uses: sd.uses });
  }

  if (p === "/api/location" && method === "POST") {
    const body = await readBody(req);
    const lat = Number(body.lat), lng = Number(body.lng);
    if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      return fail(res, 400, "Position invalide");
    }
    let g = null;
    try { g = await reverseGeo(lat, lng); } catch (e) { g = null; }
    user.geo = { lat, lng, at: now() };
    if (g && g.city) user.city = clamp(g.city, 40);
    if (g && g.country) user.country = clamp(g.country, 40);
    if (g && g.label) user.place = clamp(g.label, 80);
    saveDb(); broadcast();
    return json(res, 200, {
      place: user.place || "", city: user.city || "", country: user.country || "",
      geo: g, state: stateFor(user.id)
    });
  }

  if (p === "/api/spaces" && method === "POST") {
    ensureSpaces();
    const body = await readBody(req);
    const types = ["page", "groupe", "entreprise", "boutique", "taxi", "motard", "restaurant", "musicien", "comedien"];
    const type = types.indexOf(body.type) > -1 ? body.type : "page";
    const name = clamp(body.name, 60).trim();
    if (name.length < 2) return fail(res, 400, "Nom du compte : 2 caractères minimum");
    if (db.spaces.filter((sp) => sp.ownerId === user.id).length >= 20) return fail(res, 400, "Limite de 20 comptes atteinte");
    if (db.spaces.some((sp) => sp.type === "page" && sp.ownerId === user.id) && type === "page") {
      return fail(res, 409, "Tu as déjà une page personnelle");
    }
    const sp = {
      id: uid("sp"), type, name, ownerId: user.id, phone: digits(body.phone) || user.phone || "",
      about: clamp(body.about, 160), media: cleanMedia(body.media), createdAt: now(), followers: []
    };
    db.spaces.unshift(sp);
    saveDb(); broadcast();
    return json(res, 201, { space: sp, state: stateFor(user.id) });
  }

  const spaceDel = p.match(/^\/api\/spaces\/([^/]+)$/);
  if (spaceDel && method === "DELETE") {
    ensureSpaces();
    const sp = db.spaces.find((x) => x.id === spaceDel[1]);
    if (!sp) return fail(res, 404, "Compte introuvable");
    if (sp.ownerId !== user.id && user.role !== "admin") return fail(res, 403, "Action réservée au propriétaire");
    db.spaces = db.spaces.filter((x) => x.id !== sp.id);
    saveDb(); broadcast();
    return json(res, 200, { ok: true, state: stateFor(user.id) });
  }

  if (p === "/api/me" && method === "DELETE") {
    if (user.role === "admin") return fail(res, 400, "Le compte administrateur est protégé");
    deleteUserDeep(user.id);
    saveDb(); broadcast();
    return json(res, 200, { ok: true });
  }

  if (p === "/api/me" && method === "GET") {
    return json(res, 200, { user: Object.assign(publicUser(user), { phone: user.phone, birth: user.birth }) });
  }

  if (p === "/api/state" && method === "GET") {
    return json(res, 200, stateFor(user.id));
  }

  if (p === "/api/logout" && method === "POST") {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : url.searchParams.get("token");
    if (token && db.sessions[token]) { delete db.sessions[token]; saveDb(); }
    return json(res, 200, { ok: true });
  }

  if (p === "/api/payments/providers" && method === "GET") {
    return json(res, 200, {
      card: { enabled: CARD_ENABLED, demo: CARD_DEMO, currency: "usd", rate: USD_RATE || null }
    });
  }

  if (p === "/api/payments/checkout" && method === "POST") {
    if (!CARD_ENABLED) return fail(res, 503, "Paiement carte non configuré (clé Stripe et taux USD manquants)");
    const body = await readBody(req);
    const order = db.orders.find((o) => o.id === String(body.orderId || "") && o.buyerId === user.id);
    if (!order) return fail(res, 404, "Commande introuvable");
    if (order.payment && order.payment.status === "paid") return fail(res, 400, "Commande déjà payée");
    const cents = Math.max(50, Math.round((order.amount / USD_RATE) * 100));
    if (CARD_DEMO) {
      const payment = { id: uid("pay"), userId: user.id, orderId: order.id, provider: "demo", cents, status: "pending", at: now() };
      db.payments = db.payments || [];
      db.payments.push(payment);
      saveDb();
      return json(res, 200, { url: "/payments/demo?ref=" + payment.id, demo: true, cents: cents, usd: (cents / 100).toFixed(2) });
    }
    const params = new URLSearchParams();
    params.set("mode", "payment");
    params.set("payment_method_types[0]", "card");
    params.set("client_reference_id", order.id);
    params.set("success_url", PUBLIC_URL + "/payments/return?session_id={CHECKOUT_SESSION_ID}");
    params.set("cancel_url", PUBLIC_URL + "/?payment=cancel");
    params.set("metadata[orderId]", order.id);
    params.set("metadata[userId]", user.id);
    params.set("line_items[0][quantity]", "1");
    params.set("line_items[0][price_data][currency]", "usd");
    params.set("line_items[0][price_data][unit_amount]", String(cents));
    params.set("line_items[0][price_data][product_data][name]", order.title.slice(0, 120));
    let data;
    try {
      const stripeRes = await fetch(STRIPE_API + "/v1/checkout/sessions", {
        method: "POST",
        headers: { authorization: "Bearer " + STRIPE_KEY, "content-type": "application/x-www-form-urlencoded" },
        body: params.toString()
      });
      data = await stripeRes.json();
      if (!stripeRes.ok) return fail(res, 502, (data.error && data.error.message) || "Stripe indisponible");
    } catch (e) {
      return fail(res, 502, "Impossible de joindre Stripe");
    }
    db.payments = db.payments || [];
    db.payments.push({ id: uid("pay"), userId: user.id, orderId: order.id, provider: "stripe", sessionId: data.id, cents, status: "pending", at: now() });
    saveDb();
    return json(res, 200, { url: data.url, cents: cents, usd: (cents / 100).toFixed(2) });
  }

  if (p === "/api/upload" && method === "POST") {
    const type = String(req.headers["content-type"] || "").split(";")[0].trim();
    const map = {
      "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif", "image/heic": ".heic", "image/heif": ".heif",
      "video/mp4": ".mp4", "video/webm": ".webm", "video/quicktime": ".mov",
      "audio/webm": ".weba", "audio/mp4": ".m4a", "audio/mpeg": ".mp3",
      "audio/ogg": ".ogg", "audio/wav": ".wav", "audio/x-m4a": ".m4a", "audio/aac": ".aac"
    };
    const ext = map[type];
    if (!ext) return fail(res, 415, "Format non supporté (images, vidéos, audio)");
    const name = uid("f") + ext;
    let size = 0;
    try {
      size = await writeToFile(req, path.join(UPLOAD_DIR, name), UPLOAD_MAX);
    } catch (e) {
      fail(res, 413, e.message || "Envoi impossible");
      setTimeout(() => { try { req.destroy(); } catch (err) {} }, 150);
      return;
    }
    if (!size) return fail(res, 400, "Fichier vide");
    const localPath = path.join(UPLOAD_DIR, name);
    let url = "/uploads/" + name;
    if (REMOTE) {
      try {
        url = await sbStore(localPath, name, type);
      } catch (e) {
        /* jamais de repli silencieux : un fichier local disparaîtrait au redémarrage */
        console.error("[Supabase] envoi du fichier impossible : " + e.message);
        try { fs.unlinkSync(localPath); } catch (err) {}
        const tooBig = /413|too large|EntityTooLarge|maximum allowed/i.test(e.message || "");
        return fail(res, tooBig ? 413 : 502, tooBig
          ? "Fichier trop lourd pour le stockage permanent (50 Mo maximum par fichier). Réduis la vidéo puis réessaie."
          : "Le stockage permanent a refusé le fichier : " + String(e.message || "").slice(0, 120));
      }
    }
    return json(res, 201, {
      url: url,
      type: /\.(mp4|webm|mov)$/.test(ext) ? "video" : (/\.(weba|m4a|mp3|ogg|wav|aac)$/.test(ext) ? "audio" : "image"),
      size: size,
      storage: REMOTE && url.indexOf(SB_PUBLIC) === 0 ? "supabase" : "local"
    });
  }

  if (p === "/api/stories" && method === "POST") {
    const body = await readBody(req);
    const media = cleanMedia(body.media);
    if (!media) return fail(res, 400, "Photo requise pour une story");
    db.stories.unshift({
      id: uid("s"), by: user.id, caption: clamp(body.caption, 120),
      art: "dance", seed: 1, media: media, createdAt: now()
    });
    saveDb(); broadcast();
    return json(res, 201, { state: stateFor(user.id) });
  }

  if (p === "/api/wallet/topup" && method === "POST") {
    const body = await readBody(req);
    const amount = Math.round(Number(body.amount) || 0);
    if (amount < 500 || amount > 1000000) return fail(res, 400, "Montant entre 500 et 1 000 000 FC");
    user.wallet = (user.wallet || 0) + amount;
    db.transactions.push({ id: uid("t"), userId: user.id, type: "topup", label: "Rechargement (démo)", amount, at: now() });
    saveDb(); broadcast();
    return json(res, 200, { state: stateFor(user.id) });
  }

  if (p === "/api/signal" && method === "POST") {
    const body = await readBody(req);
    const to = String(body.to || "");
    if (!userById(to)) return fail(res, 404, "Contact introuvable");
    if (["offer", "answer", "ice", "end", "decline"].indexOf(body.type) === -1) return fail(res, 400, "Signal invalide");
    pruneSignals();
    const msg = { id: signalSeq++, from: user.id, to, type: body.type, data: body.data || null, at: now() };
    signals.push(msg);
    return json(res, 201, { id: msg.id });
  }

  if (p === "/api/signal" && method === "GET") {
    pruneSignals();
    const since = Number(url.searchParams.get("since") || 0);
    return json(res, 200, {
      messages: signals.filter((x) => x.to === user.id && x.id > since),
      last: signalSeq - 1
    });
  }

  if (p === "/api/posts" && method === "POST") {
    const body = await readBody(req);
    const kind = ["text", "product", "dish", "photo"].indexOf(body.kind) > -1 ? body.kind : "text";
    const text = clamp(body.text, 800).trim();
    const title = clamp(body.title, 120).trim();
    if (!text && !title) return fail(res, 400, "Publication vide");
    const price = Math.max(0, Math.min(99999999, Number(body.price) || 0));
    const media = cleanMedia(body.media);
    const post = {
      id: uid("p"), by: user.id, kind, text, title: title || undefined, price: price || undefined,
      art: body.art || (kind === "dish" ? "food" : kind === "product" ? "market" : "city"),
      seed: Number(body.seed) || (db.posts.length + 1),
      place: clamp(body.place, 80).trim() || (user.place || user.city || undefined),
      baseLikes: 0, baseComments: 0, baseShares: 0, createdAt: now(), media,
      likes: [], comments: [], saves: []
    };
    db.posts.unshift(post);
    if (kind === "product" && title) {
      db.products.unshift({
        id: uid("pr"), name: title, price, seller: user.name, commune: user.commune || user.city,
        art: post.art, seed: post.seed, media, cat: clamp(body.cat, 30) || "Autre", ownerId: user.id
      });
    }
    if (kind === "dish" && title) {
      db.dishes.unshift({
        id: uid("d"), name: title, price, seller: user.name, commune: user.commune || user.city,
        prep: "30 min", art: "food", seed: post.seed, media, ownerId: user.id
      });
    }
    saveDb(); broadcast();
    return json(res, 201, { post: mapPost(post, user.id), state: stateFor(user.id) });
  }

  let m = p.match(/^\/api\/posts\/([^/]+)\/(like|save|comment)$/);
  if (m && method === "POST") {
    const post = db.posts.find((x) => x.id === m[1]);
    if (!post) return fail(res, 404, "Publication introuvable");
    post.likes = post.likes || [];
    post.saves = post.saves || [];
    post.comments = post.comments || [];
    if (m[2] === "like") {
      const i = post.likes.indexOf(user.id);
      if (i > -1) post.likes.splice(i, 1); else post.likes.push(user.id);
    } else if (m[2] === "save") {
      const i = post.saves.indexOf(user.id);
      if (i > -1) post.saves.splice(i, 1); else post.saves.push(user.id);
    } else {
      const body = await readBody(req);
      const text = clamp(body.text, 400).trim();
      if (!text) return fail(res, 400, "Commentaire vide");
      post.comments.push({ id: uid("c"), by: user.id, text, at: now() });
      if (post.comments.length > 300) post.comments = post.comments.slice(-300);
    }
    saveDb(); broadcast();
    return json(res, 200, { post: mapPost(post, user.id), state: stateFor(user.id) });
  }

  if (p === "/api/orders" && method === "POST") {
    const body = await readBody(req);
    const title = clamp(body.title, 120).trim();
    const amount = Math.max(0, Math.min(99999999, Number(body.amount) || 0));
    if (!title) return fail(res, 400, "Titre manquant");
    const seller = body.sellerId ? userById(body.sellerId) : userByName(body.sellerName);
    if (seller && seller.id === user.id) return fail(res, 400, "Tu ne peux pas commander chez toi");
    const method = body.payment === "wallet" ? "wallet" : "cash";
    if (method === "wallet" && (user.wallet || 0) < amount) return fail(res, 400, "Solde insuffisant");
    const order = {
      id: uid("o"), buyerId: user.id, sellerId: seller ? seller.id : null,
      sellerName: clamp(body.sellerName, 60) || (seller ? seller.name : "ProMixte"),
      kind: ["dish", "product", "ride"].indexOf(body.kind) > -1 ? body.kind : "product",
      title, detail: clamp(body.detail, 160), amount,
      art: body.art || "market", seed: Number(body.seed) || 1,
      status: body.kind === "ride" ? "Recherche d'un moto" : body.kind === "dish" ? "En préparation" : "À livrer",
      createdAt: now()
    };
    const payErr = payOrder(order, method, user);
    if (payErr) return fail(res, 400, payErr);
    db.orders.unshift(order);
    saveDb(); broadcast();
    return json(res, 201, { order: mapOrder(order), state: stateFor(user.id) });
  }

  m = p.match(/^\/api\/orders\/([^/]+)\/pay$/);
  if (m && method === "POST") {
    const body = await readBody(req);
    const order = db.orders.find((o) => o.id === m[1] && o.buyerId === user.id);
    if (!order) return fail(res, 404, "Commande introuvable");
    if (order.payment && order.payment.status === "paid") return fail(res, 400, "Commande déjà payée");
    const err = payOrder(order, body.method === "wallet" ? "wallet" : "cash", user);
    if (err) return fail(res, 400, err);
    saveDb(); broadcast();
    return json(res, 200, { state: stateFor(user.id) });
  }

  if (p === "/api/challenges" && method === "POST") {
    const body = await readBody(req);
    const name = clamp(body.name, 80).trim();
    const kind = ["musique", "humour", "danse", "autre"].indexOf(String(body.kind)) > -1 ? String(body.kind) : "musique";
    const about = clamp(body.about, 300).trim();
    const prize = Math.max(0, Math.round(Number(body.prize) || 0));
    const days = Math.max(1, Math.min(30, Math.round(Number(body.days) || 7)));
    if (name.length < 3) return fail(res, 400, "Nom du défi : 3 caractères minimum");
    db.challenges = db.challenges || [];
    const ends = new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
    const ch = { id: uid("ch"), real: true, by: user.id, name, kind, about, prize, ends, status: "open", entries: [], at: now() };
    db.challenges.unshift(ch);
    saveDb(); broadcast();
    return json(res, 201, { challenge: { id: ch.id } });
  }

  const chJoin = p.match(/^\/api\/challenges\/([^/]+)\/join$/);
  if (chJoin && method === "POST") {
    const ch = (db.challenges || []).find((c) => c.id === chJoin[1] && c.real);
    if (!ch) return fail(res, 404, "Défi introuvable");
    if (ch.status !== "open") return fail(res, 409, "Ce défi est terminé");
    ch.entries = ch.entries || [];
    if (ch.entries.some((e) => e.by === user.id)) return fail(res, 409, "Tu participes déjà");
    const body = await readBody(req);
    const media = typeof body.media === "string" ? uploadRef(body.media) : null;
    const entry = { id: uid("en"), by: user.id, name: user.name, media, at: now() };
    ch.entries.push(entry);
    saveDb(); broadcast();
    return json(res, 201, { entry: { id: entry.id } });
  }

  const chVote = p.match(/^\/api\/challenges\/([^/]+)\/vote$/);
  if (chVote && method === "POST") {
    const ch = (db.challenges || []).find((c) => c.id === chVote[1] && c.real);
    if (!ch) return fail(res, 404, "Défi introuvable");
    if (ch.status !== "open") return fail(res, 409, "Votes clos");
    const body = await readBody(req);
    const entryId = String(body.entry || "");
    if (!(ch.entries || []).some((e) => e.id === entryId)) return fail(res, 404, "Candidat introuvable");
    db.votes = db.votes || [];
    if (db.votes.some((v) => v.challengeId === ch.id && v.by === user.id)) return fail(res, 409, "Tu as déjà voté");
    db.votes.push({ id: uid("vt"), challengeId: ch.id, entryId, by: user.id, at: now() });
    saveDb(); broadcast();
    return json(res, 201, { ok: true });
  }

  const chClose = p.match(/^\/api\/challenges\/([^/]+)\/close$/);
  if (chClose && method === "POST") {
    const ch = (db.challenges || []).find((c) => c.id === chClose[1] && c.real);
    if (!ch) return fail(res, 404, "Défi introuvable");
    if (ch.by !== user.id && user.role !== "admin") return fail(res, 403, "Réservé à l'organisateur");
    const tally = (ch.entries || []).map((e) => ({
      id: e.id, n: (db.votes || []).filter((v) => v.challengeId === ch.id && v.entryId === e.id).length
    })).sort((a, b) => b.n - a.n);
    if (!tally.length) return fail(res, 400, "Aucun candidat");
    ch.status = "closed";
    ch.winnerId = tally[0].id;
    ch.closedAt = now();
    saveDb(); broadcast();
    return json(res, 200, { winnerId: ch.winnerId });
  }

  if (p === "/api/rides" && method === "POST") {
    const body = await readBody(req);
    const from = clamp(body.from, 80).trim();
    const to = clamp(body.to, 80).trim();
    const phone = clamp(body.phone, 25).trim() || user.phone;
    const shLat = Number(body.lat) || null;
    const shLng = Number(body.lng) || null;
    const note = clamp(body.note, 200).trim();
    const price = Math.max(0, Math.round(Number(body.price) || 0));
    if (from.length < 2 || to.length < 2) return fail(res, 400, "Indique le départ et l'arrivée");
    db.rides = db.rides || [];
    const lat = Number(body.lat) || null;
    const lng = Number(body.lng) || null;
    const ride = { id: uid("rd"), by: user.id, from, to, phone, note, price, lat, lng, status: "open", at: now() };
    db.rides.push(ride);
    saveDb(); broadcast();
    return json(res, 201, { ride: { id: ride.id } });
  }

  if (p.startsWith("/api/rides/") && method === "POST") {
    const id = p.slice("/api/rides/".length).replace("/accept", "");
    const ride = (db.rides || []).find((r) => r.id === id);
    if (!ride) return fail(res, 404, "Course introuvable");
    if (ride.by === user.id) return fail(res, 400, "C'est ta propre course");
    ride.acceptedBy = user.id;
    ride.status = "accepted";
    saveDb(); broadcast();
    return json(res, 200, { ok: true });
  }

  if (p === "/api/shop" && method === "POST") {
    const body = await readBody(req);
    const name = clamp(body.name, 60).trim();
    const about = clamp(body.about, 300).trim();
    const photo = typeof body.photo === "string" ? uploadRef(body.photo) : null;
    if (name.length < 3) return fail(res, 400, "Nom de la boutique : 3 caractères minimum");
    db.shops = db.shops || [];
    if (db.shops.some((x) => x.ownerId === user.id)) return fail(res, 409, "Tu as déjà une boutique");
    const type = ["boutique", "restaurant", "chauffeur"].indexOf(String(body.type || "")) > -1 ? String(body.type) : "boutique";
    const phone = clamp(body.phone, 25).trim() || user.phone;
    const shLat = Number(body.lat) || null;
    const shLng = Number(body.lng) || null;
    const shop = { id: uid("sh"), ownerId: user.id, name, about, photo, type, phone, lat: shLat, lng: shLng, at: now() };
    if (body.replace && db.shops.some((x) => x.ownerId === user.id)) {
      const old = db.shops.find((x) => x.ownerId === user.id);
      Object.assign(old, { name, about, photo, type, phone });
      saveDb(); broadcast();
      return json(res, 200, { shop: old });
    }
    db.shops.push(shop);
    saveDb(); broadcast();
    return json(res, 201, { shop });
  }

  if (p === "/api/products" && method === "POST") {
    const body = await readBody(req);
    const name = clamp(body.name, 80).trim();
    const price = Math.max(0, Math.round(Number(body.price) || 0));
    const cat = clamp(body.cat, 30).trim() || "Divers";
    const about = clamp(body.about, 500).trim();
    const stock = Math.max(0, Math.min(9999, Math.round(Number(body.stock) || 0)));
    const photo = typeof body.photo === "string" ? uploadRef(body.photo) : null;
    if (name.length < 3) return fail(res, 400, "Nom de l'article : 3 caractères minimum");
    if (price <= 0) return fail(res, 400, "Prix invalide");
    const shop = (db.shops || []).find((x) => x.ownerId === user.id);
    const product = {
      id: uid("pr"), name, price, cat, about, stock,
      media: photo ? { url: photo, type: "image" } : null,
      ownerId: user.id, shopId: shop ? shop.id : null,
      seller: user.name, commune: user.commune || "", at: now()
    };
    db.products.push(product);
    saveDb(); broadcast();
    return json(res, 201, { product: { id: product.id, name, price, cat } });
  }

  if (p === "/api/dishes" && method === "POST") {
    const body = await readBody(req);
    const name = clamp(body.name, 80).trim();
    const price = Math.max(0, Math.round(Number(body.price) || 0));
    const prep = clamp(body.prep, 30).trim() || "20 min";
    const photo = typeof body.photo === "string" ? uploadRef(body.photo) : null;
    if (name.length < 3) return fail(res, 400, "Nom du plat : 3 caractères minimum");
    if (price <= 0) return fail(res, 400, "Prix invalide");
    const shop = (db.shops || []).find((x) => x.ownerId === user.id);
    const dish = {
      id: uid("dsh"), name, price, prep,
      media: photo ? { url: photo, type: "image" } : null,
      ownerId: user.id, shopId: shop ? shop.id : null,
      seller: user.name, commune: user.commune || "", at: now()
    };
    db.dishes.push(dish);
    saveDb(); broadcast();
    return json(res, 201, { dish: { id: dish.id } });
  }

  if (p.startsWith("/api/products/") && method === "DELETE") {
    const id = p.slice("/api/products/".length);
    const i = db.products.findIndex((x) => x.id === id);
    if (i < 0) return fail(res, 404, "Article introuvable");
    if (db.products[i].ownerId !== user.id) return fail(res, 403, "Cet article ne t'appartient pas");
    db.products.splice(i, 1);
    saveDb(); broadcast();
    return json(res, 200, { ok: true });
  }

  if (p === "/api/messages" && method === "POST") {
    const body = await readBody(req);
    const to = String(body.to || "");
    const text = clamp(body.text, 1000).trim();
    const rawAudio = typeof body.audio === "string" ? uploadRef(body.audio) : null;
    const duration = Math.max(0, Math.min(600, Number(body.duration) || 0));
    if (!userById(to)) return fail(res, 404, "Destinataire introuvable");
    if (!text && !rawAudio) return fail(res, 400, "Message vide");
    const message = { id: uid("m"), from: user.id, to, text, at: now(), read: false };
    if (rawAudio) message.audio = { url: rawAudio, duration: Math.round(duration) };
    db.messages.push(message);
    saveDb(); broadcast();
    return json(res, 201, { message: { by: "me", text, t: hhmm(message.at) } });
  }

  if (p === "/api/read" && method === "POST") {
    const body = await readBody(req);
    const other = String(body.userId || "");
    let changed = false;
    db.messages.forEach((msg) => {
      if (msg.from === other && msg.to === user.id && !msg.read) { msg.read = true; changed = true; }
    });
    if (changed) { saveDb(); broadcast(); }
    return json(res, 200, { ok: true });
  }

  if (p === "/api/notifications/read" && method === "POST") {
    db.notifRead = db.notifRead || {};
    db.notifRead[user.id] = now();
    saveDb();
    return json(res, 200, { ok: true });
  }

  if (p === "/api/typing" && method === "POST") {
    const body = await readBody(req);
    const to = String(body.to || "");
    if (!userById(to)) return json(res, 200, { ok: true });
    sendTo(to, "typing", { from: user.id, kind: body.kind === "audio" ? "audio" : "text" });
    return json(res, 200, { ok: true });
  }

  if (p === "/api/password" && method === "POST") {
    const body = await readBody(req);
    const current = String(body.current || "");
    const next = String(body.password || "");
    if (!sameHex(hashPassword(current, user.salt), user.passHash)) return fail(res, 401, "Mot de passe actuel incorrect");
    if (next.length < 6) return fail(res, 400, "Nouveau mot de passe : 6 caractères minimum");
    user.salt = newSalt();
    user.passHash = hashPassword(next, user.salt);
    const header = req.headers.authorization || "";
    const keep = header.startsWith("Bearer ") ? header.slice(7) : null;
    Object.keys(db.sessions).forEach((t) => {
      if (t !== keep && db.sessions[t].userId === user.id) delete db.sessions[t];
    });
    saveDb();
    return json(res, 200, { ok: true });
  }

  if (p === "/api/profile" && method === "POST") {
    const body = await readBody(req);
    const name = clamp(body.name, 40).trim();
    if (name.length < 2) return fail(res, 400, "Nom invalide");
    let handle = clamp(body.handle, 30).trim().replace(/^@/, "").replace(/[^a-zA-Z0-9._-]/g, "");
    if (!handle) handle = user.handle;
    if (db.users.some((u) => u.id !== user.id && u.handle.toLowerCase() === handle.toLowerCase())) {
      return fail(res, 409, "Ce nom d'utilisateur est déjà pris");
    }
    const email = String(body.email || user.email || "").trim().toLowerCase();
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail(res, 400, "E-mail invalide");
    if (email && db.users.some((u) => u.id !== user.id && u.email && u.email.toLowerCase() === email)) {
      return fail(res, 409, "Cet e-mail est déjà utilisé");
    }
    user.firstName = clamp(body.firstName, 40).trim() || user.firstName;
    user.lastName = clamp(body.lastName, 40).trim() || user.lastName;
    user.name = (user.firstName + " " + user.lastName).trim() || name;
    user.handle = handle;
    user.bio = clamp(body.bio, 200);
    user.phone = digits(body.phone) || user.phone;
    user.email = email || user.email;
    user.city = clamp(body.city, 40) || user.city;
    user.country = clamp(body.country, 40) || user.country;
    user.commune = clamp(body.commune, 40) || user.commune;
    user.address = clamp(body.address, 120) || user.address;
    user.birth = clamp(body.birth, 40) || user.birth;
    if (body.photo !== undefined) user.photo = uploadRef(body.photo);
    saveDb(); broadcast();
    return json(res, 200, { state: stateFor(user.id) });
  }

  m = p.match(/^\/api\/follow\/([^/]+)$/);
  if (m && method === "POST") {
    if (!userById(m[1])) return fail(res, 404, "Compte introuvable");
    if (m[1] === user.id) return fail(res, 400, "Impossible de se suivre soi-même");
    const i = db.follows.findIndex((f) => f.from === user.id && f.to === m[1]);
    if (i > -1) db.follows.splice(i, 1); else db.follows.push({ from: user.id, to: m[1] });
    saveDb(); broadcast();
    return json(res, 200, { state: stateFor(user.id) });
  }

  if (p === "/api/calls" && method === "POST") {
    const body = await readBody(req);
    const to = userById(String(body.to || ""));
    if (!to) return fail(res, 404, "Contact introuvable");
    db.calls.push({ id: uid("ca"), from: user.id, to: to.id, mode: body.mode === "video" ? "video" : "audio", dir: body.dir || "out", at: now() });
    saveDb();
    return json(res, 201, { ok: true });
  }

  if (p === "/api/me" && method === "DELETE") {
    db.users = db.users.filter((u) => u.id !== user.id);
    db.posts = db.posts.filter((x) => x.by !== user.id);
    db.messages = db.messages.filter((x) => x.from !== user.id && x.to !== user.id);
    db.follows = db.follows.filter((f) => f.from !== user.id && f.to !== user.id);
    db.orders = db.orders.filter((o) => o.buyerId !== user.id);
    Object.keys(db.sessions).forEach((t) => { if (db.sessions[t].userId === user.id) delete db.sessions[t]; });
    saveDb(); broadcast();
    return json(res, 200, { ok: true });
  }

  return fail(res, 404, "Route inconnue");
}

async function handleStripeWebhook(req, res) {
  if (!STRIPE_WEBHOOK_SECRET) return fail(res, 503, "Webhook Stripe non configuré");
  const raw = await readRaw(req, 1024 * 1024);
  const payload = raw.toString("utf8");
  if (!verifyStripeSignature(payload, req.headers["stripe-signature"], STRIPE_WEBHOOK_SECRET)) {
    return fail(res, 400, "Signature Stripe invalide");
  }
  let event;
  try { event = JSON.parse(payload); } catch (e) { return fail(res, 400, "JSON invalide"); }
  if (event.type === "checkout.session.completed") {
    const session = event.data && event.data.object ? event.data.object : {};
    if (session.payment_status === "paid" && session.metadata && session.metadata.orderId) {
      markOrderPaid(session.metadata.orderId, session.id, "stripe");
    }
  }
  return json(res, 200, { received: true });
}

function serveFile(req, res, file, longCache) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return notFound(res);
    const type = MIME[path.extname(file).toLowerCase()] || "application/octet-stream";
    const base = {
      "content-type": type,
      "accept-ranges": "bytes",
      "cache-control": longCache ? "public, max-age=31536000, immutable" : "no-store"
    };
    const range = req.headers.range;
    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
      if (m) {
        let start = m[1] === "" ? null : Number(m[1]);
        let end = m[2] === "" ? null : Number(m[2]);
        if (start === null && end !== null) { start = Math.max(0, st.size - end); end = st.size - 1; }
        if (start !== null && end === null) end = st.size - 1;
        if (start === null) { start = 0; end = st.size - 1; }
        if (start > end || start >= st.size) {
          res.writeHead(416, { "content-range": "bytes */" + st.size });
          return res.end();
        }
        res.writeHead(206, Object.assign({}, base, {
          "content-length": end - start + 1,
          "content-range": "bytes " + start + "-" + end + "/" + st.size
        }));
        const stream = fs.createReadStream(file, { start: start, end: end });
        stream.on("error", () => res.end());
        return stream.pipe(res);
      }
    }
    res.writeHead(200, Object.assign({}, base, { "content-length": st.size }));
    const stream = fs.createReadStream(file);
    stream.on("error", () => res.end());
    stream.pipe(res);
  });
}
/* Fichiers jamais servis par le serveur, même s'ils sont à la racine du dépôt. */
const PRIVATE_FILES = /^(server\.js|package(-lock)?\.json|render[^/]*\.ya?ml|README[^/]*|Dockerfile|.*\.md|\..*)$/i;
function serveStatic(req, res, pathname) {
  let rel = pathname === "/" ? "index.html" : decodeURIComponent(pathname.slice(1));
  if (rel.indexOf("uploads/") === 0) {
    const name = path.basename(rel);
    if (!/^[A-Za-z0-9._-]+$/.test(name)) return notFound(res);
    return serveFile(req, res, path.join(UPLOAD_DIR, name), true);
  }
  if (PRIVATE_FILES.test(rel) || /^(data|node_modules|test|tools)(\/|$)/.test(rel)) return notFound(res);
  /* 1) dossier public/ (version regroupée) 2) racine du dépôt (fichiers à plat) */
  const inPublic = path.join(PUBLIC_DIR, path.normalize(rel));
  if (fs.existsSync(inPublic) && fs.statSync(inPublic).isFile()) return serveFile(req, res, inPublic, false);
  const atRoot = path.join(__dirname, path.normalize(rel));
  if (!atRoot.startsWith(__dirname)) return notFound(res);
  if (fs.existsSync(atRoot) && fs.statSync(atRoot).isFile()) return serveFile(req, res, atRoot, false);
  /* 3) version mono-fichier : ressources embarquées dans le .js */
  if (typeof EMBEDDED !== "undefined" && EMBEDDED[rel]) {
    const buf = Buffer.from(EMBEDDED[rel], "base64");
    res.writeHead(200, {
      "content-type": MIME[path.extname(rel)] || "application/octet-stream",
      "content-length": buf.length,
      "cache-control": "public, max-age=120"
    });
    return res.end(buf);
  }
  return notFound(res);
}
function notFound(res) {
  res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
  res.end("Introuvable");
}


/* ---------------- géocodage inverse : ville + pays ---------------- */
const geoCache = new Map();
const ttsCache = new Map();
let regionNames = null;
try { regionNames = new Intl.DisplayNames(["fr"], { type: "region" }); } catch (e) { regionNames = null; }

function countryLabel(code, fallback) {
  const cc = String(code || "").toUpperCase();
  if (cc.length === 2 && regionNames) {
    try { const n = regionNames.of(cc); if (n) return n; } catch (e) {}
  }
  return fallback || "";
}

function cleanCity(v) {
  return String(v || "")
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/^ville\s+de\s+/i, "")
    .replace(/\s+(county|city|province|district)$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

/* Ville réelle + pays. Source unique : OpenStreetMap (Nominatim), la plus fiable ici.
   On remonte au niveau "ville" et non au quartier/commune. */
async function reverseGeo(lat, lon) {
  const key = Number(lat).toFixed(4) + "," + Number(lon).toFixed(4);
  if (geoCache.has(key)) return geoCache.get(key);
  const r = await fetch("https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&addressdetails=1&accept-language=fr&lat=" + lat + "&lon=" + lon, {
    headers: { "user-agent": "ProMixte/9.6 (+https://promixte.onrender.com)", accept: "application/json" }
  });
  if (!r.ok) throw new Error("géocodage " + r.status);
  const d = await r.json();
  const a = d.address || {};
  const city = cleanCity(a.municipality) || cleanCity(a.county) || cleanCity(a.city) || cleanCity(a.town) || cleanCity(a.village) || cleanCity(a.state) || "";
  const cc = String(a.country_code || "").toUpperCase();
  const country = countryLabel(cc, a.country);
  const out = {
    city, region: cleanCity(a.state || ""), country, countryCode: cc,
    label: [city, country].filter(Boolean).join(", "), source: "osm"
  };
  if (!out.label) throw new Error("géocodage vide");
  if (geoCache.size > 800) geoCache.clear();
  geoCache.set(key, out);
  return out;
}

function createServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://" + (req.headers.host || "localhost"));
    try {
      const hUrl = req.headers["x-sb-url"];
      const hKey = req.headers["x-sb-key"];
      if (hUrl && hKey && (!REMOTE || !remoteLoaded)) {
        try { await applySbConfig(hUrl, hKey, req.headers["x-sb-bucket"]); } catch (e) {}
      }
      await storageReady;
      if (REMOTE && !remoteLoaded && String(req.headers.authorization || "").startsWith("Bearer ")) {
        return fail(res, 503, "Synchronisation du compte en cours, réessaie dans un instant");
      }
      if (req.method === "OPTIONS") {
        res.writeHead(204, {
          "access-control-allow-origin": "*",
          "access-control-allow-headers": "content-type, authorization",
          "access-control-allow-methods": "GET, POST, DELETE, OPTIONS"
        });
        return res.end();
      }
      if (url.pathname === "/api/events") {
        const user = authUser(req, url);
        if (!user) return fail(res, 401, "Connexion requise");
        res.writeHead(200, {
          "content-type": "text/event-stream; charset=utf-8",
          "cache-control": "no-cache, no-transform",
          connection: "keep-alive",
          "access-control-allow-origin": "*"
        });
        res.write("retry: 3000\n\n");
        res.write("event: ready\ndata: {}\n\n");
        clients.set(res, user.id);
        req.on("close", () => clients.delete(res));
        return;
      }
      if (url.pathname === "/api/payments/webhook" && req.method === "POST") {
        return await handleStripeWebhook(req, res);
      }
      if (url.pathname === "/payments/demo" && req.method === "GET") {
        if (!CARD_DEMO) return redirect(res, "/?payment=error");
        const ref = url.searchParams.get("ref") || "";
        const payment = (db.payments || []).find((x) => x.id === ref);
        if (!payment) return redirect(res, "/?payment=error");
        const order = db.orders.find((o) => o.id === payment.orderId);
        if (!order) return redirect(res, "/?payment=error");
        const amount = (payment.cents / 100).toFixed(2);
        res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
        res.end(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Paiement test — ProMixte</title>
        <style>body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;background:#0b1230;display:grid;place-items:center;min-height:100dvh}
        .box{background:#fff;max-width:420px;width:calc(100% - 32px);border-radius:22px;padding:22px;box-shadow:0 20px 50px rgba(0,0,0,.4)}
        .tag{display:inline-block;background:#fde68a;color:#7c4a00;font-weight:700;font-size:12px;padding:5px 10px;border-radius:999px}
        h1{font-size:20px;margin:14px 0 4px}p{color:#5b6580;font-size:14px;margin:6px 0}
        .amt{font-size:28px;font-weight:800;margin:16px 0 4px}
        .btn{display:block;text-align:center;background:#1e3bf0;color:#fff;text-decoration:none;font-weight:700;padding:15px;border-radius:14px;margin-top:18px}
        .cancel{display:block;text-align:center;color:#6b7691;font-size:13px;margin-top:12px;text-decoration:none}
        .note{font-size:12px;color:#6b7691;margin-top:16px;border-top:1px solid #eef1f8;padding-top:12px}</style></head><body>
        <div class="box"><span class="tag">MODE TEST — AUCUN ARGENT RÉEL</span>
        <h1>${escapeHtml(order.title)}</h1><p>Commande ${escapeHtml(order.id)}</p>
        <div class="amt">$${amount} USD</div><p>${escapeHtml(String(order.amount))} FC (taux de démonstration)</p>
        <a class="btn" href="/payments/demo/confirm?ref=${encodeURIComponent(payment.id)}">Payer en mode test</a>
        <a class="cancel" href="/?payment=cancel">Annuler</a>
        <div class="note">Ce mode est activé par PAYMENTS_DEMO=1. Il ne contacte pas Stripe, ne demande aucune carte et ne débite rien. Pour encaisser réellement, renseignez STRIPE_SECRET_KEY.</div></div></body></html>`);
        return;
      }
      if (url.pathname === "/payments/demo/confirm" && req.method === "GET") {
        if (!CARD_DEMO) return redirect(res, "/?payment=error");
        const payment = (db.payments || []).find((x) => x.id === (url.searchParams.get("ref") || ""));
        if (!payment) return redirect(res, "/?payment=error");
        markOrderPaid(payment.orderId, payment.id, "demo");
        payment.status = "paid"; saveDb();
        return redirect(res, "/?payment=success");
      }
      if (url.pathname === "/payments/return") {
        const sessionId = url.searchParams.get("session_id");
        if (!sessionId || !CARD_ENABLED) return redirect(res, "/?payment=error");
        try {
          const session = await stripeGet("/v1/checkout/sessions/" + encodeURIComponent(sessionId));
          if (session && session.payment_status === "paid" && session.metadata && session.metadata.orderId) {
            markOrderPaid(session.metadata.orderId, session.id, "stripe");
            return redirect(res, "/?payment=success");
          }
          return redirect(res, "/?payment=pending");
        } catch (e) {
          return redirect(res, "/?payment=error");
        }
      }
      if (url.pathname === "/reset") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
        res.end(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mise à jour — ProMixte</title></head>
        <body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;background:#f4f5fa;color:#0b1738;display:grid;place-items:center;min-height:100vh;margin:0">
        <div style="max-width:420px;padding:24px;text-align:center">
          <h1 style="font-size:20px">Mise à jour de ProMixte</h1>
          <p id="msg" style="color:#6b7691;font-size:14px">Nettoyage du cache et des anciennes données…</p>
          <a href="/" style="display:inline-block;margin-top:16px;background:#1e3bf0;color:#fff;text-decoration:none;padding:12px 18px;border-radius:12px;font-weight:700">Ouvrir l’application</a>
        </div>
        <script>
        (async function(){
          try { if ("serviceWorker" in navigator) { var rs = await navigator.serviceWorker.getRegistrations(); await Promise.all(rs.map(function(r){ return r.unregister(); })); } } catch (e) {}
          try { var ks = await caches.keys(); await Promise.all(ks.map(function(k){ return caches.delete(k); })); } catch (e) {}
          try { localStorage.clear(); sessionStorage.clear(); } catch (e) {}
          setTimeout(function(){ location.replace("/?reset=" + Date.now()); }, 600);
        })();
        </script></body></html>`);
        return;
      }
      if (url.pathname.startsWith("/api/") || url.pathname === "/code") return await handleApi(req, res, url);
      return serveStatic(req, res, url.pathname);
    } catch (err) {
      console.error(err);
      if (!res.headersSent) fail(res, 400, err.message || "Erreur serveur");
    }
  });
}

if (require.main === module) {
  createServer().listen(PORT, HOST, () => {
    console.log("ProMixte → http://localhost:" + PORT);
    console.log("Base : " + DB_PATH);
    console.log("Fichiers : " + UPLOAD_DIR);
    console.log("Envoi max : " + UPLOAD_MAX_MB + " Mo");
    if (REMOTE) console.log("[ProMixte] Base et fichiers : Supabase (" + sbUrlLive + ", bucket " + SB_BUCKET + ")");
    if (!PERSISTENT) {
      console.log("[ProMixte] ATTENTION : stockage local. Sur Render, la base et les fichiers sont effacés à chaque redéploiement ou mise en veille. Montez un disque et définissez PROMIXTE_DATA_DIR (ex. /var/data).");
    } else {
      console.log("[ProMixte] Stockage persistant activé : " + DATA_DIR);
    }
  });
}

module.exports = { createServer, dbPath: DB_PATH };
