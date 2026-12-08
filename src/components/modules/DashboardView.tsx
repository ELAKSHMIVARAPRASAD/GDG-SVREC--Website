import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Calendar as CalendarIcon,
  MapPin,
  Pin,
  Plus,
  Trash2,
} from 'lucide-react';
import { motion } from 'motion/react';
import { apiRequest } from '../../lib/api';
import { CALENDAR_CATEGORY_COLOR, formatShortDate } from '../../lib/format';
import type { AuthUser, ModuleId, OverviewResponse } from '../../types';
import { TeamShowcaseScroll } from '../TeamShowcaseScroll';

interface DashboardViewProps {
  user: AuthUser | null;
  onNavigate: (module: ModuleId) => void;
  onOpenAuth: () => void;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

interface CountdownState {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

function computeCountdown(isoDate: string): CountdownState {
  const target = new Date(`${isoDate}T09:30:00+05:30`).getTime();
  const diff = Math.max(0, target - Date.now());
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  return { days, hours, minutes, seconds };
}

export function DashboardView({
  user,
  onNavigate,
  onOpenAuth,
  onNotify,
}: DashboardViewProps) {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [countdown, setCountdown] = useState<CountdownState>({
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
  });

  // Admin announcement form
  const [showAnnForm, setShowAnnForm] = useState(false);
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [annPriority, setAnnPriority] = useState<'Important' | 'General'>('Important');
  const [submittingAnn, setSubmittingAnn] = useState(false);

  const isAdmin = user?.role === 'admin';

  async function loadOverview() {
    setLoading(true);
    try {
      const res = await apiRequest<OverviewResponse>('/api/overview');
      setData(res);
      if (res.nextEvent) {
        setCountdown(computeCountdown(res.nextEvent.date));
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load dashboard.', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOverview();
  }, [user?.id, user?.role]);

  useEffect(() => {
    if (!data?.nextEvent?.date) return;
    const dateStr = data.nextEvent.date;
    setCountdown(computeCountdown(dateStr));
    const id = window.setInterval(() => {
      setCountdown(computeCountdown(dateStr));
    }, 1000);
    return () => window.clearInterval(id);
  }, [data?.nextEvent?.date]);

  async function handlePinAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingAnn(true);
    try {
      await apiRequest('/api/announcements', {
        method: 'POST',
        body: JSON.stringify({
          title: annTitle,
          message: annMessage,
          priority: annPriority,
        }),
      });
      setAnnTitle('');
      setAnnMessage('');
      setShowAnnForm(false);
      onNotify('Announcement pinned to executive dashboard.');
      await loadOverview();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to pin announcement.', 'error');
    } finally {
      setSubmittingAnn(false);
    }
  }

  async function handleDeleteAnnouncement(id: string) {
    try {
      await apiRequest(`/api/announcements/${id}`, { method: 'DELETE' });
      onNotify('Announcement removed.');
      await loadOverview();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to remove announcement.', 'error');
    }
  }

  if (loading && !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-64 rounded-xl bg-slate-200 dark:bg-slate-800/60" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-slate-200 dark:bg-slate-800/60" />
          ))}
        </div>
      </div>
    );
  }

  const nextEvent = data?.nextEvent;
  const stats = data?.stats;

  return (
    <div className="space-y-8">
      {/* Scroll-Driven Chapter Introduction: First Organizers, then Core Team */}
      <TeamShowcaseScroll onNavigate={onNavigate} />

      {/* Admin-Pinned Announcements Bar */}
      {(data?.announcements && data.announcements.length > 0) || isAdmin ? (
        <motion.section
          initial={{ opacity: 0, y: 32 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
              <Pin className="w-3.5 h-3.5 text-[#FBBC05]" />
              <span>Chapter Announcements</span>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowAnnForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{showAnnForm ? 'Close Form' : 'Pin Announcement'}</span>
              </button>
            )}
          </div>

          {showAnnForm && isAdmin && (
            <form
              onSubmit={handlePinAnnouncement}
              className="mt-4 pb-4 border-b border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-3"
            >
              <input
                type="text"
                required
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="Announcement headline"
                className="md:col-span-4 px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#4285F4]"
              />
              <input
                type="text"
                required
                value={annMessage}
                onChange={(e) => setAnnMessage(e.target.value)}
                placeholder="Concise operational details for SVREC members"
                className="md:col-span-5 px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#4285F4]"
              />
              <select
                value={annPriority}
                onChange={(e) => setAnnPriority(e.target.value as 'Important' | 'General')}
                className="md:col-span-1 px-2.5 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              >
                <option value="Important">Important</option>
                <option value="General">General</option>
              </select>
              <button
                type="submit"
                disabled={submittingAnn}
                className="md:col-span-2 py-2 px-4 rounded-lg bg-[#4285F4] hover:bg-[#3367D6] text-white text-xs font-medium transition-colors whitespace-nowrap"
              >
                {submittingAnn ? 'Pinning...' : 'Publish'}
              </button>
            </form>
          )}

          <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80 mt-1">
            {data?.announcements && data.announcements.length > 0 ? (
              data.announcements.map((ann) => (
                <div
                  key={ann.id}
                  className="py-3.5 first:pt-3 last:pb-0 flex items-start justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs">
                      <span
                        className={
                          ann.priority === 'Important'
                            ? 'font-semibold text-[#EA4335]'
                            : 'font-medium text-[#4285F4]'
                        }
                      >
                        {ann.priority}
                      </span>
                      <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100 text-sm">
                        {ann.title}
                      </span>
                      <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        Pinned by {ann.pinnedBy}
                      </span>
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {ann.message}
                    </p>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => handleDeleteAnnouncement(ann.id)}
                      className="p-1.5 rounded-md text-slate-400 hover:text-[#EA4335] hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
                      aria-label={`Remove announcement ${ann.title}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))
            ) : (
              <p className="pt-3 text-sm text-slate-500 dark:text-slate-400">
                No active announcements pinned at this time.
              </p>
            )}
          </div>
        </motion.section>
      ) : null}

      {/* Executive Welcome Split Hero + Live Next-Event Countdown */}
      <motion.section
        initial={{ opacity: 0, y: 32 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.15 }}
        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
      >
        {/* Left: Campus Banner & Executive Greeting */}
        <div className="lg:col-span-7 relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 min-h-[290px] flex flex-col justify-end bg-[#0F172A]">
          {!heroImgFailed ? (
            <img
              src="/src/assets/images/hero_svrec_campus_1795709090810.jpg"
              alt="SVR Engineering College Nandyal Innovation Center"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-[#0F172A] via-[#1E293B] to-[#0B1120]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/92 via-slate-950/60 to-slate-950/20" />

          <div className="relative z-10 p-6 sm:p-8 space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
              <span>Google Developer Groups on Campus</span>
              <span aria-hidden="true">·</span>
              <span>SVR Engineering College, Nandyal</span>
              <span aria-hidden="true">·</span>
              <span>Academic Year 2026–27</span>
            </div>

            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight leading-tight max-w-xl [text-wrap:balance]">
              {user
                ? `Welcome back, ${user.name.split(' ')[0]}.`
                : 'Engineering leadership and hands-on community at SVREC.'}
            </h2>

            <p className="text-sm text-slate-300 max-w-xl leading-relaxed">
              {user
                ? `${user.title} (${user.domain} Track) — coordinate chapter deliverables, upcoming campus workshops, and technical milestones across SVREC Nandyal.`
                : 'Explore our organizers, core members, and associate team, attend hands-on workshops at SVR Engineering College, and register for upcoming campus summits.'}
            </p>

            <div className="pt-1 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('events')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#4285F4] hover:bg-[#3367D6] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
              >
                <span>Explore Upcoming Events</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              {user ? (
                <button
                  type="button"
                  onClick={() => onNavigate('tasks')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-white border border-white/15 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
                >
                  <span>{isAdmin ? 'Review Team Tasks' : 'Register & Submit Work'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-white border border-white/15 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Sign In / Register</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right: Live Countdown to Next GDG SVREC Event */}
        <div className="lg:col-span-5 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#4285F4]">Next Flagship Event</span>
              <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {nextEvent ? formatShortDate(nextEvent.date) : 'TBA'}
              </span>
            </div>

            {nextEvent ? (
              <>
                <div className="space-y-2">
                  <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                    {nextEvent.title}
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {nextEvent.tagline}
                  </p>
                </div>

                {/* Live Tabular Countdown */}
                <div className="grid grid-cols-4 gap-2 pt-2">
                  {[
                    { label: 'Days', value: countdown.days },
                    { label: 'Hours', value: countdown.hours },
                    { label: 'Mins', value: countdown.minutes },
                    { label: 'Secs', value: countdown.seconds },
                  ].map((unit) => (
                    <div
                      key={unit.label}
                      className="py-3 px-2 rounded-lg bg-slate-50 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 text-center"
                    >
                      <div className="font-mono tabular-nums text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-100">
                        {String(unit.value).padStart(2, '0')}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {unit.label}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-2 space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{nextEvent.venue}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CalendarIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="font-mono tabular-nums">
                      {nextEvent.startTime} – {nextEvent.endTime} · {nextEvent.rsvpCount}/
                      {nextEvent.capacity} Registered
                    </span>
                  </div>
                </div>
              </>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No upcoming campus events scheduled yet.
              </p>
            )}
          </div>

          <div className="pt-5 mt-5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {nextEvent?.hasRsvped ? 'Your seat is confirmed' : 'Open to SVREC students'}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('events')}
              className="text-xs font-semibold text-[#4285F4] hover:underline whitespace-nowrap"
            >
              View Schedule & RSVP →
            </button>
          </div>
        </div>
      </motion.section>

      {/* Executive KPI Strip (Guests see only Public Members & Events; no internal Tasks) */}
      <motion.section
        initial={{ opacity: 0, y: 28 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.15 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className={`grid grid-cols-2 ${user ? 'lg:grid-cols-4' : 'lg:grid-cols-2'} gap-4`}
      >
        <button
          type="button"
          onClick={() => onNavigate('members')}
          className="text-left bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-xl p-5 transition-colors"
        >
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Active Chapter Members
          </div>
          <div className="mt-2 font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-100">
            {stats?.totalMembers ?? 0}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Organizers, Core & Associate
          </div>
        </button>

        {user ? (
          <>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="text-left bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-xl p-5 transition-colors"
            >
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Active Deliverables
              </div>
              <div className="mt-2 font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-[#4285F4]">
                {stats?.activeTasks ?? 0}
              </div>
              <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                In progress or awaiting review
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate(isAdmin ? 'admin' : 'tasks')}
              className="text-left bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-xl p-5 transition-colors"
            >
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Task Completion Rate
              </div>
              <div className="mt-2 font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-[#34A853]">
                {stats?.completionRate ?? 0}%
              </div>
              <div className="mt-2 w-full h-1 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#34A853] rounded-full"
                  style={{ width: `${stats?.completionRate ?? 0}%` }}
                />
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              className="text-left bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-xl p-5 transition-colors"
            >
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {isAdmin && (stats?.pendingApprovals ?? 0) > 0
                  ? 'Pending Member Approvals'
                  : 'Upcoming Core Meetings'}
              </div>
              <div className="mt-2 font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-[#FBBC05]">
                {isAdmin && (stats?.pendingApprovals ?? 0) > 0
                  ? stats?.pendingApprovals
                  : (stats?.upcomingMeetings ?? 0)}
              </div>
              <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                {isAdmin && (stats?.pendingApprovals ?? 0) > 0
                  ? 'Awaiting Admin Control review'
                  : `${stats?.upcomingEvents ?? 0} campus events scheduled`}
              </div>
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => onNavigate('events')}
            className="text-left bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-xl p-5 transition-colors"
          >
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Upcoming Campus Events
            </div>
            <div className="mt-2 font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-[#4285F4]">
              {stats?.upcomingEvents ?? 0}
            </div>
            <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Open for student RSVP & applications
            </div>
          </button>
        )}
      </motion.section>

      {/* Bottom Executive Section */}
      {user ? (
        <motion.section
          initial={{ opacity: 0, y: 28 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6"
        >
          <div className="lg:col-span-7 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Upcoming Academic Roadmap
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="text-xs font-medium text-[#4285F4] hover:underline whitespace-nowrap"
              >
                Full 12-Month Calendar →
              </button>
            </div>

            <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
              {data?.upcomingCalendar.map((item) => {
                const style = CALENDAR_CATEGORY_COLOR[item.category];
                return (
                  <div
                    key={item.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {item.title}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className={`font-medium ${style.text}`}>{style.shortLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.location}</span>
                        <span aria-hidden="true">·</span>
                        <span>Lead: {item.lead}</span>
                      </div>
                    </div>
                    <div className="font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300 shrink-0">
                      {formatShortDate(item.date)} · {item.time}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Recent Meeting Summaries
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate('meetings')}
                  className="text-xs font-medium text-[#4285F4] hover:underline whitespace-nowrap"
                >
                  All Minutes →
                </button>
              </div>

              <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                {data?.recentMeetings.map((mtg) => (
                  <div key={mtg.id} className="py-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono tabular-nums">{formatShortDate(mtg.date)}</span>
                      <span>{mtg.attendees.length} attendees</span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {mtg.title}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                      {mtg.decisionsMade[0] || mtg.discussionPoints[0]}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-4 mt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>SVR Engineering College, Ayyaluru, Nandyal</span>
              <span className="font-mono tabular-nums">AP · 518502</span>
            </div>
          </div>
        </motion.section>
      ) : (
        <motion.section
          initial={{ opacity: 0, y: 28 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-5"
        >
          <div className="space-y-1.5 max-w-2xl">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Join GDG on Campus – SVREC Events & Chapter Portal
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              As a Guest Visitor, you can explore our chapter leadership and apply directly for
              upcoming SVREC campus events. Register or sign in anytime to submit works and join the
              member workspace.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('events')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#4285F4] hover:bg-[#3367D6] text-white text-xs font-medium transition-colors whitespace-nowrap"
            >
              <span>Apply for Events</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium transition-colors whitespace-nowrap"
            >
              <span>Member Sign In</span>
            </button>
          </div>
        </motion.section>
      )}
    </div>
  );
}
