import { useContext, useEffect, useState } from 'react';
import { profileApi } from '../services/api';
import { UserContext } from '../context/UserContext';
import { displayName, initials } from '../lib/names';
import { getProfileSkills, PROFILE_SECTION_FIELDS, profileToFormData, saveSection, validateSection } from '../lib/profileForm';
import Step1_PersonalInfo from './Onboarding/Step1_PersonalInfo';
import Step2_AcademicInfo from './Onboarding/Step2_AcademicInfo';
import Step3_Skills from './Onboarding/Step3_Skills';
import Step4_Interests from './Onboarding/Step4_Interests';
import { ProfileLinks, WeeklyAvailability } from './Onboarding/Step5_Availability';
import { AVAILABILITY_OPTIONS } from '../lib/profileOptions';
import { ErrorBox, Spinner } from '../components/Feedback';

const heading = { fontFamily: 'Outfit, sans-serif' };

const LEVEL_COLORS = {
  beginner: '#64748b',
  intermediate: '#0891b2',
  advanced: '#7c3aed',
  expert: '#059669',
};

const LINK_STYLES = {
  GitHub: { icon: 'GH', bg: '#24292e' },
  LinkedIn: { icon: 'in', bg: '#0077b5' },
  Telegram: { icon: 'TG', bg: '#2aabee' },
};

function Card({ title, children }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 sm:p-6 space-y-3">
      <h2 className="text-slate-900 font-bold text-sm" style={heading}>
        {title}
      </h2>
      {children}
    </div>
  );
}

function NotSet() {
  return <p className="text-sm text-slate-400">Not set</p>;
}

function Chips({ items, className }) {
  if (items.length === 0) return <NotSet />;
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => (
        <span key={item} className={`max-w-full wrap-anywhere px-4 py-1.5 text-sm font-medium rounded-xl border ${className}`}>
          {item}
        </span>
      ))}
    </div>
  );
}

export default function ProfilePage() {
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [photoProcessing, setPhotoProcessing] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const { refreshUser } = useContext(UserContext);

  useEffect(() => {
    profileApi.getProfile().then(setProfile).catch((err) => setError(err.message));
  }, []);

  const patchDraft = (patch) => setDraft((prev) => prev && { ...prev, ...patch });
  const editing = draft !== null;
  const original = editing ? profileToFormData(profile) : null;
  const changed = editing ? PROFILE_SECTION_FIELDS.flatMap((fields, index) => {
    const modified = fields.filter((field) => JSON.stringify(draft[field]) !== JSON.stringify(original[field]));
    return modified.length ? [{ index, fields: modified }] : [];
  }) : [];
  const problems = Object.fromEntries(changed.flatMap(({ index, fields }) =>
    Object.entries(validateSection(index, draft, 0)).filter(([field]) => fields.includes(field)),
  ));
  const errors = attempted ? problems : {};

  const closeEditor = () => {
    setDraft(null);
    setError('');
    setAttempted(false);
  };

  const save = async () => {
    setError('');
    setAttempted(true);
    if (Object.keys(problems).length) return;

    setSaving(true);
    try {
      for (const { index, fields } of changed) await saveSection(index, draft, fields);
      setProfile(await profileApi.getProfile());
      await refreshUser?.();
      closeEditor();
    } catch (err) {
      setError(err.message || 'Failed to save changes. Please try again.');
      // Earlier requests may have succeeded. Refresh the saved values while keeping the draft.
      await profileApi.getProfile().then(async (latest) => {
        setProfile(latest);
        await refreshUser?.();
      }).catch(() => {});
    } finally {
      setSaving(false);
    }
  };

  if (!profile) {
    return <main className="p-8 bg-slate-50 min-h-screen">{error ? <ErrorBox message={error} /> : <Spinner />}</main>;
  }

  const actions = editing && (
    <div className="flex flex-wrap items-center justify-end gap-3">
      <button
        type="button"
        onClick={closeEditor}
        disabled={saving || photoProcessing}
        className="px-5 py-2.5 border border-slate-200 text-slate-600 text-sm font-medium rounded-xl hover:bg-slate-50 transition-colors"
      >
        Cancel
      </button>
      <button
        type="button"
        onClick={save}
        disabled={saving || photoProcessing || changed.length === 0}
        className="px-5 py-2.5 bg-blue-600 text-white text-sm font-semibold rounded-xl hover:bg-blue-700 transition-colors disabled:opacity-50"
      >
        {saving ? 'Saving...' : 'Save changes'}
      </button>
    </div>
  );
  const availability = AVAILABILITY_OPTIONS.find((o) => o.id === profile.availability)?.title;
  const skills = getProfileSkills(profile);
  const links = [
    profile.githubUrl && { href: profile.githubUrl, label: 'GitHub' },
    profile.linkedinUrl && { href: profile.linkedinUrl, label: 'LinkedIn' },
    profile.telegramHandle && { href: `https://t.me/${profile.telegramHandle.replace(/^@/, '')}`, label: 'Telegram' },
  ].filter(Boolean);

  return (
    <main className="bg-slate-50 min-h-screen p-4 sm:p-8">
      <div className="max-w-3xl mx-auto space-y-4">
        {/* Header */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 sm:p-8 space-y-5 wrap-anywhere">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row">
            <div className="flex min-w-0 items-center gap-3 sm:gap-5">
              <div
                className="size-14 sm:size-20 shrink-0 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center text-2xl font-bold select-none overflow-hidden"
                style={heading}
              >
                {profile.avatarUrl ? (
                  <img src={profile.avatarUrl} alt="" className="size-full object-cover" />
                ) : initials(profile)}
              </div>
              <div>
                <h1 className="text-slate-900 text-2xl font-bold" style={heading}>
                  {displayName(profile)}
                </h1>
                <p className="text-sm text-slate-500 mt-0.5">
                  {[profile.faculty, profile.studyYear].filter(Boolean).join(' · ') || profile.email}
                </p>
              </div>
            </div>
            {!editing && (
              <button
                type="button"
                onClick={() => setDraft(profileToFormData(profile))}
                className="flex-shrink-0 px-4 py-2.5 bg-blue-600 text-white text-sm font-semibold rounded-xl hover:bg-blue-700 transition-colors shadow-sm shadow-blue-200"
              >
                Edit profile
              </button>
            )}
          </div>

          {!editing && profile.bio && <p className="text-sm text-slate-600 leading-relaxed">{profile.bio}</p>}
        </div>

        {editing && <ErrorBox message={error} />}
        {actions}

        <fieldset className="min-w-0 space-y-4" disabled={saving}>
          {editing && (
            <>
              <Card title="Personal info">
                <Step1_PersonalInfo data={draft} update={patchDraft} errors={errors} onPhotoProcessing={setPhotoProcessing} />
              </Card>
              <Card title="Academic info">
                <Step2_AcademicInfo data={draft} update={patchDraft} errors={errors} showDirectoryNotice={false} />
              </Card>
            </>
          )}

          {/* Skills */}
          <Card title="Skills">
            {editing ? (
              <Step3_Skills data={draft.skills} minSkills={0} update={(next) => patchDraft({ skills: next })} />
            ) : skills.length === 0 ? (
              <NotSet />
            ) : (
              <div className="flex flex-wrap gap-2">
                {skills.map((s) => {
                  const level = s.level?.toLowerCase();
                  const color = LEVEL_COLORS[level] || LEVEL_COLORS.beginner;
                  return (
                    <div
                      key={s.name}
                      className="flex min-w-0 max-w-full flex-wrap items-center gap-2 pl-3 pr-2 py-1.5 bg-slate-50 border border-slate-200 rounded-xl"
                    >
                      <span className="min-w-0 wrap-anywhere text-sm font-medium text-slate-800">{s.name}</span>
                      {level && (
                        <span
                          className="text-xs font-medium px-2 py-0.5 rounded-full capitalize"
                          style={{ color, background: color + '18' }}
                        >
                          {level}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Interests & roles */}
          {editing ? (
            <Card title="Interests & preferred roles">
              <Step4_Interests data={draft} update={patchDraft} />
            </Card>
          ) : (
            <>
              <Card title="Interests">
                <Chips
                  items={[...new Set([
                    ...profile.interests.map((i) => i.interest.name),
                    ...(profile.customInterests ?? []).map((i) => i.name),
                  ])]}
                  className="border-blue-100 bg-blue-50 text-blue-700"
                />
              </Card>
              <Card title="Preferred roles">
                <Chips
                  items={[...new Set([
                    ...profile.preferredRoles.map((r) => r.role.name),
                    ...(profile.customRoles ?? []).map((r) => r.name),
                  ])]}
                  className="border-emerald-100 bg-emerald-50 text-emerald-700"
                />
              </Card>
            </>
          )}
          {/* Availability */}
          <Card title="Weekly availability">
            {editing ? (
              <WeeklyAvailability
                value={draft.availability}
                onChange={(value) => patchDraft({ availability: value })}
                error={errors.availability}
              />
            ) : availability ? (
              <div className="inline-block px-4 py-2.5 rounded-xl border border-blue-500 bg-blue-50 ring-1 ring-blue-400 text-sm font-semibold text-blue-700">
                {availability}
              </div>
            ) : (
              <NotSet />
            )}
          </Card>

          {/* Links */}
          <Card title="Social & professional links">
            {editing ? (
              <ProfileLinks links={draft.links} onChange={(next) => patchDraft({ links: next })} />
            ) : links.length === 0 ? (
              <NotSet />
            ) : (
              <div className="space-y-2.5">
                {links.map((l) => (
                  <a
                    key={l.label}
                    href={l.href}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-3 group"
                  >
                    <span
                      className="w-9 h-9 rounded-lg flex items-center justify-center text-xs font-bold text-white flex-shrink-0"
                      style={{ background: LINK_STYLES[l.label].bg }}
                    >
                      {LINK_STYLES[l.label].icon}
                    </span>
                    <span className="text-sm font-semibold text-blue-600 group-hover:underline">{l.label}</span>
                  </a>
                ))}
              </div>
            )}
          </Card>
        </fieldset>
        {actions}
      </div>
    </main>
  );
}
