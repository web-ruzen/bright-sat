"use strict";
const L = require("./_lib");

const TOP = 100;

// Reyting: o'rganilgan so'zlar soni bo'yicha (ko'p bo'lsa yuqorida). Teng bo'lsa, jarayondagi so'zlar ko'pi yuqorida.
module.exports = L.handler(["GET"], async (req, res) => {
  const s = await L.requireUser(req, res);
  const rows = await L.sbAll("leaderboard?select=username,learned,started,last_active&order=learned.desc,started.desc,last_active.asc,username.asc");

  let rank = 0, prev = null;
  const ranked = rows.map((r, i) => {
    const learned = Number(r.learned), started = Number(r.started);
    if (!prev || prev.learned !== learned || prev.started !== started) rank = i + 1;
    prev = { learned, started };
    return { rank, username: r.username, learned, started };
  });

  const me = s.r === "user" ? ranked.find((r) => r.username === s.u) || null : null;
  L.send(res, 200, { top: ranked.slice(0, TOP), me, total: ranked.length, updated: new Date().toISOString() });
});
