import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import {
  escapeCsvCell,
  hashPassword,
  sanitizeHttpUrl,
  store,
  verifyPassword,
} from './server/store.ts';
import type { StoredMember } from './server/store.ts';
import type {
  AdminAnalytics,
  AuthUser,
  CalendarCategory,
  Domain,
  Member,
  MemberTitle,
  OverviewResponse,
  ResourceCategory,
  ReviewStatus,
  TaskPriority,
  TaskStatus,
} from './src/types.ts';

const projectRoot = import.meta.dirname;

dotenv.config({ path: path.join(projectRoot, '.env') });

interface AuthedRequest extends Request {
  user?: StoredMember;
  authToken?: string;
}

const VALID_DOMAINS: Domain[] = ['Organizers', 'Technical', 'Social Media'];
const VALID_TITLES: MemberTitle[] = ['Organizer', 'Core Member', 'Associate Team'];
const VALID_TASK_STATUSES: TaskStatus[] = ['Pending', 'In Progress', 'In Review', 'Completed'];
const VALID_PRIORITIES: TaskPriority[] = ['High', 'Medium', 'Low'];
const VALID_REVIEWS: ReviewStatus[] = ['Pending Review', 'Approved', 'Needs Revision'];
const VALID_CAL_CATEGORIES: CalendarCategory[] = [
  'Workshops/Events',
  'Core Meetings',
  'Project Deadlines',
  'Hackathons/Milestones',
];
const VALID_RES_CATEGORIES: ResourceCategory[] = [
  'Brand Logos',
  'Slide Decks',
  'GitHub Repos',
  'Event Templates',
];

function trimStr(value: unknown, maxLen = 500): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function toAuthUser(member: StoredMember): AuthUser {
  return {
    id: member.id,
    name: member.name,
    email: member.email ?? '',
    role: member.role,
    title: member.title,
    domain: member.domain,
    department: member.department,
    year: member.year,
  };
}

function toPublicMember(member: StoredMember, includeEmail: boolean): Member {
  const state = store.getState();
  const memberTasks = state.tasks.filter((t) => t.assigneeId === member.id);
  const completedTasks = memberTasks.filter((t) => t.status === 'Completed').length;
  const completionRate =
    memberTasks.length > 0 ? Math.round((completedTasks / memberTasks.length) * 100) : 100;

  return {
    id: member.id,
    name: member.name,
    ...(includeEmail ? { email: member.email } : {}),
    role: member.role,
    title: member.title,
    domain: member.domain,
    department: member.department,
    year: member.year,
    linkedinUrl: member.linkedinUrl,
    githubUrl: member.githubUrl,
    bio: member.bio,
    status: member.status,
    joinedAt: member.joinedAt,
    tasksAssigned: memberTasks.length,
    tasksCompleted: completedTasks,
    completionRate,
  };
}

const SESSION_COOKIE_NAME = 'gdg_session';

function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) result[key] = decodeURIComponent(val);
  }
  return result;
}

function isSecureRequest(req: Request): boolean {
  const forwardedProto = req.headers['x-forwarded-proto'];
  if (typeof forwardedProto === 'string') {
    return forwardedProto.split(',')[0].trim() === 'https';
  }
  return req.secure;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const secure = isSecureRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'Max-Age=604800',
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const secure = isSecureRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice('Bearer '.length).trim();
    if (token.length > 0) return token;
  }
  const cookies = parseCookieHeader(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  return cookieToken && cookieToken.length > 0 ? cookieToken : null;
}

function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (token) {
    const member = store.resolveSession(token);
    if (member) {
      req.user = member;
      req.authToken = token;
    }
  }
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const member = store.resolveSession(token);
  if (!member) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  req.user = member;
  req.authToken = token;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (req.user?.role !== 'admin') {
      res.status(403).json({ error: 'Administrator privileges are required for this action.' });
      return;
    }
    next();
  });
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '1mb' }));

  // Basic security headers (iframe-safe)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // =========================================================================
  // AUTHENTICATION & ROLE SWITCHING ROUTES
  // =========================================================================

  app.get('/api/auth/me', optionalAuth, (req: AuthedRequest, res) => {
    if (!req.user) {
      res.json({ user: null, role: 'guest' });
      return;
    }
    res.json({ user: toAuthUser(req.user), role: req.user.role });
  });

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/i;

  app.post('/api/auth/login', (req, res) => {
    const email = trimStr(req.body?.email, 160).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    if (!EMAIL_RE.test(email)) {
      res.status(400).json({
        error: 'Please enter a valid email address.',
      });
      return;
    }

    const state = store.getState();
    const member = state.members.find((m) => (m.email ?? '').toLowerCase() === email);
    if (!member) {
      res.status(404).json({
        error:
          'No account found for this email yet. Please create an account on the Register tab first.',
      });
      return;
    }

    if (!verifyPassword(password, member.passwordHash)) {
      res.status(401).json({
        error: 'Incorrect password. Please check your password and try again.',
      });
      return;
    }

    // No approval/permission gate required for sign-in: ensure verified account is active
    if (member.status !== 'active') {
      member.status = 'active';
    }

    const token = store.createSession(member.id);
    setSessionCookie(req, res, token);
    store.logAudit({
      actorName: member.name,
      actorRole: member.role,
      action: 'Signed into GDG SVREC workspace',
      target: member.id,
      category: 'System',
    });
    store.commit();

    res.json({ token, user: toAuthUser(member) });
  });

  app.get('/api/auth/admin-slot', (_req, res) => {
    const state = store.getState();
    const realAdmin = state.members.find(
      (m) => m.role === 'admin' && m.status === 'active' && !m.placeholderAdmin
    );
    res.json({
      adminSlotAvailable: !realAdmin,
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const name = trimStr(req.body?.name, 100);
    const email = trimStr(req.body?.email, 160).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const requestedAdmin = req.body?.role === 'admin';
    const rawDomain = req.body?.domain as Domain | undefined;
    const domain: Domain = requestedAdmin
      ? 'Organizers'
      : rawDomain && VALID_DOMAINS.includes(rawDomain)
        ? rawDomain
        : 'Technical';
    const title: MemberTitle = requestedAdmin
      ? 'Organizer'
      : VALID_TITLES.includes(req.body?.title)
        ? (req.body.title as MemberTitle)
        : 'Associate Team';
    const department = trimStr(req.body?.department, 40) || 'CSE';
    const year = trimStr(req.body?.year, 24) || '2nd Year';
    const githubUrl = sanitizeHttpUrl(req.body?.githubUrl);
    const linkedinUrl = sanitizeHttpUrl(req.body?.linkedinUrl);
    const bio = trimStr(req.body?.bio, 400);

    if (!name || !email) {
      res.status(400).json({ error: 'Please provide your name and email address.' });
      return;
    }
    if (!EMAIL_RE.test(email)) {
      res.status(400).json({
        error: 'Please enter a valid email address.',
      });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }

    const state = store.getState();
    let assignedRole: 'admin' | 'member' = 'member';
    if (requestedAdmin) {
      const existingRealAdmin = state.members.find(
        (m) => m.role === 'admin' && m.status === 'active' && !m.placeholderAdmin
      );
      if (existingRealAdmin) {
        res.status(409).json({
          error: 'Only 1 member can be joined as Admin. An Admin account is already registered.',
        });
        return;
      }
      // Transfer the single Admin seat from any unconfigured placeholder seeded admin
      for (const m of state.members) {
        if (m.role === 'admin') {
          m.role = 'member';
          m.placeholderAdmin = false;
        }
      }
      assignedRole = 'admin';
    }

    if (state.members.some((m) => (m.email ?? '').toLowerCase() === email)) {
      res.status(409).json({
        error: 'An account with this email already exists. Please sign in instead.',
      });
      return;
    }

    const newMember: StoredMember = {
      id: `mem-${crypto.randomUUID().slice(0, 8)}`,
      name,
      email,
      role: assignedRole,
      title,
      domain: assignedRole === 'admin' ? 'Organizers' : domain,
      department,
      year,
      linkedinUrl,
      githubUrl,
      bio: bio || `${title} member in the ${domain} track at GDG on Campus SVREC.`,
      status: 'active',
      joinedAt: new Date().toISOString().slice(0, 10),
      passwordHash: hashPassword(password),
      placeholderAdmin: false,
    };

    state.members.push(newMember);
    const token = store.createSession(newMember.id);
    setSessionCookie(req, res, token);
    store.logAudit({
      actorName: name,
      actorRole: assignedRole,
      action: `Registered account (${email}) as ${assignedRole === 'admin' ? 'Admin (Organizer)' : title} · ${newMember.domain} · ${department} (${year})`,
      target: newMember.id,
      category: 'Member',
    });
    store.commit();

    res.status(201).json({
      token,
      user: toAuthUser(newMember),
      message: `Welcome to GDG SVREC, ${name}! Your account is active and signed in.`,
    });
  });

  app.post('/api/auth/logout', optionalAuth, (req: AuthedRequest, res) => {
    if (req.authToken) {
      store.revokeSession(req.authToken);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // =========================================================================
  // EXECUTIVE OVERVIEW & ANNOUNCEMENTS
  // =========================================================================

  app.get('/api/overview', optionalAuth, (req: AuthedRequest, res) => {
    const state = store.getState();
    const activeMembers = state.members.filter((m) => m.status === 'active');
    const pendingApprovals = state.members.filter((m) => m.status === 'pending').length;

    const totalTasks = state.tasks.length;
    const completedTasks = state.tasks.filter((t) => t.status === 'Completed').length;
    const activeTasks = state.tasks.filter((t) => t.status !== 'Completed').length;
    const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    const todayIso = new Date().toISOString().slice(0, 10);
    const upcomingEventsList = [...state.events]
      .filter((e) => e.date >= todayIso)
      .sort((a, b) => a.date.localeCompare(b.date));
    const nextRawEvent = upcomingEventsList[0] ?? state.events[0] ?? null;

    const nextEvent = nextRawEvent
      ? {
          id: nextRawEvent.id,
          title: nextRawEvent.title,
          tagline: nextRawEvent.tagline,
          date: nextRawEvent.date,
          startTime: nextRawEvent.startTime,
          endTime: nextRawEvent.endTime,
          venue: nextRawEvent.venue,
          domain: nextRawEvent.domain,
          speakerName: nextRawEvent.speakerName,
          speakerRole: nextRawEvent.speakerRole,
          description: nextRawEvent.description,
          coverImage: nextRawEvent.coverImage,
          capacity: nextRawEvent.capacity,
          rsvpCount: nextRawEvent.rsvpCount,
          hasRsvped: req.user
            ? nextRawEvent.rsvps.some(
                (r) => r.memberId === req.user?.id || r.email === req.user?.email
              )
            : false,
          schedule: nextRawEvent.schedule,
        }
      : null;

    const upcomingMeetings = state.calendar.filter(
      (c) => c.category === 'Core Meetings' && c.date >= todayIso
    ).length;

    const upcomingCalendar = [...state.calendar]
      .filter((c) => c.date >= todayIso)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 5);

    const recentMeetings = [...state.meetings]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 2);

    const payload: OverviewResponse = {
      stats: {
        totalMembers: activeMembers.length,
        activeTasks: req.user ? activeTasks : 0,
        completionRate: req.user ? completionRate : 0,
        upcomingMeetings: req.user ? upcomingMeetings : 0,
        upcomingEvents: upcomingEventsList.length,
        pendingApprovals: req.user?.role === 'admin' ? pendingApprovals : 0,
      },
      nextEvent,
      announcements: state.announcements,
      upcomingCalendar: req.user ? upcomingCalendar : [],
      recentMeetings: req.user ? recentMeetings : [],
    };

    res.json(payload);
  });

  app.post('/api/announcements', requireAdmin, (req: AuthedRequest, res) => {
    const title = trimStr(req.body?.title, 120);
    const message = trimStr(req.body?.message, 400);
    const priority = req.body?.priority === 'Important' ? 'Important' : 'General';

    if (!title || !message) {
      res.status(400).json({ error: 'Announcement title and message are required.' });
      return;
    }

    const item = {
      id: `ann-${crypto.randomUUID().slice(0, 8)}`,
      title,
      message,
      priority,
      pinnedBy: req.user!.name,
      createdAt: new Date().toISOString(),
    } as const;

    store.getState().announcements.unshift(item);
    store.logAudit({
      actorName: req.user!.name,
      actorRole: 'admin',
      action: `Pinned announcement '${title}'`,
      target: item.id,
      category: 'System',
    });
    store.commit();
    res.status(201).json(item);
  });

  app.delete('/api/announcements/:id', requireAdmin, (req: AuthedRequest, res) => {
    const state = store.getState();
    const index = state.announcements.findIndex((a) => a.id === req.params.id);
    if (index === -1) {
      res.status(404).json({ error: 'Announcement not found.' });
      return;
    }
    const [removed] = state.announcements.splice(index, 1);
    store.logAudit({
      actorName: req.user!.name,
      actorRole: 'admin',
      action: `Removed announcement '${removed.title}'`,
      target: removed.id,
      category: 'System',
    });
    store.commit();
    res.json({ ok: true });
  });

  // =========================================================================
  // MEMBERS DIRECTORY (Public Read Active / Admin Full CRUD)
  // =========================================================================

  app.get('/api/members', optionalAuth, (req: AuthedRequest, res) => {
    const state = store.getState();
    const isAdmin = req.user?.role === 'admin';
    const isAuthed = Boolean(req.user);

    const visible = state.members
      .filter((m) => (isAdmin ? true : m.status === 'active'))
      .map((m) => toPublicMember(m, isAuthed));

    res.json({ members: visible });
  });

  app.post('/api/members', requireAdmin, (req: AuthedRequest, res) => {
    const name = trimStr(req.body?.name, 100);
    const email = trimStr(req.body?.email, 160).toLowerCase();
    const role = req.body?.role === 'admin' ? 'admin' : 'member';
    const title = VALID_TITLES.includes(req.body?.title)
      ? (req.body.title as MemberTitle)
      : 'Core Member';
    const domain = VALID_DOMAINS.includes(req.body?.domain)
      ? (req.body.domain as Domain)
      : 'Technical';
    const department = trimStr(req.body?.department, 40) || 'CSE';
    const year = trimStr(req.body?.year, 24) || '3rd Year';
    const linkedinUrl = sanitizeHttpUrl(req.body?.linkedinUrl);
    const githubUrl = sanitizeHttpUrl(req.body?.githubUrl);
    const bio = trimStr(req.body?.bio, 400);
    const initialPassword =
      typeof req.body?.password === 'string' && req.body.password.length >= 8
        ? req.body.password
        : process.env.MEMBER_DEMO_PASSWORD?.trim() || crypto.randomBytes(24).toString('hex');

    if (!name || !email || !email.includes('@')) {
      res.status(400).json({ error: 'Member name and valid email are required.' });
      return;
    }

    const state = store.getState();
    if (role === 'admin') {
      const existingAdmin = state.members.find((m) => m.role === 'admin' && m.status === 'active');
      if (existingAdmin) {
        res.status(409).json({
          error: `Only 1 member can be joined as Admin. ${existingAdmin.name} is already the active Admin.`,
        });
        return;
      }
    }
    if (state.members.some((m) => (m.email ?? '').toLowerCase() === email)) {
      res.status(409).json({ error: 'A member with this email already exists.' });
      return;
    }

    const created: StoredMember = {
      id: `mem-${crypto.randomUUID().slice(0, 8)}`,
      name,
      email,
      role,
      title,
      domain,
      department,
      year,
      linkedinUrl,
      githubUrl,
      bio: bio || `${title} contributing to ${domain} initiatives at GDG SVREC.`,
      status: 'active',
      joinedAt: new Date().toISOString().slice(0, 10),
      passwordHash: hashPassword(initialPassword),
    };

    state.members.push(created);
    store.logAudit({
      actorName: req.user!.name,
      actorRole: 'admin',
      action: `Added member ${name} (${title}, ${domain})`,
      target: created.id,
      category: 'Member',
    });
    store.commit();

    res.status(201).json({ member: toPublicMember(created, true) });
  });

  app.put('/api/members/:id', requireAdmin, (req: AuthedRequest, res) => {
    const state = store.getState();
    const member = state.members.find((m) => m.id === req.params.id);
    if (!member) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }

    const name = trimStr(req.body?.name, 100);
    if (name) member.name = name;

    if (req.body?.role === 'admin' || req.body?.role === 'member') {
      if (req.body.role === 'admin' && member.role !== 'admin') {
        const existingAdmin = state.members.find(
          (m) => m.role === 'admin' && m.status === 'active' && m.id !== member.id
        );
        if (existingAdmin) {
          res.status(409).json({
            error: `Only 1 member can be Admin. ${existingAdmin.name} is already the active Admin.`,
          });
          return;
        }
      }
      member.role = req.body.role;
    }
    if (VALID_TITLES.includes(req.body?.title)) {
      member.title = req.body.title;
    }
    if (VALID_DOMAINS.includes(req.body?.domain)) {
      member.domain = req.body.domain;
    }
    if (typeof req.body?.department === 'string' && req.body.department.trim()) {
      member.department = trimStr(req.body.department, 40);
    }
    if (typeof req.body?.year === 'string' && req.body.year.trim()) {
      member.year = trimStr(req.body.year, 24);
    }
    if (typeof req.body?.linkedinUrl === 'string') {
      member.linkedinUrl = sanitizeHttpUrl(req.body.linkedinUrl);
    }
    if (typeof req.body?.githubUrl === 'string') {
      member.githubUrl = sanitizeHttpUrl(req.body.githubUrl);
    }
    if (typeof req.body?.bio === 'string') {
      member.bio = trimStr(req.body.bio, 400);
    }

    store.logAudit({
      actorName: req.user!.name,
      actorRole: 'admin',
      action: `Updated profile and permissions for ${member.name} (${member.role} · ${member.domain})`,
      target: member.id,
      category: 'Member',
    });
    store.commit();

    res.json({ member: toPublicMember(member, true) });
  });

  app.patch('/api/members/:id/role', requireAdmin, (req: AuthedRequest, res) => {
    const state = store.getState();
    const member = state.members.find((m) => m.id === req.params.id);
    if (!member) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }

    const nextTitle = req.body?.title as MemberTitle;
    if (!VALID_TITLES.includes(nextTitle)) {
      res.status(400).json({
        error: 'Role must be Organizer, Core Member, or Associate Team.',
      });
      return;
    }

    const previousTitle = member.title;
    if (previousTitle === nextTitle) {
      res.json({ member: toPublicMember(member, true) });
      return;
    }

    member.title = nextTitle;
    store.logAudit({
      actorName: req.user!.name,
      actorRole: 'admin',
      action: `Updated member role for ${member.name}: ${previousTitle} → ${nextTitle}`,
      target: member.id,
      category: 'Member',
    });
    store.commit();

    res.json({ member: toPublicMember(member, true) });
  });

  app.patch('/api/members/:id/approve', requireAdmin, (req: AuthedRequest, res) => {
    const state = store.getState();
    const member = state.members.find((m) => m.id === req.params.id);
    if (!member) {
      res.status(404).json({ error: 'Member request not found.' });
      return;
    }

    const approve = req.body?.approve !== false;
    if (approve) {
      if (
        member.role === 'admin' &&
        state.members.some((m) => m.role === 'admin' && m.status === 'active' && m.id !== member.id)
      ) {
        member.role = 'member';
      }
      member.status = 'active';
      store.logAudit({
        actorName: req.user!.name,
        actorRole: 'admin',
        action: `Approved membership registration for ${member.name}`,
        target: member.id,
        category: 'Member',
      });
      store.commit();
      res.json({ member: toPublicMember(member, true) });
      return;
    }

    state.members = state.members.filter((m) => m.id !== member.id);
    store.logAudit({
      actorName: req.user!.name,
      actorRole: 'admin',
      action: `Declined membership registration for ${member.name}`,
      target: member.id,
      category: 'Member',
    });
    store.commit();
    res.json({ ok: true });
  });

  app.delete('/api/members/:id', requireAdmin, (req: AuthedRequest, res) => {
    const state = store.getState();
    if (req.user?.id === req.params.id) {
      res.status(400).json({ error: 'You cannot remove your own active Admin account.' });
      return;
    }
    const index = state.members.findIndex((m) => m.id === req.params.id);
    if (index === -1) {
      res.status(404).json({ error: 'Member not found.' });
      return;
    }
    const [removed] = state.members.splice(index, 1);
    state.sessions = state.sessions.filter((s) => s.memberId !== removed.id);
    store.logAudit({
      actorName: req.user!.name,
      actorRole: 'admin',
      action: `Removed member ${removed.name} from directory`,
      target: removed.id,
      category: 'Member',
    });
    store.commit();
    res.json({ ok: true });
  });

  // =========================================================================
  // WORK & TASK ASSIGNMENT HUB (Strict RBAC + Ownership Check)
  // =========================================================================

  app.get('/api/tasks', requireAuth, (req: AuthedRequest, res) => {
    const state = store.getState();
    const isAdmin = req.user!.role === 'admin';

    const list = state.tasks
      .filter((t) => (isAdmin ? true : t.assigneeId === req.user!.id))
      .map((t) => {
        const assignee = state.members.find((m) => m.id === t.assigneeId);
        return {
          ...t,
          assigneeName: assignee?.name ?? 'Unassigned',
          assigneeDomain: assignee?.domain ?? t.domain,
        };
      });

    res.json({ tasks: list });
  });

  app.post('/api/tasks', requireAuth, (req: AuthedRequest, res) => {
    const isAdmin = req.user!.role === 'admin';
    const title = trimStr(req.body?.title, 160);
    const description = trimStr(req.body?.description, 1000);
    const domain = VALID_DOMAINS.includes(req.body?.domain)
      ? (req.body.domain as Domain)
      : req.user!.domain;
    // Admins can assign to any member; Core/Associate members can only register their own work
    const assigneeId = isAdmin ? trimStr(req.body?.assigneeId, 64) : req.user!.id;
    const priority = VALID_PRIORITIES.includes(req.body?.priority)
      ? (req.body.priority as TaskPriority)
      : 'Medium';
    const deadline = trimStr(req.body?.deadline, 20);
    const status: TaskStatus = VALID_TASK_STATUSES.includes(req.body?.status)
      ? (req.body.status as TaskStatus)
      : 'Pending';
    const rawProgress = Number(req.body?.progress);
    const progress = Number.isFinite(rawProgress)
      ? Math.max(0, Math.min(100, Math.round(rawProgress)))
      : status === 'Completed'
        ? 100
        : status === 'In Review'
          ? 85
          : status === 'In Progress'
            ? 40
            : 0;
    const submissionUrl = sanitizeHttpUrl(req.body?.submissionUrl);
    const progressNote = trimStr(req.body?.progressNote, 800);

    if (!title || !assigneeId || !deadline) {
      res.status(400).json({ error: 'Work title, assignee, and deadline are required.' });
      return;
    }

    const state = store.getState();
    const assignee = state.members.find((m) => m.id === assigneeId && m.status === 'active');
    if (!assignee) {
      res.status(400).json({ error: 'Selected assignee must be an active GDG member.' });
      return;
    }

    const now = new Date().toISOString();
    const created = {
      id: `task-${crypto.randomUUID().slice(0, 8)}`,
      title,
      description,
      domain,
      assigneeId,
      priority,
      status,
      progress,
      deadline,
      submissionUrl,
      progressNote,
      reviewStatus: 'Pending Review' as ReviewStatus,
      reviewFeedback: '',
      createdBy: req.user!.name,
      createdAt: now,
      updatedAt: now,
    };

    state.tasks.unshift(created);
    store.logAudit({
      actorName: req.user!.name,
      actorRole: req.user!.role,
      action: isAdmin
        ? `Assigned '${title}' to ${assignee.name} (${domain})`
        : `Registered own work '${title}' (${status} · ${domain})`,
      target: created.id,
      category: 'Task',
    });
    store.commit();

    res.status(201).json({
      task: {
        ...created,
        assigneeName: assignee.name,
        assigneeDomain: assignee.domain,
      },
    });
  });

  app.patch('/api/tasks/:id', requireAuth, (req: AuthedRequest, res) => {
    const state = store.getState();
    const task = state.tasks.find((t) => t.id === req.params.id);
    if (!task) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }

    const isAdmin = req.user!.role === 'admin';
    const isOwner = task.assigneeId === req.user!.id;

    // Strict ownership boundary: members can ONLY update their own assigned tasks
    if (!isAdmin && !isOwner) {
      res.status(403).json({
        error: 'Access denied. Members can only update tasks assigned directly to them.',
      });
      return;
    }

    // Fields both owner & admin can update
    if (VALID_TASK_STATUSES.includes(req.body?.status)) {
      task.status = req.body.status;
      if (task.status === 'Completed' && typeof req.body?.progress !== 'number') {
        task.progress = 100;
      }
      if (task.status === 'Pending' && typeof req.body?.progress !== 'number') {
        task.progress = 0;
      }
    }

    if (typeof req.body?.progress === 'number' && Number.isFinite(req.body.progress)) {
      task.progress = Math.max(0, Math.min(100, Math.round(req.body.progress)));
    }

    if (typeof req.body?.progressNote === 'string') {
      task.progressNote = trimStr(req.body.progressNote, 800);
    }

    if (typeof req.body?.submissionUrl === 'string') {
      const rawUrl = req.body.submissionUrl.trim();
      if (rawUrl === '') {
        task.submissionUrl = '';
      } else {
        const cleanUrl = sanitizeHttpUrl(rawUrl);
        if (!cleanUrl) {
          res.status(400).json({ error: 'Submission link must be a valid http:// or https:// URL.' });
          return;
        }
        task.submissionUrl = cleanUrl;
      }
    }

    // Admin-only editable fields
    if (isAdmin) {
      if (typeof req.body?.title === 'string' && req.body.title.trim()) {
        task.title = trimStr(req.body.title, 160);
      }
      if (typeof req.body?.description === 'string') {
        task.description = trimStr(req.body.description, 1000);
      }
      if (VALID_DOMAINS.includes(req.body?.domain)) {
        task.domain = req.body.domain;
      }
      if (VALID_PRIORITIES.includes(req.body?.priority)) {
        task.priority = req.body.priority;
      }
      if (typeof req.body?.deadline === 'string' && req.body.deadline.trim()) {
        task.deadline = trimStr(req.body.deadline, 20);
      }
      if (typeof req.body?.assigneeId === 'string' && req.body.assigneeId.trim()) {
        const validMember = state.members.find(
          (m) => m.id === req.body.assigneeId && m.status === 'active'
        );
        if (validMember) {
          task.assigneeId = validMember.id;
        }
      }
    }

    task.updatedAt = new Date().toISOString();

    store.logAudit({
      actorName: req.user!.name,
      actorRole: req.user!.role,
      action: `Updated '${task.title}' to ${task.status} (${task.progress}%)`,
      target: task.id,
      category: 'Task',
    });
    store.commit();

    const assignee = state.members.find((m) => m.id === task.assigneeId);
    res.json({
      task: {
        ...task,
        assigneeName: assignee?.name ?? 'Unassigned',
        assigneeDomain: assignee?.domain ?? task.domain,
      },
    });
  });

  app.patch('/api/tasks/:id/review', requireAdmin, (req: AuthedRequest, res) => {
    const state = store.getState();
    const task = state.tasks.find((t) => t.id === req.params.id);
    if (!task) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }

    const reviewStatus = req.body?.reviewStatus as ReviewStatus;
    if (!VALID_REVIEWS.includes(reviewStatus)) {
      res.status(400).json({ error: 'Invalid review status.' });
      return;
    }

    task.reviewStatus = reviewStatus;
    task.reviewFeedback = trimStr(req.body?.reviewFeedback, 500);
    if (reviewStatus === 'Approved') {
      task.status = 'Completed';
      task.progress = 100;
    } else if (reviewStatus === 'Needs Revision' && task.status === 'Completed') {
      task.status = 'In Progress';
    }
    task.updatedAt = new Date().toISOString();

    store.logAudit({
      actorName: req.user!.name,
      actorRole: 'admin',
      action: `Marked '${task.title}' as ${reviewStatus}`,
      target: task.id,
      category: 'Task',
    });
    store.commit();

    const assignee = state.members.find((m) => m.id === task.assigneeId);
    res.json({
      task: {
        ...task,
        assigneeName: assignee?.name ?? 'Unassigned',
        assigneeDomain: assignee?.domain ?? task.domain,
      },
    });
  });

  app.delete('/api/tasks/:id', requireAdmin, (req: AuthedRequest, res) => {
    const state = store.getState();
    const index = state.tasks.findIndex((t) => t.id === req.params.id);
    if (index === -1) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    const [removed] = state.tasks.splice(index, 1);
    store.logAudit({
      actorName: req.user!.name,
      actorRole: 'admin',
      action: `Deleted task '${removed.title}'`,
      target: removed.id,
      category: 'Task',
    });
    store.commit();
    res.json({ ok: true });
  });

  // =========================================================================
  // MEETING SUMMARIES & MINUTES (Members Read-Only / Admins CRUD)
  // =========================================================================

  app.get('/api/meetings', requireAuth, (_req, res) => {
    const meetings = [...store.getState().meetings].sort((a, b) =>
      b.date.localeCompare(a.date)
    );
    res.json({ meetings });
  });

  app.post('/api/meetings', requireAdmin, (req: AuthedRequest, res) => {
    const title = trimStr(req.body?.title, 180);
    const date = trimStr(req.body?.date, 20);
    const time = trimStr(req.body?.time, 30) || '16:00 IST';
    const location = trimStr(req.body?.location, 140) || 'SVREC Innovation Lab';
    const toList = (val: unknown): string[] =>
      Array.isArray(val)
        ? val.map((x) => trimStr(x, 300)).filter(Boolean)
        : [];

    if (!title || !date) {
      res.status(400).json({ error: 'Meeting title and date are required.' });
      return;
    }

    const created = {
      id: `mtg-${crypto.randomUUID().slice(0, 8)}`,
      title,
      date,
      time,
      location,
      attendees: toList(req.body?.attendees),
      discussionPoints: toList(req.body?.discussionPoints),
      decisionsMade: toList(req.body?.decisionsMade),
      actionItems: toList(req.body?.actionItems),
      createdBy: req.user!.name,
      updatedAt: new Date().toISOString(),
    };

    store.getState().meetings.unshift(created);
    store.logAudit({
      actorName: req.user!.name,
      actorRole: 'admin',
      action: `Published meeting summary '${title}'`,
      target: created.id,
      category: 'Meeting',
    });
    store.commit();
    res.status(201).json({ meeting: created });
  });

  app.put('/api/meetings/:id', requireAdmin, (req: AuthedRequest, res) => {
    const meeting = store.getState().meetings.find((m) => m.id === req.params.id);
    if (!meeting) {
      res.status(404).json({ error: 'Meeting summary not found.' });
      return;
    }

    const toList = (val: unknown): string[] =>
      Array.isArray(val)
        ? val.map((x) => trimStr(x, 300)).filter(Boolean)
        : [];

    if (typeof req.body?.title === 'string' && req.body.title.trim()) {
      meeting.title = trimStr(req.body.title, 180);
    }
    if (typeof req.body?.date === 'string' && req.body.date.trim()) {
      meeting.date = trimStr(req.body.date, 20);
    }
    if (typeof req.body?.time === 'string') {
      meeting.time = trimStr(req.body.time, 30);
    }
    if (typeof req.body?.location === 'string') {
      meeting.location = trimStr(req.body.location, 140);
    }
    if (Array.isArray(req.body?.attendees)) meeting.attendees = toList(req.body.attendees);
    if (Array.isArray(req.body?.discussionPoints))
      meeting.discussionPoints = toList(req.body.discussionPoints);
    if (Array.isArray(req.body?.decisionsMade))
      meeting.decisionsMade = toList(req.body.decisionsMade);
    if (Array.isArray(req.body?.actionItems))
      meeting.actionItems = toList(req.body.actionItems);
    meeting.updatedAt = new Date().toISOString();

    store.logAudit({
      actorName: req.user!.name,
      actorRole: 'admin',
      action: `Updated meeting summary '${meeting.title}'`,
      target: meeting.id,
      category: 'Meeting',
    });
    store.commit();
    res.json({ meeting });
  });

  app.delete('/api/meetings/:id', requireAdmin, (req: AuthedRequest, res) => {
    const state = store.getState();
    const index = state.meetings.findIndex((m) => m.id === req.params.id);
    if (index === -1) {
      res.status(404).json({ error: 'Meeting summary not found.' });
      return;
    }
    const [removed] = state.meetings.splice(index, 1);
    store.logAudit({
      actorName: req.user!.name,
      actorRole: 'admin',
      action: `Deleted meeting summary '${removed.title}'`,
      target: removed.id,
      category: 'Meeting',
    });
    store.commit();
    res.json({ ok: true });
  });

  // =========================================================================
  // YEARLY CALENDAR (Members Read-Only / Admins CRUD)
  // =========================================================================

  app.get('/api/calendar', requireAuth, (_req, res) => {
    const items = [...store.getState().calendar].sort((a, b) =>
      a.date.localeCompare(b.date)
    );
    res.json({ items });
  });

  app.post('/api/calendar', requireAdmin, (req: AuthedRequest, res) => {
    const title = trimStr(req.body?.title, 160);
    const date = trimStr(req.body?.date, 20);
    const time = trimStr(req.body?.time, 30) || '10:00 IST';
    const category = VALID_CAL_CATEGORIES.includes(req.body?.category)
      ? (req.body.category as CalendarCategory)
      : 'Workshops/Events';
    const location = trimStr(req.body?.location, 140) || 'SVREC Campus, Nandyal';
    const description = trimStr(req.body?.description, 600);
    const lead = trimStr(req.body?.lead, 100) || req.user!.name;

    if (!title || !date) {
      res.status(400).json({ error: 'Title and date are required.' });
      return;
    }

    const item = {
      id: `cal-${crypto.randomUUID().slice(0, 8)}`,
      title,
      date,
      time,
      category,
      location,
      description,
      lead,
    };

    store.getState().calendar.push(item);
    store.logAudit({
      actorName: req.user!.name,
      actorRole: 'admin',
      action: `Added calendar milestone '${title}' on ${date}`,
      target: item.id,
      category: 'Calendar',
    });
    store.commit();
    res.status(201).json({ item });
  });

  app.put('/api/calendar/:id', requireAdmin, (req: AuthedRequest, res) => {
    const item = store.getState().calendar.find((c) => c.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Calendar entry not found.' });
      return;
    }
    if (typeof req.body?.title === 'string' && req.body.title.trim()) {
      item.title = trimStr(req.body.title, 160);
    }
    if (typeof req.body?.date === 'string' && req.body.date.trim()) {
      item.date = trimStr(req.body.date, 20);
    }
    if (typeof req.body?.time === 'string') item.time = trimStr(req.body.time, 30);
    if (VALID_CAL_CATEGORIES.includes(req.body?.category)) item.category = req.body.category;
    if (typeof req.body?.location === 'string') item.location = trimStr(req.body.location, 140);
    if (typeof req.body?.description === 'string')
      item.description = trimStr(req.body.description, 600);
    if (typeof req.body?.lead === 'string') item.lead = trimStr(req.body.lead, 100);

    store.logAudit({
      actorName: req.user!.name,
      actorRole: 'admin',
      action: `Updated calendar entry '${item.title}' (${item.date})`,
      target: item.id,
      category: 'Calendar',
    });
    store.commit();
    res.json({ item });
  });

  app.delete('/api/calendar/:id', requireAdmin, (req: AuthedRequest, res) => {
    const state = store.getState();
    const index = state.calendar.findIndex((c) => c.id === req.params.id);
    if (index === -1) {
      res.status(404).json({ error: 'Calendar entry not found.' });
      return;
    }
    const [removed] = state.calendar.splice(index, 1);
    store.logAudit({
      actorName: req.user!.name,
      actorRole: 'admin',
      action: `Removed calendar entry '${removed.title}'`,
      target: removed.id,
      category: 'Calendar',
    });
    store.commit();
    res.json({ ok: true });
  });

  // =========================================================================
  // UPCOMING EVENTS & RSVP (Public Read + RSVP / Admin CRUD)
  // =========================================================================

  app.get('/api/events', optionalAuth, (req: AuthedRequest, res) => {
    const events = [...store.getState().events]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((e) => ({
        id: e.id,
        title: e.title,
        tagline: e.tagline,
        date: e.date,
        startTime: e.startTime,
        endTime: e.endTime,
        venue: e.venue,
        domain: e.domain,
        speakerName: e.speakerName,
        speakerRole: e.speakerRole,
        description: e.description,
        coverImage: e.coverImage,
        capacity: e.capacity,
        rsvpCount: e.rsvpCount,
        hasRsvped: req.user
          ? e.rsvps.some((r) => r.memberId === req.user?.id || r.email === req.user?.email)
          : false,
        schedule: e.schedule,
      }));
    res.json({ events });
  });

  app.post('/api/events', requireAdmin, (req: AuthedRequest, res) => {
    const title = trimStr(req.body?.title, 160);
    const tagline = trimStr(req.body?.tagline, 240);
    const date = trimStr(req.body?.date, 20);
    const startTime = trimStr(req.body?.startTime, 30) || '10:00 IST';
    const endTime = trimStr(req.body?.endTime, 30) || '16:00 IST';
    const venue = trimStr(req.body?.venue, 160) || 'SVR Innovation Auditorium, SVREC, Nandyal';
    const domain = VALID_DOMAINS.includes(req.body?.domain)
      ? (req.body.domain as Domain)
      : 'Technical';
    const speakerName = trimStr(req.body?.speakerName, 120) || req.user!.name;
    const speakerRole = trimStr(req.body?.speakerRole, 140) || 'GDG on Campus SVREC';
    const description = trimStr(req.body?.description, 1200);
    const capacity = Math.max(10, Math.min(2000, Number(req.body?.capacity) || 120));
    const schedule = Array.isArray(req.body?.schedule)
      ? req.body.schedule
          .map((s: Record<string, unknown>) => ({
            time: trimStr(s?.time, 40),
            title: trimStr(s?.title, 140),
            speaker: trimStr(s?.speaker, 100),
          }))
          .filter((s: { time: string; title: string }) => s.time && s.title)
      : [];

    if (!title || !date) {
      res.status(400).json({ error: 'Event title and date are required.' });
      return;
    }

    const coverImage =
      domain === 'Technical'
        ? '/src/assets/images/event_ai_summit_1795709098132.jpg'
        : domain === 'Social Media'
          ? '/src/assets/images/event_android_jam_1795709098132.jpg'
          : '/src/assets/images/event_hackathon_night_1795709098217.jpg';

    const created = {
      id: `evt-${crypto.randomUUID().slice(0, 8)}`,
      title,
      tagline: tagline || `Campus developer session hosted by GDG SVREC ${domain} track.`,
      date,
      startTime,
      endTime,
      venue,
      domain,
      speakerName,
      speakerRole,
      description,
      coverImage,
      capacity,
      rsvpCount: 1,
      schedule,
      rsvps: [
        {
          id: `rsvp-${crypto.randomUUID().slice(0, 8)}`,
          name: req.user!.name,
          email: req.user!.email ?? '',
          department: req.user!.department,
          memberId: req.user!.id,
          registeredAt: new Date().toISOString(),
        },
      ],
    };

    store.getState().events.push(created);
    store.logAudit({
      actorName: req.user!.name,
      actorRole: 'admin',
      action: `Published campus event '${title}' (${date})`,
      target: created.id,
      category: 'Event',
    });
    store.commit();

    res.status(201).json({ event: created });
  });

  app.delete('/api/events/:id', requireAdmin, (req: AuthedRequest, res) => {
    const state = store.getState();
    const index = state.events.findIndex((e) => e.id === req.params.id);
    if (index === -1) {
      res.status(404).json({ error: 'Event not found.' });
      return;
    }
    const [removed] = state.events.splice(index, 1);
    store.logAudit({
      actorName: req.user!.name,
      actorRole: 'admin',
      action: `Removed event '${removed.title}'`,
      target: removed.id,
      category: 'Event',
    });
    store.commit();
    res.json({ ok: true });
  });

  app.post('/api/events/:id/rsvp', optionalAuth, (req: AuthedRequest, res) => {
    const event = store.getState().events.find((e) => e.id === req.params.id);
    if (!event) {
      res.status(404).json({ error: 'Event not found.' });
      return;
    }

    const name = req.user?.name ?? trimStr(req.body?.name, 100);
    const email = (req.user?.email ?? trimStr(req.body?.email, 160)).toLowerCase();
    const department = req.user?.department ?? (trimStr(req.body?.department, 40) || 'CSE');

    if (!name || !email || !email.includes('@')) {
      res.status(400).json({ error: 'Full name and a valid email address are required to RSVP.' });
      return;
    }

    if (event.rsvps.some((r) => r.email.toLowerCase() === email)) {
      res.status(409).json({ error: 'This email is already registered for this event.' });
      return;
    }

    if (event.rsvpCount >= event.capacity) {
      res.status(409).json({ error: 'This event has reached full auditorium capacity.' });
      return;
    }

    event.rsvps.push({
      id: `rsvp-${crypto.randomUUID().slice(0, 8)}`,
      name,
      email,
      department,
      memberId: req.user?.id,
      registeredAt: new Date().toISOString(),
      approvalStatus: 'pending',
    });
    event.rsvpCount += 1;

    store.logAudit({
      actorName: name,
      actorRole: req.user?.role ?? 'guest',
      action: `Registered for event '${event.title}' (${email} · ${department})`,
      target: event.id,
      category: 'Event',
    });
    store.commit();

    res.status(201).json({
      rsvpCount: event.rsvpCount,
      hasRsvped: true,
      message: `Seat confirmed for ${event.title}.`,
    });
  });

  app.patch('/api/events/:eventId/rsvps/:rsvpId', requireAdmin, (req: AuthedRequest, res) => {
    const event = store.getState().events.find((e) => e.id === req.params.eventId);
    if (!event) {
      res.status(404).json({ error: 'Event not found.' });
      return;
    }

    const rsvp = event.rsvps.find((r) => r.id === req.params.rsvpId);
    if (!rsvp) {
      res.status(404).json({ error: 'Event sign-up record not found.' });
      return;
    }

    const status = req.body?.status;
    if (status !== 'approved' && status !== 'declined') {
      res.status(400).json({ error: 'Approval status must be "approved" or "declined".' });
      return;
    }

    rsvp.approvalStatus = status;
    store.logAudit({
      actorName: req.user!.name,
      actorRole: 'admin',
      action:
        status === 'approved'
          ? `Approved event sign-up for ${rsvp.name} (${rsvp.email}) — '${event.title}'`
          : `Declined event sign-up for ${rsvp.name} (${rsvp.email}) — '${event.title}'`,
      target: rsvp.id,
      category: 'Event',
    });
    store.commit();

    res.json({ ok: true, rsvpId: rsvp.id, approvalStatus: rsvp.approvalStatus });
  });

  // =========================================================================
  // RESOURCE & ASSET VAULT (Members Read-Only / Admins CRUD)
  // =========================================================================

  app.get('/api/resources', requireAuth, (_req, res) => {
    res.json({ resources: store.getState().resources });
  });

  app.post('/api/resources', requireAdmin, (req: AuthedRequest, res) => {
    const title = trimStr(req.body?.title, 160);
    const category = VALID_RES_CATEGORIES.includes(req.body?.category)
      ? (req.body.category as ResourceCategory)
      : 'Slide Decks';
    const description = trimStr(req.body?.description, 500);
    const url = sanitizeHttpUrl(req.body?.url);
    const format = trimStr(req.body?.format, 40) || 'Web Resource';

    if (!title || !url) {
      res.status(400).json({ error: 'Resource title and a valid http/https URL are required.' });
      return;
    }

    const item = {
      id: `res-${crypto.randomUUID().slice(0, 8)}`,
      title,
      category,
      description,
      url,
      format,
      updatedAt: new Date().toISOString().slice(0, 10),
      addedBy: req.user!.name,
    };

    store.getState().resources.unshift(item);
    store.logAudit({
      actorName: req.user!.name,
      actorRole: 'admin',
      action: `Added vault asset '${title}' (${category})`,
      target: item.id,
      category: 'Vault',
    });
    store.commit();
    res.status(201).json({ resource: item });
  });

  app.delete('/api/resources/:id', requireAdmin, (req: AuthedRequest, res) => {
    const state = store.getState();
    const index = state.resources.findIndex((r) => r.id === req.params.id);
    if (index === -1) {
      res.status(404).json({ error: 'Resource not found.' });
      return;
    }
    const [removed] = state.resources.splice(index, 1);
    store.logAudit({
      actorName: req.user!.name,
      actorRole: 'admin',
      action: `Removed vault asset '${removed.title}'`,
      target: removed.id,
      category: 'Vault',
    });
    store.commit();
    res.json({ ok: true });
  });

  // =========================================================================
  // ADMIN CONTROL PANEL: ANALYTICS, AUDIT LOGS & CSV EXPORTS
  // =========================================================================

  app.get('/api/admin/analytics', requireAdmin, (_req, res) => {
    const state = store.getState();
    const activeMembers = state.members.filter((m) => m.status === 'active');

    const byDomain = VALID_DOMAINS.map((domain) => {
      const membersCount = activeMembers.filter((m) => m.domain === domain).length;
      const domainTasks = state.tasks.filter((t) => t.domain === domain);
      const completedTasks = domainTasks.filter((t) => t.status === 'Completed').length;
      const inProgressTasks = domainTasks.filter(
        (t) => t.status === 'In Progress' || t.status === 'In Review'
      ).length;
      const completionRate =
        domainTasks.length > 0 ? Math.round((completedTasks / domainTasks.length) * 100) : 0;

      return {
        domain,
        membersCount,
        totalTasks: domainTasks.length,
        completedTasks,
        inProgressTasks,
        completionRate,
      };
    });

    const statusBreakdown: Record<TaskStatus, number> = {
      Pending: 0,
      'In Progress': 0,
      'In Review': 0,
      Completed: 0,
    };
    const reviewBreakdown: Record<ReviewStatus, number> = {
      'Pending Review': 0,
      Approved: 0,
      'Needs Revision': 0,
    };

    for (const t of state.tasks) {
      statusBreakdown[t.status] += 1;
      reviewBreakdown[t.reviewStatus] += 1;
    }

    const totalRsvps = state.events.reduce((sum, e) => sum + e.rsvpCount, 0);
    const pendingMembersCount = state.members.filter((m) => m.status === 'pending').length;

    const payload: AdminAnalytics = {
      byDomain,
      statusBreakdown,
      reviewBreakdown,
      totalRsvps,
      pendingMembersCount,
    };

    res.json(payload);
  });

  app.get('/api/admin/audit-logs', requireAdmin, (_req, res) => {
    res.json({ logs: store.getState().auditLogs });
  });

  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    const state = store.getState();

    const registeredAccounts = [...state.members]
      .reverse()
      .map((m) => {
        const lowerEmail = (m.email ?? '').toLowerCase();
        const tasksSubmitted = state.tasks.filter((t) => t.assigneeId === m.id).length;
        const eventsRegistered = state.events.reduce(
          (acc, evt) =>
            acc +
            (evt.rsvps.some(
              (r) => r.memberId === m.id || (lowerEmail && r.email.toLowerCase() === lowerEmail)
            )
              ? 1
              : 0),
          0
        );
        return {
          id: m.id,
          name: m.name,
          email: m.email ?? '',
          role: m.role,
          title: m.title,
          domain: m.domain,
          department: m.department,
          year: m.year,
          status: m.status,
          joinedAt: m.joinedAt,
          tasksSubmitted,
          eventsRegistered,
        };
      });

    const eventRegistrations = state.events
      .flatMap((evt) =>
        evt.rsvps.map((r) => ({
          id: r.id,
          eventId: evt.id,
          eventTitle: evt.title,
          eventDate: evt.date,
          eventVenue: evt.venue,
          eventDomain: evt.domain,
          attendeeName: r.name,
          attendeeEmail: r.email,
          department: r.department,
          isMember: Boolean(r.memberId),
          registeredAt: r.registeredAt,
          approvalStatus: r.approvalStatus ?? 'pending',
        }))
      )
      .sort((a, b) => b.registeredAt.localeCompare(a.registeredAt));

    const eventsSummary = [...state.events]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((evt) => ({
        id: evt.id,
        title: evt.title,
        date: evt.date,
        venue: evt.venue,
        domain: evt.domain,
        rsvpCount: evt.rsvps.length,
        capacity: evt.capacity,
      }));

    const workSubmissions = [...state.tasks]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((t) => {
        const assignee = state.members.find((m) => m.id === t.assigneeId);
        return {
          id: t.id,
          title: t.title,
          description: t.description,
          domain: t.domain,
          assigneeId: t.assigneeId,
          assigneeName: assignee?.name ?? 'Unassigned',
          assigneeEmail: assignee?.email ?? '',
          assigneeTitle: assignee?.title ?? 'Associate Team',
          priority: t.priority,
          status: t.status,
          progress: t.progress,
          deadline: t.deadline,
          submissionUrl: t.submissionUrl,
          progressNote: t.progressNote,
          reviewStatus: t.reviewStatus,
          reviewFeedback: t.reviewFeedback,
          createdBy: t.createdBy,
          createdAt: t.createdAt,
          updatedAt: t.updatedAt,
        };
      });

    res.json({
      counts: {
        registeredAccounts: registeredAccounts.length,
        eventRegistrations: eventRegistrations.length,
        workSubmissions: workSubmissions.length,
        meetings: state.meetings.length,
        calendarItems: state.calendar.length,
        announcements: state.announcements.length,
        auditEvents: state.auditLogs.length,
      },
      registeredAccounts,
      eventRegistrations,
      eventsSummary,
      workSubmissions,
      auditLogs: state.auditLogs,
    });
  });

  app.get('/api/admin/export/:type', requireAdmin, (req: AuthedRequest, res) => {
    const state = store.getState();
    const exportType = req.params.type;

    if (exportType === 'tasks') {
      const headers = [
        'Task ID',
        'Title',
        'Domain',
        'Assignee',
        'Priority',
        'Status',
        'Progress (%)',
        'Review Status',
        'Deadline',
        'Submission URL',
      ];
      const rows = state.tasks.map((t) => {
        const assignee = state.members.find((m) => m.id === t.assigneeId)?.name ?? 'Unassigned';
        return [
          t.id,
          t.title,
          t.domain,
          assignee,
          t.priority,
          t.status,
          t.progress,
          t.reviewStatus,
          t.deadline,
          t.submissionUrl,
        ]
          .map(escapeCsvCell)
          .join(',');
      });
      const csv = [headers.join(','), ...rows].join('\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="gdg-svrec-tasks-report.csv"'
      );
      res.send(csv);
      return;
    }

    if (exportType === 'attendance') {
      const headers = [
        'Event Title',
        'Event Date',
        'Venue',
        'Attendee Name',
        'Email',
        'Department',
        'Registered At',
        'Total Event RSVPs',
      ];
      const rows: string[] = [];
      for (const evt of state.events) {
        if (evt.rsvps.length === 0) {
          rows.push(
            [evt.title, evt.date, evt.venue, '—', '—', '—', '—', evt.rsvpCount]
              .map(escapeCsvCell)
              .join(',')
          );
        } else {
          for (const r of evt.rsvps) {
            rows.push(
              [
                evt.title,
                evt.date,
                evt.venue,
                r.name,
                r.email,
                r.department,
                r.registeredAt,
                evt.rsvpCount,
              ]
                .map(escapeCsvCell)
                .join(',')
            );
          }
        }
      }
      const csv = [headers.join(','), ...rows].join('\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="gdg-svrec-event-attendance.csv"'
      );
      res.send(csv);
      return;
    }

    if (exportType === 'members') {
      const headers = [
        'Member ID',
        'Full Name',
        'Email',
        'Role',
        'Team',
        'Domain',
        'Department',
        'Year',
        'Status',
        'Joined Date',
      ];
      const rows = state.members.map((m) =>
        [
          m.id,
          m.name,
          m.email ?? '',
          m.role,
          m.title,
          m.domain,
          m.department,
          m.year,
          m.status,
          m.joinedAt,
        ]
          .map(escapeCsvCell)
          .join(',')
      );
      const csv = [headers.join(','), ...rows].join('\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="gdg-svrec-registered-users.csv"'
      );
      res.send(csv);
      return;
    }

    res.status(400).json({ error: 'Export type must be "members", "tasks", or "attendance".' });
  });

  // 404 for unknown /api routes
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // =========================================================================
  // VITE DEV MIDDLEWARE / PRODUCTION STATIC SERVING
  // =========================================================================

  const distDir = path.join(projectRoot, 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      root: projectRoot,
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GDG on Campus SVREC server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
