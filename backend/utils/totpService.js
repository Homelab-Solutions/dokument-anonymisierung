const speakeasy = require('speakeasy');
const QRCode = require('qrcode');

function generateSecret(email) {
  return speakeasy.generateSecret({
    name: `DocShade (${email})`,
    issuer: 'DocShade',
    length: 32
  });
}

function verifyToken(secret, token) {
  return speakeasy.totp.verify({
    secret: secret,
    encoding: 'base32',
    token: token,
    window: 2
  });
}

async function generateQRCode(secret) {
  try {
    return await QRCode.toDataURL(secret.otpauth_url);
  } catch (err) {
    console.error('QR-Code Generierung fehlgeschlagen:', err);
    throw err;
  }
}

function generateBackupCodes(count = 10) {
  const codes = [];
  for (let i = 0; i < count; i++) {
    codes.push(Math.random().toString(36).substring(2, 10).toUpperCase());
  }
  return codes;
}

module.exports = {
  generateSecret,
  verifyToken,
  generateQRCode,
  generateBackupCodes
};
