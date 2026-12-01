
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import type {
  AppView,
  EmergencyContact,
  HealthCheckIn,
  JournalEntry,
  Medication,
  MoodEntry,
  PortalId,
  UserProfile,
  UserRole,
  VitalRecord,
  WorkspaceSnapshot,
} from '../types/nursemate';

import { playPortalTransitionTone } from '../utils/audio';

function buildGuestWorkspace(): WorkspaceSnapshot {
  return {
    user: null,
    linkedPatient: null,
    medications: [],
    vitals: [],
    checkIns: [],
    moods: [],
    journals: [],
    contacts: [],
    activities: [],
  };
}

interface NurseMateContextValue {
  activeView: AppView;
  transitionTarget: AppView | null;
  navigateTo: (view: AppView) => void;
  enterPortal: (portal: PortalId) => void;
  token: string | null;
  workspace: WorkspaceSnapshot;
  isAuthenticated: boolean;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  soundEnabled: boolean;
  setSoundEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  prefersReducedMotion: boolean;

  register: (input: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    linkedPatientEmail?: string;
  }) => Promise<void>;

  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  updateProfile: (patch: Partial<UserProfile>) => Promise<void>;

  addMedication: (
    input: Omit<
      Medication,
      'id' | 'userId' | 'takenToday' | 'takenHistory' | 'createdAt'
    >
  ) => Promise<void>;

  toggleMedication: (medId: string) => Promise<void>;
  deleteMedication: (medId: string) => Promise<void>;

  addVital: (
    input: Omit<VitalRecord, 'id' | 'userId' | 'recordedAt'>
  ) => Promise<void>;

  addCheckIn: (
    input: Omit<
      HealthCheckIn,
      'id' | 'userId' | 'createdAt' | 'date'
    >
  ) => Promise<void>;

  addMood: (
    input: Omit<MoodEntry, 'id' | 'userId' | 'createdAt'>
  ) => Promise<void>;

  addJournal: (
    input: Omit<JournalEntry, 'id' | 'userId' | 'createdAt'>
  ) => Promise<void>;

  addContact: (
    input: Omit<EmergencyContact, 'id' | 'userId'>
  ) => Promise<void>;

  deleteContact: (contactId: string) => Promise<void>;
}

const NurseMateContext =
  createContext<NurseMateContextValue | null>(null);

export function NurseMateProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [activeView, setActiveView] = useState<AppView>('home');
  const [transitionTarget, setTransitionTarget] =
    useState<AppView | null>(null);

  const [token, setToken] = useState<string | null>(null);

  const [workspace, setWorkspace] =
    useState<WorkspaceSnapshot>(() => buildGuestWorkspace());

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] =
    useState(false);

  useEffect(() => {
    const mq = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    );

    setPrefersReducedMotion(mq.matches);

    const onChange = (e: MediaQueryListEvent) => {
      setPrefersReducedMotion(e.matches);
    };

    mq.addEventListener('change', onChange);

    return () => {
      mq.removeEventListener('change', onChange);
    };
  }, []);

  const navigateTo = useCallback(
    (view: AppView) => {
      if (view === activeView) return;

      if (prefersReducedMotion) {
        setActiveView(view);
        window.scrollTo({ top: 0 });
        return;
      }

      setTransitionTarget(view);

      window.setTimeout(() => {
        setActiveView(view);
        window.scrollTo({ top: 0 });

        window.setTimeout(() => {
          setTransitionTarget(null);
        }, 260);
      }, 340);
    },
    [activeView, prefersReducedMotion]
  );

  const enterPortal = useCallback(
    (portal: PortalId) => {
      playPortalTransitionTone(soundEnabled);
      navigateTo(portal);
    },
    [navigateTo, soundEnabled]
  );

  const authHeaders = useCallback(
    (extra?: Record<string, string>) => ({
      'Content-Type': 'application/json',
      ...(token
        ? { Authorization: `Bearer ${token}` }
        : {}),
      ...extra,
    }),
    [token]
  );

  const refreshWorkspace = useCallback(
    async (bearerToken: string) => {
      const res = await fetch('/api/workspace', {
        headers: {
          Authorization: `Bearer ${bearerToken}`,
        },
      });

      if (!res.ok) {
        throw new Error('Unable to sync workspace');
      }

      const data = (await res.json()) as {
        workspace: WorkspaceSnapshot;
      };

      setWorkspace(data.workspace);
    },
    []
  );

  const register = useCallback(
    async (input: {
      name: string;
      email: string;
      password: string;
      role: UserRole;
      linkedPatientEmail?: string;
    }) => {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(input),
      });

      const data = (await res.json()) as {
        token?: string;
        workspace?: WorkspaceSnapshot;
        error?: string;
      };

      if (!res.ok || !data.token || !data.workspace) {
        throw new Error(
          data.error || 'Registration failed'
        );
      }

      setToken(data.token);
      setWorkspace(data.workspace);
      setAuthModalOpen(false);
    },
    []
  );

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password }),
      });

      const data = (await res.json()) as {
        token?: string;
        workspace?: WorkspaceSnapshot;
        error?: string;
      };

      if (!res.ok || !data.token || !data.workspace) {
        throw new Error(data.error || 'Sign in failed');
      }

      setToken(data.token);
      setWorkspace(data.workspace);
      setAuthModalOpen(false);
    },
    []
  );

  const logout = useCallback(() => {
    setToken(null);
    setWorkspace(buildGuestWorkspace());

    if (activeView === 'hub') {
      navigateTo('home');
    }
  }, [activeView, navigateTo]);

  const updateProfile = useCallback(
    async (patch: Partial<UserProfile>) => {
      if (!token) {
        setWorkspace((prev) => ({
          ...prev,
          user: prev.user
            ? { ...prev.user, ...patch }
            : null,
        }));

        return;
      }

      const res = await fetch('/api/auth/profile', {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify(patch),
      });

      const data = (await res.json()) as {
        workspace?: WorkspaceSnapshot;
        error?: string;
      };

      if (!res.ok || !data.workspace) {
        throw new Error(
          data.error || 'Failed to update profile'
        );
      }

      setWorkspace(data.workspace);
    },
    [authHeaders, token]
  );

  const addMedication = useCallback(
    async (
      input: Omit<
        Medication,
        'id' | 'userId' | 'takenToday' | 'takenHistory' | 'createdAt'
      >
    ) => {
      if (!token) {
        const med: Medication = {
          id: `guest-med-${Date.now()}`,
          userId: 'guest',
          ...input,
          takenToday: false,
          takenHistory: [],
          createdAt: new Date().toISOString(),
        };

        setWorkspace((prev) => ({
          ...prev,
          medications: [...prev.medications, med],
          activities: [
            {
              id: `act-${Date.now()}`,
              userId: 'guest',
              category: 'medication',
              summary: `Added prescription: ${med.name} (${med.dosage})`,
              createdAt: new Date().toISOString(),
            },
            ...prev.activities,
          ],
        }));

        return;
      }

      const res = await fetch('/api/medications', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(input),
      });

      if (!res.ok) {
        const err = (await res.json()) as {
          error?: string;
        };

        throw new Error(
          err.error || 'Failed to add medication'
        );
      }

      await refreshWorkspace(token);
    },
    [authHeaders, refreshWorkspace, token]
  );

  const toggleMedication = useCallback(
    async (medId: string) => {
      if (!token) {
        const today = new Date()
          .toISOString()
          .slice(0, 10);

        setWorkspace((prev) => {
          let changedName = '';
          let nowTaken = false;

          const meds = prev.medications.map((m) => {
            if (m.id !== medId) return m;

            changedName = `${m.name} (${m.dosage})`;
            nowTaken = !m.takenToday;

            const history = nowTaken
              ? m.takenHistory.includes(today)
                ? m.takenHistory
                : [...m.takenHistory, today]
              : m.takenHistory.filter(
                  (d) => d !== today
                );

            return {
              ...m,
              takenToday: nowTaken,
              takenHistory: history,
            };
          });

          return {
            ...prev,
            medications: meds,
            activities: changedName
              ? [
                  {
                    id: `act-${Date.now()}`,
                    userId: 'guest',
                    category: 'medication',
                    summary: `${
                      nowTaken ? 'Marked taken' : 'Unmarked'
                    }: ${changedName}`,
                    createdAt: new Date().toISOString(),
                  },
                  ...prev.activities,
                ]
              : prev.activities,
          };
        });

        return;
      }

      const res = await fetch(
        `/api/medications/${medId}/toggle`,
        {
          method: 'POST',
          headers: authHeaders(),
        }
      );

      if (!res.ok) {
        throw new Error('Failed to update medication');
      }

      await refreshWorkspace(token);
    },
    [authHeaders, refreshWorkspace, token]
  );

  const deleteMedication = useCallback(
    async (medId: string) => {
      if (!token) {
        setWorkspace((prev) => ({
          ...prev,
          medications: prev.medications.filter(
            (m) => m.id !== medId
          ),
        }));

        return;
      }

      const res = await fetch(
        `/api/medications/${medId}`,
        {
          method: 'DELETE',
          headers: authHeaders(),
        }
      );

      if (!res.ok) {
        throw new Error('Failed to delete medication');
      }

      await refreshWorkspace(token);
    },
    [authHeaders, refreshWorkspace, token]
  );

  const addVital = useCallback(
    async (
      input: Omit<
        VitalRecord,
        'id' | 'userId' | 'recordedAt'
      >
    ) => {
      if (!token) {
        const vital: VitalRecord = {
          id: `guest-vital-${Date.now()}`,
          userId: 'guest',
          recordedAt: new Date().toISOString(),
          ...input,
        };

        setWorkspace((prev) => ({
          ...prev,
          vitals: [...prev.vitals, vital],
          activities: [
            {
              id: `act-${Date.now()}`,
              userId: 'guest',
              category: 'vitals',
              summary: `Logged vitals: HR ${vital.heartRate} bpm · BP ${vital.systolicBp}/${vital.diastolicBp}`,
              createdAt: new Date().toISOString(),
            },
            ...prev.activities,
          ],
        }));

        return;
      }

      const res = await fetch('/api/vitals', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(input),
      });

      if (!res.ok) {
        const err = (await res.json()) as {
          error?: string;
        };

        throw new Error(
          err.error || 'Failed to save vital signs'
        );
      }

      await refreshWorkspace(token);
    },
    [authHeaders, refreshWorkspace, token]
  );

  const addCheckIn = useCallback(
    async (
      input: Omit<
        HealthCheckIn,
        'id' | 'userId' | 'createdAt' | 'date'
      >
    ) => {
      if (!token) {
        const item: HealthCheckIn = {
          id: `guest-ci-${Date.now()}`,
          userId: 'guest',
          date: new Date().toISOString().slice(0, 10),
          ...input,
          createdAt: new Date().toISOString(),
        };

        setWorkspace((prev) => ({
          ...prev,
          checkIns: [item, ...prev.checkIns],
          activities: [
            {
              id: `act-${Date.now()}`,
              userId: 'guest',
              category: 'checkin',
              summary: `Daily check-in completed (Energy ${item.energy}/10)`,
              createdAt: new Date().toISOString(),
            },
            ...prev.activities,
          ],
        }));

        return;
      }

      const res = await fetch('/api/checkins', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(input),
      });

      if (!res.ok) {
        throw new Error('Failed to save check-in');
      }

      await refreshWorkspace(token);
    },
    [authHeaders, refreshWorkspace, token]
  );

  const addMood = useCallback(
    async (
      input: Omit<
        MoodEntry,
        'id' | 'userId' | 'createdAt'
      >
    ) => {
      if (!token) {
        const item: MoodEntry = {
          id: `guest-mood-${Date.now()}`,
          userId: 'guest',
          ...input,
          createdAt: new Date().toISOString(),
        };

        setWorkspace((prev) => ({
          ...prev,
          moods: [item, ...prev.moods],
          activities: [
            {
              id: `act-${Date.now()}`,
              userId: 'guest',
              category: 'therapist',
              summary: `Mood logged: ${item.mood} (${item.intensity}/10)`,
              createdAt: new Date().toISOString(),
            },
            ...prev.activities,
          ],
        }));

        return;
      }

      const res = await fetch('/api/moods', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(input),
      });

      if (!res.ok) {
        throw new Error('Failed to save mood');
      }

      await refreshWorkspace(token);
    },
    [authHeaders, refreshWorkspace, token]
  );

  const addJournal = useCallback(
    async (
      input: Omit<
        JournalEntry,
        'id' | 'userId' | 'createdAt'
      >
    ) => {
      if (!token) {
        const item: JournalEntry = {
          id: `guest-j-${Date.now()}`,
          userId: 'guest',
          ...input,
          createdAt: new Date().toISOString(),
        };

        setWorkspace((prev) => ({
          ...prev,
          journals: [item, ...prev.journals],
          activities: [
            {
              id: `act-${Date.now()}`,
              userId: 'guest',
              category: 'therapist',
              summary: `Saved reflection: ${item.title}`,
              createdAt: new Date().toISOString(),
            },
            ...prev.activities,
          ],
        }));

        return;
      }

      const res = await fetch('/api/journals', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(input),
      });

      if (!res.ok) {
        throw new Error('Failed to save journal');
      }

      await refreshWorkspace(token);
    },
    [authHeaders, refreshWorkspace, token]
  );

  const addContact = useCallback(
    async (
      input: Omit<EmergencyContact, 'id' | 'userId'>
    ) => {
      if (!token) {
        const item: EmergencyContact = {
          id: `guest-c-${Date.now()}`,
          userId: 'guest',
          ...input,
        };

        setWorkspace((prev) => ({
          ...prev,
          contacts: [
            ...(input.isPrimary
              ? prev.contacts.map((c) => ({
                  ...c,
                  isPrimary: false,
                }))
              : prev.contacts),
            item,
          ],
        }));

        return;
      }

      const res = await fetch('/api/contacts', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(input),
      });

      if (!res.ok) {
        throw new Error('Failed to add contact');
      }

      await refreshWorkspace(token);
    },
    [authHeaders, refreshWorkspace, token]
  );

  const deleteContact = useCallback(
    async (contactId: string) => {
      if (!token) {
        setWorkspace((prev) => ({
          ...prev,
          contacts: prev.contacts.filter(
            (c) => c.id !== contactId
          ),
        }));

        return;
      }

      const res = await fetch(
        `/api/contacts/${contactId}`,
        {
          method: 'DELETE',
          headers: authHeaders(),
        }
      );

      if (!res.ok) {
        throw new Error('Failed to delete contact');
      }

      await refreshWorkspace(token);
    },
    [authHeaders, refreshWorkspace, token]
  );

  const value = useMemo<NurseMateContextValue>(
    () => ({
      activeView,
      transitionTarget,
      navigateTo,
      enterPortal,
      token,
      workspace,
      isAuthenticated: Boolean(token && workspace.user),
      authModalOpen,
      setAuthModalOpen,
      soundEnabled,
      setSoundEnabled,
      prefersReducedMotion,
      register,
      login,
      logout,
      updateProfile,
      addMedication,
      toggleMedication,
      deleteMedication,
      addVital,
      addCheckIn,
      addMood,
      addJournal,
      addContact,
      deleteContact,
    }),
    [
      activeView,
      transitionTarget,
      navigateTo,
      enterPortal,
      token,
      workspace,
      authModalOpen,
      soundEnabled,
      prefersReducedMotion,
      register,
      login,
      logout,
      updateProfile,
      addMedication,
      toggleMedication,
      deleteMedication,
      addVital,
      addCheckIn,
      addMood,
      addJournal,
      addContact,
      deleteContact,
    ]
  );

  return (
    <NurseMateContext.Provider value={value}>
      {children}
    </NurseMateContext.Provider>
  );
}

export function useNurseMate() {
  const ctx = useContext(NurseMateContext);

  if (!ctx) {
    throw new Error(
      'useNurseMate must be used inside NurseMateProvider'
    );
  }

  return ctx;
}
