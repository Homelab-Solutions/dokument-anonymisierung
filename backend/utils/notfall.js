const crypto = require('crypto');

const GUELTIG_MINUTEN = 30;

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token).trim()).digest('hex');
}

function neuesToken() {
  return crypto.randomBytes(24).toString('base64url');
}

module.exports = { GUELTIG_MINUTEN, hashToken, neuesToken };
