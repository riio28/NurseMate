import express from 'express';
import path from 'path';
import dotenv from 'dotenv';

import {
  hashPassword,
  issueSessionToken,
  requireAuth,
  verifyPassword,
  type AuthRequest,
} from './server/auth.ts';

import {
  addCheckInRecord,
  addEmergencyContactRecord,
  addJournalRecord,
  addMedicationRecord,
  addMoodRecord,
  addVitalRecord,
  createUserAccount,
  deleteEmergencyContactRecord,
  deleteMedicationRecord,
  findUserByEmail,
  findUserById,
  getWorkspaceForUser,
  sanitizeUser,
  toggleMedicationRecord,
  updateUserProfile,
} from './server/storage.ts';

import {
  askAiNurse,
  askAiTherapist,
  GeminiServiceError,
} from './server/gemini.ts';

import {
  geocodeLocation,
  searchNearbyFacilities,
} from './server/hospitals.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '1mb' }));

  // Vercel catch-all functions may pass the path with or without /api.
  // Normalize both forms so the same Express routes work in either case.
  app.use((req, _res, next) => {
    if (
      req.url === '/health' ||
      req.url.startsWith('/health?') ||
      /^\/(auth|workspace|medications|vitals|checkins|moods|journals|contacts|ai|hospitals)(\/|\?|$)/.test(req.url)
    ) {
      req.url = `/api${req.url}`;
    }
    next();
  });

  // HEALTH CHECK
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      configuration: {
        supabase: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY),
        gemini: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
        sessionSecret: Boolean(process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16),
      },
    });
  });

  // AUTHENTICATION
  app.post('/api/auth/register', async (req, res) => {
    try {
      const {
        name,
        email,
        password,
        role,
        linkedPatientEmail,
      } = req.body ?? {};

      if (typeof name !== 'string' || name.trim().length < 2) {
        res.status(400).json({
          error: 'Please enter your full name (at least 2 characters).',
        });
        return;
      }

      if (
        typeof email !== 'string' ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
      ) {
        res.status(400).json({
          error: 'Please enter a valid email address.',
        });
        return;
      }

      if (typeof password !== 'string' || password.length < 8) {
        res.status(400).json({
          error: 'Password must be at least 8 characters long.',
        });
        return;
      }

      const normalizedRole =
        role === 'caregiver' ? 'caregiver' : 'patient';

      const passwordHash = hashPassword(password);

      const user = await createUserAccount({
        name,
        email,
        passwordHash,
        role: normalizedRole,
        linkedPatientEmail:
          typeof linkedPatientEmail === 'string'
            ? linkedPatientEmail
            : '',
      });

      const token = issueSessionToken(user);
      const workspace = await getWorkspaceForUser(user.id);

      res.status(201).json({ token, workspace });
    } catch (error) {
      if (
        error instanceof Error &&
        error.message === 'EMAIL_EXISTS'
      ) {
        res.status(409).json({
          error: 'An account with this email already exists.',
        });
        return;
      }

      console.error('Register error:', error);

      res.status(500).json({
        error: 'Unable to create account right now.',
      });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const { email, password } = req.body ?? {};

      if (
        typeof email !== 'string' ||
        typeof password !== 'string'
      ) {
        res.status(400).json({
          error: 'Email and password are required.',
        });
        return;
      }

      const user = await findUserByEmail(email);

      if (!user || !verifyPassword(password, user.passwordHash)) {
        res.status(401).json({
          error: 'Invalid email or password.',
        });
        return;
      }

      const safeUser = sanitizeUser(user);
      const token = issueSessionToken(safeUser);
      const workspace = await getWorkspaceForUser(safeUser.id);

      res.json({ token, workspace });
    } catch (error) {
      console.error('Login error:', error);

      res.status(500).json({
        error: 'Unable to sign in right now.',
      });
    }
  });

  app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await findUserById(req.authUser!.id);

      if (!user) {
        res.status(404).json({
          error: 'User account not found.',
        });
        return;
      }

      const workspace = await getWorkspaceForUser(user.id);

      res.json({ workspace });
    } catch (error) {
      console.error('Auth me error:', error);

      res.status(500).json({
        error: 'Unable to load session.',
      });
    }
  });

  app.patch('/api/auth/profile', requireAuth, async (req: AuthRequest, res) => {
    try {
      const updated = await updateUserProfile(
        req.authUser!.id,
        req.body ?? {},
      );

      const workspace = await getWorkspaceForUser(updated.id);

      res.json({ workspace });
    } catch (error) {
      console.error('Profile update error:', error);

      res.status(500).json({
        error: 'Unable to update profile.',
      });
    }
  });

  // WORKSPACE
  app.get('/api/workspace', requireAuth, async (req: AuthRequest, res) => {
    try {
      const workspace = await getWorkspaceForUser(req.authUser!.id);

      res.json({ workspace });
    } catch (error) {
      console.error('Workspace fetch error:', error);

      res.status(500).json({
        error: 'Failed to load health workspace.',
      });
    }
  });

  // MEDICATIONS
  app.post('/api/medications', requireAuth, async (req: AuthRequest, res) => {
    try {
      const {
        name,
        dosage,
        scheduleTime,
        frequency,
        instructions,
        prescriber,
        refillsRemaining,
      } = req.body ?? {};

      if (
        typeof name !== 'string' ||
        !name.trim() ||
        typeof dosage !== 'string' ||
        !dosage.trim()
      ) {
        res.status(400).json({
          error: 'Medication name and dosage are required.',
        });
        return;
      }

      const med = await addMedicationRecord(req.authUser!.id, {
        name: name.trim(),
        dosage: dosage.trim(),
        scheduleTime:
          typeof scheduleTime === 'string' && scheduleTime
            ? scheduleTime
            : '09:00',
        frequency:
          typeof frequency === 'string' && frequency
            ? frequency
            : 'Once daily',
        instructions:
          typeof instructions === 'string'
            ? instructions.trim()
            : '',
        prescriber:
          typeof prescriber === 'string'
            ? prescriber.trim()
            : 'Primary Physician',
        refillsRemaining: Number.isFinite(Number(refillsRemaining))
          ? Number(refillsRemaining)
          : 1,
      });

      res.status(201).json({ medication: med });
    } catch (error) {
      console.error('Add medication error:', error);

      res.status(500).json({
        error: 'Failed to save medication.',
      });
    }
  });

  app.post('/api/medications/:id/toggle', requireAuth, async (req: AuthRequest, res) => {
    try {
      const medId = String(req.params.id);
      const med = await toggleMedicationRecord(req.authUser!.id, medId);

      res.json({ medication: med });
    } catch (error) {
      if (error instanceof Error && error.message === 'MED_NOT_FOUND') {
        res.status(404).json({
          error: 'Medication not found.',
        });
        return;
      }

      console.error('Toggle medication error:', error);

      res.status(500).json({
        error: 'Failed to update medication adherence.',
      });
    }
  });

  app.delete('/api/medications/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const medId = String(req.params.id);

      await deleteMedicationRecord(req.authUser!.id, medId);

      res.json({ ok: true });
    } catch (error) {
      if (error instanceof Error && error.message === 'MED_NOT_FOUND') {
        res.status(404).json({
          error: 'Medication not found.',
        });
        return;
      }

      console.error('Delete medication error:', error);

      res.status(500).json({
        error: 'Failed to remove medication.',
      });
    }
  });

  // VITALS
  app.post('/api/vitals', requireAuth, async (req: AuthRequest, res) => {
    try {
      const body = req.body ?? {};

      const heartRate = Number(body.heartRate);
      const systolicBp = Number(body.systolicBp);
      const diastolicBp = Number(body.diastolicBp);
      const spo2 = Number(body.spo2);
      const temperatureC = Number(body.temperatureC);
      const glucoseMgDl = Number(body.glucoseMgDl);
      const sleepHours = Number(body.sleepHours);

      if (
        !Number.isFinite(heartRate) ||
        heartRate < 25 ||
        heartRate > 250 ||
        !Number.isFinite(systolicBp) ||
        systolicBp < 50 ||
        systolicBp > 260
      ) {
        res.status(400).json({
          error: 'Please provide valid physiological vital ranges.',
        });
        return;
      }

      const vital = await addVitalRecord(req.authUser!.id, {
        heartRate,
        systolicBp,
        diastolicBp: Number.isFinite(diastolicBp) ? diastolicBp : 75,
        spo2: Number.isFinite(spo2) ? spo2 : 98,
        temperatureC: Number.isFinite(temperatureC)
          ? temperatureC
          : 36.6,
        glucoseMgDl: Number.isFinite(glucoseMgDl)
          ? glucoseMgDl
          : 95,
        sleepHours: Number.isFinite(sleepHours) ? sleepHours : 7.2,
        notes: typeof body.notes === 'string' ? body.notes.trim() : '',
      });

      res.status(201).json({ vital });
    } catch (error) {
      console.error('Add vital error:', error);

      res.status(500).json({
        error: 'Failed to save vital signs.',
      });
    }
  });

  // DAILY CHECK-INS
  app.post('/api/checkins', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { energy, symptoms, notes } = req.body ?? {};
      const parsedEnergy = Number(energy);

      if (
        !Number.isFinite(parsedEnergy) ||
        parsedEnergy < 1 ||
        parsedEnergy > 10
      ) {
        res.status(400).json({
          error: 'Energy rating must be between 1 and 10.',
        });
        return;
      }

      const checkIn = await addCheckInRecord(req.authUser!.id, {
        date: new Date().toISOString().slice(0, 10),
        energy: parsedEnergy,
        symptoms: Array.isArray(symptoms)
          ? symptoms.map(String).slice(0, 10)
          : [],
        notes: typeof notes === 'string' ? notes.trim() : '',
      });

      res.status(201).json({ checkIn });
    } catch (error) {
      console.error('Add check-in error:', error);

      res.status(500).json({
        error: 'Failed to save daily check-in.',
      });
    }
  });

  // MOOD TRACKING
  app.post('/api/moods', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { mood, intensity, triggers, note } = req.body ?? {};

      const validMoods = [
        'Grounded',
        'Hopeful',
        'Anxious',
        'Heavy',
        'Restless',
        'Exhausted',
      ];

      if (!validMoods.includes(mood)) {
        res.status(400).json({
          error: 'Please select a valid mood state.',
        });
        return;
      }

      const record = await addMoodRecord(req.authUser!.id, {
        mood,
        intensity: Math.min(10, Math.max(1, Number(intensity) || 5)),
        triggers: Array.isArray(triggers)
          ? triggers.map(String).slice(0, 8)
          : [],
        note: typeof note === 'string' ? note.trim() : '',
      });

      res.status(201).json({ mood: record });
    } catch (error) {
      console.error('Add mood error:', error);

      res.status(500).json({
        error: 'Failed to save mood check-in.',
      });
    }
  });

  // JOURNAL
  app.post('/api/journals', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { title, content, promptUsed } = req.body ?? {};

      if (typeof content !== 'string' || !content.trim()) {
        res.status(400).json({
          error: 'Journal entry cannot be empty.',
        });
        return;
      }

      const journal = await addJournalRecord(req.authUser!.id, {
        title:
          typeof title === 'string' && title.trim()
            ? title.trim()
            : 'Evening Reflection',
        content: content.trim(),
        promptUsed:
          typeof promptUsed === 'string' ? promptUsed.trim() : '',
      });

      res.status(201).json({ journal });
    } catch (error) {
      console.error('Add journal error:', error);

      res.status(500).json({
        error: 'Failed to save journal reflection.',
      });
    }
  });

  // EMERGENCY CONTACTS
  app.post('/api/contacts', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { name, relationship, phone, isPrimary } = req.body ?? {};

      if (
        typeof name !== 'string' ||
        !name.trim() ||
        typeof phone !== 'string' ||
        !phone.trim()
      ) {
        res.status(400).json({
          error: 'Contact name and phone number are required.',
        });
        return;
      }

      const contact = await addEmergencyContactRecord(
        req.authUser!.id,
        {
          name: name.trim(),
          relationship:
            typeof relationship === 'string'
              ? relationship.trim()
              : 'Emergency Contact',
          phone: phone.trim(),
          isPrimary: Boolean(isPrimary),
        },
      );

      res.status(201).json({ contact });
    } catch (error) {
      console.error('Add contact error:', error);

      res.status(500).json({
        error: 'Failed to add emergency contact.',
      });
    }
  });

  app.delete('/api/contacts/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const contactId = String(req.params.id);

      await deleteEmergencyContactRecord(req.authUser!.id, contactId);

      res.json({ ok: true });
    } catch (error) {
      if (
        error instanceof Error &&
        error.message === 'CONTACT_NOT_FOUND'
      ) {
        res.status(404).json({
          error: 'Contact not found.',
        });
        return;
      }

      console.error('Delete contact error:', error);

      res.status(500).json({
        error: 'Failed to remove emergency contact.',
      });
    }
  });

  // AI NURSE
  app.post('/api/ai/nurse', async (req, res) => {
    try {
      const { message, history, context } = req.body ?? {};

      if (typeof message !== 'string' || !message.trim()) {
        res.status(400).json({
          error: 'Message is required.',
        });
        return;
      }

      const result = await askAiNurse(
        message.trim().slice(0, 2000),
        Array.isArray(history) ? history : [],
        context,
      );

      res.json(result);
    } catch (error) {
      if (error instanceof GeminiServiceError) {
        res.status(error.statusCode).json({
          error: error.message,
          code: error.code,
        });
        return;
      }

      if (
        error instanceof Error &&
        error.message === 'GEMINI_KEY_MISSING'
      ) {
        res.status(503).json({
          error: 'Gemini API key is not configured.',
        });
        return;
      }

      console.error('AI Nurse error:', error);

      res.status(502).json({
        error: 'AI Nurse could not respond right now. Please try again.',
      });
    }
  });

  // AI THERAPIST
  app.post('/api/ai/therapist', async (req, res) => {
    try {
      const { message, history, recentMood } = req.body ?? {};

      if (typeof message !== 'string' || !message.trim()) {
        res.status(400).json({
          error: 'Message is required.',
        });
        return;
      }

      const result = await askAiTherapist(
        message.trim().slice(0, 2000),
        Array.isArray(history) ? history : [],
        recentMood,
      );

      res.json(result);
    } catch (error) {
      if (error instanceof GeminiServiceError) {
        res.status(error.statusCode).json({
          error: error.message,
          code: error.code,
        });
        return;
      }

      if (
        error instanceof Error &&
        error.message === 'GEMINI_KEY_MISSING'
      ) {
        res.status(503).json({
          error: 'Gemini API key is not configured.',
        });
        return;
      }

      console.error('AI Therapist error:', error);

      res.status(502).json({
        error: 'Wellbeing companion is temporarily unavailable. Please try again.',
      });
    }
  });

  // HOSPITAL CONNECT
  app.get('/api/hospitals/geocode', async (req, res) => {
    try {
      const q = String(req.query.q ?? '').trim();

      if (!q) {
        res.status(400).json({
          error: 'Search query is required.',
        });
        return;
      }

      const location = await geocodeLocation(q);

      if (!location) {
        res.status(404).json({
          error: 'Location not found. Try a city, neighborhood, or postal code.',
        });
        return;
      }

      res.json({ location });
    } catch (error) {
      console.error('Geocode error:', error);

      res.status(502).json({
        error: 'Unable to look up that location right now.',
      });
    }
  });

  app.get('/api/hospitals/search', async (req, res) => {
    try {
      const lat = Number(req.query.lat);
      const lon = Number(req.query.lon);
      const radius = Number(req.query.radius ?? 6000);
      const filter = String(req.query.filter ?? 'all');
      const q = String(req.query.q ?? '');

      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lon) ||
        lat < -90 ||
        lat > 90 ||
        lon < -180 ||
        lon > 180
      ) {
        res.status(400).json({
          error: 'Valid latitude and longitude are required.',
        });
        return;
      }

      const facilities = await searchNearbyFacilities({
        lat,
        lon,
        radiusMeters: Number.isFinite(radius) ? radius : 6000,
        filter,
        query: q,
      });

      res.json({ facilities });
    } catch (error) {
      console.error('Overpass search error:', error);

      res.status(502).json({
        error: 'OpenStreetMap directory temporarily unavailable. Please try again.',
      });
    }
  });

  // Return the Express app to Vercel.
  return app;
}

// Create the Express application.
const app = await startServer();

// IMPORTANT: Vercel needs the Express app exported.
export default app;

// Run a local server only when developing locally.
if (!process.env.VERCEL) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `NurseMate server running on http://localhost:${PORT}`,
    );
  });
}
