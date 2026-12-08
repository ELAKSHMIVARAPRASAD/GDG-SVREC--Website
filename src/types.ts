export type Role = 'admin' | 'member' | 'guest';

export type Domain =
  | 'Organizers'
  | 'Technical'
  | 'Social Media';

export type MemberTitle =
  | 'Organizer'
  | 'Core Member'
  | 'Associate Team';

export type MemberStatus = 'active' | 'pending';

export type TaskStatus = 'Pending' | 'In Progress' | 'In Review' | 'Completed';

export type TaskPriority = 'High' | 'Medium' | 'Low';

export type ReviewStatus = 'Pending Review' | 'Approved' | 'Needs Revision';

export type CalendarCategory =
  | 'Workshops/Events'
  | 'Core Meetings'
  | 'Project Deadlines'
  | 'Hackathons/Milestones';

export type ResourceCategory =
  | 'Brand Logos'
  | 'Slide Decks'
  | 'GitHub Repos'
  | 'Event Templates';

export type ModuleId =
  | 'dashboard'
  | 'members'
  | 'tasks'
  | 'meetings'
  | 'calendar'
  | 'events'
  | 'admin';

export interface Member {
  id: string;
  name: string;
  email?: string;
  role: 'admin' | 'member';
  title: MemberTitle;
  domain: Domain;
  department: string;
  year: string;
  linkedinUrl: string;
  githubUrl: string;
  bio: string;
  status: MemberStatus;
  joinedAt: string;
  tasksAssigned?: number;
  tasksCompleted?: number;
  completionRate?: number;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'member';
  title: MemberTitle;
  domain: Domain;
  department: string;
  year: string;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  domain: Domain;
  assigneeId: string;
  assigneeName?: string;
  assigneeDomain?: Domain;
  priority: TaskPriority;
  status: TaskStatus;
  progress: number;
  deadline: string;
  submissionUrl: string;
  progressNote: string;
  reviewStatus: ReviewStatus;
  reviewFeedback: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface MeetingSummary {
  id: string;
  title: string;
  date: string;
  time: string;
  location: string;
  attendees: string[];
  discussionPoints: string[];
  decisionsMade: string[];
  actionItems: string[];
  createdBy: string;
  updatedAt: string;
}

export interface CalendarItem {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time: string;
  category: CalendarCategory;
  location: string;
  description: string;
  lead: string;
}

export interface EventScheduleSlot {
  time: string;
  title: string;
  speaker: string;
}

export interface CampusEvent {
  id: string;
  title: string;
  tagline: string;
  date: string; // YYYY-MM-DD
  startTime: string;
  endTime: string;
  venue: string;
  domain: Domain;
  speakerName: string;
  speakerRole: string;
  description: string;
  coverImage: string;
  capacity: number;
  rsvpCount: number;
  hasRsvped?: boolean;
  schedule: EventScheduleSlot[];
}

export interface ResourceItem {
  id: string;
  title: string;
  category: ResourceCategory;
  description: string;
  url: string;
  format: string;
  updatedAt: string;
  addedBy: string;
}

export interface Announcement {
  id: string;
  title: string;
  message: string;
  priority: 'Important' | 'General';
  pinnedBy: string;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorName: string;
  actorRole: Role;
  action: string;
  target: string;
  category: 'Task' | 'Member' | 'Meeting' | 'Calendar' | 'Event' | 'Vault' | 'System';
  createdAt: string;
}

export interface OverviewResponse {
  stats: {
    totalMembers: number;
    activeTasks: number;
    completionRate: number;
    upcomingMeetings: number;
    upcomingEvents: number;
    pendingApprovals: number;
  };
  nextEvent: CampusEvent | null;
  announcements: Announcement[];
  upcomingCalendar: CalendarItem[];
  recentMeetings: MeetingSummary[];
}

export interface DomainAnalyticsRow {
  domain: Domain;
  membersCount: number;
  totalTasks: number;
  completedTasks: number;
  inProgressTasks: number;
  completionRate: number;
}

export interface AdminAnalytics {
  byDomain: DomainAnalyticsRow[];
  statusBreakdown: Record<TaskStatus, number>;
  reviewBreakdown: Record<ReviewStatus, number>;
  totalRsvps: number;
  pendingMembersCount: number;
}

export interface AdminRegisteredAccount {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'member';
  title: MemberTitle;
  domain: Domain;
  department: string;
  year: string;
  status: MemberStatus;
  joinedAt: string;
  tasksSubmitted: number;
  eventsRegistered: number;
}

export type EventRsvpApprovalStatus = 'pending' | 'approved' | 'declined';

export interface AdminEventRegistration {
  id: string;
  eventId: string;
  eventTitle: string;
  eventDate: string;
  eventVenue: string;
  eventDomain: Domain;
  attendeeName: string;
  attendeeEmail: string;
  department: string;
  isMember: boolean;
  registeredAt: string;
  approvalStatus: EventRsvpApprovalStatus;
}

export interface AdminEventSummary {
  id: string;
  title: string;
  date: string;
  venue: string;
  domain: Domain;
  rsvpCount: number;
  capacity: number;
}

export interface AdminWorkSubmission {
  id: string;
  title: string;
  description: string;
  domain: Domain;
  assigneeId: string;
  assigneeName: string;
  assigneeEmail: string;
  assigneeTitle: MemberTitle;
  priority: TaskPriority;
  status: TaskStatus;
  progress: number;
  deadline: string;
  submissionUrl: string;
  progressNote: string;
  reviewStatus: ReviewStatus;
  reviewFeedback: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminOverviewResponse {
  counts: {
    registeredAccounts: number;
    eventRegistrations: number;
    workSubmissions: number;
    meetings: number;
    calendarItems: number;
    announcements: number;
    auditEvents: number;
  };
  registeredAccounts: AdminRegisteredAccount[];
  eventRegistrations: AdminEventRegistration[];
  eventsSummary: AdminEventSummary[];
  workSubmissions: AdminWorkSubmission[];
  auditLogs: AuditLogEntry[];
}
