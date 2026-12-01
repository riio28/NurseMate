import React, { useState } from 'react';
import { X } from 'lucide-react';
import { useNurseMate } from '../context/NurseMateContext';
import type { UserRole } from '../types/nursemate';

export function AuthModal() {
  const { authModalOpen, setAuthModalOpen, login, register, navigateTo } = useNurseMate();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('patient');
  const [linkedPatientEmail, setLinkedPatientEmail] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!authModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register({
          name,
          email,
          password,
          role,
          linkedPatientEmail: role === 'caregiver' ? linkedPatientEmail : '',
        });
      }
      navigateTo('hub');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#111413]/75 px-4 py-8"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="relative w-full max-w-md rounded-2xl border border-[#111413]/12 bg-[#F6F3EC] p-6 text-[#111413] shadow-2xl sm:p-8">
        <button
          type="button"
          onClick={() => setAuthModalOpen(false)}
          aria-label="Close sign in dialog"
          className="absolute right-5 top-5 flex h-9 w-9 items-center justify-center rounded-lg border border-[#111413]/15 text-[#111413]/70 transition-colors hover:bg-[#EAE4D7] hover:text-[#111413]"
        >
          <X className="h-4 w-4" />
        </button>

        <p className="text-xs font-medium text-[#7A9486]">
          NurseMate Account · Encrypted Session
        </p>
        <h2 id="auth-modal-title" className="mt-1 font-display text-2xl font-semibold tracking-tight">
          {mode === 'login' ? 'Welcome back' : 'Create your care account'}
        </h2>
        <p className="mt-1 text-sm text-[#111413]/70">
          {mode === 'login'
            ? 'Access your saved medications, vitals, journals, and caregiver links.'
            : 'Register as a patient or family caregiver to persist your health workspace.'}
        </p>

        <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-[#EAE4D7] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
              mode === 'login' ? 'bg-[#132A22] text-[#F6F3EC]' : 'text-[#111413]/70 hover:text-[#111413]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
            }}
            className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
              mode === 'register' ? 'bg-[#132A22] text-[#F6F3EC]' : 'text-[#111413]/70 hover:text-[#111413]'
            }`}
          >
            Register
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode === 'register' ? (
            <>
              <div>
                <label className="block text-xs font-medium text-[#111413]/80" htmlFor="auth-role">
                  Account type
                </label>
                <div id="auth-role" className="mt-1.5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRole('patient')}
                    className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                      role === 'patient'
                        ? 'border-[#132A22] bg-[#132A22] text-[#F6F3EC]'
                        : 'border-[#111413]/15 bg-white text-[#111413]'
                    }`}
                  >
                    Patient
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole('caregiver')}
                    className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                      role === 'caregiver'
                        ? 'border-[#132A22] bg-[#132A22] text-[#F6F3EC]'
                        : 'border-[#111413]/15 bg-white text-[#111413]'
                    }`}
                  >
                    Caregiver
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#111413]/80" htmlFor="auth-name">
                  Full name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Aarav Nair"
                  className="mt-1 w-full rounded-lg border border-[#111413]/15 bg-white px-3 py-2.5 text-sm text-[#111413] placeholder:text-[#111413]/40 focus:border-[#132A22] focus:outline-none"
                />
              </div>
            </>
          ) : null}

          <div>
            <label className="block text-xs font-medium text-[#111413]/80" htmlFor="auth-email">
              Email address
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="mt-1 w-full rounded-lg border border-[#111413]/15 bg-white px-3 py-2.5 text-sm text-[#111413] placeholder:text-[#111413]/40 focus:border-[#132A22] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#111413]/80" htmlFor="auth-password">
              Password {mode === 'register' ? '(min. 8 characters)' : ''}
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1 w-full rounded-lg border border-[#111413]/15 bg-white px-3 py-2.5 text-sm text-[#111413] placeholder:text-[#111413]/40 focus:border-[#132A22] focus:outline-none"
            />
          </div>

          {mode === 'register' && role === 'caregiver' ? (
            <div>
              <label className="block text-xs font-medium text-[#111413]/80" htmlFor="auth-linked-patient">
                Linked patient email (optional)
              </label>
              <input
                id="auth-linked-patient"
                type="email"
                value={linkedPatientEmail}
                onChange={(e) => setLinkedPatientEmail(e.target.value)}
                placeholder="patient@example.com"
                className="mt-1 w-full rounded-lg border border-[#111413]/15 bg-white px-3 py-2.5 text-sm text-[#111413] placeholder:text-[#111413]/40 focus:border-[#132A22] focus:outline-none"
              />
            </div>
          ) : null}

          {error ? (
            <p role="alert" className="rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/10 px-3 py-2 text-xs font-medium text-[#991B1B]">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[#132A22] px-5 py-3 text-sm font-semibold text-[#F6F3EC] transition-colors hover:bg-[#1B3B2F] disabled:opacity-60 cursor-pointer"
          >
            {submitting
              ? 'Verifying...'
              : mode === 'login'
                ? 'Sign In to NurseMate'
                : 'Create Account'}
          </button>
        </form>
      </div>
    </div>
  );
}
