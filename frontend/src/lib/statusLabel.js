const labels = {
  RECRUITMENT_CLOSED: 'Recruitment closed',
  SUPERSEDED: 'Already in team',
  JOINED: 'Joined team',
};

export const statusLabel = (status) => labels[status] ?? status.charAt(0) + status.slice(1).toLowerCase();
