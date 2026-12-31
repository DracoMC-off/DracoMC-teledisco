// Enregistre la clé de l’application (my.telegram.org) qui sera intégrée dans le .exe.
// Utilisation : node build/definir-chave.js 1234567 0123456789abcdef0123456789abcdef
const { gravarChaveEmbutida, lerChaveEmbutida } = require('../src/chave-api');
const [apiId, apiHash] = process.argv.slice(2);
if (!/^\d{3,12}$/.test(apiId || '') || !/^[a-f0-9]{32}$/i.test(apiHash || '')) {
  console.error('Utilisation : node build/definir-chave.js <api_id> <api_hash>');
  process.exit(1);
}
console.log('Enregistré dans', gravarChaveEmbutida(apiId, apiHash));
console.log('Vérification : api_id =', lerChaveEmbutida().apiId);
