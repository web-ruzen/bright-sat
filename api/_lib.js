"use strict";
const crypto = require("crypto");

// Ruxsat etilgan so'zlar ro'yxati (faqat shu so'zlar uchun natija qabul qilinadi).
const WORDS = new Set(require("./_wordlist.json"));

const COOKIE = "bs_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 kun
const ADMIN_USER = "bright";
const RESERVED = new Set([ADMIN_USER, "admin", "administrator", "root"]);

function httpError(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}

function env() {
  return {
    url: (process.env.SUPABASE_URL || "").replace(/\/+$/, ""),
    // SUPABASE_SERVICE_KEY yoki SUPABASE_KEY nomi bilan saqlangan maxfiy kalit
    key: process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_KEY || "",
    secret: process.env.SESSION_SECRET || "",
    adminPass: process.env.ADMIN_PASSWORD || "",
  };
}

/* ---------- Supabase (PostgREST) ---------- */
async function sb(path, opts = {}) {
  const { url, key } = env();
  if (!url) {
    // Faqat o'zgaruvchi NOMLARI ko'rsatiladi (qiymati hech qachon).
    const names = Object.keys(process.env).filter((k) => /supa|url|session|admin/i.test(k) && !/^(VERCEL_URL|VERCEL_BRANCH_URL|VERCEL_PROJECT_PRODUCTION_URL)$/.test(k));
    throw httpError(500, "Server sozlanmagan: SUPABASE_URL kiritilmagan. [muhit: " + (process.env.VERCEL_ENV || "?") + ", deploy: " + String(process.env.VERCEL_GIT_COMMIT_SHA || "?").slice(0, 7) + ", topilgan nomlar: " + (names.join(", ") || "yo'q") + "]");
  }
  if (!key) throw httpError(500, "Server sozlanmagan: SUPABASE_KEY kiritilmagan.");
  const headers = { apikey: key, "Content-Type": "application/json", ...(opts.headers || {}) };
  if (key.startsWith("eyJ")) headers.Authorization = "Bearer " + key; // eski JWT turdagi kalit
  const r = await fetch(url + "/rest/v1/" + path, {
    method: opts.method || "GET",
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const text = await r.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
  return { status: r.status, ok: r.ok, data };
}

// Bazadan kelgan xatoni qisqa tashxis bilan qaytaradi (maxfiy ma'lumotsiz) va logga yozadi.
function dbErr(r, what) {
  const d = r && r.data && typeof r.data === "object" ? r.data : {};
  const msg = String(d.message || (typeof r.data === "string" ? r.data : "") || "").slice(0, 90);
  console.error("Supabase xato:", what, r && r.status, d.code || "", msg);
  return httpError(502, what + " [baza: " + (r ? r.status : "?") + (d.code ? " " + d.code : "") + (msg ? ", " + msg : "") + "]");
}

// Supabase bir so'rovda 1000 tagacha qator qaytaradi; hammasini sahifalab olamiz.
async function sbAll(path) {
  const out = [];
  for (let offset = 0; offset < 20000; offset += 1000) {
    const r = await sb(path + (path.includes("?") ? "&" : "?") + "limit=1000&offset=" + offset);
    if (!r.ok) throw dbErr(r, "Bazadan o'qib bo'lmadi");
    out.push(...r.data);
    if (r.data.length < 1000) break;
  }
  return out;
}

/* ---------- Parol ---------- */
const SCRYPT = { N: 16384, r: 8, p: 1 };
function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString("hex");
  const h = crypto.scryptSync(pw, salt, 64, SCRYPT).toString("hex");
  return "scrypt$" + salt + "$" + h;
}
function verifyPassword(pw, stored) {
  const [t, salt, h] = String(stored).split("$");
  if (t !== "scrypt" || !salt || !h) return false;
  const c = crypto.scryptSync(pw, salt, 64, SCRYPT);
  const b = Buffer.from(h, "hex");
  return b.length === c.length && crypto.timingSafeEqual(b, c);
}
const DUMMY_HASH = hashPassword("dummy-password-for-timing");
function safeEq(a, b) {
  const x = crypto.createHash("sha256").update(String(a)).digest();
  const y = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}

/* ---------- Avtomatik login va parol (admin yangi foydalanuvchi qo'shganda) ---------- */
const PASS_CHARS = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // o/0, l/1/I kabi chalkash belgilarsiz
function genPassword(n = 10) {
  let s = "";
  for (let i = 0; i < n; i++) s += PASS_CHARS[crypto.randomInt(PASS_CHARS.length)];
  return s;
}
function genLogin() {
  return "sat" + String(crypto.randomInt(0, 100000)).padStart(5, "0");
}

/* ---------- Sessiya (imzolangan cookie) ---------- */
function secret() {
  const s = env().secret;
  if (s.length < 16) throw httpError(500, "Server sozlanmagan: SESSION_SECRET kiritilmagan yoki 16 belgidan qisqa.");
  return s;
}
function sign(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const mac = crypto.createHmac("sha256", secret()).update(body).digest("base64url");
  return body + "." + mac;
}
function verifyToken(token) {
  if (!token || typeof token !== "string") return null;
  const [body, mac] = token.split(".");
  if (!body || !mac) return null;
  const good = crypto.createHmac("sha256", secret()).update(body).digest("base64url");
  const a = Buffer.from(mac), b = Buffer.from(good);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString());
    if (!p || !p.exp || p.exp < Date.now() / 1000) return null;
    return p;
  } catch (e) { return null; }
}
function readCookie(req, name) {
  const h = req.headers.cookie || "";
  for (const part of h.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}
function setSession(res, payload) {
  const token = sign({ ...payload, exp: Math.floor(Date.now() / 1000) + MAX_AGE });
  res.setHeader("Set-Cookie", `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${MAX_AGE}`);
}
function clearSession(res) {
  res.setHeader("Set-Cookie", `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`);
}
function getSession(req) {
  return verifyToken(readCookie(req, COOKIE));
}

// Kirgan foydalanuvchini talab qiladi. Oddiy foydalanuvchi bazada hali bor-yo'qligi ham tekshiriladi.
async function requireUser(req, res, { role, check = true } = {}) {
  const s = getSession(req);
  if (!s) throw httpError(401, "Avval tizimga kiring.");
  if (role && s.r !== role) throw httpError(403, "Bu amal uchun ruxsat yo'q.");
  if (s.r === "user" && check) {
    const r = await sb("users?select=id&id=eq." + encodeURIComponent(s.i) + "&limit=1");
    if (!r.ok) throw dbErr(r, "Bazadan o'qib bo'lmadi");
    if (!r.data.length) { clearSession(res); throw httpError(401, "Hisob topilmadi. Qayta kiring."); }
  }
  return s;
}

/* ---------- So'rov yordamchilari ---------- */
function send(res, status, data) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(data));
}
function body(req) {
  let b = req.body;
  if (typeof b === "string") { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  return b && typeof b === "object" ? b : {};
}
function ip(req) {
  return String(req.headers["x-forwarded-for"] || (req.socket && req.socket.remoteAddress) || "?").split(",")[0].trim();
}
function sameOrigin(req) {
  const o = req.headers.origin;
  if (!o) return true;
  try { return new URL(o).host === (req.headers["x-forwarded-host"] || req.headers.host); } catch (e) { return false; }
}
function normUser(u) { return String(u || "").trim().toLowerCase(); }
function validUsername(u) { return /^[a-z0-9_.]{3,30}$/.test(u); }
function validPassword(p) { return typeof p === "string" && p.length >= 6 && p.length <= 100; }

const buckets = new Map();
function limit(key, max, windowMs) {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || now > b.reset) { b = { n: 0, reset: now + windowMs }; buckets.set(key, b); }
  b.n++;
  if (b.n > max) throw httpError(429, "Juda ko'p urinish. Birozdan keyin qayta urinib ko'ring.");
  if (buckets.size > 5000) for (const [k, v] of buckets) if (now > v.reset) buckets.delete(k);
}

function handler(methods, fn) {
  return async (req, res) => {
    try {
      if (!methods.includes(req.method)) {
        res.setHeader("Allow", methods.join(", "));
        return send(res, 405, { error: "Usul ruxsat etilmagan." });
      }
      if (req.method !== "GET" && !sameOrigin(req)) return send(res, 403, { error: "Ruxsat yo'q." });
      await fn(req, res);
    } catch (e) {
      const s = e.status || 500;
      if (s >= 500) console.error(e);
      send(res, s, { error: s >= 500 && !e.status ? "Server xatosi. Keyinroq urinib ko'ring." : e.message });
    }
  };
}

module.exports = {
  WORDS, ADMIN_USER, RESERVED, httpError, dbErr, env, sb, sbAll,
  hashPassword, verifyPassword, DUMMY_HASH, safeEq, genPassword, genLogin,
  setSession, clearSession, getSession, requireUser,
  send, body, ip, normUser, validUsername, validPassword, limit, handler,
};
