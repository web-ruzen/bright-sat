"use strict";
const L = require("./_lib");

module.exports = L.handler(["GET", "POST"], async (req, res) => {
  await L.requireUser(req, res, { role: "admin" });

  if (req.method === "GET") {
    const q = new URL(req.url, "http://x").searchParams.get("user");

    // Bitta foydalanuvchining batafsil natijasi
    if (q) {
      const username = L.normUser(q);
      if (!L.validUsername(username)) throw L.httpError(400, "Noto'g'ri login.");
      const u = await L.sb("users?select=id,username,created_at&role=eq.user&username=eq." + encodeURIComponent(username) + "&limit=1");
      if (!u.ok) throw L.httpError(502, "Bazadan o'qib bo'lmadi");
      if (!u.data.length) throw L.httpError(404, "Foydalanuvchi topilmadi.");
      const words = await L.sbAll("progress?select=word,level,updated_at&level=gt.0&order=updated_at.desc,word.asc&user_id=eq." + encodeURIComponent(u.data[0].id));
      return L.send(res, 200, {
        username: u.data[0].username,
        created_at: u.data[0].created_at,
        learned: words.filter((w) => w.level >= 3).length,
        started: words.length,
        words,
      });
    }

    // Hamma foydalanuvchilar
    const [board, users] = await Promise.all([
      L.sbAll("leaderboard?select=username,learned,started,last_active&order=learned.desc,started.desc,last_active.asc,username.asc"),
      L.sbAll("users?select=username,created_at&role=eq.user&order=username.asc"),
    ]);
    const created = new Map(users.map((u) => [u.username, u.created_at]));
    let rank = 0, prev = null;
    const list = board.map((r, i) => {
      const learned = Number(r.learned), started = Number(r.started);
      if (!prev || prev.learned !== learned || prev.started !== started) rank = i + 1;
      prev = { learned, started };
      return { rank, username: r.username, learned, started, last_active: r.last_active, created_at: created.get(r.username) || null };
    });
    return L.send(res, 200, { users: list, updated: new Date().toISOString() });
  }

  const b = L.body(req);

  // Yangi foydalanuvchi: login ni admin yozadi, parolni tizim yaratadi ("sat" + 5 ta raqam). Parol faqat shu javobda ko'rsatiladi (bazada faqat hash saqlanadi).
  if (b.action === "create") {
    L.limit("create", 60, 60 * 60 * 1000);
    const login = L.normUser(b.username);
    if (!L.validUsername(login)) throw L.httpError(400, "Login noto'g'ri. 3-30 ta harf, raqam, nuqta yoki pastki chiziq yozing.");
    if (L.RESERVED.has(login)) throw L.httpError(409, "Bu login band.");
    const password = L.genPassword();
    const r = await L.sb("users", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: { username: login, password_hash: L.hashPassword(password), role: "user" },
    });
    if (r.status === 409) throw L.httpError(409, "Bu login band. Boshqa login yozing.");
    if (!r.ok || !r.data || !r.data[0]) throw L.dbErr(r, "Foydalanuvchi yaratib bo'lmadi.");
    return L.send(res, 201, { username: login, password });
  }

  const username = L.normUser(b.username);
  if (!L.validUsername(username)) throw L.httpError(400, "Noto'g'ri login.");

  // O'chirish: foydalanuvchi bilan birga uning hamma natijalari (reytingdagi o'rni ham) o'chadi, login esa bo'shaydi.
  if (b.action === "delete") {
    const u = await L.sb("users?select=id&role=eq.user&username=eq." + encodeURIComponent(username) + "&limit=1");
    if (!u.ok) throw L.dbErr(u, "Bazadan o'qib bo'lmadi");
    if (!u.data.length) throw L.httpError(404, "Foydalanuvchi topilmadi.");
    const id = encodeURIComponent(u.data[0].id);

    const p1 = await L.sb("progress?user_id=eq." + id, { method: "DELETE" });
    if (!p1.ok) throw L.dbErr(p1, "Natijalarni o'chirib bo'lmadi.");
    const r = await L.sb("users?role=eq.user&id=eq." + id, { method: "DELETE", headers: { Prefer: "return=representation" } });
    if (!r.ok) throw L.dbErr(r, "O'chirib bo'lmadi.");
    // Shu orada kelib qolgan natija bo'lsa, uni ham tozalaymiz.
    await L.sb("progress?user_id=eq." + id, { method: "DELETE" });
    return L.send(res, 200, { ok: true });
  }

  if (b.action === "setpass") {
    if (!L.validPassword(b.password)) throw L.httpError(400, "Parol kamida 6 ta belgidan iborat bo'lsin.");
    const r = await L.sb("users?role=eq.user&username=eq." + encodeURIComponent(username), {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: { password_hash: L.hashPassword(b.password) },
    });
    if (!r.ok) throw L.httpError(502, "Parolni almashtirib bo'lmadi.");
    if (!r.data.length) throw L.httpError(404, "Foydalanuvchi topilmadi.");
    return L.send(res, 200, { ok: true });
  }

  throw L.httpError(400, "Noma'lum amal.");
});
