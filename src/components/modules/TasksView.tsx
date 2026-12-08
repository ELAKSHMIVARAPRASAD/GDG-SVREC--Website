import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Kanban,
  Lock,
  Plus,
  RotateCcw,
  Table as TableIcon,
  Trash2,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import {
  DOMAIN_ACCENT,
  DOMAIN_LIST,
  formatShortDate,
  REVIEW_STATUS_TEXT,
  safeExternalHref,
  TASK_PRIORITY_TEXT,
  TASK_STATUS_TEXT,
} from '../../lib/format';
import type {
  AuthUser,
  Domain,
  Member,
  ReviewStatus,
  Task,
  TaskPriority,
  TaskStatus,
} from '../../types';

interface TasksViewProps {
  user: AuthUser | null;
  onOpenAuth: () => void;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

const STATUS_COLUMNS: TaskStatus[] = ['Pending', 'In Progress', 'In Review', 'Completed'];

export function TasksView({ user, onOpenAuth, onNotify }: TasksViewProps) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'table' | 'board'>('board');
  const [domainFilter, setDomainFilter] = useState<Domain | 'All'>('All');
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'All'>('All');

  // Admin assign task / Member register work modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newDomain, setNewDomain] = useState<Domain>(user?.domain ?? 'Technical');
  const [newAssigneeId, setNewAssigneeId] = useState('');
  const [newPriority, setNewPriority] = useState<TaskPriority>('Medium');
  const [newDeadline, setNewDeadline] = useState('2026-12-18');
  const [newStatus, setNewStatus] = useState<TaskStatus>('In Progress');
  const [newProgress, setNewProgress] = useState(50);
  const [newSubmissionUrl, setNewSubmissionUrl] = useState('');
  const [newProgressNote, setNewProgressNote] = useState('');
  const [saving, setSaving] = useState(false);

  // Member / Owner progress drawer modal
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const [editStatus, setEditStatus] = useState<TaskStatus>('In Progress');
  const [editProgress, setEditProgress] = useState(50);
  const [editNote, setEditNote] = useState('');
  const [editUrl, setEditUrl] = useState('');

  // Admin review modal
  const [reviewTask, setReviewTask] = useState<Task | null>(null);
  const [reviewFeedback, setReviewFeedback] = useState('');

  const isAdmin = user?.role === 'admin';

  async function loadData() {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [tasksRes, membersRes] = await Promise.all([
        apiRequest<{ tasks: Task[] }>('/api/tasks'),
        apiRequest<{ members: Member[] }>('/api/members'),
      ]);
      setTasks(tasksRes.tasks);
      const activeList = membersRes.members.filter((m) => m.status === 'active');
      setMembers(activeList);
      if (!newAssigneeId && activeList.length > 0) {
        setNewAssigneeId(activeList[0].id);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load tasks.', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [user?.id, user?.role]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (domainFilter !== 'All' && t.domain !== domainFilter) return false;
      if (statusFilter !== 'All' && t.status !== statusFilter) return false;
      return true;
    });
  }, [tasks, domainFilter, statusFilter]);

  function openUpdateProgress(task: Task) {
    setActiveTask(task);
    setEditStatus(task.status);
    setEditProgress(task.progress);
    setEditNote(task.progressNote);
    setEditUrl(task.submissionUrl);
  }

  async function handleAssignTask(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/tasks', {
        method: 'POST',
        body: JSON.stringify({
          title: newTitle,
          description: newDesc,
          domain: newDomain,
          ...(isAdmin ? { assigneeId: newAssigneeId } : {}),
          priority: newPriority,
          deadline: newDeadline,
          ...(!isAdmin
            ? {
                status: newStatus,
                progress: newProgress,
                submissionUrl: newSubmissionUrl,
                progressNote: newProgressNote,
              }
            : {}),
        }),
      });
      setCreateOpen(false);
      setNewTitle('');
      setNewDesc('');
      setNewSubmissionUrl('');
      setNewProgressNote('');
      onNotify(
        isAdmin ? 'Task assigned successfully.' : 'Your work has been registered and submitted.'
      );
      await loadData();
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : isAdmin
            ? 'Unable to assign task.'
            : 'Unable to register work.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveProgress(e: React.FormEvent) {
    e.preventDefault();
    if (!activeTask) return;
    setSaving(true);
    try {
      await apiRequest(`/api/tasks/${activeTask.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: editStatus,
          progress: editProgress,
          progressNote: editNote,
          submissionUrl: editUrl,
        }),
      });
      setActiveTask(null);
      onNotify('Work progress updated.');
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update task.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleReviewDecision(decision: ReviewStatus) {
    if (!reviewTask) return;
    setSaving(true);
    try {
      await apiRequest(`/api/tasks/${reviewTask.id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({
          reviewStatus: decision,
          reviewFeedback,
        }),
      });
      setReviewTask(null);
      setReviewFeedback('');
      onNotify(`Deliverable marked as ${decision}.`);
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to submit review.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteTask(task: Task) {
    try {
      await apiRequest(`/api/tasks/${task.id}`, { method: 'DELETE' });
      onNotify(`Deleted task "${task.title}".`);
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete task.', 'error');
    }
  }

  // Guest Gate
  if (!user) {
    return (
      <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-10 max-w-2xl mx-auto text-center space-y-4">
        <div className="w-11 h-11 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center mx-auto text-slate-500">
          <Lock className="w-5 h-5" />
        </div>
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
          Work & Task Hub Is Restricted to Chapter Members
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          Register or sign in as a Core Team member, Associate Team member, or Admin to register and
          submit works.
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="px-5 py-2.5 rounded-lg bg-[#4285F4] hover:bg-[#3367D6] text-white text-sm font-medium transition-colors"
        >
          Sign In / Register
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            {isAdmin ? 'Work & Task Assignment Hub' : 'My Work & Submissions'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {isAdmin
              ? 'Assign deliverables across domains, monitor live execution progress, and approve submissions.'
              : `Focused workspace for ${user.name} (${user.title} · ${user.domain}). Register your works, update progress, and submit GitHub or Drive deliverables.`}
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start md:self-auto">
          {isAdmin && (
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setViewMode('board')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  viewMode === 'board'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Kanban className="w-3.5 h-3.5" />
                <span>Board</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  viewMode === 'table'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <TableIcon className="w-3.5 h-3.5" />
                <span>Table</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              if (!isAdmin && user?.domain) {
                setNewDomain(user.domain);
              }
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#4285F4] hover:bg-[#3367D6] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{isAdmin ? 'Assign Task' : 'Register / Submit Work'}</span>
          </button>
        </div>
      </div>

      {/* Filters (Admin sees domain + status; Member sees status) */}
      <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {(['All', ...STATUS_COLUMNS] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === st
                  ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                  : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {st === 'All' ? `All (${tasks.length})` : st}
            </button>
          ))}
        </div>

        {isAdmin && (
          <select
            value={domainFilter}
            onChange={(e) => setDomainFilter(e.target.value as Domain | 'All')}
            aria-label="Filter tasks by domain"
            className="px-3 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
          >
            <option value="All">All Domains</option>
            {DOMAIN_LIST.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Content */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-pulse">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-44 rounded-xl bg-slate-200 dark:bg-slate-800/60" />
          ))}
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center space-y-2">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            No tasks match the selected filters
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAdmin
              ? 'Assign a new deliverable or clear your active filter.'
              : 'You have no deliverables in this status category.'}
          </p>
        </div>
      ) : !isAdmin ? (
        /* MEMBER DEDICATED WORKSPACE */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filteredTasks.map((task) => {
            const subHref = safeExternalHref(task.submissionUrl);
            return (
              <article
                key={task.id}
                className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className={`font-semibold ${DOMAIN_ACCENT[task.domain]}`}>
                        {task.domain}
                      </span>
                      <span className="text-slate-300 dark:text-slate-700">·</span>
                      <span className={`font-medium ${TASK_PRIORITY_TEXT[task.priority]}`}>
                        {task.priority} Priority
                      </span>
                      <span className="text-slate-300 dark:text-slate-700">·</span>
                      <span className={`font-medium ${TASK_STATUS_TEXT[task.status]}`}>
                        {task.status}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      Due {formatShortDate(task.deadline)}
                    </span>
                  </div>

                  <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                    {task.title}
                  </h3>

                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {task.description}
                  </p>

                  {/* Progress bar */}
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500 dark:text-slate-400">Progress</span>
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {task.progress}%
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#4285F4] rounded-full transition-all"
                        style={{ width: `${task.progress}%` }}
                      />
                    </div>
                  </div>

                  {task.progressNote && (
                    <div className="text-xs text-slate-600 dark:text-slate-400 pt-1">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        Latest Note:{' '}
                      </span>
                      {task.progressNote}
                    </div>
                  )}

                  {task.reviewFeedback && (
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                      <div className={`font-semibold ${REVIEW_STATUS_TEXT[task.reviewStatus]}`}>
                        Lead Review: {task.reviewStatus}
                      </div>
                      <p className="text-slate-600 dark:text-slate-300">{task.reviewFeedback}</p>
                    </div>
                  )}
                </div>

                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs">
                    {subHref ? (
                      <a
                        href={subHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#4285F4] hover:underline"
                      >
                        <span>View Submission Link</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      <span className="text-slate-400">No link attached yet</span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => openUpdateProgress(task)}
                    className="px-4 py-2 rounded-lg bg-[#4285F4] hover:bg-[#3367D6] text-white text-xs font-medium transition-colors whitespace-nowrap"
                  >
                    Update Progress & Submit
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : viewMode === 'table' ? (
        /* ADMIN TABLE VIEW */
        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-3.5 px-5 font-medium">Deliverable</th>
                  <th className="py-3.5 px-4 font-medium">Assignee</th>
                  <th className="py-3.5 px-4 font-medium">Status</th>
                  <th className="py-3.5 px-4 font-medium text-right">Progress</th>
                  <th className="py-3.5 px-4 font-medium">Review</th>
                  <th className="py-3.5 px-4 font-medium text-right">Deadline</th>
                  <th className="py-3.5 px-5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80 text-sm">
                {filteredTasks.map((task) => {
                  const subHref = safeExternalHref(task.submissionUrl);
                  return (
                    <tr
                      key={task.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-5 max-w-xs">
                        <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {task.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 mt-0.5">
                          <span className={DOMAIN_ACCENT[task.domain]}>{task.domain}</span>
                          <span>·</span>
                          <span className={TASK_PRIORITY_TEXT[task.priority]}>{task.priority}</span>
                          {subHref && (
                            <>
                              <span>·</span>
                              <a
                                href={subHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[#4285F4] hover:underline inline-flex items-center gap-0.5"
                              >
                                Link <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {task.assigneeName}
                      </td>
                      <td className={`py-3.5 px-4 text-xs font-medium whitespace-nowrap ${TASK_STATUS_TEXT[task.status]}`}>
                        {task.status}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-800 dark:text-slate-200">
                        {task.progress}%
                      </td>
                      <td className={`py-3.5 px-4 text-xs font-medium whitespace-nowrap ${REVIEW_STATUS_TEXT[task.reviewStatus]}`}>
                        {task.reviewStatus}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatShortDate(task.deadline)}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setReviewTask(task);
                              setReviewFeedback(task.reviewFeedback);
                            }}
                            className="text-xs font-medium text-[#4285F4] hover:underline"
                          >
                            Review
                          </button>
                          <button
                            type="button"
                            onClick={() => openUpdateProgress(task)}
                            className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTask(task)}
                            className="p-1 text-slate-400 hover:text-[#EA4335]"
                            aria-label={`Delete ${task.title}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* ADMIN KANBAN BOARD VIEW */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
          {STATUS_COLUMNS.map((col) => {
            const colTasks = filteredTasks.filter((t) => t.status === col);
            return (
              <div
                key={col}
                className="bg-slate-100/70 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between px-1">
                  <span className={`text-xs font-semibold ${TASK_STATUS_TEXT[col]}`}>{col}</span>
                  <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                    {colTasks.length}
                  </span>
                </div>

                <div className="space-y-3">
                  {colTasks.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-400">No tasks</div>
                  ) : (
                    colTasks.map((task) => {
                      const subHref = safeExternalHref(task.submissionUrl);
                      return (
                        <div
                          key={task.id}
                          className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className={`font-semibold ${DOMAIN_ACCENT[task.domain]}`}>
                              {task.domain} · {task.priority}
                            </span>
                            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              {formatShortDate(task.deadline)}
                            </span>
                          </div>

                          <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                            {task.title}
                          </h4>

                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {task.assigneeName}
                          </div>

                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className={REVIEW_STATUS_TEXT[task.reviewStatus]}>
                                {task.reviewStatus}
                              </span>
                              <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                                {task.progress}%
                              </span>
                            </div>
                            <div className="w-full h-1 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#4285F4] rounded-full"
                                style={{ width: `${task.progress}%` }}
                              />
                            </div>
                          </div>

                          {subHref && (
                            <a
                              href={subHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] text-[#4285F4] hover:underline"
                            >
                              <span>Submission Link</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          )}

                          <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setReviewTask(task);
                                setReviewFeedback(task.reviewFeedback);
                              }}
                              className="text-xs font-medium text-[#4285F4] hover:underline"
                            >
                              Review
                            </button>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openUpdateProgress(task)}
                                className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                              >
                                Update
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteTask(task)}
                                className="text-slate-400 hover:text-[#EA4335]"
                                aria-label={`Delete ${task.title}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Assign Task (Admin) / Register & Submit Work (Core & Associate) Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                {isAdmin ? 'Assign New Deliverable' : 'Register & Submit My Work'}
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAssignTask} className="p-6 overflow-y-auto space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {isAdmin ? 'Task Title' : 'Work Title'}
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Build Campus Event Registration Landing Page"
                  className="w-full px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Description & Deliverables
                </label>
                <textarea
                  rows={3}
                  required
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className={`grid grid-cols-1 ${isAdmin ? 'sm:grid-cols-2' : ''} gap-3.5`}>
                {isAdmin && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Assign To Member
                    </label>
                    <select
                      required
                      value={newAssigneeId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setNewAssigneeId(id);
                        const chosen = members.find((m) => m.id === id);
                        if (chosen) setNewDomain(chosen.domain);
                      }}
                      className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                    >
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} ({m.domain})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Domain
                  </label>
                  <select
                    value={newDomain}
                    onChange={(e) => setNewDomain(e.target.value as Domain)}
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Priority
                  </label>
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value as TaskPriority)}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  >
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Target Date / Deadline
                  </label>
                  <input
                    type="date"
                    required
                    value={newDeadline}
                    onChange={(e) => setNewDeadline(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              {!isAdmin && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Current Status
                      </label>
                      <select
                        value={newStatus}
                        onChange={(e) => {
                          const st = e.target.value as TaskStatus;
                          setNewStatus(st);
                          if (st === 'Completed') setNewProgress(100);
                          else if (st === 'In Review') setNewProgress(90);
                          else if (st === 'Pending') setNewProgress(0);
                        }}
                        className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                      >
                        {STATUS_COLUMNS.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <label className="font-medium text-slate-700 dark:text-slate-300">
                          Completion Progress
                        </label>
                        <span className="font-mono tabular-nums text-[#4285F4] font-semibold">
                          {newProgress}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={newProgress}
                        onChange={(e) => setNewProgress(Number(e.target.value))}
                        className="w-full accent-[#4285F4] mt-2"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Submission Link (GitHub, Drive, Figma, Live Demo)
                    </label>
                    <input
                      type="url"
                      value={newSubmissionUrl}
                      onChange={(e) => setNewSubmissionUrl(e.target.value)}
                      placeholder="https://github.com/gdg-svrec/..."
                      className="w-full px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Progress Notes
                    </label>
                    <textarea
                      rows={2}
                      value={newProgressNote}
                      onChange={(e) => setNewProgressNote(e.target.value)}
                      placeholder="Summarize what you built or submitted for review..."
                      className="w-full px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </>
              )}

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
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[#4285F4] hover:bg-[#3367D6] text-white text-xs font-medium"
                >
                  {saving
                    ? isAdmin
                      ? 'Assigning...'
                      : 'Registering...'
                    : isAdmin
                      ? 'Assign Task'
                      : 'Register & Submit Work'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Update Progress Modal (Members for own tasks / Admins) */}
      {activeTask && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <div className="min-w-0 pr-3">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                  Update Progress
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {activeTask.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTask(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveProgress} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Workflow Status
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {STATUS_COLUMNS.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        setEditStatus(st);
                        if (st === 'Pending') setEditProgress(0);
                        if (st === 'In Progress' && editProgress === 0) setEditProgress(45);
                        if (st === 'In Review' && editProgress < 80) setEditProgress(90);
                        if (st === 'Completed') setEditProgress(100);
                      }}
                      className={`py-2 px-2.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                        editStatus === st
                          ? 'border-[#4285F4] bg-[#4285F4]/10 text-[#4285F4]'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <label className="font-medium text-slate-700 dark:text-slate-300">
                    Completion Percentage
                  </label>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {editProgress}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={editProgress}
                  onChange={(e) => setEditProgress(Number(e.target.value))}
                  className="w-full accent-[#4285F4]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Submission Link (GitHub / Google Drive / Figma)
                </label>
                <input
                  type="url"
                  value={editUrl}
                  onChange={(e) => setEditUrl(e.target.value)}
                  placeholder="https://github.com/gdg-svrec/..."
                  className="w-full px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Progress Notes / Blockers
                </label>
                <textarea
                  rows={3}
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  placeholder="Summarize what you completed or any assistance needed from the Lead..."
                  className="w-full px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveTask(null)}
                  className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[#4285F4] hover:bg-[#3367D6] text-white text-xs font-medium"
                >
                  {saving ? 'Saving...' : 'Save Progress'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Deliverable Review Modal */}
      {reviewTask && isAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Review Submission
              </h2>
              <button
                type="button"
                onClick={() => setReviewTask(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="space-y-1">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {reviewTask.title}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Assigned to {reviewTask.assigneeName} · Progress {reviewTask.progress}%
                </div>
              </div>

              {reviewTask.progressNote && (
                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300">
                  <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                    Member Notes
                  </div>
                  {reviewTask.progressNote}
                </div>
              )}

              {safeExternalHref(reviewTask.submissionUrl) && (
                <a
                  href={safeExternalHref(reviewTask.submissionUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4285F4] hover:underline"
                >
                  <span>Inspect Submitted Link</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Lead Review Feedback
                </label>
                <textarea
                  rows={3}
                  value={reviewFeedback}
                  onChange={(e) => setReviewFeedback(e.target.value)}
                  placeholder="Provide specific approval notes or requested revisions..."
                  className="w-full px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleReviewDecision('Needs Revision')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#EA4335]/40 text-[#EA4335] hover:bg-[#EA4335]/10 text-xs font-medium transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Needs Revision</span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleReviewDecision('Approved')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#34A853] hover:bg-[#2B8A44] text-white text-xs font-medium transition-colors"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Approve Deliverable</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
