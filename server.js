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
const DB_PATH = process.env.PROMIXTE_DB || path.join(__dirname, "data", "db.json");
const PUBLIC_DIR = path.join(__dirname, "public");
const UPLOAD_DIR = path.join(PUBLIC_DIR, "uploads");
const STRIPE_KEY = process.env.STRIPE_SECRET_KEY || "";
const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || "";
const STRIPE_API = (process.env.STRIPE_API_BASE || "https://api.stripe.com").replace(/\/$/, "");
const USD_RATE = Number(process.env.PAY_USD_RATE || 0); // francs congolais pour 1 USD
const PUBLIC_URL = (process.env.PUBLIC_URL || ("http://localhost:" + PORT)).replace(/\/$/, "");
const DEMO_CARD = /^(1|true|yes)$/i.test(process.env.PAYMENTS_DEMO || "");
const CARD_ENABLED = (!!STRIPE_KEY || DEMO_CARD) && USD_RATE > 0;
const CARD_DEMO = !STRIPE_KEY && DEMO_CARD;
const UPLOAD_MAX = 25 * 1024 * 1024;
try { fs.mkdirSync(UPLOAD_DIR, { recursive: true }); } catch (e) {}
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

function makeUser(id, name, handle, phone, extra) {
  const salt = newSalt();
  return Object.assign({
    id, name, handle, phone,
    salt, passHash: hashPassword("promixte", salt),
    bio: "", city: "Kinshasa", commune: "Bandalungwa",
    birth: "12 avril 1998", hair: "bun", createdAt: now(), lastSeen: now(), wallet: 0, photo: null
  }, extra || {});
}

function seed() {
  const users = [
    makeUser("u_aline", "Aline M.", "aline.mk", "0810000000", { bio: "Je partage Kin au quotidien.", hair: "bun", wallet: 50000 }),
    makeUser("u_grace", "Grâce Mbuyi", "grace.mbuyi", "0810000001", { commune: "Bandalungwa", hair: "bun" }),
    makeUser("u_patrick", "Patrick Ilunga", "patrick.ilunga", "0810000002", { commune: "Ngaba", hair: "short" }),
    makeUser("u_merveille", "Merveille Kanku", "merveille.kanku", "0810000003", { commune: "Matonge", hair: "wrap", wrapColor: "#f5b301" }),
    makeUser("u_nadine", "Nadine Tshala", "nadine.tshala", "0810000004", { commune: "Bandalungwa", hair: "bun" }),
    makeUser("u_sarah", "Sarah Nsimba", "sarah.nsimba", "0810000005", { commune: "Limete", hair: "afro" }),
    makeUser("u_christian", "Christian Mavungu", "christian.mav", "0810000006", { commune: "Matonge", hair: "cap", wrapColor: "#e23b3b" })
  ];
  const t = now();
  const posts = [
    { id: "p1", by: "u_nadine", kind: "dish", title: "Poulet braisé, riz et pondu",
      text: "Poulet braisé, riz et pondu. Livraison à Bandalungwa et alentours.",
      price: 12000, art: "food", seed: 3, baseLikes: 325, baseComments: 11, baseShares: 5, createdAt: t - 30 * 60000,
      likes: [], comments: [], saves: [] },
    { id: "p2", by: "u_grace", kind: "reel",
      text: "On répète pour le défi Pagne en fête. Qui nous rejoint samedi ?",
      art: "dance", seed: 1, baseLikes: 1838, baseComments: 3, baseShares: 21, createdAt: t - 120 * 60000,
      likes: [], comments: [], saves: [] },
    { id: "p3", by: "u_christian", kind: "product", title: "Ensemble Lipopo",
      text: "Collection Lipopo, 5 pièces en pagne. Atelier à Matonge, retouches offertes.",
      price: 45000, art: "style", seed: 5, baseLikes: 212, baseComments: 17, baseShares: 9, createdAt: t - 180 * 60000,
      likes: [], comments: [], saves: [] },
    { id: "p4", by: "u_merveille", kind: "dish", title: "Madesu + plantain",
      text: "Madesu ya bana + plantain, prêt en 25 minutes. Livraison Matonge et Kalamu.",
      price: 7500, art: "food", seed: 4, baseLikes: 156, baseComments: 6, baseShares: 4, createdAt: t - 240 * 60000,
      likes: [], comments: [], saves: [] },
    { id: "p5", by: "u_sarah", kind: "photo", text: "Ciel de Kin ce matin, depuis le fleuve.",
      art: "city", seed: 1, baseLikes: 410, baseComments: 9, baseShares: 7, createdAt: t - 300 * 60000,
      likes: [], comments: [], saves: [] },
    { id: "p6", by: "u_patrick", kind: "ride", title: "Course Ngaba → Centenaire",
      text: "Nouveau trajet : Rond-point Ngaba → Gare du Centenaire. 3 500 FC, casque fourni.",
      price: 3500, art: "ride", seed: 2, baseLikes: 95, baseComments: 2, baseShares: 3, createdAt: t - 360 * 60000,
      likes: [], comments: [], saves: [] }
  ];
  const products = [
    { id: "pr1", name: "Pagne wax 6 yards", price: 18000, seller: "Mama Bijou", commune: "Marché de la Liberté", art: "market", seed: 2, cat: "Tissu", ownerId: null },
    { id: "pr2", name: "Sandales en cuir", price: 25000, seller: "Atelier Lipopo", commune: "Matonge", art: "style", seed: 5, cat: "Chaussures", ownerId: "u_christian" },
    { id: "pr3", name: "Sac à main (cuir)", price: 32000, seller: "Sarah Nsimba", commune: "Limete", art: "style", seed: 3, cat: "Accessoires", ownerId: "u_sarah" },
    { id: "pr4", name: "Tecno Spark 20", price: 95000, seller: "Kin Phone", commune: "Gombe", art: "city", seed: 1, cat: "Téléphone", ownerId: null },
    { id: "pr5", name: "Riz parfumé 25 kg", price: 42000, seller: "Dépôt Bandal", commune: "Bandalungwa", art: "market", seed: 4, cat: "Alimentation", ownerId: null },
    { id: "pr6", name: "Savon Okapi ×6", price: 9000, seller: "Dépôt Bandal", commune: "Bandalungwa", art: "market", seed: 1, cat: "Maison", ownerId: null }
  ];
  const dishes = [
    { id: "d1", name: "Poulet braisé + pondu", price: 12000, seller: "Nadine Tshala", commune: "Bandalungwa", prep: "35 min", art: "food", seed: 3, ownerId: "u_nadine" },
    { id: "d2", name: "Madesu + plantain", price: 7500, seller: "Merveille Kanku", commune: "Matonge", prep: "25 min", art: "food", seed: 4, ownerId: "u_merveille" },
    { id: "d3", name: "Liboke de poisson", price: 15000, seller: "Merveille Kanku", commune: "Matonge", prep: "40 min", art: "market", seed: 5, ownerId: "u_merveille" },
    { id: "d4", name: "Chikwange + saka-saka", price: 6000, seller: "Nadine Tshala", commune: "Bandalungwa", prep: "20 min", art: "food", seed: 1, ownerId: "u_nadine" }
  ];
  const messages = [
    { id: uid("m"), from: "u_grace", to: "u_aline", text: "À 15 h, à Bandal. Prends ton pagne 🎽", at: t - 90 * 60000, read: false },
    { id: uid("m"), from: "u_grace", to: "u_aline", text: "On répète devant la parcelle de Mama Bijou.", at: t - 88 * 60000, read: false },
    { id: uid("m"), from: "u_patrick", to: "u_aline", text: "Je passe te prendre à 14 h 30 ?", at: t - 240 * 60000, read: true },
    { id: uid("m"), from: "u_aline", to: "u_patrick", text: "Bien reçu, à dimanche.", at: t - 236 * 60000, read: true },
    { id: uid("m"), from: "u_merveille", to: "u_aline", text: "Oui, elle est prête. Livraison demain matin à Matonge.", at: t - 300 * 60000, read: false },
    { id: uid("m"), from: "u_aline", to: "u_nadine", text: "Merci Nadine !", at: t - 480 * 60000, read: true },
    { id: uid("m"), from: "u_aline", to: "u_sarah", text: "Superbe photo.", at: t - 900 * 60000, read: true },
    { id: uid("m"), from: "u_sarah", to: "u_aline", text: "Merci 🙏 c'est le fleuve à 6 h.", at: t - 890 * 60000, read: true }
  ];
  return {
    version: 1,
    users,
    posts,
    products,
    dishes,
    orders: [],
    messages,
    calls: [],
    transactions: [],
    follows: [
      { from: "u_aline", to: "u_grace" },
      { from: "u_aline", to: "u_merveille" },
      { from: "u_grace", to: "u_aline" },
      { from: "u_nadine", to: "u_aline" }
    ],
    sessions: {},
    stories: [
      { id: "s1", by: "u_grace", caption: "Défi Pagne en fête", art: "dance", seed: 1 },
      { id: "s2", by: "u_nadine", caption: "Poulet braisé du jour", art: "food", seed: 3 },
      { id: "s3", by: "u_christian", caption: "Atelier Lipopo", art: "style", seed: 5 },
      { id: "s4", by: "u_patrick", caption: "Ngaba → Gombe", art: "ride", seed: 2 }
    ],
    reels: [
      { id: "r1", by: "u_grace", caption: "On répète pour le défi Pagne en fête. Qui nous rejoint samedi ?", sound: "Son original de Grâce", baseLikes: 1838, comments: [], art: "dance", seed: 1, likes: [] },
      { id: "r2", by: "u_nadine", caption: "Poulet braisé : la marinade en 20 secondes. Livraison Bandalungwa.", sound: "Son original de Nadine", baseLikes: 930, comments: [], art: "food", seed: 3, likes: [] },
      { id: "r3", by: "u_merveille", caption: "Liboke de poisson au marché de Matonge. 15 000 FC la commande.", sound: "Son original de Merveille", baseLikes: 510, comments: [], art: "market", seed: 5, likes: [] },
      { id: "r4", by: "u_patrick", caption: "Ngaba → Gare du Centenaire en 14 minutes. Casque obligatoire.", sound: "Son original de Patrick", baseLikes: 206, comments: [], art: "ride", seed: 2, likes: [] }
    ],
    createdAt: t
  };
}

function loadDb() {
  try {
    const raw = fs.readFileSync(DB_PATH, "utf8");
    const parsed = JSON.parse(raw);
    if (parsed && parsed.users && parsed.posts) return parsed;
  } catch (e) { /* base absente : on initialise */ }
  const fresh = seed();
  saveDb(fresh);
  return fresh;
}
function saveDb(next) {
  db = next || db;
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const tmp = DB_PATH + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, DB_PATH);
}
db = loadDb();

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
      phone: me.phone, birth: me.birth,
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

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 1024 * 1024) { reject(new Error("Corps de requête trop volumineux")); req.destroy(); return; }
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
  if (now() - session.at > SESSION_MAX_AGE) { delete db.sessions[token]; saveDb(); return null; }
  const found = userById(session.userId);
  if (found) found.lastSeen = now();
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
  return typeof u === "string" && /^\/uploads\/[A-Za-z0-9._-]+$/.test(u) ? u : null;
}
function readRaw(req, max) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > max) { reject(new Error("Fichier trop volumineux (25 Mo maximum)")); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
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
  db.sessions[token] = { userId, at: now() };
  saveDb();
  return token;
}

async function handleApi(req, res, url) {
  const p = url.pathname;
  const method = req.method;

  if (p === "/api/health" && method === "GET") {
    return json(res, 200, { ok: true, app: "promixte", users: db.users.length });
  }

  if (p === "/api/register" && method === "POST") {
    const body = await readBody(req);
    const name = clamp(body.name, 40).trim();
    const phone = digits(body.phone);
    const password = String(body.password || "");
    let handle = clamp(body.handle, 30).trim().replace(/^@/, "").replace(/[^a-zA-Z0-9._-]/g, "");
    if (name.length < 2) return fail(res, 400, "Le nom doit contenir au moins 2 caractères");
    if (phone.length < 8) return fail(res, 400, "Numéro de téléphone invalide");
    if (password.length < 4) return fail(res, 400, "Mot de passe : 4 caractères minimum");
    if (db.users.some((u) => digits(u.phone) === phone)) return fail(res, 409, "Ce numéro a déjà un compte");
    if (!handle) handle = "user" + phone.slice(-4);
    if (db.users.some((u) => u.handle.toLowerCase() === handle.toLowerCase())) handle = handle + Math.floor(Math.random() * 90 + 10);
    const salt = newSalt();
    const user = {
      id: uid("u"), name, handle, phone, salt, passHash: hashPassword(password, salt),
      bio: "", city: clamp(body.city, 40) || "Kinshasa", commune: clamp(body.commune, 40) || "Bandalungwa",
      birth: "12 avril 1998", hair: ["bun", "afro", "wrap", "cap", "short"][db.users.length % 5],
      createdAt: now()
    };
    db.users.push(user);
    saveDb();
    const token = newSession(user.id);
    broadcast();
    return json(res, 201, { token, state: stateFor(user.id) });
  }

  if (p === "/api/login" && method === "POST") {
    const body = await readBody(req);
    const phone = digits(body.phone);
    const user = db.users.find((u) => digits(u.phone) === phone);
    if (!user || !sameHex(hashPassword(String(body.password || ""), user.salt), user.passHash)) {
      return fail(res, 401, "Numéro ou mot de passe incorrect");
    }
    const token = newSession(user.id);
    return json(res, 200, { token, state: stateFor(user.id) });
  }

  const user = authUser(req, url);
  if (!user) return fail(res, 401, "Connexion requise");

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
      "video/mp4": ".mp4", "video/webm": ".webm", "video/quicktime": ".mov"
    };
    const ext = map[type];
    if (!ext) return fail(res, 415, "Format non supporté (JPEG, PNG, WEBP, GIF, MP4, WEBM)");
    const buf = await readRaw(req, UPLOAD_MAX);
    if (!buf.length) return fail(res, 400, "Fichier vide");
    const name = uid("f") + ext;
    fs.writeFileSync(path.join(UPLOAD_DIR, name), buf);
    return json(res, 201, {
      url: "/uploads/" + name,
      type: /mp4|webm|mov/.test(ext) ? "video" : "image",
      size: buf.length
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

  if (p === "/api/messages" && method === "POST") {
    const body = await readBody(req);
    const to = String(body.to || "");
    const text = clamp(body.text, 1000).trim();
    if (!userById(to)) return fail(res, 404, "Destinataire introuvable");
    if (!text) return fail(res, 400, "Message vide");
    const message = { id: uid("m"), from: user.id, to, text, at: now(), read: false };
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

  if (p === "/api/profile" && method === "POST") {
    const body = await readBody(req);
    const name = clamp(body.name, 40).trim();
    if (name.length < 2) return fail(res, 400, "Nom invalide");
    let handle = clamp(body.handle, 30).trim().replace(/^@/, "").replace(/[^a-zA-Z0-9._-]/g, "");
    if (!handle) handle = user.handle;
    if (db.users.some((u) => u.id !== user.id && u.handle.toLowerCase() === handle.toLowerCase())) {
      return fail(res, 409, "Ce nom d'utilisateur est déjà pris");
    }
    user.name = name;
    user.handle = handle;
    user.bio = clamp(body.bio, 200);
    user.phone = digits(body.phone) || user.phone;
    user.city = clamp(body.city, 40) || user.city;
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

function serveStatic(res, pathname) {
  let rel = pathname === "/" ? "index.html" : decodeURIComponent(pathname.slice(1));
  const file = path.join(PUBLIC_DIR, path.normalize(rel));
  if (!file.startsWith(PUBLIC_DIR)) return notFound(res);
  fs.readFile(file, (err, buf) => {
    if (err) return notFound(res);
    res.writeHead(200, {
      "content-type": MIME[path.extname(file)] || "application/octet-stream",
      "cache-control": "no-store"
    });
    res.end(buf);
  });
}
function notFound(res) {
  res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
  res.end("Introuvable");
}

function createServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://" + (req.headers.host || "localhost"));
    try {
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
        clients.add(res);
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
      if (url.pathname.startsWith("/api/")) return await handleApi(req, res, url);
      return serveStatic(res, url.pathname);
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
  });
}

module.exports = { createServer, dbPath: DB_PATH };
