import { GoogleGenAI, ThinkingLevel, Type, type Content } from '@google/genai';

const PRIMARY_NURSE_MODEL = 'gemini-3.8-flash';
const FALLBACK_NURSE_MODEL = 'gemini-3.5-flash-lite';

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export class GeminiServiceError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode: number, code: string) {
    super(message);
    this.name = 'GeminiServiceError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

function extractErrorDetails(err: unknown): { status?: number; message: string } {
  if (err && typeof err === 'object') {
    const anyErr = err as { status?: number; statusCode?: number; message?: string };
    const status =
      typeof anyErr.status === 'number'
        ? anyErr.status
        : typeof anyErr.statusCode === 'number'
          ? anyErr.statusCode
          : undefined;
    return { status, message: String(anyErr.message ?? err) };
  }
  return { message: String(err ?? 'Unknown error') };
}

function isRetryableGeminiError(err: unknown): boolean {
  if (err instanceof Error && err.message === 'GEMINI_KEY_MISSING') {
    return false;
  }
  const { status, message } = extractErrorDetails(err);
  if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  return /EMPTY_AI_RESPONSE|ATTEMPT_TIMEOUT|RESOURCE_EXHAUSTED|UNAVAILABLE|INTERNAL|DEADLINE_EXCEEDED|ECONNRESET|ETIMEDOUT|fetch failed|overloaded|high demand/i.test(
    message,
  );
}

function withAttemptTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('ATTEMPT_TIMEOUT')), timeoutMs);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

function mapGeminiError(err: unknown, fallbackMessage: string): GeminiServiceError {
  if (err instanceof GeminiServiceError) return err;
  if (err instanceof Error && err.message === 'GEMINI_KEY_MISSING') {
    return new GeminiServiceError(
      'Gemini API key is not configured in your Vercel project Environment Variables yet.',
      503,
      'GEMINI_KEY_MISSING',
    );
  }
  const { status, message } = extractErrorDetails(err);

  if (status === 403 || status === 400 || /PERMISSION_DENIED|API_KEY_INVALID|API key/i.test(message)) {
    return new GeminiServiceError(
      'Gemini API key could not be verified. Please check GEMINI_API_KEY in your Vercel project Environment Variables.',
      status === 400 ? 400 : 403,
      'API_KEY_INVALID',
    );
  }
  if (status === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(message)) {
    return new GeminiServiceError(
      'AI Nurse is temporarily busy due to API rate limits. Please wait a moment and try again, or check your Gemini API key and quota.',
      429,
      'RESOURCE_EXHAUSTED',
    );
  }
  if (status === 503 || /UNAVAILABLE|ATTEMPT_TIMEOUT|high demand|overloaded/i.test(message)) {
    return new GeminiServiceError(
      'AI service is experiencing temporary high demand. Please click Retry in a moment.',
      503,
      'SERVICE_UNAVAILABLE',
    );
  }
  if (status === 404 || /NOT_FOUND/i.test(message)) {
    return new GeminiServiceError(
      'The AI Nurse model endpoint was unavailable. Please try again.',
      502,
      'MODEL_NOT_FOUND',
    );
  }
  return new GeminiServiceError(fallbackMessage, 502, 'UPSTREAM_ERROR');
}

async function runWithModelFallback<T>(
  runForModel: (model: string) => Promise<T>,
  fallbackMessage: string,
): Promise<T> {
  const schedule: Array<{ model: string; delayBeforeMs: number; timeoutMs: number }> = [
    { model: PRIMARY_NURSE_MODEL, delayBeforeMs: 0, timeoutMs: 17000 },
    { model: FALLBACK_NURSE_MODEL, delayBeforeMs: 150, timeoutMs: 17000 },
    { model: FALLBACK_NURSE_MODEL, delayBeforeMs: 500, timeoutMs: 10000 },
  ];

  let lastError: unknown;
  for (let i = 0; i < schedule.length; i++) {
    const step = schedule[i];
    if (step.delayBeforeMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, step.delayBeforeMs));
    }
    try {
      return await withAttemptTimeout(runForModel(step.model), step.timeoutMs);
    } catch (err) {
      lastError = err;
      console.error(
        `[Gemini] Attempt ${i + 1}/${schedule.length} (${step.model}) failed:`,
        extractErrorDetails(err),
      );
      if (!isRetryableGeminiError(err)) {
        break;
      }
    }
  }
  throw mapGeminiError(lastError, fallbackMessage);
}

export interface ConversationTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface NurseContext {
  medications?: Array<{
    name: string;
    dosage: string;
    scheduleTime: string;
    frequency?: string;
    instructions?: string;
    takenToday: boolean;
  }>;
  latestVital?: {
    heartRate: number;
    systolicBp: number;
    diastolicBp: number;
    spo2: number;
    temperatureC: number;
    glucoseMgDl: number;
    sleepHours: number;
    recordedAt?: string;
  } | null;
  recentEnergy?: number | null;
  recentCheckIn?: {
    energy: number;
    symptoms?: string[];
    notes?: string;
    date?: string;
  } | null;
}

function buildAlternatingContents(history: ConversationTurn[], currentMessage: string): Content[] {
  const turns: Array<{ role: 'user' | 'model'; text: string }> = [];

  for (const item of history.slice(-10)) {
    if (!item || typeof item.content !== 'string') continue;
    const trimmed = item.content.trim().slice(0, 2000);
    if (!trimmed) continue;
    const role: 'user' | 'model' = item.role === 'user' ? 'user' : 'model';

    // Gemini multi-turn contents must begin with a user turn (skip leading welcome assistant greeting)
    if (turns.length === 0 && role === 'model') continue;

    const prev = turns[turns.length - 1];
    if (prev && prev.role === role) {
      prev.text = `${prev.text}\n\n${trimmed}`;
    } else {
      turns.push({ role, text: trimmed });
    }
  }

  const last = turns[turns.length - 1];
  if (last && last.role === 'user') {
    last.text = `${last.text}\n\n${currentMessage}`;
  } else {
    turns.push({ role: 'user', text: currentMessage });
  }

  return turns.map((t) => ({
    role: t.role,
    parts: [{ text: t.text }],
  }));
}

export async function askAiNurse(
  message: string,
  history: ConversationTurn[],
  context?: NurseContext,
): Promise<{ reply: string }> {
  const ai = createGeminiClient();

  const medsText =
    context?.medications && context.medications.length > 0
      ? context.medications
          .map((m) => {
            const extra = [m.frequency, m.instructions].filter(Boolean).join(' — ');
            return `- ${m.name} ${m.dosage} scheduled at ${m.scheduleTime} (${m.takenToday ? 'taken today' : 'pending today'})${extra ? ` [${extra}]` : ''}`;
          })
          .join('\n')
      : 'None logged yet';

  const vitalText = context?.latestVital
    ? `HR ${context.latestVital.heartRate} bpm, BP ${context.latestVital.systolicBp}/${context.latestVital.diastolicBp} mmHg, SpO2 ${context.latestVital.spo2}%, Temp ${context.latestVital.temperatureC}°C, Glucose ${context.latestVital.glucoseMgDl} mg/dL, Sleep ${context.latestVital.sleepHours}h`
    : 'No vitals logged yet';

  const checkIn = context?.recentCheckIn;
  const checkInText = checkIn
    ? `Energy ${checkIn.energy}/10${checkIn.symptoms && checkIn.symptoms.length > 0 ? `, observations: ${checkIn.symptoms.join(', ')}` : ''}${checkIn.notes ? `, note: "${checkIn.notes}"` : ''}`
    : context?.recentEnergy != null
      ? `Energy ${context.recentEnergy}/10`
      : 'Not logged yet';

  const systemInstruction = [
    'You are NurseMate AI Nurse, a warm, calm, clinically thoughtful personal health companion.',
    'Help users understand their medication schedules, vitals trends, hydration, sleep, and questions to ask their doctor.',
    'Always ground your response in the user clinical snapshot below when relevant.',
    'Keep answers concise (2-4 short paragraphs or crisp bullet points using simple "•" bullets), grounded, and human.',
    'Never diagnose diseases or alter prescriptions. Never invent readings that are not in the snapshot.',
    'If the user describes severe or red-flag symptoms (chest pain, shortness of breath, fainting, sudden weakness/numbness, severe allergic reaction), immediately advise calling emergency services (112 or 108) right away.',
    'End with a brief, gentle reminder when relevant that NurseMate is not a substitute for professional medical advice.',
    '',
    'USER CLINICAL SNAPSHOT:',
    `Medications:\n${medsText}`,
    `Latest Vitals: ${vitalText}`,
    `Latest Daily Check-In: ${checkInText}`,
  ].join('\n');

  const contents = buildAlternatingContents(history, message);

  return runWithModelFallback(async (model) => {
    const response = await ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const reply = (response.text ?? '').trim();
    if (!reply) {
      throw new Error('EMPTY_AI_RESPONSE');
    }
    return { reply };
  }, 'AI Nurse could not respond right now. Please try again.');
}

const CRISIS_PATTERNS = [
  /\b(kill myself|end my life|want to die|suicid|self[- ]?harm|cut myself|hurt myself|overdose|no reason to live)\b/i,
];

function containsCrisisSignal(text: string): boolean {
  return CRISIS_PATTERNS.some((pattern) => pattern.test(text));
}

export async function askAiTherapist(
  message: string,
  history: ConversationTurn[],
  recentMood?: { mood: string; intensity: number } | null,
): Promise<{ reply: string; crisisDetected: boolean; suggestedExercise: string }> {
  const deterministicCrisis = containsCrisisSignal(message);
  const ai = createGeminiClient();

  const systemInstruction = [
    'You are NurseMate Wellbeing Companion, a calm, empathetic reflective listening partner.',
    'Clearly remember and respect that you are an AI wellbeing tool—NOT a licensed therapist, psychiatrist, or substitute for professional mental health care.',
    'Offer gentle reflective listening, nervous-system grounding, and small actionable steps.',
    'If the user expresses suicidal thoughts, self-harm, hopelessness about staying safe, or acute crisis, set crisisDetected to true, respond with deep compassion, encourage immediate connection with human crisis professionals or trusted people, and do NOT attempt to act as emergency crisis counseling alone.',
    recentMood
      ? `User latest mood check-in: ${recentMood.mood} (intensity ${recentMood.intensity}/10).`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const contents = buildAlternatingContents(history, message);

  return runWithModelFallback(async (model) => {
    const response = await ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: {
              type: Type.STRING,
              description: 'Calm, supportive, human-centered response.',
            },
            crisisDetected: {
              type: Type.BOOLEAN,
              description: 'True if any self-harm, suicidal ideation, or acute safety crisis is expressed.',
            },
            suggestedExercise: {
              type: Type.STRING,
              description: 'Short name of a calming practice such as 4-7-8 Breathing, Box Breathing, or 5-4-3-2-1 Grounding.',
            },
          },
          required: ['reply', 'crisisDetected', 'suggestedExercise'],
        },
      },
    });

    const rawText = (response.text ?? '{}').trim();
    const parsed = JSON.parse(rawText) as {
      reply?: string;
      crisisDetected?: boolean;
      suggestedExercise?: string;
    };

    return {
      reply:
        (parsed.reply ?? '').trim() ||
        'I hear how much you are carrying right now. Take one slow breath with me—would you like to talk through what feels heaviest?',
      crisisDetected: deterministicCrisis || Boolean(parsed.crisisDetected),
      suggestedExercise: parsed.suggestedExercise || '4-7-8 Calm Breathing',
    };
  }, 'Wellbeing companion is temporarily unavailable. Please try again.');
}
