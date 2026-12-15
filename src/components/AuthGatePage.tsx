import { useState, type FormEvent } from 'react';
import { ArrowLeft, Bone, Loader2, Lock, ShieldCheck, UserPlus } from 'lucide-react';
import { loginUser, registerUser } from '../services/api';
import type { AuthUser } from '../types/osteoscan';

interface AuthGatePageProps {
  onAuthenticated: (token: string, user: AuthUser) => void;
  onBackToOpenSource: () => void;
}

export function AuthGatePage({ onAuthenticated, onBackToOpenSource }: AuthGatePageProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('Radiologist / Researcher');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (mode === 'register') {
        const res = await registerUser({
          fullName: fullName.trim(),
          email: email.trim(),
          role: role.trim(),
          password,
        });
        onAuthenticated(res.token, res.user);
      } else {
        const res = await loginUser({
          email: email.trim(),
          password,
        });
        onAuthenticated(res.token, res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F2F7FD] flex flex-col justify-between">
      <header className="bg-white border-b border-slate-200 px-6 py-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#0C1B33] flex items-center justify-center text-teal-300">
              <Bone className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <div className="font-display font-bold text-base text-[#0C1B33]">OSTEOSCAN AI</div>
              <div className="text-[11px] text-slate-500">Intelligent Bone Health Analysis</div>
            </div>
          </div>

          <button
            type="button"
            onClick={onBackToOpenSource}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0C1B33] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Open Source Overview</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          {/* Left Navy Clinical Panel */}
          <div className="lg:col-span-5 bg-[#0B172A] text-slate-100 p-8 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="text-xs font-medium text-teal-300">
                Private Clinical Workspace
              </div>
              <h1 className="font-display text-2xl font-bold text-white leading-snug text-balance">
                Sign in to launch your fresh OSTEOSCAN AI workspace
              </h1>
              <p className="text-sm text-slate-300 leading-relaxed">
                Each registered account starts with a clean, empty clinical workspace—zero pre-loaded demo patients or fake scan records—so you can register your own patients, upload spinal X-rays, and manage private PDF reports.
              </p>
            </div>

            <div className="space-y-3 pt-4 border-t border-slate-800 text-xs text-slate-300">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span>Per-user isolated patient profiles, scan history, and radiographs</span>
              </div>
              <div className="flex items-start gap-2.5">
                <Lock className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span>Server-hashed credentials and authenticated Bearer sessions</span>
              </div>
            </div>
          </div>

          {/* Right Form Panel */}
          <div className="lg:col-span-7 p-8 space-y-6">
            {/* Mode Switcher */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  mode === 'login' ? 'bg-white text-[#0C1B33] shadow-sm' : 'text-slate-600'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  mode === 'register' ? 'bg-white text-[#0C1B33] shadow-sm' : 'text-slate-600'
                }`}
              >
                Create Fresh Account
              </button>
            </div>

            <div>
              <h2 className="font-display text-xl font-bold text-[#0C1B33]">
                {mode === 'login' ? 'Clinician Sign In' : 'Register New Workspace Account'}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {mode === 'login'
                  ? 'Access your saved patients, spinal X-ray classifications, and PDF reports.'
                  : 'Create an account to start with an empty workspace and register your own patients.'}
              </p>
            </div>

            {error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <>
                  <div>
                    <label htmlFor="authFullName" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Full Name
                    </label>
                    <input
                      id="authFullName"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Dr. Abishek S."
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                  </div>

                  <div>
                    <label htmlFor="authRole" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Clinical / Research Role
                    </label>
                    <input
                      id="authRole"
                      type="text"
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                      placeholder="Radiologist / Medical Researcher"
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                  </div>
                </>
              )}

              <div>
                <label htmlFor="authEmail" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Email Address
                </label>
                <input
                  id="authEmail"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="clinician@hospital.org"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div>
                <label htmlFor="authPassword" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Password {mode === 'register' && <span className="text-slate-400 font-normal">(min 8 chars)</span>}
                </label>
                <input
                  id="authPassword"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : mode === 'register' ? (
                  <UserPlus className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Lock className="w-4 h-4" aria-hidden="true" />
                )}
                <span>
                  {submitting
                    ? 'Authenticating...'
                    : mode === 'register'
                      ? 'Create Fresh Account & Enter Workspace'
                      : 'Sign In to Workspace'}
                </span>
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
