import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, KeyRound, Lock, Shield, UserPlus } from 'lucide-react';
import { apiRequest, setAuthToken } from '../lib/api';
import type { AdminAuthStatus, AuthUser } from '../types/api';

interface AuthViewsProps {
  mode: 'student-login' | 'student-register' | 'admin-login';
  onBackHome: () => void;
  onSwitchMode: (mode: 'student-login' | 'student-register' | 'admin-login') => void;
  onAuthSuccess: (user: AuthUser) => void;
}

export function AuthViews({ mode, onBackHome, onSwitchMode, onAuthSuccess }: AuthViewsProps) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [adminStatus, setAdminStatus] = useState<AdminAuthStatus | null>(null);
  const [loadingAdminStatus, setLoadingAdminStatus] = useState(false);

  useEffect(() => {
    setError(null);
    setPassword('');
    setConfirmPassword('');
    if (mode === 'admin-login') {
      setLoadingAdminStatus(true);
      apiRequest<AdminAuthStatus>('/api/auth/admin/status')
        .then((status) => {
          setAdminStatus(status);
          setEmail(status.adminEmail);
        })
        .catch(() => {
          setError('Unable to check administrator configuration.');
        })
        .finally(() => setLoadingAdminStatus(false));
    } else {
      setEmail('');
    }
  }, [mode]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (mode === 'student-register') {
        const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ fullName, email, phone, password }),
        });
        setAuthToken(res.token);
        onAuthSuccess(res.user);
      } else if (mode === 'student-login') {
        const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setAuthToken(res.token);
        onAuthSuccess(res.user);
      } else if (mode === 'admin-login') {
        const endpoint = adminStatus?.needsFirstRunSetup ? '/api/auth/admin/claim' : '/api/auth/admin/login';
        const body = adminStatus?.needsFirstRunSetup
          ? { email, password, confirmPassword }
          : { email, password };
        const res = await apiRequest<{ token: string; user: AuthUser }>(endpoint, {
          method: 'POST',
          body: JSON.stringify(body),
        });
        setAuthToken(res.token);
        onAuthSuccess(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const isAdmin = mode === 'admin-login';
  const isClaim = isAdmin && Boolean(adminStatus?.needsFirstRunSetup);

  return (
    <div className="min-h-screen bg-[#0B162C] text-white">
      <div className="mx-auto flex min-h-screen max-w-6xl flex-col justify-between px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-300 transition-colors hover:text-white cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to LEARNHUB
          </button>
          <span className="font-display text-base font-extrabold tracking-tight text-white">LEARNHUB</span>
        </div>

        <div className="mx-auto my-10 w-full max-w-md rounded-xl border border-white/10 bg-white p-7 text-[#0B162C] shadow-2xl sm:p-9">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-lg ${
                isAdmin ? 'bg-[#0B162C] text-[#DFB753]' : 'bg-[#2563EB]/10 text-[#2563EB]'
              }`}
            >
              {isAdmin ? (
                <Shield className="h-5 w-5" aria-hidden="true" />
              ) : mode === 'student-register' ? (
                <UserPlus className="h-5 w-5" aria-hidden="true" />
              ) : (
                <KeyRound className="h-5 w-5" aria-hidden="true" />
              )}
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-[#0B162C]">
                {isClaim
                  ? 'First-Run Admin Setup'
                  : isAdmin
                  ? 'Administrator Sign In'
                  : mode === 'student-register'
                  ? 'Create Student Account'
                  : 'Student Portal Sign In'}
              </h1>
              <p className="text-xs text-slate-500">
                {isAdmin
                  ? 'Restricted to the authorized LEARNHUB administrator.'
                  : mode === 'student-register'
                  ? 'Register to view UPI enrolment instructions and unlock the course.'
                  : 'Access your lessons, materials, progress, and doubt sessions.'}
              </p>
            </div>
          </div>

          {isClaim && (
            <div className="mt-5 rounded-lg border border-[#C99A2E]/35 bg-[#FAF3E0] p-3.5 text-xs leading-relaxed text-[#0B162C]">
              Set your private administrator password once for{' '}
              <span className="font-mono font-semibold">{adminStatus?.adminEmail}</span>. Your password is salted and hashed on the server, and this setup form locks permanently once claimed.
            </div>
          )}

          {error && (
            <div role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {isAdmin && loadingAdminStatus ? (
            <div className="py-10 text-center text-sm text-slate-500">Checking administrator status...</div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {mode === 'student-register' && (
                <>
                  <div>
                    <label htmlFor="auth-fullname" className="block text-xs font-semibold text-slate-700">
                      Full Name
                    </label>
                    <input
                      id="auth-fullname"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Aarav Sharma"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#0B162C] outline-none transition-colors focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                    />
                  </div>
                  <div>
                    <label htmlFor="auth-phone" className="block text-xs font-semibold text-slate-700">
                      Phone Number (optional)
                    </label>
                    <input
                      id="auth-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#0B162C] outline-none transition-colors focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                    />
                  </div>
                </>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-xs font-semibold text-slate-700">
                  {isAdmin ? 'Authorized Administrator Email' : 'Email Address'}
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  readOnly={isAdmin}
                  placeholder="you@example.com"
                  className={`mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#0B162C] outline-none transition-colors focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 ${
                    isAdmin ? 'bg-slate-100 font-mono text-slate-700' : ''
                  }`}
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-xs font-semibold text-slate-700">
                  {isClaim ? 'Create Administrator Password (min. 10 characters)' : 'Password'}
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={isClaim ? 10 : 8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#0B162C] outline-none transition-colors focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>

              {isClaim && (
                <div>
                  <label htmlFor="auth-confirm-password" className="block text-xs font-semibold text-slate-700">
                    Confirm Administrator Password
                  </label>
                  <input
                    id="auth-confirm-password"
                    type="password"
                    required
                    minLength={10}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter administrator password"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#0B162C] outline-none transition-colors focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-[#0B162C] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#122240] disabled:opacity-60 cursor-pointer"
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                {submitting
                  ? 'Verifying...'
                  : isClaim
                  ? 'Claim Admin Account & Sign In'
                  : isAdmin
                  ? 'Sign In to Admin Panel'
                  : mode === 'student-register'
                  ? 'Create Student Account'
                  : 'Sign In to Student Portal'}
              </button>
            </form>
          )}

          {!isAdmin && (
            <div className="mt-6 border-t border-slate-200 pt-5 text-center text-sm text-slate-600">
              {mode === 'student-register' ? (
                <>
                  Already registered?{' '}
                  <button
                    type="button"
                    onClick={() => onSwitchMode('student-login')}
                    className="font-semibold text-[#2563EB] hover:underline cursor-pointer"
                  >
                    Sign in here
                  </button>
                </>
              ) : (
                <>
                  New to LEARNHUB?{' '}
                  <button
                    type="button"
                    onClick={() => onSwitchMode('student-register')}
                    className="font-semibold text-[#2563EB] hover:underline cursor-pointer"
                  >
                    Create a student account
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        <p className="text-center text-xs text-slate-400">
          Sessions are verified on the server with hashed credentials and strict role separation.
        </p>
      </div>
    </div>
  );
}
