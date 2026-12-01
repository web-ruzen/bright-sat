"use strict";
const L = require("./_lib");

const BAD = "Login yoki parol noto'g'ri.";

module.exports = L.handler(["POST"], async (req, res) => {
  const b = L.body(req);
  const username = L.normUser(b.username);
  const password = typeof b.password === "string" ? b.password : "";
  if (!username || !password) throw L.httpError(400, "Login va parolni kiriting.");

  L.limit("login:" + L.ip(req), 30, 10 * 60 * 1000);
  L.limit("loginu:" + username.slice(0, 40), 8, 10 * 60 * 1000);

  if (username === L.ADMIN_USER) {
    const { adminPass } = L.env();
    if (!adminPass) throw L.httpError(500, "Server sozlanmagan");
    if (!L.safeEq(password, adminPass)) throw L.httpError(401, BAD);
    L.setSession(res, { u: L.ADMIN_USER, i: null, r: "admin" });
    return L.send(res, 200, { user: { username: L.ADMIN_USER, role: "admin" } });
  }

  if (!L.validUsername(username)) { L.verifyPassword(password, L.DUMMY_HASH); throw L.httpError(401, BAD); }
  const r = await L.sb("users?select=id,username,password_hash,role&username=eq." + encodeURIComponent(username) + "&limit=1");
  if (!r.ok) throw L.httpError(502, "Bazaga ulanib bo'lmadi. Keyinroq urinib ko'ring.");
  const u = r.data[0];
  const ok = L.verifyPassword(password, u ? u.password_hash : L.DUMMY_HASH);
  if (!u || !ok) throw L.httpError(401, BAD);

  L.setSession(res, { u: u.username, i: u.id, r: "user" });
  L.send(res, 200, { user: { username: u.username, role: "user" } });
});
