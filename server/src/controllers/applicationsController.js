const { prisma } = require('../lib/prisma');
const { AppError } = require('../errors');
const { lockTeam } = require('./teamsController');
const { PENDING_STATUSES } = require('../lib/teamParticipation');

async function listMyApplications(req, res, next) {
  try {
    const direction = req.query.direction === 'INVITATION' ? 'INVITATION' : 'APPLICATION';
    const applications = await prisma.application.findMany({
      where: { userId: req.user.id, direction },
      include: { team: true, teamOpenRole: { include: { role: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json(applications);
  } catch (err) {
    next(err);
  }
}

async function respondToApplication(req, res, next) {
  try {
    const { status } = req.body;
    if (!['ACCEPTED', 'DECLINED'].includes(status)) {
      throw new AppError(400, 'status must be ACCEPTED or DECLINED');
    }

    const application = await prisma.application.findUnique({
      where: { id: req.params.id },
      include: { team: true },
    });
    if (!application) throw new AppError(404, 'Application not found');

    const isTeamOwner = application.team.creatorId === req.user.id;
    const isTargetUser = application.userId === req.user.id;
    if (application.direction === 'APPLICATION' && !isTeamOwner) {
      throw new AppError(403, 'Only the team creator can decide on this application');
    }
    if (application.direction === 'INVITATION' && !isTargetUser) {
      throw new AppError(403, 'Only the invited user can respond to this invitation');
    }

    const updated = await prisma.$transaction(async (tx) => {
      await lockTeam(tx, application.teamId);
      const current = await tx.application.findUnique({ where: { id: application.id } });
      if (current?.status === 'SUPERSEDED') throw new AppError(409, 'The student already belongs to this team');
      if (!current || !PENDING_STATUSES.includes(current.status)) {
        throw new AppError(409, 'This application has already been decided');
      }

      if (status === 'ACCEPTED') {
        const claim = await tx.teamOpenRole.updateMany({
          where: { id: application.teamOpenRoleId, slotsFilled: { lt: tx.teamOpenRole.fields.slotsTotal } },
          data: { slotsFilled: { increment: 1 } },
        });
        if (claim.count === 0) {
          throw new AppError(409, 'This role has no open slots left');
        }
      }
      const decision = await tx.application.updateMany({
        where: { id: application.id, status: { in: PENDING_STATUSES } },
        data: { status },
      });
      if (!decision.count) throw new AppError(409, 'This application has already been decided');
      if (status === 'ACCEPTED') {
        await tx.application.updateMany({
          where: { teamId: current.teamId, userId: current.userId, status: { in: PENDING_STATUSES } },
          data: { status: 'SUPERSEDED' },
        });
      }
      return { ...current, status };
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
}

module.exports = { listMyApplications, respondToApplication };
