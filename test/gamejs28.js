// Round 28: game.js is built from game/*.js by build.py. The rigs that load game.js call this first, so a part edited without
// a build stops the test instead of quietly testing the old game. require('./gamejs28')(siteDir)  (sites without game/ pass)
const fs = require('fs'), path = require('path');
module.exports = function fresh(site) {
  const dir = path.join(site, 'game');
  if (!fs.existsSync(dir)) return;
  const joined = fs.readdirSync(dir).filter((f) => f.endsWith('.js')).sort().map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('');
  const g = path.join(site, 'game.js');
  if (!fs.existsSync(g) || fs.readFileSync(g, 'utf8') !== joined) throw new Error('game.js is missing or older than the parts in game/: run python3 build.py first');
};
