"use strict";
const L = require("./_lib");

module.exports = L.handler(["GET"], async (req, res) => {
  const s = await L.requireUser(req, res);
  L.send(res, 200, { user: { username: s.u, role: s.r } });
});
