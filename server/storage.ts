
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
  medications: Medication[];
  vitals: VitalRecord[];
  checkIns: HealthCheckIn[];
  moods: MoodEntry[];
  journals: JournalEntry[];
  contacts: EmergencyContact[];
  activities: ActivityLog[];
}

const EMPTY_DB: DatabaseSchema = {
  medications: [],
  vitals: [],
  checkIns: [],
  moods: [],
  journals: [],
  contacts: [],
  activities: [],
};

function normalizeWorkspaceData(value: any): DatabaseSchema {
  return {
    medications: Array.isArray(value?.medications) ? value.medications : [],
    vitals: Array.isArray(value?.vitals) ? value.vitals : [],
    checkIns: Array.isArray(value?.checkIns) ? value.checkIns : [],
    moods: Array.isArray(value?.moods) ? value.moods : [],
    journals: Array.isArray(value?.journals) ? value.journals : [],
    contacts: Array.isArray(value?.contacts) ? value.contacts : [],
    activities: Array.isArray(value?.activities) ? value.activities : [],
  };
}

async function loadWorkspace(userId: string): Promise<DatabaseSchema> {
  const rows = await supabaseRequest<any[]>(
    `users?id=eq.${encodeURIComponent(userId)}&select=workspace_data`
  );
  if (!rows?.[0]) throw new Error('USER_NOT_FOUND');
  return normalizeWorkspaceData(rows[0].workspace_data);
}

async function saveWorkspace(userId: string, data: DatabaseSchema): Promise<void> {
  const rows = await supabaseRequest<any[]>(
    `users?id=eq.${encodeURIComponent(userId)}&select=id`,
    {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ workspace_data: data }),
    }
  );
  if (!rows?.[0]) throw new Error('USER_NOT_FOUND');
}

async function mutateStore<T>(
  userId: string,
  fn: (db: DatabaseSchema) => T | Promise<T>
): Promise<T> {
  const db = await loadWorkspace(userId);
  const result = await fn(db);
  await saveWorkspace(userId, db);
  return result;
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

  const db = await loadWorkspace(targetUserId);
  const ownDb = targetUserId === user.id ? db : await loadWorkspace(user.id);

  return {
    user: sanitizeUser(user),
    linkedPatient,
    medications: db.medications,
    vitals: db.vitals.sort((a,b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime()),
    checkIns: db.checkIns.sort((a,b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    moods: db.moods.sort((a,b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    journals: ownDb.journals.sort((a,b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    contacts: db.contacts,
    activities: db.activities.sort((a,b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 20),
  };
}

export async function addMedicationRecord(
  userId: string,
  input: Omit<
    Medication,
    'id' | 'userId' | 'takenToday' | 'takenHistory' | 'createdAt'
  >
): Promise<Medication> {
  return mutateStore(userId, (db) => {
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
  return mutateStore(userId, (db) => {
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
  return mutateStore(userId, (db) => {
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
  return mutateStore(userId, (db) => {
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
  return mutateStore(userId, (db) => {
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
  return mutateStore(userId, (db) => {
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
  return mutateStore(userId, (db) => {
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
  return mutateStore(userId, (db) => {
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
  return mutateStore(userId, (db) => {
    const idx = db.contacts.findIndex(
      (c) => c.id === contactId && c.userId === userId
    );

    if (idx === -1) throw new Error('CONTACT_NOT_FOUND');

    db.contacts.splice(idx, 1);
  });
}
