const request = require('supertest');
const { createApp } = require('../../src/index');
const { prisma } = require('../../src/lib/prisma');
const { signSessionToken } = require('../../src/lib/jwt');
const { resetDb } = require('../helpers/resetDb');

const app = createApp();
let lead;
let first;
let second;
let team;
let openRole;

const cookie = (user) => `session=${signSessionToken(user.id)}`;
const newUser = (name) => prisma.user.create({
  data: { email: `${name}@kbtu.kz`, name, profileComplete: true },
});
const newRequest = (user, direction, role = openRole) => prisma.application.create({
  data: { teamId: team.id, teamOpenRoleId: role.id, userId: user.id, direction },
});
// The lead decides applications; the student decides invitations.
const accept = (row, student) => request(app)
  .patch(`/api/applications/${row.id}`)
  .set('Cookie', [cookie(row.direction === 'APPLICATION' ? lead : student)])
  .send({ status: 'ACCEPTED' });
const filled = async (role = openRole) =>
  (await prisma.teamOpenRole.findUnique({ where: { id: role.id } })).slotsFilled;

beforeEach(async () => {
  await resetDb();
  [lead, first, second] = await Promise.all(['lead', 'first', 'second'].map(newUser));
  const role = await prisma.role.create({ data: { name: 'Data Scientist' } });
  team = await prisma.team.create({ data: { name: 'Team A', creatorId: lead.id, status: 'PUBLISHED' } });
  openRole = await prisma.teamOpenRole.create({ data: { teamId: team.id, roleId: role.id, slotsTotal: 2 } });
});

afterAll(async () => {
  await prisma.$disconnect();
});

test.each([
  ['APPLICATION', 'INVITATION'],
  ['INVITATION', 'APPLICATION'],
])('one student fills one spot: %s accepted before %s', async (a, b) => {
  const one = await newRequest(first, a);
  const two = await newRequest(first, b);

  expect((await accept(one, first)).status).toBe(200);
  expect((await accept(two, first)).status).toBe(409);
  expect((await prisma.application.findUnique({ where: { id: two.id } })).status).toBe('SUPERSEDED');
  expect(await filled()).toBe(1);
});

test('one student fills one spot when both are accepted at the same time', async () => {
  for (let i = 0; i < 5; i += 1) {
    await prisma.application.deleteMany();
    await prisma.teamOpenRole.update({ where: { id: openRole.id }, data: { slotsFilled: 0 } });
    const application = await newRequest(first, 'APPLICATION');
    const invitation = await newRequest(first, 'INVITATION');

    const results = await Promise.all([accept(application, first), accept(invitation, first)]);

    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await filled()).toBe(1);
  }
});

test('a second student takes the other spot; repeating a decision changes nothing', async () => {
  const application = await newRequest(first, 'APPLICATION');
  const invitation = await newRequest(first, 'INVITATION');
  await accept(application, first);
  await accept(invitation, first);
  const other = await newRequest(second, 'APPLICATION');

  expect((await accept(other, second)).status).toBe(200);
  expect(await filled()).toBe(2);
  expect((await accept(other, second)).status).toBe(409);
  expect((await accept(invitation, first)).status).toBe(409);
  expect(await filled()).toBe(2);
});

test('the same student cannot accept their other request after the role is full', async () => {
  const application = await newRequest(first, 'APPLICATION');
  const invitation = await newRequest(first, 'INVITATION');
  await accept(application, first);
  await accept(await newRequest(second, 'APPLICATION'), second);

  expect((await accept(invitation, first)).status).toBe(409);
  expect(await filled()).toBe(2);
});

test('simultaneous decisions across two roles fill only one spot in the team', async () => {
  const role = await prisma.role.create({ data: { name: 'Backend' } });
  const otherRole = await prisma.teamOpenRole.create({ data: { teamId: team.id, roleId: role.id, slotsTotal: 1 } });

  const application = await newRequest(first, 'APPLICATION');
  const invitation = await newRequest(first, 'INVITATION', otherRole);
  const decisions = await Promise.all([accept(application, first), accept(invitation, first)]);

  expect(decisions.map(({ status }) => status).sort()).toEqual([200, 409]);
  expect(await filled() + await filled(otherRole)).toBe(1);
  expect(await prisma.application.findMany({
    where: { teamId: team.id, userId: first.id }, select: { status: true },
  })).toEqual(expect.arrayContaining([{ status: 'ACCEPTED' }, { status: 'SUPERSEDED' }]));
});
