const { prisma } = require('../lib/prisma');
const { AppError } = require('../errors');
const { requireTeamOwner, assertTeamRecruiting, assertRoleRecruiting } = require('./teamsController');
const { inviteStatusFields, getInviteStatus } = require('../lib/teamParticipation');
const {
  preferredRoleFields, requiredSkillFields, prefersRole, skillNames, countMatchingSkills,
} = require('../lib/recruitmentMatching');

const PAGE_SIZE = 10;

const PUBLIC_USER_FIELDS = {
  id: true,
  name: true,
  firstName: true,
  lastName: true,
  email: true,
  faculty: true,
  studyYear: true,
  skills: { select: { proficiency: true, skill: { select: { id: true, name: true } } } },
  customSkills: { select: { name: true } },
};

async function searchUsers(req, res, next) {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const requestedPage = req.query.page;
    const paginated = requestedPage !== undefined;
    const page = paginated ? Number(requestedPage) : 1;
    const skip = (page - 1) * PAGE_SIZE;
    if (paginated && (
      typeof requestedPage !== 'string' || !/^[1-9]\d*$/.test(requestedPage) || skip > 2147483647
    )) {
      throw new AppError(400, 'page must be a valid positive integer');
    }
    const contains = { contains: q.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' };
    let openRole;
    if (req.params.roleId !== undefined) {
      const team = await requireTeamOwner(req.params.id, req.user.id);
      openRole = await prisma.teamOpenRole.findUnique({
        where: { id: req.params.roleId, teamId: req.params.id },
        include: { role: true, requiredSkills: requiredSkillFields },
      });
      if (!openRole) throw new AppError(404, 'Role not found on this team');
      assertTeamRecruiting(team.status);
      assertRoleRecruiting(openRole);
    }
    const limit = paginated ? PAGE_SIZE + 1 : 20;
    let users = await prisma.user.findMany({
      where: {
        profileComplete: true,
        id: { not: req.user.id },
        ...(q
          ? {
              OR: [
                { firstName: contains },
                { lastName: contains },
                { name: contains },
                { email: contains },
                { skills: { some: { skill: { name: contains } } } },
                { customSkills: { some: { name: contains } } },
              ],
            }
          : {}),
      },
      select: openRole ? { ...PUBLIC_USER_FIELDS, ...preferredRoleFields } : PUBLIC_USER_FIELDS,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...(openRole ? {} : { skip, take: limit }),
    });
    if (openRole) {
      users = users
        .map((user) => ({
          user,
          preferred: Number(prefersRole(user, openRole)),
          hits: openRole.requiredSkills.length ? countMatchingSkills(skillNames(user), openRole) : 0,
        }))
        .sort((a, b) => b.hits - a.hits || b.preferred - a.preferred)
        .slice(skip, skip + limit)
        .map(({ user: { preferredRoles, customRoles, ...user } }) => user);
    }
    const hasNext = paginated && users.length > PAGE_SIZE;
    if (paginated) users = users.slice(0, PAGE_SIZE);
    if (openRole && users.length) {
      const entries = await prisma.application.findMany({
        where: { teamId: openRole.teamId, userId: { in: users.map(({ id }) => id) } },
        select: { userId: true, ...inviteStatusFields },
      });
      const byUser = new Map();
      for (const entry of entries) {
        if (!byUser.has(entry.userId)) byUser.set(entry.userId, []);
        byUser.get(entry.userId).push(entry);
      }
      users = users.map((user) => ({ ...user, inviteStatus: getInviteStatus(byUser.get(user.id) ?? [], openRole.id) }));
    }
    res.json(paginated ? { users, page, hasNext } : users);
  } catch (err) {
    next(err);
  }
}

module.exports = { searchUsers };
