import { GoogleGenAI, Type } from '@google/genai';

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

export interface ConversationTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface NurseContext {
  medications?: Array<{ name: string; dosage: string; scheduleTime: string; takenToday: boolean }>;
  latestVital?: {
    heartRate: number;
    systolicBp: number;
    diastolicBp: number;
    spo2: number;
    temperatureC: number;
    glucoseMgDl: number;
    sleepHours: number;
  } | null;
  recentEnergy?: number | null;
}

export async function askAiNurse(
  message: string,
  history: ConversationTurn[],
  context?: NurseContext,
): Promise<{ reply: string }> {
  const ai = createGeminiClient();

  const contextSummary = context
    ? `Current user snapshot:
- Medications: ${
        context.medications && context.medications.length > 0
          ? context.medications
              .map((m) => `${m.name} ${m.dosage} at ${m.scheduleTime} (${m.takenToday ? 'taken today' : 'pending'})`)
              .join('; ')
          : 'None logged yet'
      }
- Latest Vitals: ${
        context.latestVital
          ? `HR ${context.latestVital.heartRate} bpm, BP ${context.latestVital.systolicBp}/${context.latestVital.diastolicBp} mmHg, SpO2 ${context.latestVital.spo2}%, Temp ${context.latestVital.temperatureC}°C, Glucose ${context.latestVital.glucoseMgDl} mg/dL, Sleep ${context.latestVital.sleepHours}h`
          : 'No vitals logged yet'
      }
- Recent Energy Check-in: ${context.recentEnergy ?? 'Not logged'}`
    : '';

  const formattedHistory = history
    .slice(-8)
    .map((turn) => `${turn.role === 'user' ? 'User' : 'NurseMate'}: ${turn.content}`)
    .join('\n');

  const prompt = [
    contextSummary,
    formattedHistory ? `Recent conversation:\n${formattedHistory}` : '',
    `User question: ${message}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'You are NurseMate AI Nurse, a warm, calm, clinically thoughtful personal health companion. Help users understand their medication schedules, vitals trends, hydration, sleep, and questions to ask their doctor. Keep answers concise (2-4 short paragraphs or crisp bullet points), grounded, and human. Never diagnose diseases or alter prescriptions. If the user describes severe or red-flag symptoms (chest pain, shortness of breath, fainting, sudden weakness/numbness, severe allergic reaction), immediately advise calling emergency services (112 or 108) right away. End with a brief, non-intrusive reminder when relevant that NurseMate is not a substitute for professional medical advice.',
    },
  });

  const reply = (response.text ?? '').trim();
  if (!reply) {
    throw new Error('EMPTY_AI_RESPONSE');
  }
  return { reply };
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

  const formattedHistory = history
    .slice(-8)
    .map((turn) => `${turn.role === 'user' ? 'User' : 'Wellbeing Companion'}: ${turn.content}`)
    .join('\n');

  const prompt = [
    recentMood ? `User's latest mood check-in: ${recentMood.mood} (intensity ${recentMood.intensity}/10).` : '',
    formattedHistory ? `Recent conversation:\n${formattedHistory}` : '',
    `User message: ${message}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'You are NurseMate Wellbeing Companion, a calm, empathetic reflective listening partner. Clearly remember and respect that you are an AI wellbeing tool—NOT a licensed therapist, psychiatrist, or substitute for professional mental health care. Offer gentle reflective listening, nervous-system grounding, and small actionable steps. If the user expresses suicidal thoughts, self-harm, hopelessness about staying safe, or acute crisis, set crisisDetected to true, respond with deep compassion, encourage immediate connection with human crisis professionals or trusted people, and do NOT attempt to act as emergency crisis counseling alone.',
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
}
