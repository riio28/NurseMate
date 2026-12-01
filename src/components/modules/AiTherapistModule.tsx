import React, { useEffect, useRef, useState } from 'react';
import { HeartHandshake, Pause, PhoneCall, Play, Send, Square } from 'lucide-react';
import { useNurseMate } from '../../context/NurseMateContext';
import type { ChatMessage, MoodEntry } from '../../types/nursemate';
import { playBreathCue } from '../../utils/audio';
import { ModuleChrome } from '../ModuleChrome';

type BreathPattern = 'box' | '478';
type BreathPhase = 'inhale' | 'hold' | 'exhale' | 'rest';

const BREATH_CONFIGS: Record<
  BreathPattern,
  { name: string; inhale: number; hold: number; exhale: number; rest: number }
> = {
  box: { name: 'Box Breathing (4-4-4-4)', inhale: 4, hold: 4, exhale: 4, rest: 4 },
  '478': { name: '4-7-8 Calm Release', inhale: 4, hold: 7, exhale: 8, rest: 0 },
};

const MOODS: MoodEntry['mood'][] = [
  'Grounded',
  'Hopeful',
  'Anxious',
  'Heavy',
  'Restless',
  'Exhausted',
];

const JOURNAL_PROMPTS = [
  'What helped your body feel safe or settled today?',
  'If you could set down one expectation for tonight, what would it be?',
  'What is one small kindness you needed to hear this week?',
];

export function AiTherapistModule() {
  const { workspace, addMood, addJournal, soundEnabled, prefersReducedMotion } = useNurseMate();

  // Breathing engine state
  const [pattern, setPattern] = useState<BreathPattern>('478');
  const [breathState, setBreathState] = useState<'idle' | 'running' | 'paused'>('idle');
  const [phase, setPhase] = useState<BreathPhase>('inhale');
  const [phaseSecondsLeft, setPhaseSecondsLeft] = useState(4);
  const [orbScale, setOrbScale] = useState(0.65);
  const lastCuePhaseRef = useRef<string>('');
  const pausedElapsedRef = useRef(0);

  useEffect(() => {
    if (breathState !== 'running') return;

    const cfg = BREATH_CONFIGS[pattern];
    const totalCycle = cfg.inhale + cfg.hold + cfg.exhale + cfg.rest;
    const startTime = performance.now() - pausedElapsedRef.current * 1000;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsedSec = (now - startTime) / 1000;
      pausedElapsedRef.current = elapsedSec;
      const t = elapsedSec % totalCycle;

      let nextPhase: BreathPhase = 'inhale';
      let remaining = 0;
      let scale = 0.65;

      if (t < cfg.inhale) {
        nextPhase = 'inhale';
        const p = t / cfg.inhale;
        scale = 0.65 + (1.0 - 0.65) * (1 - Math.pow(1 - p, 2));
        remaining = Math.ceil(cfg.inhale - t);
      } else if (t < cfg.inhale + cfg.hold) {
        nextPhase = 'hold';
        scale = 1.0;
        remaining = Math.ceil(cfg.inhale + cfg.hold - t);
      } else if (t < cfg.inhale + cfg.hold + cfg.exhale) {
        nextPhase = 'exhale';
        const p = (t - cfg.inhale - cfg.hold) / cfg.exhale;
        scale = 1.0 - (1.0 - 0.65) * (p * p);
        remaining = Math.ceil(cfg.inhale + cfg.hold + cfg.exhale - t);
      } else {
        nextPhase = 'rest';
        scale = 0.65;
        remaining = Math.ceil(totalCycle - t);
      }

      if (lastCuePhaseRef.current !== nextPhase) {
        lastCuePhaseRef.current = nextPhase;
        if (nextPhase === 'inhale' || nextPhase === 'hold' || nextPhase === 'exhale') {
          playBreathCue(soundEnabled, nextPhase);
        }
      }

      setPhase(nextPhase);
      setPhaseSecondsLeft(Math.max(1, remaining));
      setOrbScale(prefersReducedMotion ? 0.85 : scale);

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [breathState, pattern, prefersReducedMotion, soundEnabled]);

  const stopBreathing = () => {
    setBreathState('idle');
    pausedElapsedRef.current = 0;
    lastCuePhaseRef.current = '';
    setPhase('inhale');
    setPhaseSecondsLeft(BREATH_CONFIGS[pattern].inhale);
    setOrbScale(0.65);
  };

  // Mood check-in state
  const [selectedMood, setSelectedMood] = useState<MoodEntry['mood']>('Grounded');
  const [moodIntensity, setMoodIntensity] = useState(6);
  const [moodNote, setMoodNote] = useState('');
  const [moodSaved, setMoodSaved] = useState(false);

  // Journal state
  const [promptIdx, setPromptIdx] = useState(0);
  const [journalTitle, setJournalTitle] = useState('');
  const [journalContent, setJournalContent] = useState('');
  const [journalSaved, setJournalSaved] = useState(false);

  // Guided relaxation step
  const [groundingStep, setGroundingStep] = useState(0);
  const GROUNDING_STEPS = [
    'Name 5 steady things you can see in your room right now.',
    'Notice 4 textures your hands or feet can feel.',
    'Listen gently for 3 distant or quiet sounds.',
    'Notice 2 subtle scents in the air around you.',
    'Take 1 slow exhale, letting your shoulders drop away from your ears.',
  ];

  // Gemini Wellbeing Chat
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'therapist-welcome',
      role: 'assistant',
      content:
        'Welcome to your quiet space. Share whatever is on your mind today—we can move slowly, reflect together, or try a grounding practice. (Note: I am an AI wellbeing companion, not a licensed therapist.)',
      timestamp: new Date().toISOString(),
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState('');
  const [crisisActive, setCrisisActive] = useState(false);

  const handleMoodSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await addMood({
      mood: selectedMood,
      intensity: moodIntensity,
      triggers: [],
      note: moodNote.trim(),
    });
    setMoodNote('');
    setMoodSaved(true);
    window.setTimeout(() => setMoodSaved(false), 3000);
  };

  const handleJournalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!journalContent.trim()) return;
    await addJournal({
      title: journalTitle.trim() || 'Quiet Reflection',
      content: journalContent.trim(),
      promptUsed: JOURNAL_PROMPTS[promptIdx],
    });
    setJournalTitle('');
    setJournalContent('');
    setJournalSaved(true);
    window.setTimeout(() => setJournalSaved(false), 3000);
  };

  const sendWellbeingChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text || chatLoading) return;

    const userMsg: ChatMessage = {
      id: `tu-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setChatInput('');
    setChatError('');
    setChatLoading(true);

    try {
      const res = await fetch('/api/ai/therapist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: messages.map((m) => ({ role: m.role, content: m.content })),
          recentMood: workspace.moods[0]
            ? { mood: workspace.moods[0].mood, intensity: workspace.moods[0].intensity }
            : null,
        }),
      });
      const data = (await res.json()) as {
        reply?: string;
        crisisDetected?: boolean;
        suggestedExercise?: string;
        error?: string;
      };
      if (!res.ok || !data.reply) {
        throw new Error(data.error || 'Wellbeing companion unavailable.');
      }
      if (data.crisisDetected) setCrisisActive(true);

      setMessages((prev) => [
        ...prev,
        {
          id: `ta-${Date.now()}`,
          role: 'assistant',
          content: data.reply!,
          timestamp: new Date().toISOString(),
          crisisDetected: data.crisisDetected,
          suggestedExercise: data.suggestedExercise,
        },
      ]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to reach wellbeing companion.');
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#F6F3EC] via-[#EAE4D7]/70 to-[#DCE5DF] text-[#132A22]">
      <ModuleChrome
        title="Calm Wellness Sanctuary"
        subtitle="Guided breath, mood reflection, journaling & Gemini wellbeing companion"
        theme="sage"
      />

      {/* Crisis Escalation Banner (always visible when triggered) */}
      {crisisActive ? (
        <div
          role="alert"
          className="border-b border-[#DC2626]/30 bg-[#FEF2F2] px-6 py-5 text-[#7F1D1D] md:px-12"
        >
          <div className="mx-auto flex max-w-[1440px] flex-col justify-between gap-4 md:flex-row md:items-center">
            <div>
              <h2 className="font-display text-lg font-semibold">
                Human Support Is Available Right Now
              </h2>
              <p className="mt-1 text-sm">
                You do not have to carry this alone. NurseMate is an AI tool and cannot provide crisis
                intervention—please connect directly with a trained human responder right now.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href="tel:112"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#DC2626] px-4 py-2.5 text-xs font-semibold text-white"
              >
                <PhoneCall className="h-3.5 w-3.5" />
                Call 112 Emergency
              </a>
              <a
                href="tel:14416"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#7F1D1D]/30 bg-white px-4 py-2.5 text-xs font-semibold text-[#7F1D1D]"
              >
                Tele-MANAS 14416
              </a>
              <a
                href="tel:988"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#7F1D1D]/30 bg-white px-4 py-2.5 text-xs font-semibold text-[#7F1D1D]"
              >
                988 Lifeline (US/CA)
              </a>
            </div>
          </div>
        </div>
      ) : null}

      <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-8 px-6 py-8 md:px-12 lg:grid-cols-12">
        {/* LEFT COLUMN: BREATHING, MOOD, GROUNDING, JOURNAL */}
        <div className="space-y-8 lg:col-span-7">
          {/* Interactive Breathing Sanctuary */}
          <section className="rounded-3xl border border-[#132A22]/12 bg-[#F6F3EC]/85 p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[#7A9486]">Nervous System Reset</p>
                <h2 className="mt-1 font-display text-2xl font-semibold tracking-tight">
                  Guided Breathing
                </h2>
              </div>

              <div className="flex items-center gap-1 rounded-xl bg-[#EAE4D7] p-1">
                {(['478', 'box'] as const).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setPattern(key);
                      stopBreathing();
                    }}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      pattern === key ? 'bg-[#132A22] text-[#F6F3EC]' : 'text-[#132A22]/70'
                    }`}
                  >
                    {key === '478' ? '4-7-8 Calm' : 'Box 4-4-4-4'}
                  </button>
                ))}
              </div>
            </div>

            <div className="my-8 flex flex-col items-center justify-center">
              <div className="relative flex h-60 w-60 items-center justify-center">
                <div
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full border border-[#7A9486]/35"
                />
                <div
                  className="flex h-48 w-48 flex-col items-center justify-center rounded-full bg-gradient-to-br from-[#9CB3A6] via-[#7A9486] to-[#1B3B2F] text-[#F6F3EC] shadow-xl transition-transform duration-150"
                  style={{ transform: `scale(${orbScale})` }}
                >
                  <span className="text-xs font-medium uppercase tracking-widest opacity-85">
                    {breathState === 'idle' ? 'Ready' : phase}
                  </span>
                  <span className="mt-1 font-mono-data text-3xl font-semibold tabular-nums">
                    {breathState === 'idle' ? BREATH_CONFIGS[pattern].inhale : phaseSecondsLeft}s
                  </span>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                {breathState !== 'running' ? (
                  <button
                    type="button"
                    onClick={() => setBreathState('running')}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#132A22] px-5 py-2.5 text-xs font-semibold text-[#F6F3EC] hover:bg-[#1B3B2F] cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5" />
                    {breathState === 'paused' ? 'Resume' : 'Start Exercise'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setBreathState('paused')}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#132A22] px-5 py-2.5 text-xs font-semibold text-[#F6F3EC] hover:bg-[#1B3B2F] cursor-pointer"
                  >
                    <Pause className="h-3.5 w-3.5" />
                    Pause
                  </button>
                )}

                <button
                  type="button"
                  onClick={stopBreathing}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#132A22]/20 px-4 py-2.5 text-xs font-semibold text-[#132A22] hover:bg-[#EAE4D7] cursor-pointer"
                >
                  <Square className="h-3.5 w-3.5" />
                  Stop
                </button>
              </div>
            </div>

            {/* 5-4-3-2-1 Guided Grounding */}
            <div className="border-t border-[#132A22]/10 pt-5">
              <div className="flex items-center justify-between gap-4">
                <span className="text-xs font-semibold text-[#7A9486]">
                  Guided Relaxation · 5-4-3-2-1 Sensory Reset ({groundingStep + 1}/5)
                </span>
                <button
                  type="button"
                  onClick={() => setGroundingStep((s) => (s + 1) % GROUNDING_STEPS.length)}
                  className="text-xs font-semibold text-[#132A22] underline underline-offset-4 cursor-pointer"
                >
                  Next step
                </button>
              </div>
              <p className="mt-2 font-display text-lg font-medium text-[#132A22]">
                {GROUNDING_STEPS[groundingStep]}
              </p>
            </div>
          </section>

          {/* Mood Check-In & History */}
          <section className="rounded-3xl border border-[#132A22]/12 bg-[#F6F3EC]/85 p-6 sm:p-8">
            <h2 className="font-display text-2xl font-semibold tracking-tight">Mood Check-In</h2>
            <form onSubmit={handleMoodSubmit} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {MOODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSelectedMood(m)}
                    className={`rounded-xl border px-3.5 py-3 text-left text-sm font-medium transition-colors cursor-pointer ${
                      selectedMood === m
                        ? 'border-[#132A22] bg-[#132A22] text-[#F6F3EC]'
                        : 'border-[#132A22]/15 bg-white/70 text-[#132A22] hover:border-[#132A22]/40'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <div>
                <div className="flex justify-between text-xs text-[#132A22]/75">
                  <label htmlFor="mood-intensity">Emotional Intensity</label>
                  <span className="font-mono-data tabular-nums">{moodIntensity} / 10</span>
                </div>
                <input
                  id="mood-intensity"
                  type="range"
                  min={1}
                  max={10}
                  value={moodIntensity}
                  onChange={(e) => setMoodIntensity(Number(e.target.value))}
                  className="mt-1.5 w-full accent-[#132A22]"
                />
              </div>

              <div className="flex flex-col gap-3 sm:flex-row">
                <input
                  type="text"
                  value={moodNote}
                  onChange={(e) => setMoodNote(e.target.value)}
                  placeholder="What is present for you right now?"
                  className="flex-1 rounded-xl border border-[#132A22]/15 bg-white px-3.5 py-2.5 text-sm focus:border-[#132A22] focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-[#132A22] px-5 py-2.5 text-xs font-semibold text-[#F6F3EC] hover:bg-[#1B3B2F] cursor-pointer whitespace-nowrap shrink-0"
                >
                  {moodSaved ? 'Mood Saved' : 'Log Mood'}
                </button>
              </div>
            </form>

            {workspace.moods.length > 0 ? (
              <div className="mt-6 border-t border-[#132A22]/10 pt-4">
                <p className="text-xs font-medium text-[#7A9486]">Recent Mood History</p>
                <div className="mt-3 space-y-2.5">
                  {workspace.moods.slice(0, 4).map((m) => (
                    <div
                      key={m.id}
                      className="flex items-start justify-between gap-3 rounded-xl bg-white/60 px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-[#132A22]">{m.mood}</span>
                        <span className="mx-1.5 text-[#7A9486]">·</span>
                        <span className="font-mono-data tabular-nums">{m.intensity}/10</span>
                        {m.note ? <p className="mt-0.5 text-[#132A22]/75">{m.note}</p> : null}
                      </div>
                      <span className="font-mono-data text-[#7A9486] shrink-0">
                        {new Date(m.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </section>

          {/* Reflective Journaling */}
          <section className="rounded-3xl border border-[#132A22]/12 bg-[#F6F3EC]/85 p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-2xl font-semibold tracking-tight">Private Journal</h2>
              <button
                type="button"
                onClick={() => setPromptIdx((i) => (i + 1) % JOURNAL_PROMPTS.length)}
                className="text-xs font-semibold text-[#132A22] underline underline-offset-4 cursor-pointer"
              >
                New prompt
              </button>
            </div>
            <p className="mt-2 text-sm italic text-[#132A22]/75">
              “{JOURNAL_PROMPTS[promptIdx]}”
            </p>
            <form onSubmit={handleJournalSubmit} className="mt-4 space-y-3">
              <input
                type="text"
                value={journalTitle}
                onChange={(e) => setJournalTitle(e.target.value)}
                placeholder="Reflection title (optional)"
                className="w-full rounded-xl border border-[#132A22]/15 bg-white px-3.5 py-2.5 text-sm focus:border-[#132A22] focus:outline-none"
              />
              <textarea
                rows={4}
                required
                value={journalContent}
                onChange={(e) => setJournalContent(e.target.value)}
                placeholder="Write freely without judgment..."
                className="w-full rounded-xl border border-[#132A22]/15 bg-white px-3.5 py-2.5 text-sm focus:border-[#132A22] focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#132A22] px-5 py-2.5 text-xs font-semibold text-[#F6F3EC] hover:bg-[#1B3B2F] cursor-pointer"
              >
                {journalSaved ? 'Reflection Saved' : 'Save Reflection'}
              </button>
            </form>

            {workspace.journals.length > 0 ? (
              <div className="mt-5 space-y-2 border-t border-[#132A22]/10 pt-4">
                {workspace.journals.slice(0, 3).map((j) => (
                  <div key={j.id} className="rounded-xl bg-white/60 p-3 text-xs">
                    <div className="flex justify-between font-semibold">
                      <span>{j.title}</span>
                      <span className="font-mono-data text-[#7A9486]">
                        {new Date(j.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="mt-1 text-[#132A22]/80">{j.content}</p>
                  </div>
                ))}
              </div>
            ) : null}
          </section>
        </div>

        {/* RIGHT COLUMN: AI WELLBEING CONVERSATION & HUMAN RESOURCES */}
        <aside className="flex flex-col gap-6 lg:col-span-5">
          <div className="flex flex-1 flex-col rounded-3xl border border-[#132A22]/12 bg-[#F6F3EC]/92 lg:min-h-[540px]">
            <div className="border-b border-[#132A22]/10 p-6">
              <p className="text-xs font-medium text-[#7A9486]">
                AI Wellbeing Companion · Not a Licensed Therapist
              </p>
              <h2 className="mt-1 font-display text-xl font-semibold tracking-tight">
                Talk It Through
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#132A22]/70">
                Grounded reflective listening powered by Gemini. Not a substitute for professional
                mental health care.
              </p>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-6">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-[#132A22] text-[#F6F3EC]'
                        : 'border border-[#132A22]/12 bg-white text-[#132A22]'
                    }`}
                  >
                    {msg.content}
                    {msg.suggestedExercise ? (
                      <p className="mt-2 border-t border-[#132A22]/10 pt-2 text-xs text-[#7A9486]">
                        Suggested practice: {msg.suggestedExercise}
                      </p>
                    ) : null}
                  </div>
                </div>
              ))}
              {chatLoading ? (
                <p className="text-xs text-[#7A9486]">Listening thoughtfully...</p>
              ) : null}
              {chatError ? (
                <p role="alert" className="rounded-xl bg-[#FEF2F2] p-3 text-xs text-[#991B1B]">
                  {chatError}
                </p>
              ) : null}
            </div>

            <form
              onSubmit={sendWellbeingChat}
              className="flex items-center gap-2 border-t border-[#132A22]/10 p-4"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Share what feels heavy or on your mind..."
                aria-label="Message wellbeing companion"
                className="flex-1 rounded-xl border border-[#132A22]/15 bg-white px-4 py-3 text-sm text-[#132A22] focus:border-[#132A22] focus:outline-none"
              />
              <button
                type="submit"
                disabled={chatLoading || !chatInput.trim()}
                aria-label="Send message"
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#132A22] text-[#F6F3EC] hover:bg-[#1B3B2F] disabled:opacity-50 cursor-pointer shrink-0"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>

          {/* Human Support Resources Card */}
          <div className="rounded-3xl border border-[#132A22]/12 bg-[#132A22] p-6 text-[#F6F3EC]">
            <div className="flex items-center gap-2 text-xs font-medium text-[#9CB3A6]">
              <HeartHandshake className="h-4 w-4 text-[#B8F135]" />
              <span>Human Support Resources</span>
            </div>
            <h3 className="mt-1 font-display text-lg font-semibold">
              Reach a Real Person Anytime
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#F6F3EC]/75">
              If you are in distress or need professional clinical support, reach out to trained
              human counselors directly:
            </p>
            <ul className="mt-4 space-y-2 text-xs">
              <li className="flex items-center justify-between border-b border-[#F6F3EC]/12 pb-2">
                <span>National Emergency (India / EU)</span>
                <a href="tel:112" className="font-mono-data font-semibold text-[#B8F135] underline">
                  112
                </a>
              </li>
              <li className="flex items-center justify-between border-b border-[#F6F3EC]/12 pb-2">
                <span>Tele-MANAS Mental Health (India)</span>
                <a href="tel:14416" className="font-mono-data font-semibold text-[#B8F135] underline">
                  14416
                </a>
              </li>
              <li className="flex items-center justify-between">
                <span>Suicide & Crisis Lifeline (US/CA)</span>
                <a href="tel:988" className="font-mono-data font-semibold text-[#B8F135] underline">
                  988
                </a>
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
