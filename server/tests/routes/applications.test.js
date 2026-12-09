const request = require('supertest');
const { createApp } = require('../../src/index');
const { prisma } = require('../../src/lib/prisma');
const { signSessionToken } = require('../../src/lib/jwt');
const { resetDb } = require('../helpers/resetDb');

let applicant;
let applicantCookie;
let team;
let teamOpenRole;

beforeEach(async () => {
  await resetDb();
  const owner = await prisma.user.create({
    data: { email: 'owner@kbtu.kz', name: 'Owner' },
  });
  applicant = await prisma.user.create({
    data: { email: 'applicant@kbtu.kz', name: 'Applicant', profileComplete: true },
  });
  applicantCookie = `session=${signSessionToken(applicant.id)}`;

  const role = await prisma.role.create({ data: { name: 'Backend' } });
  team = await prisma.team.create({ data: { name: 'Team A', creatorId: owner.id, status: 'PUBLISHED' } });
  teamOpenRole = await prisma.teamOpenRole.create({ data: { teamId: team.id, roleId: role.id, slotsTotal: 2 } });
});

afterAll(async () => {
  await prisma.$disconnect();
});

test('applies to an open role and shows up in my applications', async () => {
  const applyRes = await request(createApp())
    .post(`/api/teams/${team.id}/roles/${teamOpenRole.id}/apply`)
    .set('Cookie', [applicantCookie]);

  expect(applyRes.status).toBe(201);
  expect(applyRes.body.status).toBe('SENT');
  expect(applyRes.body.direction).toBe('APPLICATION');

  const mineRes = await request(createApp()).get('/api/applications/mine').set('Cookie', [applicantCookie]);
  expect(mineRes.status).toBe(200);
  expect(mineRes.body).toHaveLength(1);
  expect(mineRes.body[0].team.name).toBe('Team A');
});

test('rejects a duplicate application to the same role', async () => {
  await request(createApp()).post(`/api/teams/${team.id}/roles/${teamOpenRole.id}/apply`).set('Cookie', [applicantCookie]);
  const res = await request(createApp())
    .post(`/api/teams/${team.id}/roles/${teamOpenRole.id}/apply`)
    .set('Cookie', [applicantCookie]);
  expect(res.status).toBe(409);
});

test('allows a first application after the student declined an invitation to the same vacant role', async () => {
  await prisma.application.create({
    data: { teamId: team.id, teamOpenRoleId: teamOpenRole.id, userId: applicant.id, direction: 'INVITATION', status: 'DECLINED' },
  });
  const res = await request(createApp())
    .post(`/api/teams/${team.id}/roles/${teamOpenRole.id}/apply`).set('Cookie', [applicantCookie]);
  expect(res.status).toBe(201);
  expect(res.body.direction).toBe('APPLICATION');
});

test('blocks competing applications and reapplying after rejection across roles', async () => {
  const otherRole = await prisma.teamOpenRole.create({
    data: { team: { connect: { id: team.id } }, slotsTotal: 1, role: { create: { name: 'Design' } } },
  });
  const apply = (role) => request(createApp())
    .post(`/api/teams/${team.id}/roles/${role.id}/apply`).set('Cookie', [applicantCookie]);
  const results = await Promise.all([apply(teamOpenRole), apply(otherRole)]);
  expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
  const sent = results.find(({ status }) => status === 201).body;
  await prisma.application.update({ where: { id: sent.id }, data: { status: 'DECLINED' } });
  expect((await apply(otherRole)).status).toBe(409);
  expect((await apply(teamOpenRole)).status).toBe(409);
  expect(await prisma.application.count({ where: { teamId: team.id, userId: applicant.id } })).toBe(1);
});

test('404s when the role does not belong to the team', async () => {
  const otherTeam = await prisma.team.create({ data: { name: 'Team B', creatorId: applicant.id } });
  const res = await request(createApp())
    .post(`/api/teams/${otherTeam.id}/roles/${teamOpenRole.id}/apply`)
    .set('Cookie', [applicantCookie]);
  expect(res.status).toBe(404);
});
