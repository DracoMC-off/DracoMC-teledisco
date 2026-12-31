'use strict';
// Chiffrement facultatif des fichiers (Options > Chiffrement).
// - Chaque fichier est chiffré avec AES-256-CTR avant de quitter le PC (Telegram ne reçoit que des octets brouillés).
//   CTR permet de lire n’importe quel bloc du fichier (saut dans une vidéo, miniatures) sans tout télécharger.
// - La clé maîtresse est aléatoire. Dans l’index (enregistré dans le canal) ne va qu’elle, « enveloppée » avec le mot de passe de la personne
//   (scrypt + AES-256-GCM) : sans le mot de passe, personne ne peut l’ouvrir. Changer le mot de passe ne fait que réenvelopper la clé.
// - Sur ce PC, la clé maîtresse reste gardée chiffrée par Windows (DPAPI), pour ne pas demander le mot de passe à chaque fois.
const crypto = require('crypto');

const SCRYPT = { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

function derivar(senha, sal) {
  return crypto.scryptSync(String(senha).normalize('NFC'), sal, 32, SCRYPT);
}

/** Empreinte courte de la clé (ne révèle pas la clé) : permet de savoir si la clé gardée est celle du compte. */
const idChave = (k) => crypto.createHash('sha256').update(Buffer.concat([Buffer.from('teledisco-id'), k])).digest('hex').slice(0, 16);

/** Crée la clé maîtresse et le paquet qui va dans l’index. */
function criarCofre(senha) {
  const chave = crypto.randomBytes(32);
  return { chave, cofre: embrulhar(chave, senha) };
}

function embrulhar(chave, senha) {
  if (!senha || String(senha).length < 6) throw new Error('Le mot de passe doit contenir au moins 6 caractères.');
  const sal = crypto.randomBytes(16), iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', derivar(senha, sal), iv);
  const emb = Buffer.concat([c.update(chave), c.final()]);
  return { v: 1, id: idChave(chave), sal: sal.toString('base64'), iv: iv.toString('base64'), chave: emb.toString('base64'), tag: c.getAuthTag().toString('base64'), at: Date.now() };
}

/** Ouvre le coffre avec le mot de passe. Mauvais mot de passe = erreur. */
function abrirCofre(cofre, senha) {
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', derivar(senha, Buffer.from(cofre.sal, 'base64')), Buffer.from(cofre.iv, 'base64'));
    d.setAuthTag(Buffer.from(cofre.tag, 'base64'));
    return Buffer.concat([d.update(Buffer.from(cofre.chave, 'base64')), d.final()]);
  } catch { throw Object.assign(new Error('Mot de passe de chiffrement incorrect.'), { code: 'SENHA' }); }
}

/** Compteur CTR à l’octet « offset » (multiple de 16 ou non). */
function contador(iv, offset) {
  const n = (BigInt('0x' + iv.toString('hex')) + BigInt(Math.floor(offset / 16))) % (1n << 128n);
  return Buffer.from(n.toString(16).padStart(32, '0'), 'hex');
}

/** Chiffre/déchiffre (même opération en CTR) un bloc qui commence à l’octet « offset » du fichier. */
function aplicarCTR(chave, ivB64, offset, buf) {
  const iv = Buffer.from(ivB64, 'base64');
  const d = crypto.createDecipheriv('aes-256-ctr', chave, contador(iv, offset));
  const pular = offset % 16;
  if (pular) d.update(Buffer.alloc(pular));
  return d.update(buf);
}

/** Chiffreur en flux pour un nouvel envoi. */
function novoCifrador(chave) {
  const iv = crypto.randomBytes(16);
  const c = crypto.createCipheriv('aes-256-ctr', chave, iv);
  return { iv: iv.toString('base64'), cifrar: (b) => c.update(b) };
}

module.exports = { idChave, criarCofre, embrulhar, abrirCofre, aplicarCTR, novoCifrador };
