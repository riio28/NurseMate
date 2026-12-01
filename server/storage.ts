
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';

import type {
  ActivityLog,
  EmergencyContact,
  HealthCheckIn,
  JournalEntry,
  Medication,
  MoodEntry,
  UserProfile,
  UserRole,
  VitalRecord,
} from '../src/types/nursemate.ts';

export interface StoredUser extends UserProfile {
  passwordHash: string;
}


function supabaseConfig() {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('SUPABASE_CONFIG_MISSING');
  return { url, key };
}

async function supabaseRequest<T>(resource: string, init: RequestInit = {}): Promise<T> {
  const { url, key } = supabaseConfig();
  const response = await fetch(`${url}/rest/v1/${resource}`, {
    ...init,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
  const body = await response.text();
  let parsed: any = null;
  try { parsed = body ? JSON.parse(body) : null; } catch { parsed = body; }
  if (!response.ok) {
    if (response.status === 409 || parsed?.code === '23505') throw new Error('EMAIL_EXISTS');
    console.error('Supabase request failed:', response.status, parsed);
    throw new Error(parsed?.message || parsed?.error || `SUPABASE_HTTP_${response.status}`);
  }
  return parsed as T;
}

function fromSupabaseRow(row: any): StoredUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role as UserRole,
    bloodType: row.blood_type ?? '',
    allergies: row.allergies ?? '',
    emergencyNotes: row.emergency_notes ?? '',
    linkedPatientEmail: row.linked_patient_email ?? '',
    caregiverSharing: Boolean(row.caregiver_sharing),
    createdAt: row.created_at ?? new Date().toISOString(),
  };
}

async function supabaseFindUser(filters: string): Promise<StoredUser | undefined> {
  const rows = await supabaseRequest<any[]>(`users?${filters}&select=*`);
  return rows[0] ? fromSupabaseRow(rows[0]) : undefined;
}

interface DatabaseSchema {
  users: StoredUser[];
  medications: Medication[];
  vitals: VitalRecord[];
  checkIns: HealthCheckIn[];
  moods: MoodEntry[];
  journals: JournalEntry[];
  contacts: EmergencyContact[];
  activities: ActivityLog[];
}

// Vercel serverless functions have a read-only deployment filesystem.\n// /tmp is writable at runtime (but ephemeral); local development keeps .data.\nconst DATA_DIR = process.env.VERCEL\n  ? path.join('/tmp', 'nursemate-data')\n  : path.resolve(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'nursemate-store.json');

const EMPTY_DB: DatabaseSchema = {
  users: [],
  medications: [],
  vitals: [],
  checkIns: [],
  moods: [],
  journals: [],
  contacts: [],
  activities: [],
};

let writeChain: Promise<void> = Promise.resolve();

async function ensureStore(): Promise<DatabaseSchema> {
  await fs.mkdir(DATA_DIR, { recursive: true });

  try {
    const raw = await fs.readFile(DATA_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;

    return {
      users: parsed.users ?? [],
      medications: parsed.medications ?? [],
      vitals: parsed.vitals ?? [],
      checkIns: parsed.checkIns ?? [],
      moods: parsed.moods ?? [],
      journals: parsed.journals ?? [],
      contacts: parsed.contacts ?? [],
      activities: parsed.activities ?? [],
    };
  } catch {
    await fs.writeFile(
      DATA_FILE,
      JSON.stringify(EMPTY_DB, null, 2),
      'utf-8'
    );

    return structuredClone(EMPTY_DB);
  }
}

async function mutateStore<T>(
  fn: (db: DatabaseSchema) => T | Promise<T>
): Promise<T> {
  const run = writeChain.then(async () => {
    const db = await ensureStore();
    const result = await fn(db);

    const tmp = `${DATA_FILE}.${crypto.randomUUID()}.tmp`;

    await fs.writeFile(
      tmp,
      JSON.stringify(db, null, 2),
      'utf-8'
    );

    await fs.rename(tmp, DATA_FILE);

    return result;
  });

  writeChain = run.then(
    () => undefined,
    () => undefined
  );

  return run;
}

export function sanitizeUser(user: StoredUser): UserProfile {
  const { passwordHash: _passwordHash, ...safe } = user;
  return safe;
}

export async function findUserByEmail(email: string): Promise<StoredUser | undefined> {
  const normalized = email.trim().toLowerCase();
  return supabaseFindUser(`email=eq.${encodeURIComponent(normalized)}`);
}

export async function findUserById(id: string): Promise<StoredUser | undefined> {
  return supabaseFindUser(`id=eq.${encodeURIComponent(id)}`);
}

export async function createUserAccount(input: {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  linkedPatientEmail?: string;
}): Promise<UserProfile> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const rows = await supabaseRequest<any[]>('users?select=*', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({
      name: input.name.trim(),
      email: normalizedEmail,
      password_hash: input.passwordHash,
      role: input.role,
      linked_patient_email: (input.linkedPatientEmail ?? '').trim().toLowerCase(),
    }),
  });
  if (!rows?.[0]) throw new Error('SUPABASE_INSERT_EMPTY');
  return sanitizeUser(fromSupabaseRow(rows[0]));
}

export async function updateUserProfile(
  userId: string,
  patch: Partial<Pick<UserProfile, 'name' | 'bloodType' | 'allergies' | 'emergencyNotes' | 'linkedPatientEmail' | 'caregiverSharing'>>
): Promise<UserProfile> {
  const update: Record<string, unknown> = {};
  if (typeof patch.name === 'string' && patch.name.trim()) update.name = patch.name.trim();
  if (typeof patch.bloodType === 'string') update.blood_type = patch.bloodType.trim();
  if (typeof patch.allergies === 'string') update.allergies = patch.allergies.trim();
  if (typeof patch.emergencyNotes === 'string') update.emergency_notes = patch.emergencyNotes.trim();
  if (typeof patch.linkedPatientEmail === 'string') update.linked_patient_email = patch.linkedPatientEmail.trim().toLowerCase();
  if (typeof patch.caregiverSharing === 'boolean') update.caregiver_sharing = patch.caregiverSharing;

  const rows = await supabaseRequest<any[]>(
    `users?id=eq.${encodeURIComponent(userId)}&select=*`,
    {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(update),
    }
  );
  if (!rows?.[0]) throw new Error('USER_NOT_FOUND');
  return sanitizeUser(fromSupabaseRow(rows[0]));
}

export async function getWorkspaceForUser(userId: string) {
  const db = await ensureStore();
  const user = await findUserById(userId);
  if (!user) throw new Error('USER_NOT_FOUND');

  let targetUserId = user.id;
  let linkedPatient: UserProfile | null = null;

  if (user.role === 'caregiver' && user.linkedPatientEmail) {
    const patient = await findUserByEmail(user.linkedPatientEmail);
    if (patient && patient.role === 'patient' && patient.caregiverSharing) {
      targetUserId = patient.id;
      linkedPatient = sanitizeUser(patient);
    }
  }

  return {
    user: sanitizeUser(user),
    linkedPatient,
    medications: db.medications.filter((m) => m.userId === targetUserId),
    vitals: db.vitals.filter((v) => v.userId === targetUserId).sort((a,b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime()),
    checkIns: db.checkIns.filter((c) => c.userId === targetUserId).sort((a,b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    moods: db.moods.filter((m) => m.userId === targetUserId).sort((a,b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    journals: db.journals.filter((j) => j.userId === user.id).sort((a,b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    contacts: db.contacts.filter((c) => c.userId === targetUserId),
    activities: db.activities.filter((a) => a.userId === targetUserId).sort((a,b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 20),
  };
}

export async function addMedicationRecord(
  userId: string,
  input: Omit<
    Medication,
    'id' | 'userId' | 'takenToday' | 'takenHistory' | 'createdAt'
  >
): Promise<Medication> {
  return mutateStore((db) => {
    const med: Medication = {
      id: crypto.randomUUID(),
      userId,
      ...input,
      takenToday: false,
      takenHistory: [],
      createdAt: new Date().toISOString(),
    };

    db.medications.push(med);

    db.activities.push({
      id: crypto.randomUUID(),
      userId,
      category: 'medication',
      summary: `Added prescription: ${med.name} (${med.dosage})`,
      createdAt: new Date().toISOString(),
    });

    return med;
  });
}

export async function toggleMedicationRecord(
  userId: string,
  medId: string
): Promise<Medication> {
  return mutateStore((db) => {
    const med = db.medications.find(
      (m) => m.id === medId && m.userId === userId
    );

    if (!med) throw new Error('MED_NOT_FOUND');

    const today = new Date().toISOString().slice(0, 10);

    med.takenToday = !med.takenToday;

    if (med.takenToday && !med.takenHistory.includes(today)) {
      med.takenHistory.push(today);
    } else if (!med.takenToday) {
      med.takenHistory = med.takenHistory.filter(
        (d) => d !== today
      );
    }

    db.activities.push({
      id: crypto.randomUUID(),
      userId,
      category: 'medication',
      summary: `${
        med.takenToday ? 'Marked taken' : 'Unmarked'
      }: ${med.name} (${med.dosage})`,
      createdAt: new Date().toISOString(),
    });

    return med;
  });
}

export async function deleteMedicationRecord(
  userId: string,
  medId: string
): Promise<void> {
  return mutateStore((db) => {
    const idx = db.medications.findIndex(
      (m) => m.id === medId && m.userId === userId
    );

    if (idx === -1) throw new Error('MED_NOT_FOUND');

    const [removed] = db.medications.splice(idx, 1);

    db.activities.push({
      id: crypto.randomUUID(),
      userId,
      category: 'medication',
      summary: `Removed medication: ${removed.name}`,
      createdAt: new Date().toISOString(),
    });
  });
}

export async function addVitalRecord(
  userId: string,
  input: Omit<
    VitalRecord,
    'id' | 'userId' | 'recordedAt'
  >
): Promise<VitalRecord> {
  return mutateStore((db) => {
    const record: VitalRecord = {
      id: crypto.randomUUID(),
      userId,
      recordedAt: new Date().toISOString(),
      ...input,
    };

    db.vitals.push(record);

    db.activities.push({
      id: crypto.randomUUID(),
      userId,
      category: 'vitals',
      summary: `Logged vitals: HR ${record.heartRate} bpm · BP ${record.systolicBp}/${record.diastolicBp} · SpO2 ${record.spo2}%`,
      createdAt: new Date().toISOString(),
    });

    return record;
  });
}

export async function addCheckInRecord(
  userId: string,
  input: Omit<
    HealthCheckIn,
    'id' | 'userId' | 'createdAt'
  >
): Promise<HealthCheckIn> {
  return mutateStore((db) => {
    const record: HealthCheckIn = {
      id: crypto.randomUUID(),
      userId,
      ...input,
      createdAt: new Date().toISOString(),
    };

    db.checkIns.push(record);

    db.activities.push({
      id: crypto.randomUUID(),
      userId,
      category: 'checkin',
      summary: `Daily check-in completed (Energy ${record.energy}/10)`,
      createdAt: new Date().toISOString(),
    });

    return record;
  });
}

export async function addMoodRecord(
  userId: string,
  input: Omit<
    MoodEntry,
    'id' | 'userId' | 'createdAt'
  >
): Promise<MoodEntry> {
  return mutateStore((db) => {
    const record: MoodEntry = {
      id: crypto.randomUUID(),
      userId,
      ...input,
      createdAt: new Date().toISOString(),
    };

    db.moods.push(record);

    db.activities.push({
      id: crypto.randomUUID(),
      userId,
      category: 'therapist',
      summary: `Mood logged: ${record.mood} (${record.intensity}/10)`,
      createdAt: new Date().toISOString(),
    });

    return record;
  });
}

export async function addJournalRecord(
  userId: string,
  input: Omit<
    JournalEntry,
    'id' | 'userId' | 'createdAt'
  >
): Promise<JournalEntry> {
  return mutateStore((db) => {
    const record: JournalEntry = {
      id: crypto.randomUUID(),
      userId,
      ...input,
      createdAt: new Date().toISOString(),
    };

    db.journals.push(record);

    db.activities.push({
      id: crypto.randomUUID(),
      userId,
      category: 'therapist',
      summary: `Saved reflection: ${record.title}`,
      createdAt: new Date().toISOString(),
    });

    return record;
  });
}

export async function addEmergencyContactRecord(
  userId: string,
  input: Omit<
    EmergencyContact,
    'id' | 'userId'
  >
): Promise<EmergencyContact> {
  return mutateStore((db) => {
    if (input.isPrimary) {
      db.contacts.forEach((c) => {
        if (c.userId === userId) {
          c.isPrimary = false;
        }
      });
    }

    const contact: EmergencyContact = {
      id: crypto.randomUUID(),
      userId,
      ...input,
    };

    db.contacts.push(contact);

    db.activities.push({
      id: crypto.randomUUID(),
      userId,
      category: 'emergency',
      summary: `Added emergency contact: ${contact.name}`,
      createdAt: new Date().toISOString(),
    });

    return contact;
  });
}

export async function deleteEmergencyContactRecord(
  userId: string,
  contactId: string
): Promise<void> {
  return mutateStore((db) => {
    const idx = db.contacts.findIndex(
      (c) => c.id === contactId && c.userId === userId
    );

    if (idx === -1) throw new Error('CONTACT_NOT_FOUND');

    db.contacts.splice(idx, 1);
  });
}
