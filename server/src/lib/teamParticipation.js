const PENDING_STATUSES = ['SENT', 'VIEWED'];
const inviteStatusFields = { direction: true, status: true, teamOpenRoleId: true };

function getInviteStatus(entries, roleId) {
  if (entries.some(({ status }) => status === 'ACCEPTED')) return 'ALREADY_MEMBER';
  if (entries.some(({ direction, status, teamOpenRoleId }) =>
    direction === 'INVITATION' && teamOpenRoleId === roleId && PENDING_STATUSES.includes(status),
  )) {
    return 'INVITATION_PENDING';
  }
  if (entries.some(({ direction, status }) => direction === 'APPLICATION' && status === 'DECLINED')) {
    return 'PREVIOUSLY_DECLINED';
  }
  return null;
}

module.exports = { PENDING_STATUSES, inviteStatusFields, getInviteStatus };
