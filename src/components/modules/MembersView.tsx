import React, { useEffect, useMemo, useState } from 'react';
import {
  ExternalLink,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import {
  DOMAIN_ACCENT,
  DOMAIN_LIST,
  getInitials,
  safeExternalHref,
} from '../../lib/format';
import type { AuthUser, Domain, Member, MemberTitle } from '../../types';

interface MembersViewProps {
  user: AuthUser | null;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

const TITLE_LIST: MemberTitle[] = [
  'Organizer',
  'Core Member',
  'Associate Team',
];

const TITLE_PLURAL_LABELS: Record<MemberTitle, string> = {
  Organizer: 'Organizers',
  'Core Member': 'Core Members',
  'Associate Team': 'Associate Team',
};

const DEPARTMENT_FILTERS = ['CSE', 'AI', 'ECE'] as const;
type DepartmentFilter = (typeof DEPARTMENT_FILTERS)[number] | 'All';

export function MembersView({ user, onNotify }: MembersViewProps) {
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState<DepartmentFilter>('All');
  const [titleFilter, setTitleFilter] = useState<MemberTitle | 'All'>('All');
  const [domainFilter, setDomainFilter] = useState<Domain | 'All'>('All');

  // Admin modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Member | null>(null);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'admin' | 'member'>('member');
  const [title, setTitle] = useState<MemberTitle>('Core Member');
  const [domain, setDomain] = useState<Domain>('Technical');
  const [department, setDepartment] = useState('CSE');
  const [year, setYear] = useState('3rd Year');
  const [githubUrl, setGithubUrl] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [bio, setBio] = useState('');

  const isAdmin = user?.role === 'admin';
  const existingAdmin = useMemo(
    () => members.find((m) => m.role === 'admin') ?? null,
    [members]
  );
  const canAssignAdmin = !existingAdmin || (editing !== null && existingAdmin.id === editing.id);

  async function loadMembers() {
    setLoading(true);
    try {
      const res = await apiRequest<{ members: Member[] }>('/api/members');
      setMembers(res.members.filter((m) => m.status === 'active'));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load directory.', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadMembers();
  }, [user?.id, user?.role]);

  const filtered = useMemo(() => {
    const tokens = search
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    return members.filter((m) => {
      const deptUpper = m.department.toUpperCase();
      if (deptFilter === 'CSE' && !deptUpper.includes('CSE') && deptUpper !== 'CSD') {
        return false;
      }
      if (
        deptFilter === 'AI' &&
        !deptUpper.includes('AI') &&
        deptUpper !== 'CSM'
      ) {
        return false;
      }
      if (deptFilter === 'ECE' && !deptUpper.includes('ECE')) {
        return false;
      }
      if (titleFilter !== 'All' && m.title !== titleFilter) return false;
      if (domainFilter !== 'All' && m.domain !== domainFilter) return false;
      if (tokens.length === 0) return true;

      const searchable = [
        m.name,
        m.role,
        m.role === 'admin' ? 'chapter admin' : '',
        m.title,
        m.domain,
        m.department,
      ]
        .join(' ')
        .toLowerCase();

      return tokens.every((token) => searchable.includes(token));
    });
  }, [members, search, deptFilter, titleFilter, domainFilter]);

  const hasActiveFilters =
    search.trim().length > 0 ||
    deptFilter !== 'All' ||
    titleFilter !== 'All' ||
    domainFilter !== 'All';

  function resetFilters() {
    setSearch('');
    setDeptFilter('All');
    setTitleFilter('All');
    setDomainFilter('All');
  }

  function openAddModal() {
    setEditing(null);
    setName('');
    setEmail('');
    setRole('member');
    setTitle('Core Member');
    setDomain('Technical');
    setDepartment('CSE');
    setYear('3rd Year');
    setGithubUrl('');
    setLinkedinUrl('');
    setBio('');
    setModalOpen(true);
  }

  function openEditModal(member: Member) {
    setEditing(member);
    setName(member.name);
    setEmail(member.email ?? '');
    setRole(member.role);
    setTitle(member.title);
    setDomain(member.domain);
    setDepartment(member.department);
    setYear(member.year);
    setGithubUrl(member.githubUrl);
    setLinkedinUrl(member.linkedinUrl);
    setBio(member.bio);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiRequest(`/api/members/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            name,
            role,
            title,
            domain,
            department,
            year,
            githubUrl,
            linkedinUrl,
            bio,
          }),
        });
        onNotify(`Updated ${name}'s profile.`);
      } else {
        await apiRequest('/api/members', {
          method: 'POST',
          body: JSON.stringify({
            name,
            email,
            role,
            title,
            domain,
            department,
            year,
            githubUrl,
            linkedinUrl,
            bio,
          }),
        });
        onNotify(`Added ${name} to GDG SVREC directory.`);
      }
      setModalOpen(false);
      await loadMembers();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save member.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleRemove(member: Member) {
    try {
      await apiRequest(`/api/members/${member.id}`, { method: 'DELETE' });
      onNotify(`Removed ${member.name} from directory.`);
      await loadMembers();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to remove member.', 'error');
    }
  }

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            GDG SVREC Members Directory
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Core team engineers, domain leads, and chapter organizers across SVR Engineering College, Nandyal.
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#4285F4] hover:bg-[#3367D6] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 self-start md:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Add Member</span>
          </button>
        )}
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search members by name, role, or domain"
              placeholder="Search members by name, role (Admin, Organizer, Core Member, Associate), or domain..."
              className="w-full pl-10 pr-9 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#4285F4]"
            />
            {search.length > 0 && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <select
            value={domainFilter}
            onChange={(e) => setDomainFilter(e.target.value as Domain | 'All')}
            aria-label="Filter by domain"
            className="px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#4285F4]"
          >
            <option value="All">All Domains</option>
            {DOMAIN_LIST.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            value={titleFilter}
            onChange={(e) => setTitleFilter(e.target.value as MemberTitle | 'All')}
            aria-label="Filter by role"
            className="px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#4285F4]"
          >
            <option value="All">All Roles</option>
            {TITLE_LIST.map((t) => (
              <option key={t} value={t}>
                {TITLE_PLURAL_LABELS[t]}
              </option>
            ))}
          </select>
        </div>

        {/* Team Tier, Department Filters & Live Count */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {(['All', ...TITLE_LIST] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => setTitleFilter(tier)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  titleFilter === tier
                    ? 'bg-[#4285F4] text-white'
                    : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tier === 'All' ? `All Members (${members.length})` : TITLE_PLURAL_LABELS[tier]}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {(['All', ...DEPARTMENT_FILTERS] as const).map((dept) => (
                <button
                  key={dept}
                  type="button"
                  onClick={() => setDeptFilter(dept)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    deptFilter === dept
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                      : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {dept === 'All' ? 'All Depts' : dept}
                </button>
              ))}
            </div>

            {!loading && (
              <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                Showing {filtered.length} of {members.length}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Members Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 animate-pulse">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-56 rounded-xl bg-slate-200 dark:bg-slate-800/60" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center space-y-3">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            No matching members found
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Adjust your search query, role, or domain filters to view the rest of the SVREC chapter team.
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Reset filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((member) => {
            const ghHref = safeExternalHref(member.githubUrl);
            const liHref = safeExternalHref(member.linkedinUrl);

            return (
              <article
                key={member.id}
                className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-4">
                  {/* Top identity row */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center font-display text-sm font-bold text-slate-800 dark:text-slate-100 shrink-0">
                        {getInitials(member.name)}
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {member.name}
                        </h3>
                        <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            {member.title}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className={`font-medium ${DOMAIN_ACCENT[member.domain]}`}>
                            {member.domain}
                          </span>
                        </div>
                      </div>
                    </div>

                    {isAdmin && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditModal(member)}
                          className="p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          aria-label={`Edit ${member.name}`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {member.id !== user?.id && (
                          <button
                            type="button"
                            onClick={() => handleRemove(member)}
                            className="p-1.5 rounded-md text-slate-400 hover:text-[#EA4335] hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            aria-label={`Remove ${member.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Metadata line (unboxed) */}
                  <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2">
                    <span>{member.department}</span>
                    <span aria-hidden="true">·</span>
                    <span>{member.year}</span>
                    {member.role === 'admin' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#4285F4] font-medium">Chapter Admin</span>
                      </>
                    )}
                  </div>

                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                    {member.bio}
                  </p>
                </div>

                {/* Footer: Task Completion Metric & Social Links */}
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500 dark:text-slate-400">
                      Deliverable Completion
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                      {member.tasksAssigned && member.tasksAssigned > 0
                        ? `${member.tasksCompleted}/${member.tasksAssigned} (${member.completionRate}%)`
                        : 'Executive Lead'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-4">
                      {ghHref && (
                        <a
                          href={ghHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-[#4285F4] transition-colors"
                        >
                          <span>GitHub</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {liHref && (
                        <a
                          href={liHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-[#4285F4] transition-colors"
                        >
                          <span>LinkedIn</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                    {member.email && (
                      <span className="font-mono text-[11px] text-slate-400 truncate max-w-[165px]">
                        {member.email}
                      </span>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Admin Add/Edit Member Modal */}
      {modalOpen && isAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                {editing ? `Edit Member — ${editing.name}` : 'Add GDG SVREC Member'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#4285F4]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    required={!editing}
                    disabled={Boolean(editing)}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 disabled:opacity-60 focus:outline-none focus:border-[#4285F4]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Chapter Role
                  </label>
                  <select
                    value={title}
                    onChange={(e) => setTitle(e.target.value as MemberTitle)}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  >
                    {TITLE_LIST.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Domain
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
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Access Level
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as 'admin' | 'member')}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  >
                    <option value="member">Member</option>
                    <option value="admin" disabled={!canAssignAdmin}>
                      {canAssignAdmin ? 'Admin' : 'Admin (Limit: 1)'}
                    </option>
                  </select>
                  {!canAssignAdmin && existingAdmin && (
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      Only 1 Admin allowed ({existingAdmin.name})
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Department
                  </label>
                  <input
                    type="text"
                    required
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Academic Year
                  </label>
                  <select
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  >
                    <option value="1st Year">1st Year</option>
                    <option value="2nd Year">2nd Year</option>
                    <option value="3rd Year">3rd Year</option>
                    <option value="4th Year">4th Year</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    GitHub URL
                  </label>
                  <input
                    type="url"
                    value={githubUrl}
                    onChange={(e) => setGithubUrl(e.target.value)}
                    placeholder="https://github.com/..."
                    className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    LinkedIn URL
                  </label>
                  <input
                    type="url"
                    value={linkedinUrl}
                    onChange={(e) => setLinkedinUrl(e.target.value)}
                    placeholder="https://linkedin.com/in/..."
                    className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Bio & Responsibilities
                </label>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[#4285F4] hover:bg-[#3367D6] text-white text-xs font-medium transition-colors"
                >
                  {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Member'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
