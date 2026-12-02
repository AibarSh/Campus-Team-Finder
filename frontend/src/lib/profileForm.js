import { profileApi } from '../services/api';
import { saveProfilePhoto } from './profilePhoto';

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
export const PROFILE_SECTIONS = [
  { id: 'personal', label: 'Personal info', fields: ['firstName', 'lastName', 'bio', 'photoPreview', 'photoRemoved'] },
  { id: 'academic', label: 'Academic info', fields: ['faculty', 'studyYear'] },
  { id: 'skills', label: 'Skills', fields: ['skills'] },
  { id: 'interests', label: 'Interests & roles', fields: ['interests', 'roles', 'customInterests', 'customRoles'] },
  { id: 'availability', label: 'Availability & links', fields: ['availability', 'links'] },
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

export async function saveSection(index, d) {
  if (index === 0) {
    await profileApi.updateProfile({
      firstName: d.firstName.trim(),
      lastName: d.lastName.trim(),
      bio: d.bio || null,
    });
    // Photo: no-op until the backend endpoint exists (see lib/profilePhoto.js)
    await saveProfilePhoto({ file: d.photoFile, removed: d.photoRemoved });
  } else if (index === 1) {
    await profileApi.updateProfile({ faculty: d.faculty, studyYear: d.studyYear });
  } else if (index === 2) {
    await profileApi.updateSkills(
      d.skills.filter((s) => s.id !== null).map((s) => ({ skillId: s.id, proficiency: s.level })),
      d.skills.filter((s) => s.id === null).map((s) => ({ name: s.name, proficiency: s.level })),
    );
  } else if (index === 3) {
    await profileApi.updateInterests(d.interests, d.customInterests);
    await profileApi.updatePreferredRoles(d.roles, d.customRoles);
  } else {
    await profileApi.updateProfile({
      availability: d.availability,
      githubUrl: d.links?.github || null,
      linkedinUrl: d.links?.linkedin || null,
      telegramHandle: d.links?.telegram || null,
    });
  }
}
