export type UserRole = 'patient' | 'caregiver';

export type PortalId = 'nurse' | 'therapist' | 'hospitals' | 'sos';

export type AppView = 'home' | 'hub' | PortalId;

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  bloodType: string;
  allergies: string;
  emergencyNotes: string;
  linkedPatientEmail: string;
  caregiverSharing: boolean;
  createdAt: string;
}

export interface Medication {
  id: string;
  userId: string;
  name: string;
  dosage: string;
  scheduleTime: string;
  frequency: string;
  instructions: string;
  prescriber: string;
  refillsRemaining: number;
  takenToday: boolean;
  takenHistory: string[];
  createdAt: string;
}

export interface VitalRecord {
  id: string;
  userId: string;
  recordedAt: string;
  heartRate: number;
  systolicBp: number;
  diastolicBp: number;
  spo2: number;
  temperatureC: number;
  glucoseMgDl: number;
  sleepHours: number;
  notes: string;
}

export interface HealthCheckIn {
  id: string;
  userId: string;
  date: string;
  energy: number;
  symptoms: string[];
  notes: string;
  createdAt: string;
}

export interface MoodEntry {
  id: string;
  userId: string;
  mood: 'Grounded' | 'Hopeful' | 'Anxious' | 'Heavy' | 'Restless' | 'Exhausted';
  intensity: number;
  triggers: string[];
  note: string;
  createdAt: string;
}

export interface JournalEntry {
  id: string;
  userId: string;
  title: string;
  content: string;
  promptUsed: string;
  createdAt: string;
}

export interface EmergencyContact {
  id: string;
  userId: string;
  name: string;
  relationship: string;
  phone: string;
  isPrimary: boolean;
}

export interface ActivityLog {
  id: string;
  userId: string;
  category: 'medication' | 'vitals' | 'therapist' | 'checkin' | 'emergency';
  summary: string;
  createdAt: string;
}

export interface WorkspaceSnapshot {
  user: UserProfile | null;
  linkedPatient: UserProfile | null;
  medications: Medication[];
  vitals: VitalRecord[];
  checkIns: HealthCheckIn[];
  moods: MoodEntry[];
  journals: JournalEntry[];
  contacts: EmergencyContact[];
  activities: ActivityLog[];
}

export interface HospitalFacility {
  id: string;
  name: string;
  category: 'hospital' | 'emergency' | 'clinic' | 'pharmacy';
  lat: number;
  lon: number;
  address: string;
  phone: string;
  website: string;
  openingHours: string;
  emergency: boolean;
  distanceKm: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  crisisDetected?: boolean;
  suggestedExercise?: string;
}
