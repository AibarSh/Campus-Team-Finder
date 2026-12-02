import { useContext, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Step1_PersonalInfo from './Onboarding/Step1_PersonalInfo';
import Step2_AcademicInfo from './Onboarding/Step2_AcademicInfo';
import Step3_Skills from './Onboarding/Step3_Skills';
import Step4_Interests from './Onboarding/Step4_Interests';
import Step5_Availability from './Onboarding/Step5_Availability';
import { profileApi } from '../services/api';
import { UserContext } from '../context/UserContext';
import { PROFILE_SECTIONS, profileToFormData, saveSection, validateSection } from '../lib/profileForm';
import { ErrorBox, Spinner } from '../components/Feedback';
import Tabs from '../components/Tabs';

const heading = { fontFamily: 'Outfit, sans-serif' };

const isChanged = (section, a, b) =>
  section.fields.some((field) => JSON.stringify(a[field]) !== JSON.stringify(b[field]));

export default function ProfileEditPage() {
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState(null);
  const [active, setActive] = useState(PROFILE_SECTIONS[0].id);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { refreshUser } = useContext(UserContext);
  const navigate = useNavigate();

  useEffect(() => {
    profileApi
      .getProfile()
      .then((profile) => {
        const data = { ...profileToFormData(profile), photoPreview: '', photoFile: null, photoRemoved: false };
        setSaved(data);
        setForm(data);
      })
      .catch((err) => setError(err.message));
  }, []);

  const changed = form ? PROFILE_SECTIONS.filter((section) => isChanged(section, form, saved)) : [];
  const index = PROFILE_SECTIONS.findIndex((section) => section.id === active);
  // Section components read their initial values on mount, and remount from `form` on each tab change.
  const update = (patch) => {
    setForm((prev) => ({ ...prev, ...patch }));
    setErrors({});
  };

  const save = async () => {
    setError('');
    // Only changed sections are checked and sent, so an untouched gap elsewhere never blocks saving.
    const indexes = changed.map((section) => PROFILE_SECTIONS.indexOf(section));
    for (const i of indexes) {
      const problems = validateSection(i, form, 0);
      if (Object.keys(problems).length) {
        setActive(PROFILE_SECTIONS[i].id);
        setErrors(problems);
        return;
      }
    }

    setSubmitting(true);
    try {
      for (const i of indexes) await saveSection(i, form);
      await refreshUser();
      navigate('/profile');
    } catch (err) {
      setError(err.message || 'Failed to save changes. Please try again.');
      setSubmitting(false);
    }
  };

  const sections = [
    <Step1_PersonalInfo key="personal" data={form} update={update} errors={errors} />,
    <Step2_AcademicInfo key="academic" data={form} update={update} errors={errors} />,
    <Step3_Skills key="skills" data={form?.skills} minSkills={0} update={(skills) => update({ skills })} />,
    <Step4_Interests key="interests" data={form} update={update} />,
    <Step5_Availability key="availability" data={form} update={update} errors={errors} />,
  ];

  return (
    <main className="bg-slate-50 min-h-screen p-4 sm:p-8">
      <div className="max-w-3xl mx-auto space-y-4">
        <div>
          <h1 className="text-slate-900 text-2xl font-bold" style={heading}>
            Edit profile
          </h1>
          <p className="text-sm text-slate-500 mt-1">Open any section, change what you need, then save.</p>
        </div>

        <div className="overflow-x-auto whitespace-nowrap">
          <Tabs
            tabs={PROFILE_SECTIONS.map((section) => ({
              id: section.id,
              label: changed.includes(section) ? `${section.label} •` : section.label,
            }))}
            active={active}
            onChange={(id) => {
              setActive(id);
              setErrors({});
            }}
          />
        </div>

        <ErrorBox message={error} />

        {form ? (
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 sm:p-8">{sections[index]}</div>
        ) : (
          !error && <Spinner />
        )}

        <div className="flex items-center justify-end gap-3">
          {changed.length > 0 && <p className="mr-auto text-xs text-slate-500">• marks unsaved changes</p>}
          <Link
            to="/profile"
            className="px-6 py-2.5 border border-slate-200 text-slate-600 text-sm font-medium rounded-xl hover:bg-slate-50 transition-colors"
          >
            Cancel
          </Link>
          <button
            type="button"
            onClick={save}
            disabled={submitting || changed.length === 0}
            className="px-6 py-2.5 bg-blue-600 text-white text-sm font-semibold rounded-xl hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {submitting ? 'Saving...' : 'Save changes'}
          </button>
        </div>
      </div>
    </main>
  );
}
