import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  Announcement,
  AuditLogEntry,
  CalendarItem,
  CampusEvent,
  MeetingSummary,
  Member,
  ResourceItem,
  Role,
  Task,
} from '../src/types.ts';

export interface StoredMember extends Member {
  passwordHash: string;
  placeholderAdmin?: boolean;
}

export interface StoredEvent extends CampusEvent {
  rsvps: Array<{
    id: string;
    name: string;
    email: string;
    department: string;
    memberId?: string;
    registeredAt: string;
    approvalStatus?: 'pending' | 'approved' | 'declined';
  }>;
}

export interface SessionRecord {
  tokenHash: string;
  memberId: string;
  createdAt: string;
  expiresAt: string;
}

export interface DatabaseState {
  members: StoredMember[];
  tasks: Task[];
  meetings: MeetingSummary[];
  calendar: CalendarItem[];
  events: StoredEvent[];
  resources: ResourceItem[];
  announcements: Announcement[];
  auditLogs: AuditLogEntry[];
  sessions: SessionRecord[];
}

const DATA_DIR = path.resolve(import.meta.dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'gdg-svrec-db.json');

const SESSION_SIGNING_KEY =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function signSessionToken(rawToken: string): string {
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(rawToken)
    .digest('hex');
  return `${rawToken}.${sig}`;
}

export function verifySignedToken(signedToken: string): string | null {
  const parts = signedToken.split('.');
  if (parts.length !== 2) return null;
  const [rawToken, providedSig] = parts;
  if (!rawToken || !providedSig) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(rawToken)
    .digest('hex');
  const a = Buffer.from(providedSig, 'hex');
  const b = Buffer.from(expectedSig, 'hex');
  if (a.length !== b.length || a.length === 0) return null;
  return crypto.timingSafeEqual(a, b) ? rawToken : null;
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function sanitizeHttpUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const trimmedStart = str.replace(/^[\s]+/, '');
  const needsPrefix = /^[=+\-@\t\r]/.test(trimmedStart);
  const safe = needsPrefix ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function createSeedData(): DatabaseState {
  const adminPassword = process.env.ADMIN_PASSWORD?.trim();
  const memberPassword = process.env.MEMBER_DEMO_PASSWORD?.trim();

  const adminHash = adminPassword
    ? hashPassword(adminPassword)
    : hashPassword(crypto.randomBytes(24).toString('hex'));
  const memberHash = memberPassword
    ? hashPassword(memberPassword)
    : hashPassword(crypto.randomBytes(24).toString('hex'));

  const members: StoredMember[] = [
    {
      id: 'mem-1',
      name: 'Sai Kiran Reddy',
      email: 'saikiran@svrec.ac.in',
      role: 'admin',
      title: 'Organizer',
      domain: 'Organizers',
      department: 'CSE',
      year: '4th Year',
      linkedinUrl: 'https://linkedin.com/in/saikiran-gdg-svrec',
      githubUrl: 'https://github.com/saikiran-svrec',
      bio: 'Leading Google Developer Groups on Campus at SVR Engineering College, Nandyal. Focused on Google Cloud architecture, distributed systems, and developer community growth across Rayalaseema.',
      status: 'active',
      joinedAt: '2025-08-12',
      passwordHash: adminHash,
      placeholderAdmin: !adminPassword,
    },
    {
      id: 'mem-2',
      name: 'Praveen Kumar Naidu',
      email: 'praveen@svrec.ac.in',
      role: 'member',
      title: 'Organizer',
      domain: 'Organizers',
      department: 'CSE (AI)',
      year: '4th Year',
      linkedinUrl: 'https://linkedin.com/in/praveenkumar-svrec',
      githubUrl: 'https://github.com/praveen-svrec',
      bio: 'Overseeing campus partnerships, faculty coordination, event logistics, and cross-domain execution for SVREC developer programs.',
      status: 'active',
      joinedAt: '2025-08-14',
      passwordHash: adminHash,
    },
    {
      id: 'mem-3',
      name: 'Ananya Sharma',
      email: 'ananya@svrec.ac.in',
      role: 'member',
      title: 'Core Member',
      domain: 'Technical',
      department: 'CSM',
      year: '3rd Year',
      linkedinUrl: 'https://linkedin.com/in/ananya-ml-svrec',
      githubUrl: 'https://github.com/ananya-ml',
      bio: 'Curating hands-on GenAI labs, PyTorch study circles, and applied machine learning workshops for SVREC students.',
      status: 'active',
      joinedAt: '2025-08-20',
      passwordHash: memberHash,
    },
    {
      id: 'mem-4',
      name: 'Divya Sri Mallela',
      email: 'divya@svrec.ac.in',
      role: 'member',
      title: 'Core Member',
      domain: 'Technical',
      department: 'CSE',
      year: '3rd Year',
      linkedinUrl: 'https://linkedin.com/in/divyasri-web',
      githubUrl: 'https://github.com/divyasri-dev',
      bio: 'Full-stack TypeScript engineer maintaining the GDG SVREC chapter portal, event microsites, and accessibility workshops.',
      status: 'active',
      joinedAt: '2025-08-22',
      passwordHash: memberHash,
    },
    {
      id: 'mem-5',
      name: 'Karthikeya Rao',
      email: 'karthikeya@svrec.ac.in',
      role: 'member',
      title: 'Core Member',
      domain: 'Technical',
      department: 'ECE',
      year: '3rd Year',
      linkedinUrl: 'https://linkedin.com/in/karthikeya-cloud',
      githubUrl: 'https://github.com/karthikeya-gcp',
      bio: 'Google Cloud Study Jam facilitator specializing in Cloud Run, Kubernetes clusters, and CI/CD pipelines.',
      status: 'active',
      joinedAt: '2025-09-01',
      passwordHash: memberHash,
    },
    {
      id: 'mem-6',
      name: 'Harshitha Devi',
      email: 'harshitha@svrec.ac.in',
      role: 'member',
      title: 'Core Member',
      domain: 'Technical',
      department: 'CSE',
      year: '3rd Year',
      linkedinUrl: 'https://linkedin.com/in/harshitha-kotlin',
      githubUrl: 'https://github.com/harshitha-android',
      bio: 'Kotlin and Jetpack Compose specialist running monthly Android Compose Camp bootcamps at SVREC.',
      status: 'active',
      joinedAt: '2025-09-05',
      passwordHash: memberHash,
    },
    {
      id: 'mem-7',
      name: 'Varun Teja Goud',
      email: 'varun@svrec.ac.in',
      role: 'member',
      title: 'Associate Team',
      domain: 'Social Media',
      department: 'CSD',
      year: '2nd Year',
      linkedinUrl: 'https://linkedin.com/in/varunteja-ux',
      githubUrl: 'https://github.com/varunteja-design',
      bio: 'Product designer crafting GDG SVREC visual systems, speaker kits, stage branding, and campus hackathon identity.',
      status: 'active',
      joinedAt: '2025-09-10',
      passwordHash: memberHash,
    },
    {
      id: 'mem-8',
      name: 'Meghana Reddy',
      email: 'meghana@svrec.ac.in',
      role: 'member',
      title: 'Associate Team',
      domain: 'Social Media',
      department: 'ECE',
      year: '2nd Year',
      linkedinUrl: 'https://linkedin.com/in/meghana-svrec',
      githubUrl: 'https://github.com/meghana-ops',
      bio: 'Coordinating attendee check-ins, volunteer scheduling, sponsor outreach, and post-event impact surveys.',
      status: 'active',
      joinedAt: '2025-09-18',
      passwordHash: memberHash,
    },
    {
      id: 'mem-9',
      name: 'Rohan Varma',
      email: 'rohan.varma@svrec.ac.in',
      role: 'member',
      title: 'Associate Team',
      domain: 'Technical',
      department: 'CSE',
      year: '2nd Year',
      linkedinUrl: 'https://linkedin.com/in/rohanvarma-dev',
      githubUrl: 'https://github.com/rohanvarma-cs',
      bio: 'Aspiring frontend systems engineer eager to help build event registration tooling and open-source starter kits.',
      status: 'pending',
      joinedAt: '2026-11-24',
      passwordHash: memberHash,
    },
    {
      id: 'mem-10',
      name: 'Sneha Latha',
      email: 'sneha.latha@svrec.ac.in',
      role: 'member',
      title: 'Associate Team',
      domain: 'Technical',
      department: 'CSM',
      year: '2nd Year',
      linkedinUrl: 'https://linkedin.com/in/snehalatha-ai',
      githubUrl: 'https://github.com/snehalatha-ml',
      bio: 'Researching computer vision benchmarks and looking to mentor first-year students during GenAI Study Jams.',
      status: 'pending',
      joinedAt: '2026-11-25',
      passwordHash: memberHash,
    },
  ];

  const tasks: Task[] = [
    {
      id: 'task-1',
      title: 'Build GenAI Workshop Colab Notebooks & Evaluation Dataset',
      description:
        'Prepare three progressive hands-on notebooks covering prompt architecture, RAG pipelines, and structured JSON output for the December Build with AI summit at SVR Innovation Auditorium.',
      domain: 'Technical',
      assigneeId: 'mem-3',
      priority: 'High',
      status: 'In Review',
      progress: 90,
      deadline: '2026-12-05',
      submissionUrl: 'https://github.com/gdg-svrec/build-with-ai-labs-2026',
      progressNote:
        'All three notebooks tested on fresh Colab runtimes with sample datasets. Awaiting final lead sign-off on Module 3 benchmarks.',
      reviewStatus: 'Pending Review',
      reviewFeedback: '',
      createdBy: 'Sai Kiran Reddy',
      createdAt: '2026-11-10T09:00:00.000Z',
      updatedAt: '2026-11-25T14:20:00.000Z',
    },
    {
      id: 'task-2',
      title: 'Ship QR Check-In & Certificate Verification Portal',
      description:
        'Develop a lightweight web check-in module and verifiable certificate lookup page for SVREC campus hackathon and workshop attendees.',
      domain: 'Technical',
      assigneeId: 'mem-4',
      priority: 'High',
      status: 'In Progress',
      progress: 65,
      deadline: '2026-12-08',
      submissionUrl: 'https://github.com/gdg-svrec/svrec-checkin-portal',
      progressNote:
        'QR scanner and roster export are complete. Working on PDF certificate serial verification endpoint.',
      reviewStatus: 'Pending Review',
      reviewFeedback: '',
      createdBy: 'Sai Kiran Reddy',
      createdAt: '2026-11-12T11:30:00.000Z',
      updatedAt: '2026-11-25T18:10:00.000Z',
    },
    {
      id: 'task-3',
      title: 'Provision Cloud Run Sandbox Credits & Lab IAM Roles',
      description:
        'Configure isolated GCP project sandboxes, budget alerts, and automated cleanup scripts for 120 Cloud Study Jam participants.',
      domain: 'Technical',
      assigneeId: 'mem-5',
      priority: 'High',
      status: 'Completed',
      progress: 100,
      deadline: '2026-11-24',
      submissionUrl: 'https://github.com/gdg-svrec/gcp-study-jam-terraform',
      progressNote:
        'Terraform modules deployed and verified. Budget caps set at project level with automated nightly teardown.',
      reviewStatus: 'Approved',
      reviewFeedback: 'Clean IAM scoping and zero-drift teardown verified. Ready for cohort onboarding.',
      createdBy: 'Sai Kiran Reddy',
      createdAt: '2026-11-04T08:00:00.000Z',
      updatedAt: '2026-11-23T16:45:00.000Z',
    },
    {
      id: 'task-4',
      title: 'Design DevFest SVREC Stage Backdrop & Speaker Cards',
      description:
        'Deliver print-ready 16ft auditorium stage banner, LinkedIn speaker announcement templates, and ID lanyards adhering to GDG on Campus brand guidelines.',
      domain: 'Social Media',
      assigneeId: 'mem-7',
      priority: 'Medium',
      status: 'Completed',
      progress: 100,
      deadline: '2026-11-22',
      submissionUrl: 'https://drive.google.com/drive/folders/gdg-svrec-brand-kit-2026',
      progressNote:
        'Uploaded CMYK print PDFs for auditorium flex and Figma component kit for speaker announcements.',
      reviewStatus: 'Approved',
      reviewFeedback: 'Typography and spacing match official GDG brand hierarchy cleanly.',
      createdBy: 'Praveen Kumar Naidu',
      createdAt: '2026-11-02T10:15:00.000Z',
      updatedAt: '2026-11-21T19:00:00.000Z',
    },
    {
      id: 'task-5',
      title: 'Prepare Jetpack Compose Offline-First Starter Repository',
      description:
        'Create a clean Kotlin + Room + Material 3 starter app for the Winter Android Compose Study Jam with unit tests and branch checkpoints.',
      domain: 'Technical',
      assigneeId: 'mem-6',
      priority: 'Medium',
      status: 'In Progress',
      progress: 45,
      deadline: '2026-12-16',
      submissionUrl: 'https://github.com/gdg-svrec/compose-campus-starter',
      progressNote:
        'Checkpoints 1 and 2 pushed. Implementing Room migration lab and Compose navigation graph next.',
      reviewStatus: 'Needs Revision',
      reviewFeedback: 'Please pin Gradle Wrapper to 8.10 and add a README setup check for lab Windows machines.',
      createdBy: 'Sai Kiran Reddy',
      createdAt: '2026-11-15T12:00:00.000Z',
      updatedAt: '2026-11-24T11:30:00.000Z',
    },
    {
      id: 'task-6',
      title: 'Finalize Auditorium AV Check & Faculty Invitation Roster',
      description:
        'Coordinate with SVREC CSE HOD office for auditorium booking confirmation, dual-projector calibration, and guest faculty welcome kit.',
      domain: 'Organizers',
      assigneeId: 'mem-8',
      priority: 'Medium',
      status: 'Pending',
      progress: 20,
      deadline: '2026-12-09',
      submissionUrl: '',
      progressNote:
        'Initial requisition submitted to Principal office; awaiting signed lab Wi-Fi bandwidth allocation.',
      reviewStatus: 'Pending Review',
      reviewFeedback: '',
      createdBy: 'Praveen Kumar Naidu',
      createdAt: '2026-11-19T09:30:00.000Z',
      updatedAt: '2026-11-22T15:00:00.000Z',
    },
    {
      id: 'task-7',
      title: 'Curate Campus Prompt Engineering Challenge Rubric',
      description:
        'Draft objective evaluation criteria covering latency, accuracy, safety guardrails, and user impact for the Solution Challenge Pre-Hackathon.',
      domain: 'Technical',
      assigneeId: 'mem-3',
      priority: 'Low',
      status: 'Pending',
      progress: 15,
      deadline: '2026-12-22',
      submissionUrl: '',
      progressNote: 'Drafting weighted rubric sections for technical depth and real-world Nandyal civic utility.',
      reviewStatus: 'Pending Review',
      reviewFeedback: '',
      createdBy: 'Sai Kiran Reddy',
      createdAt: '2026-11-22T10:00:00.000Z',
      updatedAt: '2026-11-24T09:15:00.000Z',
    },
  ];

  const meetings: MeetingSummary[] = [
    {
      id: 'mtg-1',
      title: 'Build with AI Summit — Final Readiness & Technical Dry Run',
      date: '2026-11-21',
      time: '16:30 IST',
      location: 'SVREC Innovation Lab, Block-B',
      attendees: [
        'Sai Kiran Reddy',
        'Praveen Kumar Naidu',
        'Ananya Sharma',
        'Divya Sri Mallela',
        'Varun Teja Goud',
        'Meghana Reddy',
      ],
      discussionPoints: [
        'Reviewed live workshop notebook execution times on college lab Wi-Fi and fallback offline datasets.',
        'Walked through QR check-in flow at SVR Innovation Auditorium entrance gates to keep queues under 4 minutes.',
        'Confirmed guest keynote schedule with alumni speaker from Google Cloud Bengaluru.',
      ],
      decisionsMade: [
        'Cap hands-on lab seats at 180 students with waitlist overflow streamed to Seminar Hall 2.',
        'Standardize all speaker decks on the new dark-slate GDG SVREC master slide template.',
        'Publish pre-event Python & Git setup checklist 72 hours ahead of summit day.',
      ],
      actionItems: [
        'Ananya Sharma to freeze Colab notebooks and share repo link by Dec 5.',
        'Divya Sri Mallela to stress-test QR check-in portal with 200 concurrent mock scans by Dec 8.',
        'Meghana Reddy to confirm lapel microphones and dual HDMI routing with AV staff by Dec 9.',
      ],
      createdBy: 'Sai Kiran Reddy',
      updatedAt: '2026-11-21T19:15:00.000Z',
    },
    {
      id: 'mtg-2',
      title: 'Cloud Study Jam Retrospective & Winter Roadmap Planning',
      date: '2026-11-08',
      time: '15:00 IST',
      location: 'Block-A Conference Room, SVREC',
      attendees: [
        'Sai Kiran Reddy',
        'Praveen Kumar Naidu',
        'Karthikeya Rao',
        'Harshitha Devi',
        'Divya Sri Mallela',
      ],
      discussionPoints: [
        'Analyzed October Cloud Study Jam completion metrics: 94 out of 112 participants earned skill badges (83.9%).',
        'Identified strong demand from 2nd-year CSE and ECE cohorts for practical Jetpack Compose and TypeScript backend sessions.',
        'Aligned 2026–2027 academic calendar milestones with JNTUA semester exam windows.',
      ],
      decisionsMade: [
        'Schedule the 24-Hour Rayalaseema Solution Challenge Hackathon for January 18–19, 2027.',
        'Introduce bi-weekly peer code review clinics hosted jointly by Web and Android Domain Leads.',
        'Launch centralized GDG SVREC Resource Vault so slides and starter repos remain accessible year-round.',
      ],
      actionItems: [
        'Karthikeya Rao to archive Study Jam Terraform sandbox templates in the Resource Vault.',
        'Harshitha Devi to prepare Kotlin + Compose starter branch checkpoints by Dec 16.',
        'Praveen Kumar Naidu to share updated academic calendar with Faculty Advisor Dr. K. Subba Reddy.',
      ],
      createdBy: 'Praveen Kumar Naidu',
      updatedAt: '2026-11-08T18:00:00.000Z',
    },
    {
      id: 'mtg-3',
      title: 'Academic Year 2026–27 Core Team Onboarding & Governance',
      date: '2026-10-19',
      time: '17:00 IST',
      location: 'SVR Engineering College Central Library Seminar Room',
      attendees: [
        'Sai Kiran Reddy',
        'Praveen Kumar Naidu',
        'Ananya Sharma',
        'Divya Sri Mallela',
        'Karthikeya Rao',
        'Harshitha Devi',
        'Varun Teja Goud',
        'Meghana Reddy',
      ],
      discussionPoints: [
        'Defined domain ownership across AI/ML, Web, Cloud, Android, Design, and Management tracks.',
        'Established weekly task review cadence and transparent submission criteria for core deliverables.',
        'Reviewed GDG on Campus code of conduct, branding standards, and inclusive event guidelines.',
      ],
      decisionsMade: [
        'Adopt structured task tracking with Lead approval workflow for all external-facing workshop materials.',
        'Host one flagship campus event and two focused domain study circles every month.',
      ],
      actionItems: [
        'Varun Teja Goud to finalize official GDG SVREC visual asset kit and Figma guidelines.',
        'All Domain Leads to submit Q4 workshop syllabi and hardware/lab prerequisites.',
      ],
      createdBy: 'Sai Kiran Reddy',
      updatedAt: '2026-10-19T20:10:00.000Z',
    },
  ];

  const calendar: CalendarItem[] = [
    {
      id: 'cal-1',
      title: 'Spring Semester Kickoff & Orientation',
      date: '2026-01-24',
      time: '10:00 IST',
      category: 'Workshops/Events',
      location: 'SVR Innovation Auditorium',
      description: 'Annual developer community orientation for incoming batches and track overview.',
      lead: 'Sai Kiran Reddy',
    },
    {
      id: 'cal-2',
      title: 'Web Architecture & TypeScript Clinic',
      date: '2026-02-14',
      time: '14:00 IST',
      category: 'Workshops/Events',
      location: 'Central Computer Lab 1',
      description: 'Deep dive into full-stack TypeScript, REST APIs, and modern React state architecture.',
      lead: 'Divya Sri Mallela',
    },
    {
      id: 'cal-3',
      title: 'Solution Challenge Campus Ideathon',
      date: '2026-03-07',
      time: '09:30 IST',
      category: 'Hackathons/Milestones',
      location: 'SVREC Innovation Hub',
      description: 'Team formation and problem validation aligned with UN Sustainable Development Goals.',
      lead: 'Praveen Kumar Naidu',
    },
    {
      id: 'cal-4',
      title: 'Solution Challenge Prototype Submission Freeze',
      date: '2026-04-04',
      time: '23:59 IST',
      category: 'Project Deadlines',
      location: 'Online Portal',
      description: 'Final GitHub repository and 2-minute demo video submission deadline for SVREC teams.',
      lead: 'Sai Kiran Reddy',
    },
    {
      id: 'cal-5',
      title: 'Summer Open-Source Fellowship Sync',
      date: '2026-05-16',
      time: '18:00 IST',
      category: 'Core Meetings',
      location: 'Google Meet',
      description: 'Mentor pairing and issue triage for summer campus open-source contributors.',
      lead: 'Divya Sri Mallela',
    },
    {
      id: 'cal-6',
      title: 'Mid-Year Portfolio & GitHub Audit Sprint',
      date: '2026-06-20',
      time: '11:00 IST',
      category: 'Workshops/Events',
      location: 'Online Workshop',
      description: 'Peer resume reviews, production deployment best practices, and README storytelling.',
      lead: 'Varun Teja Goud',
    },
    {
      id: 'cal-7',
      title: 'Core Team Selection Interviews — Cohort 2026',
      date: '2026-07-18',
      time: '10:00 IST',
      category: 'Core Meetings',
      location: 'Block-A Seminar Room',
      description: 'Technical and leadership evaluations for incoming Domain Leads and Core Members.',
      lead: 'Sai Kiran Reddy',
    },
    {
      id: 'cal-8',
      title: 'GDG SVREC 2026–27 Core Team Induction',
      date: '2026-08-22',
      time: '15:00 IST',
      category: 'Hackathons/Milestones',
      location: 'SVR Innovation Auditorium',
      description: 'Official badge presentation and annual community mission launch.',
      lead: 'Sai Kiran Reddy',
    },
    {
      id: 'cal-9',
      title: 'Git, Linux & Cloud Fundamentals Bootcamp',
      date: '2026-09-19',
      time: '10:00 IST',
      category: 'Workshops/Events',
      location: 'Central Computer Lab 2',
      description: 'Foundational tooling workshop for 2nd-year engineering students across all branches.',
      lead: 'Karthikeya Rao',
    },
    {
      id: 'cal-10',
      title: 'Google Cloud Study Jam — SVREC Cohort',
      date: '2026-10-17',
      time: '09:30 IST',
      category: 'Workshops/Events',
      location: 'Block-B Innovation Lab',
      description: 'Hands-on labs covering Cloud Run, BigQuery, IAM, and GenAI APIs.',
      lead: 'Karthikeya Rao',
    },
    {
      id: 'cal-11',
      title: 'Core Executive Review & Event Readiness Sync',
      date: '2026-11-28',
      time: '16:30 IST',
      category: 'Core Meetings',
      location: 'Block-B Innovation Lab',
      description: 'Final milestone review for December Build with AI labs, AV check, and RSVP roster.',
      lead: 'Sai Kiran Reddy',
    },
    {
      id: 'cal-12',
      title: 'Build with AI Lab Notebooks & Portal Freeze',
      date: '2026-12-05',
      time: '20:00 IST',
      category: 'Project Deadlines',
      location: 'GitHub Organization',
      description: 'Mandatory code freeze for AI/ML workshop Colab notebooks and check-in portal.',
      lead: 'Ananya Sharma',
    },
    {
      id: 'cal-13',
      title: 'Build with AI: Applied GenAI Summit — SVREC',
      date: '2026-12-12',
      time: '09:30 IST',
      category: 'Workshops/Events',
      location: 'SVR Innovation Auditorium, Nandyal',
      description: 'Flagship full-day workshop on Gemini APIs, RAG architectures, and production evaluation.',
      lead: 'Ananya Sharma',
    },
    {
      id: 'cal-14',
      title: 'Core Monthly Retrospective & Hackathon Prep',
      date: '2026-12-15',
      time: '17:00 IST',
      category: 'Core Meetings',
      location: 'Block-A Conference Room',
      description: 'Post-summit debrief and judging panel lock for January 24-hour hackathon.',
      lead: 'Praveen Kumar Naidu',
    },
    {
      id: 'cal-15',
      title: 'Android Compose Study Jam: Offline-First Apps',
      date: '2026-12-20',
      time: '10:00 IST',
      category: 'Workshops/Events',
      location: 'Block-B Seminar Hall, SVREC',
      description: 'Hands-on Jetpack Compose, Material 3, and local Room persistence workshop.',
      lead: 'Harshitha Devi',
    },
    {
      id: 'cal-16',
      title: 'Hackathon Problem Statements & Rubric Freeze',
      date: '2026-12-28',
      time: '18:00 IST',
      category: 'Project Deadlines',
      location: 'GDG SVREC Vault',
      description: 'Finalize civic tech, agri-tech, and campus automation challenge tracks.',
      lead: 'Sai Kiran Reddy',
    },
    {
      id: 'cal-17',
      title: 'Nandyal Buildathon 2027 — 24-Hour Campus Hackathon',
      date: '2027-01-18',
      time: '09:00 IST',
      category: 'Hackathons/Milestones',
      location: 'SVREC Open Innovation Arena',
      description: '24-hour inter-collegiate product engineering sprint hosted by GDG on Campus SVREC.',
      lead: 'Sai Kiran Reddy',
    },
    {
      id: 'cal-18',
      title: 'Cloud Native & Production DevOps Day',
      date: '2027-02-06',
      time: '10:00 IST',
      category: 'Workshops/Events',
      location: 'Central Computer Lab 1, SVREC',
      description: 'Docker, Cloud Run autoscaling, observability, and zero-downtime deployments.',
      lead: 'Karthikeya Rao',
    },
  ];

  const events: StoredEvent[] = [
    {
      id: 'evt-1',
      title: 'Build with AI: Applied GenAI & Production Systems',
      tagline: 'Full-day hands-on engineering summit covering structured AI workflows, RAG, and deployment.',
      date: '2026-12-12',
      startTime: '09:30 IST',
      endTime: '16:30 IST',
      venue: 'SVR Innovation Auditorium, SVREC Campus, Nandyal',
      domain: 'Technical',
      speakerName: 'Raghavendra Prasad',
      speakerRole: 'Senior ML Systems Engineer, Bengaluru (SVREC Alumnus)',
      description:
        'Join GDG on Campus SVREC for an intensive applied engineering workshop. Participants will architect retrieval-augmented assistants, implement deterministic evaluation harnesses, and deploy production-ready endpoints from scratch.',
      coverImage: '/src/assets/images/event_ai_summit_1795709098132.jpg',
      capacity: 180,
      rsvpCount: 142,
      schedule: [
        {
          time: '09:30 – 10:15',
          title: 'Registration, Badge Pickup & Environment Check',
          speaker: 'Meghana Reddy & Volunteers',
        },
        {
          time: '10:15 – 11:30',
          title: 'Keynote: Designing Reliable AI Applications Beyond Demos',
          speaker: 'Raghavendra Prasad',
        },
        {
          time: '11:45 – 13:15',
          title: 'Hands-On Lab I: Structured Outputs & Grounded Retrieval',
          speaker: 'Ananya Sharma',
        },
        {
          time: '14:15 – 15:45',
          title: 'Hands-On Lab II: Deploying Scalable Backends on Cloud Run',
          speaker: 'Karthikeya Rao',
        },
        {
          time: '15:45 – 16:30',
          title: 'Lightning Demos, Q&A & Verified Certificate Issue',
          speaker: 'Sai Kiran Reddy',
        },
      ],
      rsvps: [
        {
          id: 'rsvp-1',
          name: 'Ananya Sharma',
          email: 'ananya@svrec.ac.in',
          department: 'CSM',
          memberId: 'mem-3',
          registeredAt: '2026-11-18T10:00:00.000Z',
        },
        {
          id: 'rsvp-2',
          name: 'Divya Sri Mallela',
          email: 'divya@svrec.ac.in',
          department: 'CSE',
          memberId: 'mem-4',
          registeredAt: '2026-11-19T12:15:00.000Z',
        },
        {
          id: 'rsvp-3',
          name: 'Vikram Aditya',
          email: 'vikram.23cse@svrec.ac.in',
          department: 'CSE',
          registeredAt: '2026-11-22T09:30:00.000Z',
        },
      ],
    },
    {
      id: 'evt-2',
      title: 'Android Compose Study Jam: Offline-First Architecture',
      tagline: 'Build crisp, resilient Android apps with Kotlin, Jetpack Compose, and Material 3.',
      date: '2026-12-20',
      startTime: '10:00 IST',
      endTime: '15:00 IST',
      venue: 'Block-B Seminar Hall, SVREC Campus, Nandyal',
      domain: 'Technical',
      speakerName: 'Harshitha Devi',
      speakerRole: 'Technical Core Member, GDG on Campus SVREC',
      description:
        'A focused technical deep-dive into declarative Android UI, unidirectional state flow, Room local caching, and Compose performance profiling tailored for campus builders.',
      coverImage: '/src/assets/images/event_android_jam_1795709098132.jpg',
      capacity: 90,
      rsvpCount: 68,
      schedule: [
        {
          time: '10:00 – 10:45',
          title: 'Modern Kotlin Coroutines & StateFlow Patterns',
          speaker: 'Harshitha Devi',
        },
        {
          time: '11:00 – 12:45',
          title: 'Codelab: Building Responsive Layouts in Jetpack Compose',
          speaker: 'Harshitha Devi',
        },
        {
          time: '13:45 – 15:00',
          title: 'Room Database Persistence & Play Console Pre-Launch Checks',
          speaker: 'Sai Kiran Reddy',
        },
      ],
      rsvps: [
        {
          id: 'rsvp-4',
          name: 'Varun Teja Goud',
          email: 'varun@svrec.ac.in',
          department: 'CSD',
          memberId: 'mem-7',
          registeredAt: '2026-11-21T14:20:00.000Z',
        },
      ],
    },
    {
      id: 'evt-3',
      title: 'Nandyal Buildathon 2027 — 24-Hour Campus Hackathon',
      tagline: 'Inter-collegiate engineering sprint solving regional civic, agri-tech, and campus challenges.',
      date: '2027-01-18',
      startTime: '09:00 IST',
      endTime: '12:00 IST (+1 Day)',
      venue: 'SVREC Open Innovation Arena & Labs, Nandyal',
      domain: 'Organizers',
      speakerName: 'Dr. K. Subba Reddy & Industry Jury',
      speakerRole: 'Faculty Advisor, SVREC & Google Developer Experts',
      description:
        'Our flagship 24-hour product hackathon bringing together 40 teams across Kurnool and Nandyal districts. Mentorship booths across Cloud, AI/ML, Android, Web, and Product Design run overnight.',
      coverImage: '/src/assets/images/event_hackathon_night_1795709098217.jpg',
      capacity: 160,
      rsvpCount: 118,
      schedule: [
        {
          time: 'Day 1 · 09:00',
          title: 'Opening Ceremony & Problem Track Reveal',
          speaker: 'Sai Kiran Reddy & Dr. K. Subba Reddy',
        },
        {
          time: 'Day 1 · 10:30',
          title: 'Hacking Begins & Architecture Mentor Office Hours',
          speaker: 'GDG Core Domain Leads',
        },
        {
          time: 'Day 1 · 20:00',
          title: 'Mid-Point Prototype Review & UX Design Clinic',
          speaker: 'Varun Teja Goud & Divya Sri Mallela',
        },
        {
          time: 'Day 2 · 09:30',
          title: 'Code Freeze, Live Jury Demos & Awards Ceremony',
          speaker: 'Industry Judging Panel',
        },
      ],
      rsvps: [
        {
          id: 'rsvp-5',
          name: 'Karthikeya Rao',
          email: 'karthik.cloud@gdgsvrec.org',
          department: 'ECE',
          memberId: 'mem-5',
          registeredAt: '2026-11-23T11:00:00.000Z',
        },
      ],
    },
  ];

  const resources: ResourceItem[] = [
    {
      id: 'res-1',
      title: 'GDG on Campus SVREC — Official Brand Logos & Guidelines',
      category: 'Brand Logos',
      description:
        'Vector SVG/PNG chapter lockups in dark and light variants, safe clear-space rules, and approved color hex tokens for Nandyal campus collateral.',
      url: 'https://developers.google.com/community/gdg',
      format: 'SVG · PNG · PDF',
      updatedAt: '2026-11-20',
      addedBy: 'Varun Teja Goud',
    },
    {
      id: 'res-2',
      title: 'Build with AI 2026 — Master Workshop Slide Deck',
      category: 'Slide Decks',
      description:
        'Executive 16:9 dark-slate slide master covering GenAI architecture diagrams, prompt patterns, and lab checkpoint dividers.',
      url: 'https://docs.google.com/presentation',
      format: 'Google Slides · 48 Slides',
      updatedAt: '2026-11-22',
      addedBy: 'Ananya Sharma',
    },
    {
      id: 'res-3',
      title: 'GDG SVREC GitHub Organization & Starter Templates',
      category: 'GitHub Repos',
      description:
        'Central repository index containing TypeScript full-stack templates, Compose starter apps, and Terraform Cloud Study Jam labs.',
      url: 'https://github.com/google-developer-groups',
      format: 'GitHub Org · MIT',
      updatedAt: '2026-11-24',
      addedBy: 'Divya Sri Mallela',
    },
    {
      id: 'res-4',
      title: 'Campus Event Operations & Run-of-Show Template',
      category: 'Event Templates',
      description:
        'Standard SVREC auditorium checklist covering HOD permission letters, AV sound-check schedule, QR check-in protocol, and post-event report format.',
      url: 'https://docs.google.com/document',
      format: 'Docx · Checklist',
      updatedAt: '2026-11-15',
      addedBy: 'Praveen Kumar Naidu',
    },
    {
      id: 'res-5',
      title: 'Cloud Study Jam — IAM & Cloud Run Lab Manual',
      category: 'Slide Decks',
      description:
        'Step-by-step facilitator guide and troubleshooting matrix for common GCP sandbox permissions and Docker build issues.',
      url: 'https://cloud.google.com/run/docs',
      format: 'PDF · 24 Pages',
      updatedAt: '2026-11-10',
      addedBy: 'Karthikeya Rao',
    },
    {
      id: 'res-6',
      title: 'Nandyal Buildathon 2027 — Jury Scoring Rubric & Pitch Deck',
      category: 'Event Templates',
      description:
        'Standardized 100-point engineering rubric (Architecture, Impact, UX Polish, Live Demo) and 5-slide team pitch starter.',
      url: 'https://docs.google.com/spreadsheets',
      format: 'Sheets · Rubric',
      updatedAt: '2026-11-23',
      addedBy: 'Sai Kiran Reddy',
    },
  ];

  const announcements: Announcement[] = [
    {
      id: 'ann-1',
      title: 'Build with AI Summit — Core Technical Dry Run',
      message:
        'All Domain Leads and event volunteers are requested to meet at Block-B Innovation Lab on Nov 28 at 4:30 PM IST for final AV and check-in portal verification.',
      priority: 'Important',
      pinnedBy: 'Sai Kiran Reddy',
      createdAt: '2026-11-25T10:30:00.000Z',
    },
    {
      id: 'ann-2',
      title: 'Nandyal Buildathon 2027 Team Registrations Open Soon',
      message:
        'Problem tracks for the 24-hour January hackathon will be published in the Resource Vault on Dec 28. Encourage 2nd and 3rd year teams to form early.',
      priority: 'General',
      pinnedBy: 'Praveen Kumar Naidu',
      createdAt: '2026-11-23T08:15:00.000Z',
    },
  ];

  const auditLogs: AuditLogEntry[] = [
    {
      id: 'log-1',
      actorName: 'Ananya Sharma',
      actorRole: 'member',
      action: "Updated 'Build GenAI Workshop Colab Notebooks & Evaluation Dataset' to In Review (90%)",
      target: 'task-1',
      category: 'Task',
      createdAt: '2026-11-26T06:55:00.000Z',
    },
    {
      id: 'log-2',
      actorName: 'Divya Sri Mallela',
      actorRole: 'member',
      action: "Updated 'Ship QR Check-In & Certificate Verification Portal' progress to 65%",
      target: 'task-2',
      category: 'Task',
      createdAt: '2026-11-26T05:10:00.000Z',
    },
    {
      id: 'log-3',
      actorName: 'Sai Kiran Reddy',
      actorRole: 'admin',
      action: "Approved deliverable 'Provision Cloud Run Sandbox Credits & Lab IAM Roles'",
      target: 'task-3',
      category: 'Task',
      createdAt: '2026-11-25T16:40:00.000Z',
    },
    {
      id: 'log-4',
      actorName: 'Praveen Kumar Naidu',
      actorRole: 'admin',
      action: "Published meeting minutes for 'Build with AI Summit — Final Readiness & Technical Dry Run'",
      target: 'mtg-1',
      category: 'Meeting',
      createdAt: '2026-11-25T12:20:00.000Z',
    },
    {
      id: 'log-5',
      actorName: 'Varun Teja Goud',
      actorRole: 'member',
      action: "Updated 'Design DevFest SVREC Stage Backdrop & Speaker Cards' to Completed",
      target: 'task-4',
      category: 'Task',
      createdAt: '2026-11-24T19:05:00.000Z',
    },
  ];

  return {
    members,
    tasks,
    meetings,
    calendar,
    events,
    resources,
    announcements,
    auditLogs,
    sessions: [],
  };
}

class PersistentStore {
  private state: DatabaseState;

  constructor() {
    this.state = this.loadOrSeed();
  }

  private loadOrSeed(): DatabaseState {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      try {
        const raw = fs.readFileSync(DB_FILE, 'utf8');
        const parsed = JSON.parse(raw) as DatabaseState;
        if (parsed && Array.isArray(parsed.members) && Array.isArray(parsed.tasks)) {
          // Prune expired sessions on load
          const now = Date.now();
          parsed.sessions = (parsed.sessions || []).filter(
            (s) => new Date(s.expiresAt).getTime() > now
          );
          // Normalize legacy member titles and @gdgsvrec.org emails to @svrec.ac.in
          const emailMigrationMap: Record<string, string> = {
            'lead@gdgsvrec.org': 'saikiran@svrec.ac.in',
            'vp@gdgsvrec.org': 'praveen@svrec.ac.in',
            'ananya.ai@gdgsvrec.org': 'ananya@svrec.ac.in',
            'divya.web@gdgsvrec.org': 'divya@svrec.ac.in',
            'karthik.cloud@gdgsvrec.org': 'karthikeya@svrec.ac.in',
            'harshitha.android@gdgsvrec.org': 'harshitha@svrec.ac.in',
            'varun.design@gdgsvrec.org': 'varun@svrec.ac.in',
            'meghana.ops@gdgsvrec.org': 'meghana@svrec.ac.in',
          };
          const domainMigrationMap: Record<string, 'Organizers' | 'Technical' | 'Social Media'> = {
            'AI/ML': 'Technical',
            Web: 'Technical',
            Cloud: 'Technical',
            Android: 'Technical',
            Design: 'Social Media',
            Management: 'Organizers',
          };
          let migrated = false;
          for (const m of parsed.members) {
            if (m.email && emailMigrationMap[m.email.toLowerCase()]) {
              m.email = emailMigrationMap[m.email.toLowerCase()];
              migrated = true;
            }
            const rawTitle = String(m.title);
            if (rawTitle === 'GDG Lead' || rawTitle === 'Vice President') {
              m.title = 'Organizer';
              migrated = true;
            } else if (rawTitle === 'Domain Lead') {
              m.title = m.id === 'mem-7' ? 'Associate Team' : 'Core Member';
              migrated = true;
            } else if (rawTitle === 'Core Member' && (m.id === 'mem-8' || m.id === 'mem-9' || m.id === 'mem-10')) {
              m.title = 'Associate Team';
              migrated = true;
            }
            const rawDomain = String(m.domain);
            if (m.title === 'Organizer' && rawDomain !== 'Organizers') {
              m.domain = 'Organizers';
              migrated = true;
            } else if (m.id === 'mem-8' && rawDomain !== 'Social Media') {
              m.domain = 'Social Media';
              migrated = true;
            } else if (domainMigrationMap[rawDomain]) {
              m.domain = domainMigrationMap[rawDomain];
              migrated = true;
            }
          }
          for (const t of parsed.tasks || []) {
            const rawDomain = String(t.domain);
            if (domainMigrationMap[rawDomain]) {
              t.domain = domainMigrationMap[rawDomain];
              migrated = true;
            }
          }
          for (const e of parsed.events || []) {
            const rawDomain = String(e.domain);
            if (e.id === 'evt-3' && rawDomain !== 'Organizers') {
              e.domain = 'Organizers';
              migrated = true;
            } else if (domainMigrationMap[rawDomain]) {
              e.domain = domainMigrationMap[rawDomain];
              migrated = true;
            }
          }
          // Enforce maximum of 1 active Admin account
          let seenAdmin = false;
          for (const m of parsed.members) {
            if (m.role === 'admin' && m.status === 'active') {
              if (!seenAdmin) {
                seenAdmin = true;
                if (
                  m.id === 'mem-1' &&
                  m.placeholderAdmin === undefined &&
                  !process.env.ADMIN_PASSWORD?.trim()
                ) {
                  m.placeholderAdmin = true;
                  migrated = true;
                }
              } else {
                m.role = 'member';
                m.placeholderAdmin = false;
                migrated = true;
              }
            }
          }
          if (migrated) {
            this.saveState(parsed);
          }
          return parsed;
        }
      } catch {
        // Fall through to re-seed cleanly if file is corrupted
      }
    }
    const seeded = createSeedData();
    this.saveState(seeded);
    return seeded;
  }

  private saveState(state: DatabaseState): void {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${DB_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmpPath, DB_FILE);
  }

  public getState(): DatabaseState {
    return this.state;
  }

  public commit(): void {
    this.saveState(this.state);
  }

  public logAudit(entry: {
    actorName: string;
    actorRole: Role;
    action: string;
    target: string;
    category: AuditLogEntry['category'];
  }): void {
    this.state.auditLogs.unshift({
      id: `log-${crypto.randomUUID().slice(0, 8)}`,
      actorName: entry.actorName,
      actorRole: entry.actorRole,
      action: entry.action,
      target: entry.target,
      category: entry.category,
      createdAt: new Date().toISOString(),
    });
    if (this.state.auditLogs.length > 200) {
      this.state.auditLogs = this.state.auditLogs.slice(0, 200);
    }
  }

  public createSession(memberId: string): string {
    const rawToken = crypto.randomBytes(32).toString('hex');
    const signedToken = signSessionToken(rawToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    this.state.sessions.push({
      tokenHash: hashToken(rawToken),
      memberId,
      createdAt: new Date().toISOString(),
      expiresAt,
    });
    // Keep session table tidy
    const now = Date.now();
    this.state.sessions = this.state.sessions.filter(
      (s) => new Date(s.expiresAt).getTime() > now
    );
    this.commit();
    return signedToken;
  }

  public resolveSession(signedToken: string): StoredMember | null {
    const rawToken = verifySignedToken(signedToken);
    if (!rawToken) return null;
    const tokenHash = hashToken(rawToken);
    const now = Date.now();
    const record = this.state.sessions.find(
      (s) => s.tokenHash === tokenHash && new Date(s.expiresAt).getTime() > now
    );
    if (!record) return null;
    const member = this.state.members.find(
      (m) => m.id === record.memberId && m.status === 'active'
    );
    return member ?? null;
  }

  public revokeSession(signedToken: string): void {
    const rawToken = verifySignedToken(signedToken);
    if (!rawToken) return;
    const tokenHash = hashToken(rawToken);
    this.state.sessions = this.state.sessions.filter((s) => s.tokenHash !== tokenHash);
    this.commit();
  }
}

export const store = new PersistentStore();
