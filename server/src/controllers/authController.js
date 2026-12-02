const { prisma } = require('../lib/prisma');
const { signSessionToken, signResetToken, readResetTokenUserId, verifyResetToken } = require('../lib/jwt');
const { sendMail } = require('../lib/mailer');
const { hashPassword, verifyPassword } = require('../lib/password');
const { AppError } = require('../errors');

const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

const KBTU_EMAIL = /^[^\s@]+@kbtu\.kz$/;
const MIN_PASSWORD = 8;
const MAX_PASSWORD = 200;

function readEmail(body) {
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!email) throw new AppError(400, 'email is required');
  return email;
}

function readNewPassword(body) {
  const { password } = body;
  if (typeof password !== 'string' || password.length < MIN_PASSWORD || password.length > MAX_PASSWORD) {
    throw new AppError(400, `Password must be ${MIN_PASSWORD} to ${MAX_PASSWORD} characters long`);
  }
  return password;
}

function startSession(res, user) {
  res.cookie('session', signSessionToken(user.id), SESSION_COOKIE_OPTIONS);
}

// ponytail: no email confirmation and no rate limit on login or reset requests.
// Add them before real students rely on this.
async function register(req, res, next) {
  try {
    const email = readEmail(req.body);
    if (!KBTU_EMAIL.test(email)) throw new AppError(403, 'Use your @kbtu.kz email to sign up');

    const password = readNewPassword(req.body);

    let user;
    try {
      user = await prisma.user.create({
        data: { email, name: email.split('@')[0], passwordHash: hashPassword(password) },
      });
    } catch (err) {
      if (err.code === 'P2002') throw new AppError(409, 'An account with this email already exists');
      throw err;
    }

    startSession(res, user);
    res.status(201).json({ user });
  } catch (err) {
    next(err);
  }
}

async function login(req, res, next) {
  try {
    const email = readEmail(req.body);
    const found = await prisma.user.findUnique({ where: { email }, omit: { passwordHash: false } });
    if (!found || !verifyPassword(req.body.password, found.passwordHash)) {
      throw new AppError(401, 'Invalid email or password');
    }

    const { passwordHash: _hash, ...user } = found;
    startSession(res, user);
    res.json({ user });
  } catch (err) {
    next(err);
  }
}

const RESET_SENT = 'If an account exists for that email, we sent a link to reset the password.';
const BAD_RESET_LINK = 'This reset link is invalid or has expired. Request a new one.';

async function forgotPassword(req, res, next) {
  try {
    const email = readEmail(req.body);
    if (!KBTU_EMAIL.test(email)) throw new AppError(403, 'Use your @kbtu.kz email');

    const user = await prisma.user.findUnique({ where: { email }, omit: { passwordHash: false } });
    if (user) {
      // The link base comes from config: request headers can be forged to point it elsewhere.
      const origin = process.env.FRONTEND_ORIGIN || 'http://localhost:5173';
      const link = `${origin.replace(/\/$/, '')}/reset-password#token=${signResetToken(user.id, user.passwordHash)}`;
      try {
        // Awaited: a serverless function can be frozen right after it responds.
        await sendMail({
          to: email,
          subject: 'Reset your KBTU Connect password',
          text: `Open this link to set a new password. It works once and expires in 30 minutes.\n\n${link}\n\nIf you did not ask for this, ignore this email.`,
        });
      } catch (err) {
        // Same answer either way, so a mail failure doesn't reveal which emails are registered.
        console.error('Password reset email failed:', err.message);
      }
    }
    res.json({ message: RESET_SENT });
  } catch (err) {
    next(err);
  }
}

async function userForResetToken(token) {
  try {
    const id = readResetTokenUserId(token);
    const user = await prisma.user.findUniqueOrThrow({ where: { id }, omit: { passwordHash: false } });
    verifyResetToken(token, user.passwordHash);
    return user;
  } catch {
    throw new AppError(400, BAD_RESET_LINK);
  }
}

async function checkResetLink(req, res, next) {
  try {
    await userForResetToken(req.body.token);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

async function resetPassword(req, res, next) {
  try {
    const password = readNewPassword(req.body);
    const user = await userForResetToken(req.body.token);
    // Matching on the old hash lets only one of two simultaneous uses of a link win.
    const changed = await prisma.user.updateMany({
      where: { id: user.id, passwordHash: user.passwordHash },
      data: { passwordHash: hashPassword(password) },
    });
    if (!changed.count) throw new AppError(400, BAD_RESET_LINK);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

function me(req, res) {
  res.json({ user: req.user });
}

function logout(req, res) {
  res.clearCookie('session', { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' });
  res.json({ ok: true });
}

module.exports = { register, login, me, logout, forgotPassword, checkResetLink, resetPassword };
