import React, { useEffect, useState } from 'react';
import { Lock, LogOut, Shield, UserCheck, UserPlus, Users, X } from 'lucide-react';
import { apiRequest, setAuthToken } from '../lib/api';
import { DOMAIN_LIST } from '../lib/format';
import type { AuthUser, Domain, MemberTitle } from '../types';
import { BrandMark } from './BrandMark';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: AuthUser | null;
  onAuthChange: (user: AuthUser | null, message: string) => void;
}

type RegistrationRoleOption = 'core' | 'associate' | 'admin';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/i;

function isValidEmail(value: string): boolean {
  return EMAIL_RE.test(value.trim());
}

export function AuthModal({
  isOpen,
  onClose,
  currentUser,
  onAuthChange,
}: AuthModalProps) {
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [adminSlotAvailable, setAdminSlotAvailable] = useState(false);

  // Registration state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regRoleOption, setRegRoleOption] = useState<RegistrationRoleOption>('associate');
  const [regDomain, setRegDomain] = useState<Domain>('Technical');
  const [regDept, setRegDept] = useState('CSE');
  const [regYear, setRegYear] = useState('2nd Year');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    apiRequest<{ adminSlotAvailable: boolean }>('/api/auth/admin-slot')
      .then((res) => {
        setAdminSlotAvailable(res.adminSlotAvailable);
        if (!res.adminSlotAvailable) {
          setRegRoleOption((prev) => (prev === 'admin' ? 'associate' : prev));
        }
      })
      .catch(() => {
        setAdminSlotAvailable(false);
      });
  }, [isOpen]);

  if (!isOpen) return null;

  async function handleSignOut() {
    setLoading(true);
    setError('');
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => {});
      setAuthToken(null);
      onAuthChange(null, 'Signed out. Browsing as Guest Visitor.');
      onClose();
    } finally {
      setLoading(false);
    }
  }

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!isValidEmail(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
      });
      setAuthToken(res.token);
      setEmail('');
      setPassword('');
      onAuthChange(res.user, `Welcome back, ${res.user.name}`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRegisterSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!isValidEmail(regEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (regPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setLoading(true);
    try {
      const isAdminChoice = regRoleOption === 'admin' && adminSlotAvailable;
      const title: MemberTitle = isAdminChoice
        ? 'Organizer'
        : regRoleOption === 'core'
          ? 'Core Member'
          : 'Associate Team';

      const res = await apiRequest<{ token: string; user: AuthUser; message: string }>(
        '/api/auth/register',
        {
          method: 'POST',
          body: JSON.stringify({
            name: regName.trim(),
            email: regEmail.trim().toLowerCase(),
            password: regPassword,
            role: isAdminChoice ? 'admin' : 'member',
            title,
            domain: isAdminChoice ? 'Organizers' : regDomain,
            department: regDept,
            year: regYear,
          }),
        }
      );
      setAuthToken(res.token);
      setRegName('');
      setRegEmail('');
      setRegPassword('');
      onAuthChange(res.user, res.message);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete registration.');
    } finally {
      setLoading(false);
    }
  }

  const roleSummary = !currentUser
    ? 'Guest Visitor — Public overview & event applications'
    : currentUser.role === 'admin'
      ? 'Admin (Organizer) — Full management across all modules'
      : `${currentUser.title} — Register & submit works, view meetings, calendar & events`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-lg bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <BrandMark className="w-7 h-4 shrink-0" />
            <div>
              <h2
                id="auth-modal-title"
                className="font-display text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                GDG SVREC Account Portal
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                SVR Engineering College, Nandyal · Instant Sign In &amp; Registration
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close portal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-6 space-y-5">
          {/* Active Session Summary (when signed in) */}
          {currentUser && (
            <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {currentUser.role === 'admin' ? (
                    <Shield className="w-3.5 h-3.5 text-[#4285F4] shrink-0" />
                  ) : currentUser.title === 'Core Member' ? (
                    <UserCheck className="w-3.5 h-3.5 text-[#34A853] shrink-0" />
                  ) : (
                    <Users className="w-3.5 h-3.5 text-[#FBBC05] shrink-0" />
                  )}
                  <span className="truncate">{currentUser.name}</span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {currentUser.email}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300">
                  {roleSummary}
                </div>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#EA4335] hover:bg-[#EA4335]/10 transition-colors shrink-0 whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          )}

          {/* Tab Switcher */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setError('');
              }}
              className={`flex-1 py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === 'login'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register');
                setError('');
              }}
              className={`flex-1 py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === 'register'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Register
            </button>
          </div>

          {error && (
            <div className="px-3.5 py-2.5 rounded-lg bg-[#EA4335]/10 border border-[#EA4335]/30 text-xs text-[#EA4335]">
              {error}
            </div>
          )}

          {tab === 'login' ? (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#4285F4]"
                />
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  New here?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setTab('register');
                      setError('');
                    }}
                    className="text-[#4285F4] hover:underline font-medium"
                  >
                    Create an account instantly
                  </button>
                  .
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#4285F4]"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#4285F4] hover:bg-[#3367D6] disabled:opacity-60 text-white text-sm font-medium transition-colors"
              >
                <Lock className="w-4 h-4" />
                <span>{loading ? 'Signing in...' : 'Sign In'}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="e.g. Kiranmai Reddy"
                    className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#4285F4]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#4285F4]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Password (min. 6 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="Create a password"
                  className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#4285F4]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Role / Team
                  </label>
                  <select
                    value={regRoleOption}
                    onChange={(e) => {
                      const val = e.target.value as RegistrationRoleOption;
                      setRegRoleOption(val);
                      if (val === 'admin') {
                        setRegDomain('Organizers');
                      }
                    }}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#4285F4]"
                  >
                    <option value="core">Core Team Member</option>
                    <option value="associate">Associate Team Member</option>
                    <option value="admin" disabled={!adminSlotAvailable}>
                      {adminSlotAvailable
                        ? 'Admin (Organizer · 1 Seat)'
                        : 'Admin (Occupied · Max 1)'}
                    </option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Domain
                  </label>
                  <select
                    value={regRoleOption === 'admin' ? 'Organizers' : regDomain}
                    disabled={regRoleOption === 'admin'}
                    onChange={(e) => setRegDomain(e.target.value as Domain)}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 disabled:opacity-60 focus:outline-none focus:border-[#4285F4]"
                  >
                    {DOMAIN_LIST.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Department
                  </label>
                  <select
                    value={regDept}
                    onChange={(e) => setRegDept(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#4285F4]"
                  >
                    <option value="CSE">CSE</option>
                    <option value="AI">AI</option>
                    <option value="ECE">ECE</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Year
                  </label>
                  <select
                    value={regYear}
                    onChange={(e) => setRegYear(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#4285F4]"
                  >
                    <option value="1st Year">1st Year</option>
                    <option value="2nd Year">2nd Year</option>
                    <option value="3rd Year">3rd Year</option>
                    <option value="4th Year">4th Year</option>
                  </select>
                </div>
              </div>

              <div className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400">
                {regRoleOption === 'admin'
                  ? 'Admin access: Full control across all chapter modules (limited to 1 Admin). Instant sign-in upon registration.'
                  : 'Instant access: Register with any email and sign in immediately—no approval required.'}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#4285F4] hover:bg-[#3367D6] disabled:opacity-60 text-white text-sm font-medium transition-colors"
              >
                <UserPlus className="w-4 h-4" />
                <span>{loading ? 'Creating account...' : 'Register & Sign In'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
