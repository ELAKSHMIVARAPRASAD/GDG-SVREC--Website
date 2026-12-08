import React, { useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  Plus,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { DOMAIN_ACCENT, DOMAIN_LIST, formatShortDate } from '../../lib/format';
import type { AuthUser, CampusEvent, Domain } from '../../types';

interface EventsViewProps {
  user: AuthUser | null;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

export function EventsView({ user, onNotify }: EventsViewProps) {
  const [events, setEvents] = useState<CampusEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [expandedSchedule, setExpandedSchedule] = useState<Record<string, boolean>>({});

  // RSVP modal (for guests or quick confirmation)
  const [rsvpTarget, setRsvpTarget] = useState<CampusEvent | null>(null);
  const [rsvpName, setRsvpName] = useState('');
  const [rsvpEmail, setRsvpEmail] = useState('');
  const [rsvpDept, setRsvpDept] = useState('CSE');
  const [submitting, setSubmitting] = useState(false);

  // Admin publish modal
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [tagline, setTagline] = useState('');
  const [date, setDate] = useState('2027-02-20');
  const [startTime, setStartTime] = useState('10:00 IST');
  const [endTime, setEndTime] = useState('16:00 IST');
  const [venue, setVenue] = useState('SVR Innovation Auditorium, SVREC, Nandyal');
  const [domain, setDomain] = useState<Domain>('Technical');
  const [speakerName, setSpeakerName] = useState('');
  const [speakerRole, setSpeakerRole] = useState('');
  const [capacity, setCapacity] = useState(140);
  const [description, setDescription] = useState('');
  const [scheduleText, setScheduleText] = useState(
    '10:00 – 10:45 | Opening Keynote & Architecture Overview | Sai Kiran Reddy\n11:00 – 13:00 | Hands-On Technical Lab | Domain Lead\n14:00 – 15:45 | Live Deployment & Demos | Core Team'
  );

  const isAdmin = user?.role === 'admin';

  async function loadEvents() {
    setLoading(true);
    try {
      const res = await apiRequest<{ events: CampusEvent[] }>('/api/events');
      setEvents(res.events);
      if (res.events[0]) {
        setExpandedSchedule((prev) =>
          Object.keys(prev).length === 0 ? { [res.events[0].id]: true } : prev
        );
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load events.', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadEvents();
  }, [user?.id, user?.role]);

  async function handleQuickRsvp(evt: CampusEvent) {
    if (!user) {
      setRsvpTarget(evt);
      setRsvpName('');
      setRsvpEmail('');
      setRsvpDept('CSE');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>(`/api/events/${evt.id}/rsvp`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      onNotify(res.message);
      await loadEvents();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to complete RSVP.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGuestRsvpSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!rsvpTarget) return;
    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>(`/api/events/${rsvpTarget.id}/rsvp`, {
        method: 'POST',
        body: JSON.stringify({
          name: rsvpName,
          email: rsvpEmail,
          department: rsvpDept,
        }),
      });
      setRsvpTarget(null);
      onNotify(res.message);
      await loadEvents();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to submit RSVP.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateEvent(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const schedule = scheduleText
      .split('\n')
      .map((line) => line.split('|').map((s) => s.trim()))
      .filter((parts) => parts.length >= 2 && parts[0] && parts[1])
      .map((parts) => ({
        time: parts[0],
        title: parts[1],
        speaker: parts[2] || speakerName || 'GDG Core Team',
      }));

    try {
      await apiRequest('/api/events', {
        method: 'POST',
        body: JSON.stringify({
          title,
          tagline,
          date,
          startTime,
          endTime,
          venue,
          domain,
          speakerName,
          speakerRole,
          capacity,
          description,
          schedule,
        }),
      });
      setCreateOpen(false);
      setTitle('');
      setTagline('');
      setDescription('');
      onNotify('Campus event published.');
      await loadEvents();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to publish event.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteEvent(evt: CampusEvent) {
    try {
      await apiRequest(`/api/events/${evt.id}`, { method: 'DELETE' });
      onNotify(`Removed event "${evt.title}".`);
      await loadEvents();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to remove event.', 'error');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            Upcoming Events & Schedules
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Hands-on workshops, study jams, and inter-collegiate hackathons hosted at SVR
            Engineering College, Nandyal.
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#4285F4] hover:bg-[#3367D6] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 self-start md:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Publish Event</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="space-y-6 animate-pulse">
          {[1, 2].map((i) => (
            <div key={i} className="h-72 rounded-xl bg-slate-200 dark:bg-slate-800/60" />
          ))}
        </div>
      ) : events.length === 0 ? (
        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center space-y-2">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            No upcoming events listed yet
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Check back soon for new SVREC workshops and study jams.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {events.map((evt) => {
            const pct = Math.min(100, Math.round((evt.rsvpCount / Math.max(1, evt.capacity)) * 100));
            const isExpanded = Boolean(expandedSchedule[evt.id]);

            return (
              <article
                key={evt.id}
                className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                  {/* Editorial Photo Column */}
                  <div className="lg:col-span-5 relative min-h-[220px] bg-slate-900">
                    {!failedImages[evt.id] ? (
                      <img
                        src={evt.coverImage}
                        alt={evt.title}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [evt.id]: true }))
                        }
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-slate-800 to-slate-950 flex items-center justify-center p-6 text-center">
                        <span className="font-display text-sm font-semibold text-slate-300">
                          {evt.title}
                        </span>
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent" />
                    <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between text-xs text-slate-200">
                      <span className="font-mono tabular-nums font-medium">
                        {formatShortDate(evt.date)}
                      </span>
                      <span className="font-mono tabular-nums">
                        {evt.rsvpCount} / {evt.capacity} seats filled
                      </span>
                    </div>
                  </div>

                  {/* Content Column */}
                  <div className="lg:col-span-7 p-6 sm:p-7 flex flex-col justify-between gap-5">
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                            <span className={`font-semibold ${DOMAIN_ACCENT[evt.domain]}`}>
                              {evt.domain} Track
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {evt.startTime} – {evt.endTime}
                            </span>
                          </div>
                          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100 leading-snug">
                            {evt.title}
                          </h2>
                        </div>

                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => handleDeleteEvent(evt)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-[#EA4335] hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                            aria-label={`Delete ${evt.title}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {evt.description}
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-slate-600 dark:text-slate-400 pt-1">
                        <div className="flex items-center gap-2">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{evt.venue}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>
                            {evt.speakerName} ({evt.speakerRole})
                          </span>
                        </div>
                      </div>

                      {/* Capacity bar */}
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                            <Users className="w-3.5 h-3.5" />
                            <span>Live Attendee Counter</span>
                          </span>
                          <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                            {evt.rsvpCount} Registered ({pct}%)
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#34A853] rounded-full transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Action Footer */}
                    <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedSchedule((prev) => ({
                            ...prev,
                            [evt.id]: !prev[evt.id],
                          }))
                        }
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-[#4285F4] transition-colors"
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>
                          {isExpanded
                            ? 'Hide Schedule Timeline'
                            : `View Schedule Timeline (${evt.schedule.length} sessions)`}
                        </span>
                      </button>

                      {evt.hasRsvped ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#34A853]">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Seat Confirmed</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={submitting || evt.rsvpCount >= evt.capacity}
                          onClick={() => handleQuickRsvp(evt)}
                          className="px-4 py-2 rounded-lg bg-[#4285F4] hover:bg-[#3367D6] disabled:opacity-50 text-white text-xs font-medium transition-colors whitespace-nowrap"
                        >
                          {evt.rsvpCount >= evt.capacity
                            ? 'Event Full'
                            : 'RSVP / Register Seat'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Expandable Event Schedule Timeline */}
                {isExpanded && evt.schedule.length > 0 && (
                  <div className="px-6 sm:px-7 py-5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40">
                    <h3 className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 mb-3.5">
                      <Calendar className="w-3.5 h-3.5 text-[#4285F4]" />
                      <span>Event Schedule Timeline</span>
                    </h3>
                    <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                      {evt.schedule.map((slot, idx) => (
                        <div
                          key={idx}
                          className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-4"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-5">
                            <span className="font-mono tabular-nums text-xs font-medium text-[#4285F4] w-32 shrink-0">
                              {slot.time}
                            </span>
                            <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                              {slot.title}
                            </span>
                          </div>
                          <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                            {slot.speaker}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Guest RSVP Modal */}
      {rsvpTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Confirm Event RSVP
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[280px]">
                  {rsvpTarget.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRsvpTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleGuestRsvpSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={rsvpName}
                  onChange={(e) => setRsvpName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={rsvpEmail}
                  onChange={(e) => setRsvpEmail(e.target.value)}
                  placeholder="rollnumber@svrec.ac.in"
                  className="w-full px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Department
                </label>
                <input
                  type="text"
                  required
                  value={rsvpDept}
                  onChange={(e) => setRsvpDept(e.target.value)}
                  placeholder="CSE / ECE / CSM / EEE"
                  className="w-full px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setRsvpTarget(null)}
                  className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-[#4285F4] hover:bg-[#3367D6] text-white text-xs font-medium"
                >
                  {submitting ? 'Confirming...' : 'Confirm Registration'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Publish Event Modal */}
      {createOpen && isAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Publish Campus Event
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateEvent} className="p-6 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Event Title
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Track / Domain
                  </label>
                  <select
                    value={domain}
                    onChange={(e) => setDomain(e.target.value as Domain)}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  >
                    {DOMAIN_LIST.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Tagline
                </label>
                <input
                  type="text"
                  required
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Start Time
                  </label>
                  <input
                    type="text"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    End Time
                  </label>
                  <input
                    type="text"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Capacity
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={2000}
                    value={capacity}
                    onChange={(e) => setCapacity(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Venue
                  </label>
                  <input
                    type="text"
                    required
                    value={venue}
                    onChange={(e) => setVenue(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Speaker Name
                  </label>
                  <input
                    type="text"
                    required
                    value={speakerName}
                    onChange={(e) => setSpeakerName(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Speaker Role
                  </label>
                  <input
                    type="text"
                    value={speakerRole}
                    onChange={(e) => setSpeakerRole(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Event Description
                </label>
                <textarea
                  rows={3}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Schedule Timeline (one slot per line: Time | Session Title | Speaker)
                </label>
                <textarea
                  rows={3}
                  value={scheduleText}
                  onChange={(e) => setScheduleText(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-[#4285F4] hover:bg-[#3367D6] text-white text-xs font-medium"
                >
                  {submitting ? 'Publishing...' : 'Publish Event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
