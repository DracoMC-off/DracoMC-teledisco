// Supprime de dist\ les .exe/.blockmap des anciennes versions — seule la version actuelle de package.json reste.
// Fonctionne seul avant chaque « npm run dist » et aussi après (pour vider ce qui était utilisé).
const fs = require('fs');
const path = require('path');
const { version } = require('../package.json');
const dist = path.join(__dirname, '..', 'dist');
if (!fs.existsSync(dist)) process.exit(0);
for (const f of fs.readdirSync(dist)) {
  const m = /^DracoMC-TeleDisco-(\d+\.\d+\.\d+)-/.exec(f);
  if (!m || m[1] === version) continue;
  try { fs.rmSync(path.join(dist, f), { force: true }); console.log('supprimé :', f); }
  catch (e) { console.log('en cours d’utilisation (fermez l’application et relancez) :', f); }
}
