"use strict";
const L = require("./_lib");

const MAX_PER_REQUEST = 30;

module.exports = L.handler(["GET", "POST"], async (req, res) => {
  const s = await L.requireUser(req, res);
  if (s.r !== "user") throw L.httpError(403, "Admin uchun natijalar saqlanmaydi.");
  const uid = encodeURIComponent(s.i);

  if (req.method === "GET") {
    const rows = await L.sbAll("progress?select=word,level&level=gt.0&order=word.asc&user_id=eq." + uid);
    const levels = {};
    for (const r of rows) levels[r.word] = r.level;
    return L.send(res, 200, { levels });
  }

  const b = L.body(req);

  if (b.reset === true) {
    const r = await L.sb("progress?user_id=eq." + uid, { method: "DELETE" });
    if (!r.ok) throw L.httpError(502, "Natijalarni tozalab bo'lmadi.");
    return L.send(res, 200, { ok: true });
  }

  // Har bir "credit" bitta to'g'ri javobni bildiradi; daraja serverda +1 ga oshadi (eng ko'pi 3).
  if (!Array.isArray(b.credits) || !b.credits.length) throw L.httpError(400, "Noto'g'ri so'rov.");
  if (b.credits.length > MAX_PER_REQUEST) throw L.httpError(400, "Bir so'rovda juda ko'p so'z yuborildi.");
  const count = new Map();
  for (const w of b.credits) {
    if (typeof w !== "string" || !L.WORDS.has(w)) throw L.httpError(400, "Noma'lum so'z.");
    count.set(w, (count.get(w) || 0) + 1);
  }
  L.limit("credit:" + s.i, 150, 60 * 1000);

  const words = [...count.keys()];
  const cur = await L.sb("progress?select=word,level&user_id=eq." + uid + "&word=in.(" + words.join(",") + ")");
  if (!cur.ok) throw L.httpError(502, "Natijani saqlab bo'lmadi.");
  const have = new Map(cur.data.map((r) => [r.word, r.level]));

  const now = new Date().toISOString();
  const rows = words.map((w) => ({
    user_id: s.i,
    word: w,
    level: Math.min(3, (have.get(w) || 0) + count.get(w)),
    updated_at: now,
  }));
  const up = await L.sb("progress?on_conflict=user_id,word", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: rows,
  });
  if (!up.ok) throw L.httpError(502, "Natijani saqlab bo'lmadi.");
  L.send(res, 200, { ok: true, levels: Object.fromEntries(rows.map((r) => [r.word, r.level])) });
});
