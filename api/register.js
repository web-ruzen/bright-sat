"use strict";
const L = require("./_lib");

module.exports = L.handler(["POST"], async (req, res) => {
  const b = L.body(req);
  const username = L.normUser(b.username);
  const password = b.password;
  L.limit("reg:" + L.ip(req), 10, 60 * 60 * 1000);

  if (!L.validUsername(username)) {
    throw L.httpError(400, "Login 3–30 ta kichik lotin harfi, raqam, nuqta yoki pastki chiziqdan iborat bo'lsin.");
  }
  if (L.RESERVED.has(username)) throw L.httpError(409, "Bu login band. Boshqasini tanlang.");
  if (!L.validPassword(password)) throw L.httpError(400, "Parol kamida 6 ta belgidan iborat bo'lsin.");

  const r = await L.sb("users", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: { username, password_hash: L.hashPassword(password), role: "user" },
  });
  if (r.status === 409) throw L.httpError(409, "Bu login band. Boshqasini tanlang.");
  if (!r.ok || !r.data || !r.data[0]) throw L.httpError(502, "Hisob yaratib bo'lmadi. Keyinroq urinib ko'ring.");

  L.setSession(res, { u: username, i: r.data[0].id, r: "user" });
  L.send(res, 201, { user: { username, role: "user" } });
});
