import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CalendarCheck2,
  Check,
  ClipboardList,
  Download,
  ExternalLink,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { apiRequest, downloadAdminCsv } from '../../lib/api';
import {
  DOMAIN_ACCENT,
  DOMAIN_BAR_BG,
  formatRelativeTime,
  formatShortDate,
} from '../../lib/format';
import type {
  AdminAnalytics,
  AdminOverviewResponse,
  AuditLogEntry,
  AuthUser,
  EventRsvpApprovalStatus,
  MemberTitle,
} from '../../types';

interface AdminPanelViewProps {
  user: AuthUser | null;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

type AdminTab = 'accounts' | 'events' | 'works' | 'activity';

const ROLE_TITLES: MemberTitle[] = ['Organizer', 'Core Member', 'Associate Team'];

function isSafeHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url.trim());
}

export function AdminPanelView({ user, onNotify }: AdminPanelViewProps) {
  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>('accounts');

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [eventFilter, setEventFilter] = useState<string>('ALL');
  const [activityCategory, setActivityCategory] = useState<string>('ALL');
  const [activityScope, setActivityScope] = useState<'admin' | 'all'>('admin');

  const isAdmin = user?.role === 'admin';

  async function loadAdminData() {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [analyticsRes, overviewRes] = await Promise.all([
        apiRequest<AdminAnalytics>('/api/admin/analytics'),
        apiRequest<AdminOverviewResponse>('/api/admin/overview'),
      ]);
      setAnalytics(analyticsRes);
      setOverview(overviewRes);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load admin control data.', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAdminData();
  }, [user?.id, user?.role]);

  async function handleExport(type: 'members' | 'tasks' | 'attendance') {
    setExporting(type);
    try {
      await downloadAdminCsv(type);
      const label =
        type === 'members'
          ? 'Registered Users CSV report.'
          : type === 'tasks'
            ? 'Works & Tasks CSV report.'
            : 'Event Registrations CSV report.';
      onNotify(`Downloaded ${label}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Export failed.', 'error');
    } finally {
      setExporting(null);
    }
  }

  async function handleRoleUpdate(accountId: string, name: string, nextTitle: MemberTitle) {
    setBusyId(accountId);
    try {
      await apiRequest(`/api/members/${accountId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ title: nextTitle }),
      });
      onNotify(`Updated ${name}'s role to ${nextTitle}.`);
      await loadAdminData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update member role.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleEventRsvpDecision(
    eventId: string,
    rsvpId: string,
    attendeeName: string,
    status: 'approved' | 'declined'
  ) {
    setBusyId(rsvpId);
    try {
      await apiRequest(`/api/events/${eventId}/rsvps/${rsvpId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onNotify(
        status === 'approved'
          ? `Approved event sign-up for ${attendeeName}.`
          : `Declined event sign-up for ${attendeeName}.`
      );
      await loadAdminData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update sign-up status.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleRemoveAccount(accountId: string, name: string) {
    if (accountId === user?.id) {
      onNotify('You cannot remove your own active Admin account.', 'error');
      return;
    }
    setBusyId(accountId);
    try {
      await apiRequest(`/api/members/${accountId}`, { method: 'DELETE' });
      onNotify(`Removed ${name} from registered accounts.`);
      await loadAdminData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to remove account.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredAccounts = useMemo(() => {
    const list = overview?.registeredAccounts ?? [];
    if (!normalizedQuery) return list;
    return list.filter(
      (a) =>
        a.name.toLowerCase().includes(normalizedQuery) ||
        a.email.toLowerCase().includes(normalizedQuery) ||
        a.title.toLowerCase().includes(normalizedQuery) ||
        a.domain.toLowerCase().includes(normalizedQuery) ||
        a.department.toLowerCase().includes(normalizedQuery)
    );
  }, [overview?.registeredAccounts, normalizedQuery]);

  const filteredEventRegs = useMemo(() => {
    const list = overview?.eventRegistrations ?? [];
    return list.filter((r) => {
      if (eventFilter !== 'ALL' && r.eventId !== eventFilter) return false;
      if (!normalizedQuery) return true;
      return (
        r.attendeeName.toLowerCase().includes(normalizedQuery) ||
        r.attendeeEmail.toLowerCase().includes(normalizedQuery) ||
        r.eventTitle.toLowerCase().includes(normalizedQuery) ||
        r.department.toLowerCase().includes(normalizedQuery) ||
        r.approvalStatus.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [overview?.eventRegistrations, eventFilter, normalizedQuery]);

  const filteredWorks = useMemo(() => {
    const list = overview?.workSubmissions ?? [];
    if (!normalizedQuery) return list;
    return list.filter(
      (w) =>
        w.title.toLowerCase().includes(normalizedQuery) ||
        w.assigneeName.toLowerCase().includes(normalizedQuery) ||
        w.assigneeEmail.toLowerCase().includes(normalizedQuery) ||
        w.domain.toLowerCase().includes(normalizedQuery) ||
        w.status.toLowerCase().includes(normalizedQuery)
    );
  }, [overview?.workSubmissions, normalizedQuery]);

  const adminActivityEntries = useMemo(() => {
    const list: AuditLogEntry[] = overview?.auditLogs ?? [];
    if (activityScope === 'admin') {
      return list.filter((entry) => entry.actorRole === 'admin');
    }
    return list;
  }, [overview?.auditLogs, activityScope]);

  const filteredLogs = useMemo(() => {
    return adminActivityEntries.filter((entry) => {
      if (activityCategory !== 'ALL' && entry.category !== activityCategory) return false;
      if (!normalizedQuery) return true;
      return (
        entry.actorName.toLowerCase().includes(normalizedQuery) ||
        entry.action.toLowerCase().includes(normalizedQuery) ||
        entry.category.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [adminActivityEntries, activityCategory, normalizedQuery]);

  const adminActionCount = useMemo(
    () => (overview?.auditLogs ?? []).filter((e) => e.actorRole === 'admin').length,
    [overview?.auditLogs]
  );

  function renderRsvpStatusLabel(status: EventRsvpApprovalStatus) {
    if (status === 'approved') {
      return <span className="font-medium text-[#34A853]">Approved</span>;
    }
    if (status === 'declined') {
      return <span className="font-medium text-[#EA4335]">Declined</span>;
    }
    return <span className="font-medium text-[#FBBC05]">Pending</span>;
  }

  if (!isAdmin) {
    return (
      <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-10 max-w-xl mx-auto text-center space-y-3">
        <ShieldAlert className="w-8 h-8 text-[#EA4335] mx-auto" />
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
          Administrator Access Required
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          The Admin Control Panel, all user &amp; event registration records, work submissions, and
          administrative activity logs are restricted to the GDG SVREC Admin.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & CSV Exports */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            Admin Control Panel
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Manage registered users, approve event sign-ups, update member roles, and audit all
            administrative actions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={exporting === 'members'}
            onClick={() => handleExport('members')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F172A] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-100 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#4285F4]" />
            <span>{exporting === 'members' ? 'Exporting...' : 'Users CSV'}</span>
          </button>
          <button
            type="button"
            disabled={exporting === 'attendance'}
            onClick={() => handleExport('attendance')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F172A] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-100 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#34A853]" />
            <span>{exporting === 'attendance' ? 'Exporting...' : 'Event RSVPs CSV'}</span>
          </button>
          <button
            type="button"
            disabled={exporting === 'tasks'}
            onClick={() => handleExport('tasks')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F172A] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-100 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#FBBC05]" />
            <span>{exporting === 'tasks' ? 'Exporting...' : 'Works CSV'}</span>
          </button>
          <button
            type="button"
            onClick={loadAdminData}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
            aria-label="Refresh admin data"
            title="Refresh live records"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setActiveTab('accounts')}
          className={`text-left p-5 rounded-xl border transition-colors ${
            activeTab === 'accounts'
              ? 'bg-[#4285F4]/8 border-[#4285F4]/50 dark:bg-[#4285F4]/12'
              : 'bg-white dark:bg-[#0F172A] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Registered Accounts</span>
            <Users className="w-4 h-4 text-[#4285F4]" />
          </div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-slate-100">
            {overview?.counts.registeredAccounts ?? 0}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            Update roles &amp; inspect members
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('events')}
          className={`text-left p-5 rounded-xl border transition-colors ${
            activeTab === 'events'
              ? 'bg-[#34A853]/8 border-[#34A853]/50 dark:bg-[#34A853]/12'
              : 'bg-white dark:bg-[#0F172A] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Event Registrations</span>
            <CalendarCheck2 className="w-4 h-4 text-[#34A853]" />
          </div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-slate-100">
            {overview?.counts.eventRegistrations ?? 0}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            Approve or decline event sign-ups
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('works')}
          className={`text-left p-5 rounded-xl border transition-colors ${
            activeTab === 'works'
              ? 'bg-[#FBBC05]/10 border-[#FBBC05]/60 dark:bg-[#FBBC05]/12'
              : 'bg-white dark:bg-[#0F172A] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Works &amp; Submissions</span>
            <ClipboardList className="w-4 h-4 text-[#FBBC05]" />
          </div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-slate-100">
            {overview?.counts.workSubmissions ?? 0}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            Submitted &amp; assigned tasks
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('activity')}
          className={`text-left p-5 rounded-xl border transition-colors ${
            activeTab === 'activity'
              ? 'bg-[#EA4335]/8 border-[#EA4335]/50 dark:bg-[#EA4335]/12'
              : 'bg-white dark:bg-[#0F172A] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Admin Activity Log</span>
            <Activity className="w-4 h-4 text-[#EA4335]" />
          </div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-slate-100">
            {adminActionCount}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {overview?.counts.auditEvents ?? 0} total logged events
          </div>
        </button>
      </div>

      {loading && !overview ? (
        <div className="space-y-4 animate-pulse">
          <div className="h-80 rounded-xl bg-slate-200 dark:bg-slate-800/60" />
        </div>
      ) : (
        <>
          {/* Unified Admin Records Workspace */}
          <section className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {/* Section Navigation + Search Toolbar */}
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('accounts');
                    setSearchQuery('');
                  }}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    activeTab === 'accounts'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  App Registrations ({overview?.registeredAccounts.length ?? 0})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('events');
                    setSearchQuery('');
                  }}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    activeTab === 'events'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  Event Sign-Ups ({overview?.eventRegistrations.length ?? 0})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('works');
                    setSearchQuery('');
                  }}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    activeTab === 'works'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  Submitted Works ({overview?.workSubmissions.length ?? 0})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('activity');
                    setSearchQuery('');
                  }}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    activeTab === 'activity'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  Activity Log ({overview?.auditLogs.length ?? 0})
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeTab === 'events' && (
                  <select
                    value={eventFilter}
                    onChange={(e) => setEventFilter(e.target.value)}
                    aria-label="Filter by event"
                    className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#4285F4]"
                  >
                    <option value="ALL">All Events</option>
                    {overview?.eventsSummary.map((evt) => (
                      <option key={evt.id} value={evt.id}>
                        {evt.title} ({evt.rsvpCount})
                      </option>
                    ))}
                  </select>
                )}

                {activeTab === 'activity' && (
                  <>
                    <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setActivityScope('admin')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                          activityScope === 'admin'
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        Admin Actions
                      </button>
                      <button
                        type="button"
                        onClick={() => setActivityScope('all')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                          activityScope === 'all'
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        All Activity
                      </button>
                    </div>
                    <select
                      value={activityCategory}
                      onChange={(e) => setActivityCategory(e.target.value)}
                      aria-label="Filter activity category"
                      className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#4285F4]"
                    >
                      <option value="ALL">All Categories</option>
                      <option value="Member">Roles &amp; Members</option>
                      <option value="Event">Event Sign-Ups</option>
                      <option value="Task">Works &amp; Tasks</option>
                      <option value="Meeting">Meetings</option>
                      <option value="Calendar">Calendar</option>
                      <option value="System">Sign-Ins &amp; System</option>
                    </select>
                  </>
                )}

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search name, email, action..."
                    className="pl-8 pr-3 py-1.5 w-52 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#4285F4]"
                  />
                </div>
              </div>
            </div>

            {/* TAB 1: ALL REGISTERED APP ACCOUNTS WITH ROLE UPDATES */}
            {activeTab === 'accounts' && (
              <div className="overflow-x-auto">
                {filteredAccounts.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    No matching registered accounts found.
                  </p>
                ) : (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/50">
                        <th className="py-3 px-5 font-semibold">User &amp; Email</th>
                        <th className="py-3 px-4 font-semibold">Member Role</th>
                        <th className="py-3 px-4 font-semibold">Domain</th>
                        <th className="py-3 px-4 font-semibold">Dept &amp; Year</th>
                        <th className="py-3 px-4 font-semibold">Activity</th>
                        <th className="py-3 px-4 font-semibold">Registered</th>
                        <th className="py-3 px-4 font-semibold text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80 text-xs">
                      {filteredAccounts.map((acc) => (
                        <tr
                          key={acc.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-900/40 transition-colors"
                        >
                          <td className="py-3.5 px-5">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {acc.name}
                            </div>
                            <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              {acc.email || '—'}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            {acc.id === user?.id ? (
                              <span className="font-semibold text-[#4285F4]">
                                Admin (Organizer)
                              </span>
                            ) : (
                              <select
                                value={acc.title}
                                disabled={busyId === acc.id}
                                aria-label={`Update role for ${acc.name}`}
                                onChange={(e) =>
                                  handleRoleUpdate(
                                    acc.id,
                                    acc.name,
                                    e.target.value as MemberTitle
                                  )
                                }
                                className="px-2.5 py-1 rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#4285F4] disabled:opacity-60"
                              >
                                {ROLE_TITLES.map((t) => (
                                  <option key={t} value={t}>
                                    {t}
                                  </option>
                                ))}
                              </select>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <span className={`font-semibold ${DOMAIN_ACCENT[acc.domain]}`}>
                              {acc.domain}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">
                            {acc.department} · {acc.year}
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {acc.tasksSubmitted} works · {acc.eventsRegistered} events
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {formatShortDate(acc.joinedAt)}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            {acc.id === user?.id ? (
                              <span className="text-[11px] font-medium text-[#4285F4]">
                                Current Admin
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={busyId === acc.id}
                                onClick={() => handleRemoveAccount(acc.id, acc.name)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-[#EA4335] hover:bg-[#EA4335]/10 disabled:opacity-50 transition-colors"
                                title={`Remove ${acc.name}`}
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Remove</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {/* TAB 2: ALL EVENT SIGN-UPS WITH APPROVE / DECLINE */}
            {activeTab === 'events' && (
              <div className="overflow-x-auto">
                {filteredEventRegs.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    No event registrations match the current filter.
                  </p>
                ) : (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/50">
                        <th className="py-3 px-5 font-semibold">Attendee &amp; Email</th>
                        <th className="py-3 px-4 font-semibold">Event Registered</th>
                        <th className="py-3 px-4 font-semibold">Department</th>
                        <th className="py-3 px-4 font-semibold">Status</th>
                        <th className="py-3 px-4 font-semibold">Signed Up</th>
                        <th className="py-3 px-4 font-semibold text-right">Review</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80 text-xs">
                      {filteredEventRegs.map((reg) => (
                        <tr
                          key={reg.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-900/40 transition-colors"
                        >
                          <td className="py-3.5 px-5">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {reg.attendeeName}
                            </div>
                            <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              {reg.attendeeEmail}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {reg.eventTitle}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {formatShortDate(reg.eventDate)} · {reg.isMember ? 'Member' : 'Guest'}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300">
                            {reg.department}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {renderRsvpStatusLabel(reg.approvalStatus)}
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {formatRelativeTime(reg.registeredAt)}
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {reg.approvalStatus !== 'approved' && (
                                <button
                                  type="button"
                                  disabled={busyId === reg.id}
                                  onClick={() =>
                                    handleEventRsvpDecision(
                                      reg.eventId,
                                      reg.id,
                                      reg.attendeeName,
                                      'approved'
                                    )
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#34A853] hover:bg-[#2B8A44] disabled:opacity-50 text-white text-[11px] font-medium transition-colors"
                                >
                                  <Check className="w-3 h-3" />
                                  <span>Approve</span>
                                </button>
                              )}
                              {reg.approvalStatus !== 'declined' && (
                                <button
                                  type="button"
                                  disabled={busyId === reg.id}
                                  onClick={() =>
                                    handleEventRsvpDecision(
                                      reg.eventId,
                                      reg.id,
                                      reg.attendeeName,
                                      'declined'
                                    )
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[#EA4335] hover:bg-[#EA4335]/10 disabled:opacity-50 text-[11px] font-medium transition-colors"
                                >
                                  <X className="w-3 h-3" />
                                  <span>Decline</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {/* TAB 3: ALL SUBMITTED WORKS & TASKS */}
            {activeTab === 'works' && (
              <div className="overflow-x-auto">
                {filteredWorks.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    No works or task submissions found.
                  </p>
                ) : (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/50">
                        <th className="py-3 px-5 font-semibold">Work / Deliverable</th>
                        <th className="py-3 px-4 font-semibold">Member</th>
                        <th className="py-3 px-4 font-semibold">Domain</th>
                        <th className="py-3 px-4 font-semibold">Status &amp; Progress</th>
                        <th className="py-3 px-4 font-semibold">Review</th>
                        <th className="py-3 px-4 font-semibold">Submission Link</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80 text-xs">
                      {filteredWorks.map((work) => (
                        <tr
                          key={work.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-900/40 transition-colors"
                        >
                          <td className="py-3.5 px-5 max-w-xs">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {work.title}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                              {work.progressNote || work.description}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-medium text-slate-900 dark:text-slate-100">
                              {work.assigneeName}
                            </div>
                            <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              {work.assigneeEmail || work.assigneeTitle}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className={`font-semibold ${DOMAIN_ACCENT[work.domain]}`}>
                              {work.domain}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
                            {work.status} · {work.progress}%
                          </td>
                          <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {work.reviewStatus}
                          </td>
                          <td className="py-3.5 px-4">
                            {work.submissionUrl && isSafeHttpUrl(work.submissionUrl) ? (
                              <a
                                href={work.submissionUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[#4285F4] hover:underline font-medium whitespace-nowrap"
                              >
                                <span>Open Link</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            ) : (
                              <span className="text-slate-400">Not submitted</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {/* TAB 4: FULL ACTIVITY LOG */}
            {activeTab === 'activity' && (
              <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80 max-h-[480px] overflow-y-auto">
                {filteredLogs.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    No activity entries match your filter.
                  </p>
                ) : (
                  filteredLogs.map((entry) => (
                    <div
                      key={entry.id}
                      className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 text-xs">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {entry.actorName}
                          </span>
                          <span className="text-slate-300 dark:text-slate-700">·</span>
                          <span className="text-[11px] font-medium uppercase tracking-wide text-[#4285F4]">
                            {entry.category}
                          </span>
                          <span className="text-slate-300 dark:text-slate-700">·</span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">
                            {entry.actorRole}
                          </span>
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                          {entry.action}
                        </p>
                      </div>
                      <span className="font-mono tabular-nums text-[11px] text-slate-400 shrink-0">
                        {formatRelativeTime(entry.createdAt)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}
          </section>

          {/* Persistent Simple Admin Activity Log + Domain Analytics */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Simple Recent Admin Activity Log (Always Visible) */}
            <section className="lg:col-span-6 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#4285F4]" />
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    Recent Admin Activity Log
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActivityScope('admin');
                    setActiveTab('activity');
                  }}
                  className="text-xs font-medium text-[#4285F4] hover:underline whitespace-nowrap"
                >
                  View all ({adminActionCount})
                </button>
              </div>

              {adminActionCount === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                  No administrative actions recorded yet. Approving event sign-ups or updating
                  member roles will appear here automatically.
                </p>
              ) : (
                <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80 max-h-[340px] overflow-y-auto pr-1">
                  {(overview?.auditLogs ?? [])
                    .filter((e) => e.actorRole === 'admin')
                    .slice(0, 12)
                    .map((entry) => (
                      <div key={entry.id} className="py-3 first:pt-0 last:pb-0 flex items-start gap-3">
                        <div className="mt-0.5 p-1.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                          {entry.category === 'Member' ? (
                            <UserCog className="w-3.5 h-3.5 text-[#4285F4]" />
                          ) : entry.category === 'Event' ? (
                            <CalendarCheck2 className="w-3.5 h-3.5 text-[#34A853]" />
                          ) : (
                            <Activity className="w-3.5 h-3.5 text-[#FBBC05]" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
                            {entry.action}
                          </p>
                          <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="font-medium">{entry.actorName}</span>
                            <span aria-hidden="true">·</span>
                            <span>{entry.category}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {formatRelativeTime(entry.createdAt)}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </section>

            {/* Domain Progress Analytics */}
            <section className="lg:col-span-6 bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Team Progress Analytics by Domain
                </h2>
                <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                  {overview?.counts.eventRegistrations ?? 0} Total RSVPs
                </span>
              </div>

              <div className="space-y-4">
                {analytics?.byDomain.map((row) => (
                  <div key={row.domain} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {row.domain}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {row.membersCount} members
                        </span>
                      </div>
                      <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                        {row.completedTasks}/{row.totalTasks} completed ({row.completionRate}%)
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${DOMAIN_BAR_BG[row.domain]}`}
                        style={{ width: `${row.completionRate}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {analytics && (
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {Object.entries(analytics.statusBreakdown).map(([status, count]) => (
                    <div key={status} className="space-y-0.5">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">{status}</div>
                      <div className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-slate-100">
                        {count}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
