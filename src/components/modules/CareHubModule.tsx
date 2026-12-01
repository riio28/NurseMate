import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Check, LogOut, ShieldCheck, UserCheck } from 'lucide-react';
import { useNurseMate } from '../../context/NurseMateContext';
import { ModuleChrome } from '../ModuleChrome';

export function CareHubModule() {
  const {
    workspace,
    isAuthenticated,
    setAuthModalOpen,
    logout,
    toggleMedication,
    updateProfile,
    enterPortal,
  } = useNurseMate();

  const [linkedEmail, setLinkedEmail] = useState(workspace.user?.linkedPatientEmail ?? '');
  const [caregiverSharing, setCaregiverSharing] = useState(workspace.user?.caregiverSharing ?? true);
  const [profileSaved, setProfileSaved] = useState(false);

  const latestVital = workspace.vitals[workspace.vitals.length - 1];
  const takenCount = workspace.medications.filter((m) => m.takenToday).length;
  const adherence = useMemo(() => {
    if (workspace.medications.length === 0) return 100;
    return Math.round((takenCount / workspace.medications.length) * 100);
  }, [takenCount, workspace.medications.length]);

  const subjectUser = workspace.linkedPatient ?? workspace.user;

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateProfile({ linkedPatientEmail: linkedEmail, caregiverSharing });
    setProfileSaved(true);
    window.setTimeout(() => setProfileSaved(false), 2500);
  };

  return (
    <div className="min-h-screen bg-[#111413] text-[#F6F3EC]">
      <ModuleChrome
        title="Personal Care Hub"
        subtitle="Unified overview for patients and linked family caregivers"
        theme="dark"
      />

      <div className="mx-auto max-w-[1440px] space-y-8 px-6 py-8 md:px-12">
        {/* Account & Role Header */}
        <section className="flex flex-col justify-between gap-6 rounded-3xl border border-[#F6F3EC]/12 bg-[#16231E] p-6 sm:p-8 md:flex-row md:items-center">
          <div>
            <p className="text-xs font-medium text-[#9CB3A6]">
              {isAuthenticated
                ? `${workspace.user?.role === 'caregiver' ? 'Caregiver Account' : 'Patient Account'} · ${workspace.user?.email}`
                : 'Guest Preview Workspace'}
            </p>
            <h2 className="mt-1 font-display text-3xl font-semibold tracking-tight">
              {isAuthenticated
                ? workspace.linkedPatient
                  ? `Caring for ${workspace.linkedPatient.name}`
                  : `Welcome, ${workspace.user?.name}`
                : 'Your Personal Care Overview'}
            </h2>
            <p className="mt-1 text-sm text-[#F6F3EC]/70">
              {isAuthenticated
                ? 'All medications, vitals, mood check-ins, and emergency contacts are persisted under your session.'
                : 'Sign in or create a Patient or Caregiver account to save your health records across sessions.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {isAuthenticated ? (
              <button
                type="button"
                onClick={logout}
                className="inline-flex items-center gap-2 rounded-xl border border-[#F6F3EC]/20 px-4 py-2.5 text-xs font-semibold text-[#F6F3EC] hover:border-[#EF4444] hover:text-[#FCA5A5] cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#B8F135] px-5 py-3 text-xs font-semibold text-[#111413] hover:bg-[#c8f952] cursor-pointer"
              >
                <UserCheck className="h-4 w-4" />
                Sign In / Register
              </button>
            )}
          </div>
        </section>

        {/* Key Overview Metrics */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-[#F6F3EC]/12 bg-[#16231E] p-5">
            <span className="text-xs text-[#9CB3A6]">Medication Adherence</span>
            <p className="mt-2 font-mono-data text-3xl font-semibold text-[#B8F135] tabular-nums">
              {adherence}%
            </p>
            <p className="mt-1 text-xs text-[#F6F3EC]/65">
              {takenCount} of {workspace.medications.length} taken today
            </p>
          </div>

          <div className="rounded-2xl border border-[#F6F3EC]/12 bg-[#16231E] p-5">
            <span className="text-xs text-[#9CB3A6]">Latest Heart Rate</span>
            <p className="mt-2 font-mono-data text-3xl font-semibold tabular-nums">
              {latestVital ? latestVital.heartRate : '--'}{' '}
              <span className="text-sm font-normal text-[#9CB3A6]">bpm</span>
            </p>
            <p className="mt-1 text-xs text-[#F6F3EC]/65">
              SpO2 {latestVital ? `${latestVital.spo2}%` : '--'}
            </p>
          </div>

          <div className="rounded-2xl border border-[#F6F3EC]/12 bg-[#16231E] p-5">
            <span className="text-xs text-[#9CB3A6]">Blood Pressure</span>
            <p className="mt-2 font-mono-data text-3xl font-semibold tabular-nums">
              {latestVital ? `${latestVital.systolicBp}/${latestVital.diastolicBp}` : '--'}
            </p>
            <p className="mt-1 text-xs text-[#F6F3EC]/65">mmHg resting baseline</p>
          </div>

          <div className="rounded-2xl border border-[#F6F3EC]/12 bg-[#16231E] p-5">
            <span className="text-xs text-[#9CB3A6]">Recent Wellbeing</span>
            <p className="mt-2 font-display text-2xl font-semibold">
              {workspace.moods[0]?.mood ?? 'Grounded'}
            </p>
            <p className="mt-1 text-xs text-[#F6F3EC]/65">
              {workspace.moods[0] ? `Intensity ${workspace.moods[0].intensity}/10` : 'No recent logs'}
            </p>
          </div>
        </section>

        {/* Main Grid: Today's Schedule, Activity, Caregiver Link, Portal Shortcuts */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <div className="rounded-2xl border border-[#F6F3EC]/12 bg-[#16231E] p-6">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-xl font-semibold">Today’s Medication Schedule</h3>
                <button
                  type="button"
                  onClick={() => enterPortal('nurse')}
                  className="text-xs font-semibold text-[#B8F135] hover:underline cursor-pointer"
                >
                  Manage in AI Nurse
                </button>
              </div>
              <div className="mt-4 divide-y divide-[#F6F3EC]/10">
                {workspace.medications.map((med) => (
                  <div key={med.id} className="flex items-center justify-between gap-4 py-3">
                    <div>
                      <p className="text-sm font-semibold">
                        {med.name} <span className="font-normal text-[#9CB3A6]">{med.dosage}</span>
                      </p>
                      <p className="font-mono-data text-xs text-[#9CB3A6] tabular-nums">
                        {med.scheduleTime} · {med.frequency}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void toggleMedication(med.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                        med.takenToday
                          ? 'bg-[#B8F135] text-[#111413]'
                          : 'border border-[#F6F3EC]/25 text-[#F6F3EC]'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" />
                      {med.takenToday ? 'Taken' : 'Mark Taken'}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-[#F6F3EC]/12 bg-[#16231E] p-6">
              <h3 className="font-display text-xl font-semibold">Recent Care Activity</h3>
              <div className="mt-4 space-y-3">
                {workspace.activities.slice(0, 6).map((act) => (
                  <div
                    key={act.id}
                    className="flex items-center justify-between gap-4 border-b border-[#F6F3EC]/8 pb-2.5 text-xs last:border-0 last:pb-0"
                  >
                    <span className="text-[#F6F3EC]/90">{act.summary}</span>
                    <span className="font-mono-data text-[#9CB3A6] shrink-0">
                      {new Date(act.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: Portals & Caregiver Linking */}
          <div className="space-y-6 lg:col-span-5">
            <div className="rounded-2xl border border-[#F6F3EC]/12 bg-[#16231E] p-6">
              <h3 className="font-display text-xl font-semibold">Access All Four Worlds</h3>
              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {(
                  [
                    ['nurse', '01 · AI Nurse'],
                    ['therapist', '02 · AI Therapist'],
                    ['hospitals', '03 · Hospitals'],
                    ['sos', '04 · Emergency SOS'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => enterPortal(id)}
                    className="flex items-center justify-between rounded-xl border border-[#F6F3EC]/15 bg-[#111413] px-4 py-3 text-xs font-semibold transition-colors hover:border-[#B8F135] hover:text-[#B8F135] cursor-pointer"
                  >
                    <span>{label}</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                ))}
              </div>
            </div>

            {isAuthenticated ? (
              <form
                onSubmit={handleProfileSave}
                className="rounded-2xl border border-[#F6F3EC]/12 bg-[#16231E] p-6 space-y-4"
              >
                <div className="flex items-center gap-2 text-xs font-medium text-[#9CB3A6]">
                  <ShieldCheck className="h-4 w-4 text-[#B8F135]" />
                  <span>Caregiver & Sharing Preferences</span>
                </div>
                <p className="text-xs text-[#F6F3EC]/70">
                  Blood type: {subjectUser?.bloodType ?? 'O+'} · Allergies:{' '}
                  {subjectUser?.allergies ?? 'None reported'}
                </p>

                {workspace.user?.role === 'caregiver' ? (
                  <label className="block space-y-1 text-xs">
                    <span className="text-[#9CB3A6]">Linked Patient Email</span>
                    <input
                      type="email"
                      value={linkedEmail}
                      onChange={(e) => setLinkedEmail(e.target.value)}
                      placeholder="patient@example.com"
                      className="w-full rounded-lg border border-[#F6F3EC]/15 bg-[#111413] px-3 py-2 text-sm"
                    />
                  </label>
                ) : (
                  <label className="flex items-center justify-between gap-3 text-xs">
                    <span>Allow linked caregiver to view schedule & vitals</span>
                    <input
                      type="checkbox"
                      checked={caregiverSharing}
                      onChange={(e) => setCaregiverSharing(e.target.checked)}
                      className="h-4 w-4 accent-[#B8F135]"
                    />
                  </label>
                )}

                <button
                  type="submit"
                  className="rounded-lg bg-[#B8F135] px-4 py-2 text-xs font-semibold text-[#111413] cursor-pointer"
                >
                  {profileSaved ? 'Preferences Saved' : 'Save Preferences'}
                </button>
              </form>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
