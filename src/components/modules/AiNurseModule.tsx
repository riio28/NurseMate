import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Check,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useNurseMate } from '../../context/NurseMateContext';
import type { ChatMessage, Medication } from '../../types/nursemate';
import { HolographicHeartCanvas } from '../../three/HolographicHeartCanvas';
import { ModuleChrome } from '../ModuleChrome';

const INITIAL_WELCOME_MESSAGE = (): ChatMessage => ({
  id: 'nurse-welcome',
  role: 'assistant',
  content:
    'Hello, I am your NurseMate clinical companion. Ask me about your medication schedule, today’s vital readings, or questions to prepare for your next doctor visit.',
  timestamp: new Date().toISOString(),
});

function renderFormattedReply(content: string): React.ReactNode {
  const parts = content.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#F6F3EC]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic text-[#C6D4CB]">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

type VitalMetricKey = 'heartRate' | 'systolicBp' | 'spo2' | 'glucoseMgDl' | 'sleepHours';

const METRIC_META: Record<
  VitalMetricKey,
  { label: string; unit: string; color: string; normalRange: string }
> = {
  heartRate: { label: 'Heart Rate', unit: 'bpm', color: '#B8F135', normalRange: '60–100 bpm resting' },
  systolicBp: { label: 'Blood Pressure (Sys)', unit: 'mmHg', color: '#9CB3A6', normalRange: '90–120 mmHg' },
  spo2: { label: 'Blood Oxygen (SpO2)', unit: '%', color: '#EAE4D7', normalRange: '95–100%' },
  glucoseMgDl: { label: 'Blood Glucose', unit: 'mg/dL', color: '#F59E0B', normalRange: '70–110 fasting' },
  sleepHours: { label: 'Sleep Duration', unit: 'hrs', color: '#7A9486', normalRange: '7.0–9.0 hrs' },
};

const CHECKIN_SYMPTOMS = [
  'Clear breathing',
  'Hydrated',
  'Fatigue',
  'Headache',
  'Dizziness',
  'Muscle tension',
];

export function AiNurseModule() {
  const {
    workspace,
    toggleMedication,
    addMedication,
    deleteMedication,
    addVital,
    addCheckIn,
    isAuthenticated,
    setAuthModalOpen,
    prefersReducedMotion,
  } = useNurseMate();

  const [selectedMetric, setSelectedMetric] = useState<VitalMetricKey>('heartRate');
  const [rangeDays, setRangeDays] = useState<7 | 14 | 30>(30);
  const [showVitalHistory, setShowVitalHistory] = useState(false);
  const [selectedMed, setSelectedMed] = useState<Medication | null>(null);
  const [showAddMed, setShowAddMed] = useState(false);
  const [showLogVital, setShowLogVital] = useState(false);
  const [actionError, setActionError] = useState('');

  // Add Med form state
  const [medName, setMedName] = useState('');
  const [medDosage, setMedDosage] = useState('');
  const [medTime, setMedTime] = useState('08:30');
  const [medFreq, setMedFreq] = useState('Once daily');
  const [medPrescriber, setMedPrescriber] = useState('Dr. Kavita Rao');
  const [medInstructions, setMedInstructions] = useState('');
  const [medRefills, setMedRefills] = useState('2');

  // Log Vital form state
  const [vHr, setVHr] = useState('70');
  const [vSys, setVSys] = useState('118');
  const [vDia, setVDia] = useState('76');
  const [vSpo2, setVSpo2] = useState('98');
  const [vTemp, setVTemp] = useState('36.6');
  const [vGlucose, setVGlucose] = useState('94');
  const [vSleep, setVSleep] = useState('7.4');
  const [vNotes, setVNotes] = useState('');

  // Check-in form state
  const [energy, setEnergy] = useState(7);
  const [symptoms, setSymptoms] = useState<string[]>(['Clear breathing']);
  const [checkInNote, setCheckInNote] = useState('');
  const [checkInSaved, setCheckInSaved] = useState(false);

  // Gemini AI Nurse Chat state
  const [messages, setMessages] = useState<ChatMessage[]>(() => [INITIAL_WELCOME_MESSAGE()]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState('');
  const [failedRetryPayload, setFailedRetryPayload] = useState<{
    text: string;
    priorHistory: ChatMessage[];
  } | null>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = chatScrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [messages, chatLoading, chatError]);

  useEffect(() => {
    if (!selectedMed && !showAddMed && !showLogVital) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedMed(null);
        setShowAddMed(false);
        setShowLogVital(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedMed, showAddMed, showLogVital]);

  const filteredVitals = useMemo(() => {
    const cutoff = Date.now() - rangeDays * 86400000;
    const list = workspace.vitals.filter((v) => new Date(v.recordedAt).getTime() >= cutoff);
    return (list.length > 0 ? list : workspace.vitals).map((v) => ({
      ...v,
      label: new Date(v.recordedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    }));
  }, [rangeDays, workspace.vitals]);

  const latestVital = workspace.vitals[workspace.vitals.length - 1] ?? null;

  const adherencePct = useMemo(() => {
    if (workspace.medications.length === 0) return 100;
    const taken = workspace.medications.filter((m) => m.takenToday).length;
    return Math.round((taken / workspace.medications.length) * 100);
  }, [workspace.medications]);

  const handleAddMed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!medName.trim() || !medDosage.trim()) return;
    setActionError('');
    try {
      await addMedication({
        name: medName.trim(),
        dosage: medDosage.trim(),
        scheduleTime: medTime,
        frequency: medFreq,
        prescriber: medPrescriber.trim() || 'Primary Physician',
        instructions: medInstructions.trim(),
        refillsRemaining: Number(medRefills) || 1,
      });
      setMedName('');
      setMedDosage('');
      setMedInstructions('');
      setShowAddMed(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not save medication.');
    }
  };

  const handleAddVital = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError('');
    try {
      await addVital({
        heartRate: Number(vHr),
        systolicBp: Number(vSys),
        diastolicBp: Number(vDia),
        spo2: Number(vSpo2),
        temperatureC: Number(vTemp),
        glucoseMgDl: Number(vGlucose),
        sleepHours: Number(vSleep),
        notes: vNotes.trim() || 'Logged in AI Nurse station',
      });
      setVNotes('');
      setShowLogVital(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not save vital signs.');
    }
  };

  const handleCheckInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError('');
    try {
      await addCheckIn({ energy, symptoms, notes: checkInNote });
      setCheckInNote('');
      setCheckInSaved(true);
      window.setTimeout(() => setCheckInSaved(false), 3000);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not save check-in.');
    }
  };

  const latestCheckIn = workspace.checkIns[0] ?? null;

  const requestNurseReply = async (text: string, priorHistory: ChatMessage[]) => {
    setChatError('');
    setFailedRetryPayload(null);
    setChatLoading(true);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 26000);

    try {
      const res = await fetch('/api/ai/nurse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          message: text,
          history: priorHistory.map((m) => ({ role: m.role, content: m.content })),
          context: {
            medications: workspace.medications.map((m) => ({
              name: m.name,
              dosage: m.dosage,
              scheduleTime: m.scheduleTime,
              frequency: m.frequency,
              instructions: m.instructions,
              takenToday: m.takenToday,
            })),
            latestVital,
            recentEnergy: latestCheckIn?.energy ?? null,
            recentCheckIn: latestCheckIn
              ? {
                  energy: latestCheckIn.energy,
                  symptoms: latestCheckIn.symptoms,
                  notes: latestCheckIn.notes,
                  date: latestCheckIn.date,
                }
              : null,
          },
        }),
      });

      const rawText = await res.text();
      let data: { reply?: string; error?: string } = {};
      try {
        data = JSON.parse(rawText) as { reply?: string; error?: string };
      } catch {
        throw new Error('Unexpected response from AI Nurse service. Please try again.');
      }

      if (!res.ok || !data.reply) {
        throw new Error(data.error || 'AI Nurse could not respond right now.');
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: data.reply!,
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setFailedRetryPayload({ text, priorHistory });
      if (err instanceof DOMException && err.name === 'AbortError') {
        setChatError('AI Nurse took too long to respond. Please click Retry.');
      } else {
        setChatError(err instanceof Error ? err.message : 'Unable to connect to AI Nurse.');
      }
    } finally {
      window.clearTimeout(timeoutId);
      setChatLoading(false);
    }
  };

  const sendChat = async (promptText?: string) => {
    const text = (promptText ?? chatInput).trim();
    if (!text || chatLoading) return;

    const priorHistory = messages;
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!promptText) setChatInput('');
    await requestNurseReply(text, priorHistory);
  };

  const retryLastChat = async () => {
    if (!failedRetryPayload || chatLoading) return;
    await requestNurseReply(failedRetryPayload.text, failedRetryPayload.priorHistory);
  };

  return (
    <div className="min-h-screen bg-[#111413] text-[#F6F3EC]">
      <ModuleChrome
        title="AI Nurse Station"
        subtitle="Personal clinical telemetry, medication adherence & Gemini care assistant"
        theme="dark"
      />

      {!isAuthenticated ? (
        <div className="border-b border-[#F6F3EC]/10 bg-[#16231E] px-6 py-2.5 text-xs text-[#C6D4CB] md:px-12">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
            <span>Exploring in preview mode. Sign in to save prescriptions and vitals permanently to your account.</span>
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="font-semibold text-[#B8F135] underline underline-offset-4 cursor-pointer"
            >
              Sign in or register
            </button>
          </div>
        </div>
      ) : null}

      {actionError ? (
        <div role="alert" className="mx-auto mt-4 max-w-[1440px] px-6 md:px-12">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-2.5 text-xs text-[#FCA5A5]">
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError('')}
              className="text-[#FCA5A5] hover:text-white cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}

      <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-8 px-6 py-8 md:px-12 lg:grid-cols-12">
        {/* LEFT COLUMN: TELEMETRY, MEDICATIONS, CHECK-IN */}
        <div className="space-y-8 lg:col-span-7">
          {/* Vitals & Interactive Trend */}
          <section className="rounded-2xl border border-[#F6F3EC]/12 bg-[#16231E] p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[#9CB3A6]">
                  Health Monitoring · {METRIC_META[selectedMetric].normalRange}
                </p>
                <h2 className="mt-1 font-display text-2xl font-semibold tracking-tight">
                  {METRIC_META[selectedMetric].label}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center rounded-lg bg-[#111413] p-1">
                  {([7, 14, 30] as const).map((days) => (
                    <button
                      key={days}
                      type="button"
                      onClick={() => setRangeDays(days)}
                      className={`rounded-md px-2.5 py-1 font-mono-data text-xs font-medium transition-colors cursor-pointer ${
                        rangeDays === days
                          ? 'bg-[#B8F135] text-[#111413]'
                          : 'text-[#F6F3EC]/65 hover:text-[#F6F3EC]'
                      }`}
                    >
                      {days}D
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setShowLogVital(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#F6F3EC]/20 px-3 py-1.5 text-xs font-semibold text-[#F6F3EC] transition-colors hover:border-[#B8F135] hover:text-[#B8F135] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Log Vitals
                </button>
              </div>
            </div>

            {/* Interactive 3D Vital Core + Key Telemetry Readout */}
            <div className="mt-5 grid grid-cols-1 items-center gap-4 rounded-2xl border border-[#F6F3EC]/10 bg-[#08100C] p-4 sm:grid-cols-12">
              <div className="flex h-56 w-full items-center justify-center sm:col-span-6">
                {prefersReducedMotion ? (
                  <div className="flex h-40 w-40 flex-col items-center justify-center rounded-full border border-[#B8F135]/40 bg-[#111915] text-center">
                    <Activity className="h-7 w-7 text-[#B8F135]" />
                    <span className="mt-2 font-mono-data text-xl font-semibold text-[#F6F3EC]">
                      {latestVital ? latestVital.heartRate : 70} bpm
                    </span>
                    <span className="text-[11px] text-[#9CB3A6]">Static Vital Core</span>
                  </div>
                ) : (
                  <HolographicHeartCanvas bpm={latestVital?.heartRate ?? 70} />
                )}
              </div>
              <div className="space-y-3 sm:col-span-6">
                <p className="text-xs font-medium text-[#9CB3A6]">Live Biometric Core</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-[#F6F3EC]/10 bg-[#111915] p-3">
                    <span className="text-[11px] text-[#9CB3A6]">Resting HR</span>
                    <p className="mt-1 font-mono-data text-2xl font-semibold text-[#B8F135] tabular-nums">
                      {latestVital ? latestVital.heartRate : '--'}{' '}
                      <span className="text-xs font-normal text-[#9CB3A6]">bpm</span>
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#F6F3EC]/10 bg-[#111915] p-3">
                    <span className="text-[11px] text-[#9CB3A6]">Adherence</span>
                    <p className="mt-1 font-mono-data text-2xl font-semibold text-[#F6F3EC] tabular-nums">
                      {adherencePct}%
                    </p>
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-[#9CB3A6]">
                  Move your cursor over the vital core to inspect. Pulsation rate synchronizes with
                  your latest logged heart rate.
                </p>
              </div>
            </div>

            {/* Vital Metric Selector Strip */}
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
              {(Object.keys(METRIC_META) as VitalMetricKey[]).map((key) => {
                const active = selectedMetric === key;
                const val = latestVital ? latestVital[key] : '--';
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedMetric(key)}
                    className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-[#B8F135] bg-[#1B3B2F]'
                        : 'border-[#F6F3EC]/10 bg-[#111413]/50 hover:border-[#F6F3EC]/25'
                    }`}
                  >
                    <span className="block truncate text-[11px] text-[#9CB3A6]">
                      {METRIC_META[key].label}
                    </span>
                    <span className="mt-1 block font-mono-data text-lg font-semibold text-[#F6F3EC] tabular-nums">
                      {val}{' '}
                      <span className="text-[11px] font-normal text-[#F6F3EC]/60">
                        {METRIC_META[key].unit}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Chart */}
            <div className="mt-6 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={filteredVitals} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="vitalFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={METRIC_META[selectedMetric].color} stopOpacity={0.4} />
                      <stop offset="95%" stopColor={METRIC_META[selectedMetric].color} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(246,243,236,0.08)" />
                  <XAxis dataKey="label" stroke="rgba(246,243,236,0.5)" fontSize={11} />
                  <YAxis stroke="rgba(246,243,236,0.5)" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#111413',
                      border: '1px solid rgba(246,243,236,0.16)',
                      borderRadius: '10px',
                      color: '#F6F3EC',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey={selectedMetric}
                    stroke={METRIC_META[selectedMetric].color}
                    strokeWidth={2.2}
                    fill="url(#vitalFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-[#F6F3EC]/10 pt-3 text-xs text-[#9CB3A6]">
              <span>
                Latest BP:{' '}
                <strong className="font-mono-data text-[#F6F3EC] tabular-nums">
                  {latestVital ? `${latestVital.systolicBp}/${latestVital.diastolicBp} mmHg` : '--'}
                </strong>{' '}
                · Temp{' '}
                <strong className="font-mono-data text-[#F6F3EC] tabular-nums">
                  {latestVital ? `${latestVital.temperatureC}°C` : '--'}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => setShowVitalHistory((v) => !v)}
                className="font-medium text-[#B8F135] hover:underline cursor-pointer"
              >
                {showVitalHistory ? 'Hide history' : 'Inspect metric history'}
              </button>
            </div>

            {showVitalHistory ? (
              <div className="mt-4 max-h-48 overflow-y-auto rounded-xl border border-[#F6F3EC]/10 bg-[#111413] p-3">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#F6F3EC]/10 text-[#9CB3A6]">
                    <tr>
                      <th className="py-1.5">Date</th>
                      <th className="py-1.5">HR</th>
                      <th className="py-1.5">BP</th>
                      <th className="py-1.5">SpO2</th>
                      <th className="py-1.5">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F6F3EC]/8 font-mono-data tabular-nums">
                    {[...workspace.vitals].reverse().map((v) => (
                      <tr key={v.id}>
                        <td className="py-2 font-sans text-[#F6F3EC]/80">
                          {new Date(v.recordedAt).toLocaleDateString()}
                        </td>
                        <td className="py-2">{v.heartRate}</td>
                        <td className="py-2">
                          {v.systolicBp}/{v.diastolicBp}
                        </td>
                        <td className="py-2">{v.spo2}%</td>
                        <td className="py-2 font-sans text-[#9CB3A6]">{v.notes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </section>

          {/* Medication & Prescription Management */}
          <section className="rounded-2xl border border-[#F6F3EC]/12 bg-[#16231E] p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[#9CB3A6]">
                  Medication Schedule · Today’s adherence{' '}
                  <span className="font-mono-data text-[#B8F135] tabular-nums">{adherencePct}%</span>
                </p>
                <h2 className="mt-1 font-display text-2xl font-semibold tracking-tight">
                  Prescriptions & Reminders
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowAddMed(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#B8F135] px-3.5 py-2 text-xs font-semibold text-[#111413] transition-colors hover:bg-[#c8f952] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Medication
              </button>
            </div>

            {workspace.medications.length === 0 ? (
              <div className="mt-6 rounded-xl border border-dashed border-[#F6F3EC]/20 p-6 text-center text-sm text-[#9CB3A6]">
                No active medications scheduled yet. Add your first prescription to track daily adherence.
              </div>
            ) : (
              <div className="mt-5 divide-y divide-[#F6F3EC]/10">
                {workspace.medications.map((med) => (
                  <div
                    key={med.id}
                    className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedMed(med)}
                      className="flex-1 text-left cursor-pointer group"
                    >
                      <div className="flex items-center gap-2 text-xs text-[#9CB3A6]">
                        <span className="font-mono-data tabular-nums text-[#F6F3EC]">
                          {med.scheduleTime}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{med.frequency}</span>
                        <span aria-hidden="true">·</span>
                        <span>{med.prescriber}</span>
                      </div>
                      <p className="mt-1 font-display text-lg font-semibold text-[#F6F3EC] group-hover:text-[#B8F135] transition-colors">
                        {med.name}{' '}
                        <span className="text-sm font-normal text-[#F6F3EC]/70">{med.dosage}</span>
                      </p>
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void toggleMedication(med.id)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                          med.takenToday
                            ? 'bg-[#B8F135] text-[#111413]'
                            : 'border border-[#F6F3EC]/25 text-[#F6F3EC] hover:border-[#B8F135]'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" />
                        {med.takenToday ? 'Taken' : 'Mark Taken'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Daily Health Check-In */}
          <section className="rounded-2xl border border-[#F6F3EC]/12 bg-[#16231E] p-6">
            <h2 className="font-display text-xl font-semibold tracking-tight">Daily Health Check-In</h2>
            <p className="mt-1 text-xs text-[#9CB3A6]">
              Log your energy and physical sensations so your AI Nurse adapts its guidance.
            </p>
            <form onSubmit={handleCheckInSubmit} className="mt-5 space-y-4">
              <div>
                <div className="flex justify-between text-xs">
                  <label htmlFor="nurse-energy">Physical Energy Level</label>
                  <span className="font-mono-data text-[#B8F135] tabular-nums">{energy} / 10</span>
                </div>
                <input
                  id="nurse-energy"
                  type="range"
                  min={1}
                  max={10}
                  value={energy}
                  onChange={(e) => setEnergy(Number(e.target.value))}
                  className="mt-2 w-full accent-[#B8F135]"
                />
              </div>

              <div>
                <span className="block text-xs text-[#9CB3A6]">Current Observations</span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {CHECKIN_SYMPTOMS.map((s) => {
                    const active = symptoms.includes(s);
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() =>
                          setSymptoms((prev) =>
                            prev.includes(s) ? prev.filter((item) => item !== s) : [...prev, s],
                          )
                        }
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          active
                            ? 'border-[#B8F135] bg-[#B8F135]/15 text-[#B8F135]'
                            : 'border-[#F6F3EC]/15 text-[#F6F3EC]/75 hover:border-[#F6F3EC]/35'
                        }`}
                      >
                        {s}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row">
                <input
                  type="text"
                  value={checkInNote}
                  onChange={(e) => setCheckInNote(e.target.value)}
                  placeholder="Optional symptom or recovery note..."
                  className="flex-1 rounded-lg border border-[#F6F3EC]/15 bg-[#111413] px-3 py-2.5 text-sm text-[#F6F3EC] placeholder:text-[#F6F3EC]/35 focus:border-[#B8F135] focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-[#F6F3EC] px-5 py-2.5 text-xs font-semibold text-[#111413] transition-colors hover:bg-[#B8F135] cursor-pointer whitespace-nowrap shrink-0"
                >
                  {checkInSaved ? 'Check-In Saved' : 'Save Check-In'}
                </button>
              </div>
            </form>
          </section>
        </div>

        {/* RIGHT COLUMN: GEMINI AI NURSE COMPANION */}
        <aside className="flex flex-col rounded-2xl border border-[#F6F3EC]/12 bg-[#16231E] lg:col-span-5 lg:sticky lg:top-24 lg:h-[calc(100vh-140px)]">
          <div className="border-b border-[#F6F3EC]/10 p-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-medium text-[#9CB3A6]">
                <Activity className="h-3.5 w-3.5 text-[#B8F135]" />
                <span>Clinical Companion · Gemini AI</span>
              </div>
              {messages.length > 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    setMessages([INITIAL_WELCOME_MESSAGE()]);
                    setChatError('');
                    setFailedRetryPayload(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#F6F3EC]/15 px-2.5 py-1 text-[11px] text-[#9CB3A6] hover:border-[#B8F135] hover:text-[#F6F3EC] cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </button>
              ) : null}
            </div>
            <h2 className="mt-1 font-display text-xl font-semibold tracking-tight">
              Ask AI Nurse
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#F6F3EC]/65">
              Synced with {workspace.medications.length} medication
              {workspace.medications.length === 1 ? '' : 's'}
              {latestVital ? ` · Latest HR ${latestVital.heartRate} bpm` : ''}. Not a substitute for
              professional medical advice—in an emergency, call 112 or 108.
            </p>
          </div>

          <div ref={chatScrollRef} className="flex-1 space-y-4 overflow-y-auto p-6">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-[#B8F135] text-[#111413] font-medium'
                      : 'border border-[#F6F3EC]/12 bg-[#111413] text-[#F6F3EC]'
                  }`}
                >
                  {msg.role === 'assistant' ? renderFormattedReply(msg.content) : msg.content}
                </div>
              </div>
            ))}

            {chatLoading ? (
              <div className="flex items-center gap-2 text-xs text-[#9CB3A6]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#B8F135]" />
                <span>Reviewing your schedule and vitals...</span>
              </div>
            ) : null}

            {chatError ? (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 p-3 text-xs text-[#FCA5A5]"
              >
                <span className="flex-1">{chatError}</span>
                {failedRetryPayload ? (
                  <button
                    type="button"
                    disabled={chatLoading}
                    onClick={() => void retryLastChat()}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#FCA5A5] px-2.5 py-1 font-semibold text-[#111413] hover:bg-white cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Retry
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="border-t border-[#F6F3EC]/10 p-4">
            <div className="mb-3 flex flex-wrap gap-1.5">
              {[
                'Review my medication timing today',
                'How do my recent vitals look?',
                'Questions for my next checkup',
              ].map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={chatLoading}
                  onClick={() => void sendChat(prompt)}
                  className="rounded-lg border border-[#F6F3EC]/15 bg-[#111413] px-2.5 py-1 text-[11px] text-[#F6F3EC]/80 transition-colors hover:border-[#B8F135] hover:text-[#B8F135] cursor-pointer disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendChat();
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask about medications, vitals, or preparation..."
                aria-label="Ask AI Nurse"
                className="flex-1 rounded-xl border border-[#F6F3EC]/15 bg-[#111413] px-4 py-3 text-sm text-[#F6F3EC] placeholder:text-[#F6F3EC]/40 focus:border-[#B8F135] focus:outline-none"
              />
              <button
                type="submit"
                disabled={chatLoading || !chatInput.trim()}
                aria-label="Send message"
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#B8F135] text-[#111413] transition-colors hover:bg-[#c8f952] disabled:opacity-50 cursor-pointer shrink-0"
              >
                {chatLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </button>
            </form>
          </div>
        </aside>
      </div>

      {/* MEDICATION DETAIL MODAL */}
      {selectedMed ? (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 px-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-md rounded-2xl border border-[#F6F3EC]/15 bg-[#16231E] p-6 text-[#F6F3EC]">
            <button
              type="button"
              onClick={() => setSelectedMed(null)}
              aria-label="Close prescription details"
              className="absolute right-4 top-4 rounded-lg p-1.5 text-[#F6F3EC]/70 hover:bg-[#F6F3EC]/10"
            >
              <X className="h-4 w-4" />
            </button>
            <p className="text-xs text-[#9CB3A6]">Prescription Details</p>
            <h3 className="mt-1 font-display text-2xl font-semibold">
              {selectedMed.name} · {selectedMed.dosage}
            </h3>
            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between border-b border-[#F6F3EC]/10 pb-2">
                <dt className="text-[#9CB3A6]">Schedule</dt>
                <dd className="font-mono-data tabular-nums">
                  {selectedMed.scheduleTime} · {selectedMed.frequency}
                </dd>
              </div>
              <div className="flex justify-between border-b border-[#F6F3EC]/10 pb-2">
                <dt className="text-[#9CB3A6]">Prescriber</dt>
                <dd>{selectedMed.prescriber}</dd>
              </div>
              <div className="flex justify-between border-b border-[#F6F3EC]/10 pb-2">
                <dt className="text-[#9CB3A6]">Refills Remaining</dt>
                <dd className="font-mono-data tabular-nums">{selectedMed.refillsRemaining}</dd>
              </div>
              <div>
                <dt className="text-[#9CB3A6]">Instructions</dt>
                <dd className="mt-1 text-[#F6F3EC]/85">
                  {selectedMed.instructions || 'Take as directed by your clinician.'}
                </dd>
              </div>
            </dl>
            <div className="mt-6 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={async () => {
                  await deleteMedication(selectedMed.id);
                  setSelectedMed(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#EF4444]/40 px-3 py-2 text-xs font-semibold text-[#FCA5A5] hover:bg-[#EF4444]/15 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove
              </button>
              <button
                type="button"
                onClick={() => setSelectedMed(null)}
                className="rounded-lg bg-[#B8F135] px-4 py-2 text-xs font-semibold text-[#111413] cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* ADD MEDICATION MODAL */}
      {showAddMed ? (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 px-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleAddMed}
            className="relative w-full max-w-md space-y-4 rounded-2xl border border-[#F6F3EC]/15 bg-[#16231E] p-6 text-[#F6F3EC]"
          >
            <button
              type="button"
              onClick={() => setShowAddMed(false)}
              aria-label="Close add medication"
              className="absolute right-4 top-4 rounded-lg p-1.5 text-[#F6F3EC]/70 hover:bg-[#F6F3EC]/10"
            >
              <X className="h-4 w-4" />
            </button>
            <h3 className="font-display text-xl font-semibold">Add Prescription</h3>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={medName}
                onChange={(e) => setMedName(e.target.value)}
                placeholder="Medication name"
                className="col-span-2 rounded-lg border border-[#F6F3EC]/15 bg-[#111413] px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                value={medDosage}
                onChange={(e) => setMedDosage(e.target.value)}
                placeholder="Dosage (e.g. 500 mg)"
                className="rounded-lg border border-[#F6F3EC]/15 bg-[#111413] px-3 py-2 text-sm"
              />
              <input
                type="time"
                value={medTime}
                onChange={(e) => setMedTime(e.target.value)}
                className="rounded-lg border border-[#F6F3EC]/15 bg-[#111413] px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={medFreq}
                onChange={(e) => setMedFreq(e.target.value)}
                placeholder="Frequency"
                className="rounded-lg border border-[#F6F3EC]/15 bg-[#111413] px-3 py-2 text-sm"
              />
              <input
                type="number"
                min={0}
                value={medRefills}
                onChange={(e) => setMedRefills(e.target.value)}
                placeholder="Refills"
                className="rounded-lg border border-[#F6F3EC]/15 bg-[#111413] px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={medPrescriber}
                onChange={(e) => setMedPrescriber(e.target.value)}
                placeholder="Prescriber"
                className="col-span-2 rounded-lg border border-[#F6F3EC]/15 bg-[#111413] px-3 py-2 text-sm"
              />
              <textarea
                value={medInstructions}
                onChange={(e) => setMedInstructions(e.target.value)}
                placeholder="Instructions (e.g. Take after meals)"
                rows={2}
                className="col-span-2 rounded-lg border border-[#F6F3EC]/15 bg-[#111413] px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-[#B8F135] py-2.5 text-sm font-semibold text-[#111413] cursor-pointer"
            >
              Save to Schedule
            </button>
          </form>
        </div>
      ) : null}

      {/* LOG VITALS MODAL */}
      {showLogVital ? (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 px-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleAddVital}
            className="relative w-full max-w-md space-y-4 rounded-2xl border border-[#F6F3EC]/15 bg-[#16231E] p-6 text-[#F6F3EC]"
          >
            <button
              type="button"
              onClick={() => setShowLogVital(false)}
              aria-label="Close log vitals"
              className="absolute right-4 top-4 rounded-lg p-1.5 text-[#F6F3EC]/70 hover:bg-[#F6F3EC]/10"
            >
              <X className="h-4 w-4" />
            </button>
            <h3 className="font-display text-xl font-semibold">Log Vital Reading</h3>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-[#9CB3A6]">Heart Rate (bpm)</span>
                <input
                  type="number"
                  required
                  min={30}
                  max={220}
                  value={vHr}
                  onChange={(e) => setVHr(e.target.value)}
                  className="w-full rounded-lg border border-[#F6F3EC]/15 bg-[#111413] px-3 py-2 text-sm"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[#9CB3A6]">SpO2 (%)</span>
                <input
                  type="number"
                  required
                  min={70}
                  max={100}
                  value={vSpo2}
                  onChange={(e) => setVSpo2(e.target.value)}
                  className="w-full rounded-lg border border-[#F6F3EC]/15 bg-[#111413] px-3 py-2 text-sm"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[#9CB3A6]">Systolic BP</span>
                <input
                  type="number"
                  required
                  min={60}
                  max={240}
                  value={vSys}
                  onChange={(e) => setVSys(e.target.value)}
                  className="w-full rounded-lg border border-[#F6F3EC]/15 bg-[#111413] px-3 py-2 text-sm"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[#9CB3A6]">Diastolic BP</span>
                <input
                  type="number"
                  required
                  min={40}
                  max={150}
                  value={vDia}
                  onChange={(e) => setVDia(e.target.value)}
                  className="w-full rounded-lg border border-[#F6F3EC]/15 bg-[#111413] px-3 py-2 text-sm"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[#9CB3A6]">Temperature (°C)</span>
                <input
                  type="number"
                  step="0.1"
                  value={vTemp}
                  onChange={(e) => setVTemp(e.target.value)}
                  className="w-full rounded-lg border border-[#F6F3EC]/15 bg-[#111413] px-3 py-2 text-sm"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[#9CB3A6]">Glucose (mg/dL)</span>
                <input
                  type="number"
                  value={vGlucose}
                  onChange={(e) => setVGlucose(e.target.value)}
                  className="w-full rounded-lg border border-[#F6F3EC]/15 bg-[#111413] px-3 py-2 text-sm"
                />
              </label>
              <label className="col-span-2 space-y-1">
                <span className="text-[#9CB3A6]">Sleep (hours)</span>
                <input
                  type="number"
                  step="0.1"
                  value={vSleep}
                  onChange={(e) => setVSleep(e.target.value)}
                  className="w-full rounded-lg border border-[#F6F3EC]/15 bg-[#111413] px-3 py-2 text-sm"
                />
              </label>
              <input
                type="text"
                value={vNotes}
                onChange={(e) => setVNotes(e.target.value)}
                placeholder="Notes (e.g. After morning walk)"
                className="col-span-2 rounded-lg border border-[#F6F3EC]/15 bg-[#111413] px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-[#B8F135] py-2.5 text-sm font-semibold text-[#111413] cursor-pointer"
            >
              Save Vital Reading
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
