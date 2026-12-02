jest.mock('../../src/lib/mailer', () => ({ sendMail: jest.fn() }));

const request = require('supertest');
const { createApp } = require('../../src/index');
const { prisma } = require('../../src/lib/prisma');
const { signResetToken } = require('../../src/lib/jwt');
const { sendMail } = require('../../src/lib/mailer');
const { resetDb } = require('../helpers/resetDb');

const app = createApp();
const email = 'student@kbtu.kz';
const post = (path, body) => request(app).post(`/api/auth/${path}`).send(body);
const login = (password) => post('login', { email, password });
const mailedToken = () => sendMail.mock.calls.at(-1)[0].text.match(/#token=(\S+)/)[1];

beforeEach(async () => {
  await resetDb();
  sendMail.mockReset();
  await post('register', { email, password: 'old-password' });
});

afterAll(async () => {
  await prisma.$disconnect();
});

test('registered and unregistered emails get the same answer; only the account gets mail', async () => {
  const known = await post('forgot-password', { email: ' Student@KBTU.kz ' });
  const unknown = await post('forgot-password', { email: 'nobody@kbtu.kz' });

  expect(known.status).toBe(200);
  expect(unknown.status).toBe(200);
  expect(unknown.body).toEqual(known.body);
  expect(sendMail).toHaveBeenCalledTimes(1);
  expect(sendMail.mock.calls[0][0].to).toBe(email);
});

test('a mail failure does not change the answer', async () => {
  sendMail.mockRejectedValue(new Error('smtp down'));
  jest.spyOn(console, 'error').mockImplementationOnce(() => {});

  expect((await post('forgot-password', { email })).status).toBe(200);
});

test('the link points at the configured frontend, not at the request headers', async () => {
  await post('forgot-password', { email }).set('Host', 'evil.example').set('Origin', 'http://evil.example');

  expect(sendMail.mock.calls[0][0].text).toContain(`${process.env.FRONTEND_ORIGIN}/reset-password#token=`);
});

test('a valid link sets the new password once', async () => {
  await post('forgot-password', { email });
  const token = mailedToken();

  expect((await post('reset-password/check', { token })).status).toBe(200);
  expect((await post('reset-password', { token, password: 'new-password' })).status).toBe(200);
  expect((await login('new-password')).status).toBe(200);
  expect((await login('old-password')).status).toBe(401);

  expect((await post('reset-password/check', { token })).status).toBe(400);
  expect((await post('reset-password', { token, password: 'third-password' })).status).toBe(400);
  expect((await login('new-password')).status).toBe(200);
});

test('one link used twice at the same time wins only once', async () => {
  await post('forgot-password', { email });
  const token = mailedToken();

  const results = await Promise.all(['password-one', 'password-two'].map(
    (password) => post('reset-password', { token, password }),
  ));

  expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
});

test('expired, forged and session tokens are rejected and the password is unchanged', async () => {
  const user = await prisma.user.findUnique({ where: { email }, omit: { passwordHash: false } });
  const session = (await login('old-password')).headers['set-cookie'][0].match(/session=([^;]+)/)[1];
  const bad = [signResetToken(user.id, user.passwordHash, -1), signResetToken(user.id, 'wrong'), session, 'junk', undefined];

  for (const token of bad) {
    const res = await post('reset-password', { token, password: 'new-password' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/invalid or has expired/);
  }
  expect((await login('old-password')).status).toBe(200);
});

test('a reset link cannot be used as a session', async () => {
  await post('forgot-password', { email });

  const res = await request(app).get('/api/auth/me').set('Cookie', [`session=${mailedToken()}`]);

  expect(res.status).toBe(401);
});

test('the new password follows the sign-up length rule', async () => {
  await post('forgot-password', { email });

  expect((await post('reset-password', { token: mailedToken(), password: 'short' })).status).toBe(400);
  expect((await login('old-password')).status).toBe(200);
});
