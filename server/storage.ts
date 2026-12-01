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

const DATA_DIR = path.resolve(process.cwd(), '.data');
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
    await fs.writeFile(DATA_FILE, JSON.stringify(EMPTY_DB, null, 2), 'utf-8');
    return structuredClone(EMPTY_DB);
  }
}

async function mutateStore<T>(fn: (db: DatabaseSchema) => T | Promise<T>): Promise<T> {
  const run = writeChain.then(async () => {
    const db = await ensureStore();
    const result = await fn(db);
    const tmp = `${DATA_FILE}.${crypto.randomUUID()}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(db, null, 2), 'utf-8');
    await fs.rename(tmp, DATA_FILE);
    return result;
  });
  writeChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export function sanitizeUser(user: StoredUser): UserProfile {
  const { passwordHash: _passwordHash, ...safe } = user;
  return safe;
}

function buildStarterVitals(userId: string): VitalRecord[] {
  const now = Date.now();
  const days = [28, 24, 20, 16, 12, 8, 5, 3, 1, 0];
  return days.map((daysAgo, idx) => ({
    id: crypto.randomUUID(),
    userId,
    recordedAt: new Date(now - daysAgo * 24 * 60 * 60 * 1000).toISOString(),
    heartRate: 68 + ((idx * 3) % 9),
    systolicBp: 116 + ((idx * 2) % 8),
    diastolicBp: 74 + (idx % 6),
    spo2: 98 + (idx % 2),
    temperatureC: Number((36.5 + (idx % 3) * 0.1).toFixed(1)),
    glucoseMgDl: 94 + ((idx * 4) % 14),
    sleepHours: Number((6.9 + (idx % 4) * 0.4).toFixed(1)),
    notes: idx === days.length - 1 ? 'Morning resting baseline' : 'Routine daily reading',
  }));
}

function buildStarterMeds(userId: string): Medication[] {
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const twoDaysAgo = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
  return [
    {
      id: crypto.randomUUID(),
      userId,
      name: 'Vitamin D3 + K2',
      dosage: '2000 IU',
      scheduleTime: '08:00',
      frequency: 'Once daily',
      instructions: 'Take with morning breakfast containing healthy fats.',
      prescriber: 'Dr. Kavita Rao',
      refillsRemaining: 3,
      takenToday: true,
      takenHistory: [twoDaysAgo, yesterday, today],
      createdAt: new Date().toISOString(),
    },
    {
      id: crypto.randomUUID(),
      userId,
      name: 'Magnesium Glycinate',
      dosage: '200 mg',
      scheduleTime: '21:30',
      frequency: 'Nightly',
      instructions: 'Take 45 minutes before sleep with warm water.',
      prescriber: 'Dr. Kavita Rao',
      refillsRemaining: 2,
      takenToday: false,
      takenHistory: [twoDaysAgo, yesterday],
      createdAt: new Date().toISOString(),
    },
    {
      id: crypto.randomUUID(),
      userId,
      name: 'Omega-3 EPA/DHA',
      dosage: '1000 mg',
      scheduleTime: '13:00',
      frequency: 'Once daily',
      instructions: 'Take with lunch to support cardiovascular health.',
      prescriber: 'Dr. Arjun Mehta',
      refillsRemaining: 4,
      takenToday: false,
      takenHistory: [twoDaysAgo, yesterday],
      createdAt: new Date().toISOString(),
    },
  ];
}

export async function findUserByEmail(email: string): Promise<StoredUser | undefined> {
  const db = await ensureStore();
  const normalized = email.trim().toLowerCase();
  return db.users.find((u) => u.email === normalized);
}

export async function findUserById(id: string): Promise<StoredUser | undefined> {
  const db = await ensureStore();
  return db.users.find((u) => u.id === id);
}

export async function createUserAccount(input: {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  linkedPatientEmail?: string;
}): Promise<UserProfile> {
  return mutateStore((db) => {
    const normalizedEmail = input.email.trim().toLowerCase();
    if (db.users.some((u) => u.email === normalizedEmail)) {
      throw new Error('EMAIL_EXISTS');
    }

    const userId = crypto.randomUUID();
    const newUser: StoredUser = {
      id: userId,
      name: input.name.trim(),
      email: normalizedEmail,
      passwordHash: input.passwordHash,
      role: input.role,
      bloodType: 'O+',
      allergies: 'None reported',
      emergencyNotes: 'Prefers calm verbal updates before procedures.',
      linkedPatientEmail: (input.linkedPatientEmail ?? '').trim().toLowerCase(),
      caregiverSharing: true,
      createdAt: new Date().toISOString(),
    };

    db.users.push(newUser);
    db.medications.push(...buildStarterMeds(userId));
    db.vitals.push(...buildStarterVitals(userId));
    db.moods.push({
      id: crypto.randomUUID(),
      userId,
      mood: 'Grounded',
      intensity: 7,
      triggers: ['Morning sunlight', 'Quiet walk'],
      note: 'Started the day feeling steady and rested.',
      createdAt: new Date(Date.now() - 86400000).toISOString(),
    });
    db.contacts.push({
      id: crypto.randomUUID(),
      userId,
      name: 'Priya Sharma',
      relationship: 'Family Caregiver',
      phone: '+91 98450 11200',
      isPrimary: true,
    });
    db.activities.push({
      id: crypto.randomUUID(),
      userId,
      category: 'checkin',
      summary: 'NurseMate personal care workspace initialized',
      createdAt: new Date().toISOString(),
    });

    return sanitizeUser(newUser);
  });
}

export async function updateUserProfile(
  userId: string,
  patch: Partial<Pick<UserProfile, 'name' | 'bloodType' | 'allergies' | 'emergencyNotes' | 'linkedPatientEmail' | 'caregiverSharing'>>,
): Promise<UserProfile> {
  return mutateStore((db) => {
    const user = db.users.find((u) => u.id === userId);
    if (!user) throw new Error('USER_NOT_FOUND');
    if (typeof patch.name === 'string' && patch.name.trim()) user.name = patch.name.trim();
    if (typeof patch.bloodType === 'string') user.bloodType = patch.bloodType.trim();
    if (typeof patch.allergies === 'string') user.allergies = patch.allergies.trim();
    if (typeof patch.emergencyNotes === 'string') user.emergencyNotes = patch.emergencyNotes.trim();
    if (typeof patch.linkedPatientEmail === 'string') {
      user.linkedPatientEmail = patch.linkedPatientEmail.trim().toLowerCase();
    }
    if (typeof patch.caregiverSharing === 'boolean') user.caregiverSharing = patch.caregiverSharing;
    return sanitizeUser(user);
  });
}

export async function getWorkspaceForUser(userId: string) {
  const db = await ensureStore();
  const user = db.users.find((u) => u.id === userId);
  if (!user) throw new Error('USER_NOT_FOUND');

  let targetUserId = user.id;
  let linkedPatient: UserProfile | null = null;

  if (user.role === 'caregiver' && user.linkedPatientEmail) {
    const patient = db.users.find(
      (u) => u.email === user.linkedPatientEmail && u.role === 'patient' && u.caregiverSharing,
    );
    if (patient) {
      targetUserId = patient.id;
      linkedPatient = sanitizeUser(patient);
    }
  }

  return {
    user: sanitizeUser(user),
    linkedPatient,
    medications: db.medications.filter((m) => m.userId === targetUserId),
    vitals: db.vitals
      .filter((v) => v.userId === targetUserId)
      .sort((a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime()),
    checkIns: db.checkIns
      .filter((c) => c.userId === targetUserId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    moods: db.moods
      .filter((m) => m.userId === targetUserId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    journals: db.journals
      .filter((j) => j.userId === user.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    contacts: db.contacts.filter((c) => c.userId === targetUserId),
    activities: db.activities
      .filter((a) => a.userId === targetUserId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 20),
  };
}

export async function addMedicationRecord(
  userId: string,
  input: Omit<Medication, 'id' | 'userId' | 'takenToday' | 'takenHistory' | 'createdAt'>,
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

export async function toggleMedicationRecord(userId: string, medId: string): Promise<Medication> {
  return mutateStore((db) => {
    const med = db.medications.find((m) => m.id === medId && m.userId === userId);
    if (!med) throw new Error('MED_NOT_FOUND');
    const today = new Date().toISOString().slice(0, 10);
    med.takenToday = !med.takenToday;
    if (med.takenToday && !med.takenHistory.includes(today)) {
      med.takenHistory.push(today);
    } else if (!med.takenToday) {
      med.takenHistory = med.takenHistory.filter((d) => d !== today);
    }
    db.activities.push({
      id: crypto.randomUUID(),
      userId,
      category: 'medication',
      summary: `${med.takenToday ? 'Marked taken' : 'Unmarked'}: ${med.name} (${med.dosage})`,
      createdAt: new Date().toISOString(),
    });
    return med;
  });
}

export async function deleteMedicationRecord(userId: string, medId: string): Promise<void> {
  return mutateStore((db) => {
    const idx = db.medications.findIndex((m) => m.id === medId && m.userId === userId);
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
  input: Omit<VitalRecord, 'id' | 'userId' | 'recordedAt'>,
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
  input: Omit<HealthCheckIn, 'id' | 'userId' | 'createdAt'>,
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
  input: Omit<MoodEntry, 'id' | 'userId' | 'createdAt'>,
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
  input: Omit<JournalEntry, 'id' | 'userId' | 'createdAt'>,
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
  input: Omit<EmergencyContact, 'id' | 'userId'>,
): Promise<EmergencyContact> {
  return mutateStore((db) => {
    if (input.isPrimary) {
      db.contacts.forEach((c) => {
        if (c.userId === userId) c.isPrimary = false;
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

export async function deleteEmergencyContactRecord(userId: string, contactId: string): Promise<void> {
  return mutateStore((db) => {
    const idx = db.contacts.findIndex((c) => c.id === contactId && c.userId === userId);
    if (idx === -1) throw new Error('CONTACT_NOT_FOUND');
    db.contacts.splice(idx, 1);
  });
}
