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
const SB_URL = String(process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY || "";
const SB_BUCKET = process.env.SUPABASE_BUCKET || "promixte";
const REMOTE = !!(SB_URL && SB_KEY);
const SB_TABLE = SB_URL + "/rest/v1/promixte_state";
const SB_PUBLIC = SB_URL + "/storage/v1/object/public/" + SB_BUCKET + "/";
function sbHeaders(extra) {
  return Object.assign({ apikey: SB_KEY, authorization: "Bearer " + SB_KEY }, extra || {});
}
const STRIPE_KEY = process.env.STRIPE_SECRET_KEY || "";
const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || "";
const STRIPE_API = (process.env.STRIPE_API_BASE || "https://api.stripe.com").replace(/\/$/, "");
const USD_RATE = Number(process.env.PAY_USD_RATE || 0); // francs congolais pour 1 USD
const PUBLIC_URL = (process.env.PUBLIC_URL || ("http://localhost:" + PORT)).replace(/\/$/, "");
const DEMO_CARD = /^(1|true|yes)$/i.test(process.env.PAYMENTS_DEMO || "");
const CARD_ENABLED = (!!STRIPE_KEY || DEMO_CARD) && USD_RATE > 0;
const CARD_DEMO = !STRIPE_KEY && DEMO_CARD;
const UPLOAD_MAX = Number(process.env.PROMIXTE_UPLOAD_MAX || 120 * 1024 * 1024);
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
    phone: "", email: "", city: "Kinshasa", commune: "", address: "", birth: "",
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
    messages: [], orders: [], follows: [], transactions: [], calls: [],
    sessions: {}, payments: [], campaigns: [], audit: []
  };
}
function seed() { return emptyDb(); }

function migrateDb(d) {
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
async function initStorage() {
  if (!REMOTE) { db = loadDb(); return; }
  try {
    const remote = await sbGet();
    if (remote && Array.isArray(remote.users) && Array.isArray(remote.posts)) {
      db = migrateDb(remote);
      saveLocal();
      console.log("[Supabase] base distante chargée (" + db.users.length + " comptes)");
    } else {
      db = loadDb();
      await sbPut(db);
      console.log("[Supabase] base distante initialisée");
    }
  } catch (e) {
    console.error("[Supabase] " + e.message + " → utilisation du fichier local");
    sbLastError = e.message;
    db = loadDb();
  }
}
const storageReady = initStorage();

/* ---------------- diffusion temps réel ---------------- */
const clients = new Set();
let signalSeq = 1;
const signals = [];
function pruneSignals() {
  const cutoff = now() - 2 * 60000;
  for (let i = signals.length - 1; i >= 0; i--) if (signals[i].at < cutoff) signals.splice(i, 1);
  if (signals.length > 1000) signals.splice(0, signals.length - 1000);
}
function broadcast() {
  const payload = "event: update\ndata: {}\n\n";
  clients.forEach((res) => {
    try { res.write(payload); } catch (e) { clients.delete(res); }
  });
}
setInterval(() => {
  clients.forEach((res) => { try { res.write(": ping\n\n"); } catch (e) { clients.delete(res); } });
}, 25000).unref();

/* ---------------- vues ---------------- */
function publicUser(u) {
  return {
    id: u.id, name: u.name, handle: u.handle, bio: u.bio || "",
    city: u.city || "Kinshasa", commune: u.commune || "",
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
    art: p.art, seed: p.seed, media: p.media || null,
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
      threads[other].messages.push({ by: m.from === meId ? "me" : m.from, text: m.text, t: hhmm(m.at) });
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
  notifications.sort((a, b) => b.at - a.at);

  return {
    me: Object.assign(publicUser(me), {
      firstName: me.firstName || "", lastName: me.lastName || "",
      email: me.email || "", address: me.address || "",
      role: me.role || "user", status: me.status || "active",
      phone: me.phone, birth: me.birth, createdAt: me.createdAt,
      followers, following, likes: likesReceived,
      wallet: me.wallet || 0
    }),
    transactions: (db.transactions || []).filter((t) => t.userId === meId).slice(-20).reverse().map((t) => ({
      id: t.id, type: t.type, label: t.label, amount: t.amount, t: hhmm(t.at)
    })),
    people: db.users.filter((u) => u.id !== meId).map(publicUser),
    posts: db.posts.slice().sort((a, b) => b.createdAt - a.createdAt).map((p) => mapPost(p, meId)),
    reels: db.reels.map((r) => mapReel(r, meId)),
    stories: db.stories.filter((x) => !x.createdAt || now() - x.createdAt < 24 * 3600 * 1000),
    products: db.products.map((p) => ({
      id: p.id, name: p.name, price: p.price, cat: p.cat, art: p.art, seed: p.seed, media: p.media || null,
      seller: p.ownerId && userById(p.ownerId) ? userById(p.ownerId).name : p.seller,
      commune: p.commune, ownerId: p.ownerId || null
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
      id: n.id, by: n.by, type: n.type, text: n.text, t: relative(n.at)
    }))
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
  return { url: url, type: m.type === "video" ? "video" : "image", filter: filter, rotate: rotate };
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
  const target = SB_URL + "/storage/v1/object/" + SB_BUCKET + "/" + name;
  const res = await fetch(target, {
    method: "POST",
    headers: sbHeaders({ "content-type": type, "x-upsert": "true", "cache-control": "max-age=31536000" }),
    body: fs.createReadStream(localPath),
    duplex: "half"
  });
  if (!res.ok) throw new Error("Storage " + res.status +