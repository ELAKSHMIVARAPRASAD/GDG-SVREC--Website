import React, { useEffect, useState } from 'react';
import {
  CalendarDays,
  CheckSquare,
  FileText,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { AuthModal } from './components/AuthModal';
import { BrandMark } from './components/BrandMark';
import { AdminPanelView } from './components/modules/AdminPanelView';
import { CalendarView } from './components/modules/CalendarView';
import { DashboardView } from './components/modules/DashboardView';
import { EventsView } from './components/modules/EventsView';
import { MeetingsView } from './components/modules/MeetingsView';
import { MembersView } from './components/modules/MembersView';
import { TasksView } from './components/modules/TasksView';
import { apiRequest, setAuthToken } from './lib/api';
import { getInitials } from './lib/format';
import type { AuthUser, ModuleId } from './types';

interface NavItem {
  id: ModuleId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  authOnly?: boolean;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'members', label: 'Members Directory', icon: Users },
  { id: 'tasks', label: 'Work & Tasks', icon: CheckSquare, authOnly: true },
  { id: 'meetings', label: 'Meeting Minutes', icon: FileText, authOnly: true },
  { id: 'calendar', label: 'Yearly Calendar', icon: CalendarDays, authOnly: true },
  { id: 'events', label: 'Campus Events', icon: Sparkles },
  { id: 'admin', label: 'Admin Control', icon: ShieldCheck, adminOnly: true },
];

export default function App() {
  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [darkMode, setDarkMode] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null);

  // Sync Tailwind v4 .dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [darkMode]);

  // Restore existing authenticated session via HttpOnly cookie; otherwise remain Guest
  useEffect(() => {
    let mounted = true;
    async function restoreSession() {
      try {
        const res = await apiRequest<{ user: AuthUser | null }>('/api/auth/me');
        if (mounted && res.user) {
          setUser(res.user);
        }
      } catch {
        // Stay in Guest view cleanly
      }
    }
    restoreSession();
    return () => {
      mounted = false;
    };
  }, []);

  function notify(message: string, tone: 'success' | 'error' = 'success') {
    setToast({ message, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3600);
  }

  function handleNavigate(mod: ModuleId) {
    if (mod === 'admin' && user?.role !== 'admin') {
      notify('Administrator sign-in is required to open Admin Control.', 'error');
      return;
    }
    if ((mod === 'tasks' || mod === 'meetings' || mod === 'calendar') && !user) {
      notify('Sign in as a GDG SVREC member to access internal works and schedules.', 'error');
      setAuthModalOpen(true);
      return;
    }
    setActiveModule(mod);
    setMobileNavOpen(false);
  }

  async function handleSignOut() {
    await apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setAuthToken(null);
    setUser(null);
    if (
      activeModule === 'admin' ||
      activeModule === 'tasks' ||
      activeModule === 'meetings' ||
      activeModule === 'calendar'
    ) {
      setActiveModule('dashboard');
    }
    setMobileNavOpen(false);
    notify('Signed out. Viewing as Guest Visitor.');
  }

  const visibleNavItems = NAV_ITEMS.filter((item) => {
    if (item.adminOnly) return user?.role === 'admin';
    if (item.authOnly) return Boolean(user);
    return true;
  });

  const currentNavLabel =
    NAV_ITEMS.find((n) => n.id === activeModule)?.label ?? 'Dashboard';

  const roleBadgeLabel = !user
    ? 'Guest'
    : user.role === 'admin'
      ? 'Admin'
      : user.title === 'Core Member'
        ? 'Core Team'
        : 'Associate';

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Executive Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white dark:bg-[#0F172A] border-r border-slate-200 dark:border-slate-800 z-30">
        {/* Brand Block */}
        <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <BrandMark className="w-7 h-4 shrink-0" />
          <div className="min-w-0">
            <div className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
              GDG on Campus
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              SVREC, Nandyal
            </div>
          </div>
        </div>

        {/* Dedicated Role-Scoped Module Navigation */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Main navigation">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeModule === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 dark:bg-slate-800 text-white dark:text-slate-100'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? 'text-[#4285F4]' : 'text-slate-400 dark:text-slate-500'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Account Footer (No Quick Role Switcher) */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center font-display text-xs font-bold text-slate-800 dark:text-slate-100 shrink-0">
                {user ? getInitials(user.name) : 'GV'}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {user ? user.name : 'Guest Visitor'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {user ? `${roleBadgeLabel} · ${user.domain}` : 'Events & Public Info'}
                </div>
              </div>
            </div>

            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="p-2 rounded-lg text-slate-500 hover:text-[#EA4335] dark:text-slate-400 dark:hover:text-[#EA4335] hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
                aria-label="Sign out"
                title="Sign Out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="p-2 rounded-lg text-slate-500 hover:text-[#4285F4] dark:text-slate-400 dark:hover:text-[#4285F4] hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
                aria-label="Sign in or register"
                title="Sign In / Register"
              >
                <LogIn className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Slide-Over Navigation Drawer */}
      <AnimatePresence>
        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileNavOpen(false)}
              className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-72 max-w-[85vw] bg-white dark:bg-[#0F172A] border-r border-slate-200 dark:border-slate-800 flex flex-col h-full z-10"
            >
              <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                  <BrandMark className="w-6 h-4 shrink-0" />
                  <span className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    GDG SVREC
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                  aria-label="Close navigation menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
                {visibleNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeModule === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavigate(item.id)}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-slate-900 dark:bg-slate-800 text-white dark:text-slate-100'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          active ? 'text-[#4285F4]' : 'text-slate-400'
                        }`}
                      />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>

              <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                {user ? (
                  <>
                    <div className="text-xs">
                      <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {user.name}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400 truncate">
                        {roleBadgeLabel} · {user.domain}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="w-full py-2.5 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-[#EA4335] text-xs font-medium"
                    >
                      Sign Out
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileNavOpen(false);
                      setAuthModalOpen(true);
                    }}
                    className="w-full py-2.5 px-3 rounded-lg bg-[#4285F4] text-white text-xs font-medium"
                  >
                    Sign In / Register
                  </button>
                )}
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Workspace Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Clean Contextual Top Bar */}
        <header className="sticky top-0 z-20 h-14 sm:h-16 bg-white/90 dark:bg-[#0B1120]/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-400 dark:text-slate-500 whitespace-nowrap">
                GDG SVREC
              </span>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700">/</span>
              <span className="font-display font-semibold text-slate-900 dark:text-slate-100 truncate">
                {currentNavLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              title={darkMode ? 'Light Mode' : 'Dark Mode'}
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 text-xs font-semibold transition-opacity whitespace-nowrap shrink-0"
            >
              <span>
                {user
                  ? `${roleBadgeLabel}: ${user.name.split(' ')[0]}`
                  : 'Sign In / Register'}
              </span>
            </button>
          </div>
        </header>

        {/* Dedicated Module Viewport */}
        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-8 py-6 sm:py-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeModule}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {activeModule === 'dashboard' && (
                <DashboardView
                  user={user}
                  onNavigate={handleNavigate}
                  onOpenAuth={() => setAuthModalOpen(true)}
                  onNotify={notify}
                />
              )}
              {activeModule === 'members' && (
                <MembersView user={user} onNotify={notify} />
              )}
              {activeModule === 'tasks' && user && (
                <TasksView
                  user={user}
                  onOpenAuth={() => setAuthModalOpen(true)}
                  onNotify={notify}
                />
              )}
              {activeModule === 'meetings' && user && (
                <MeetingsView
                  user={user}
                  onOpenAuth={() => setAuthModalOpen(true)}
                  onNotify={notify}
                />
              )}
              {activeModule === 'calendar' && user && (
                <CalendarView
                  user={user}
                  onOpenAuth={() => setAuthModalOpen(true)}
                  onNotify={notify}
                />
              )}
              {activeModule === 'events' && (
                <EventsView user={user} onNotify={notify} />
              )}
              {activeModule === 'admin' && user?.role === 'admin' && (
                <AdminPanelView user={user} onNotify={notify} />
              )}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Quiet Executive Footer */}
        <footer className="border-t border-slate-200 dark:border-slate-800/80 px-4 sm:px-8 py-5 text-xs text-slate-500 dark:text-slate-400">
          <div className="max-w-[1280px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
            <span>
              GDG on Campus — SVR Engineering College, Nandyal, Andhra Pradesh
            </span>
            <span>Executive Chapter Operations Portal · 2026–27</span>
          </div>
        </footer>
      </div>

      {/* Sign In & Registration Portal */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        currentUser={user}
        onAuthChange={(nextUser, msg) => {
          setUser(nextUser);
          if (!nextUser) {
            if (
              activeModule === 'admin' ||
              activeModule === 'tasks' ||
              activeModule === 'meetings' ||
              activeModule === 'calendar'
            ) {
              setActiveModule('dashboard');
            }
          } else if (nextUser.role !== 'admin' && activeModule === 'admin') {
            setActiveModule('dashboard');
          }
          notify(msg);
        }}
      />

      {/* Clean Toast Feedback */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.16 }}
            role="status"
            className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-lg border shadow-lg text-xs font-medium max-w-sm ${
              toast.tone === 'error'
                ? 'bg-white dark:bg-[#0F172A] border-[#EA4335]/50 text-[#EA4335]'
                : 'bg-white dark:bg-[#0F172A] border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100'
            }`}
          >
            {toast.message}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
