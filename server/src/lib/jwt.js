const jwt = require('jsonwebtoken');

function signSessionToken(userId) {
  return jwt.sign({ sub: userId }, process.env.JWT_SECRET, { expiresIn: '7d' });
}

function verifySessionToken(token) {
  const payload = jwt.verify(token, process.env.JWT_SECRET);
  return payload.sub;
}

// The current password hash is part of the signing key, so a reset link stops working
// as soon as the password changes. No token table needed.
const resetKey = (passwordHash) => `${process.env.JWT_SECRET}:reset:${passwordHash || ''}`;

function signResetToken(userId, passwordHash, expiresIn = '30m') {
  return jwt.sign({ sub: userId }, resetKey(passwordHash), { expiresIn });
}

// Unverified: only used to find which user's key to verify against.
function readResetTokenUserId(token) {
  return jwt.decode(token)?.sub;
}

function verifyResetToken(token, passwordHash) {
  jwt.verify(token, resetKey(passwordHash));
}

module.exports = { signSessionToken, verifySessionToken, signResetToken, readResetTokenUserId, verifyResetToken };
