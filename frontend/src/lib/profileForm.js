import { profileApi } from '../services/api';

export function getProfileSkills(profile) {
  return [
    ...profile.skills.map((s) => ({ id: s.skill.id, name: s.skill.name, level: s.proficiency })),
    ...(profile.customSkills ?? []).map((s) => ({ id: null, name: s.name, level: s.proficiency })),
  ];
}

// Shape must match OnboardingWizard's formData
export function profileToFormData(profile) {
  return {
    firstName: profile.firstName || '',
    lastName: profile.lastName || '',
    bio: profile.bio || '',
    avatarUrl: profile.avatarUrl || null,
    faculty: profile.faculty || '',
    studyYear: profile.studyYear || '',
    skills: getProfileSkills(profile),
    interests: profile.interests.map((i) => i.interest.id),
    roles: profile.preferredRoles.map((r) => r.role.id),
    customInterests: (profile.customInterests ?? []).map((i) => i.name),
    customRoles: (profile.customRoles ?? []).map((r) => r.name),
    availability: profile.availability || '',
    links: {
      github: profile.githubUrl || '',
      linkedin: profile.linkedinUrl || '',
      telegram: profile.telegramHandle || '',
    },
  };
}

// Sections are in wizard step order; an index identifies one in both setup and editing.
export const PROFILE_SECTION_FIELDS = [
  ['firstName', 'lastName', 'bio', 'avatarUrl'],
  ['faculty', 'studyYear'],
  ['skills'],
  ['interests', 'roles', 'customInterests', 'customRoles'],
  ['availability', 'links'],
];

// Required fields per section. Returns { fieldName: message }; empty object means it is valid.
export function validateSection(index, d, minSkills) {
  const e = {};
  if (index === 0) {
    if (!d.firstName?.trim()) e.firstName = 'First name is required';
    if (!d.lastName?.trim()) e.lastName = 'Last name is required';
  } else if (index === 1) {
    if (!d.faculty) e.faculty = 'Select your faculty';
    if (!d.studyYear) e.studyYear = 'Select your study year';
  } else if (index === 2) {
    if (d.skills.length < minSkills) e.skills = `Add at least ${minSkills} skills`;
  } else if (index === 4) {
    if (!d.availability) e.availability = 'Select your weekly availability';
  }
  return e;
}

export async function saveSection(index, d, fields = PROFILE_SECTION_FIELDS[index]) {
  if (index === 0) {
    const personal = {
      firstName: d.firstName.trim(),
      lastName: d.lastName.trim(),
      bio: d.bio || null,
      avatarUrl: d.avatarUrl,
    };
    await profileApi.updateProfile(Object.fromEntries(fields.map((field) => [field, personal[field]])));
  } else if (index === 1) {
    await profileApi.updateProfile(Object.fromEntries(fields.map((field) => [field, d[field]])));
  } else if (index === 2) {
    await profileApi.updateSkills(
      d.skills.filter((s) => s.id !== null).map((s) => ({ skillId: s.id, proficiency: s.level })),
      d.skills.filter((s) => s.id === null).map((s) => ({ name: s.name, proficiency: s.level })),
    );
  } else if (index === 3) {
    if (fields.includes('interests') || fields.includes('customInterests')) {
      await profileApi.updateInterests(d.interests, d.customInterests);
    }
    if (fields.includes('roles') || fields.includes('customRoles')) {
      await profileApi.updatePreferredRoles(d.roles, d.customRoles);
    }
  } else {
    const links = {
      githubUrl: d.links?.github || null,
      linkedinUrl: d.links?.linkedin || null,
      telegramHandle: d.links?.telegram || null,
    };
    await profileApi.updateProfile({
      ...(fields.includes('availability') && { availability: d.availability }),
      ...(fields.includes('links') && links),
    });
  }
}
