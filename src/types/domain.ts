export type ID = string;
export type IsoDateTime = string;
export type LocalDate = string;
export type ProjectCategory = "Kerja" | "Pribadi";
export type LifecycleStatus = "Ide" | "Aktif" | "Ditunda" | "Selesai";
export type HealthStatus = "Aman" | "Berisiko" | "Terhambat";
export type TaskPriority = "MIT" | "Reguler" | "Inbox";
export type Importance = "High" | "Med" | "Low";
export type RoutineTime = "Pagi" | "Siang" | "Malam";
export type EventSource = "outlook" | "google" | "local";
export type ResponseStatus = "confirmed" | "tentative" | "declined";
export type EmailCategory = "Action" | "FYI" | "Schedule";
export type EmailTriageStatus = "pending" | "task_created" | "archived";

export interface Task {
  id: ID;
  projectId: ID | null;
  sourceEmailId: ID | null;
  title: string;
  priority: TaskPriority;
  importance: Importance;
  dueDate: LocalDate | null;
  estMinutes: number;
  actualMinutes: number;
  note: string | null;
  folderPath: string | null;
  isDone: boolean;
  completedAt: IsoDateTime | null;
  sortOrder: number;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}
export interface TaskWithProject extends Task {
  projectName: string | null;
  projectCategory: ProjectCategory | null;
}
export interface TodayBuckets {
  mits: TaskWithProject[];
  supporting: (TaskWithProject & { isOverdue: boolean })[];
  inbox: TaskWithProject[];
}

export interface Project {
  id: ID;
  name: string;
  category: ProjectCategory;
  lifecycleStatus: LifecycleStatus;
  healthStatus: HealthStatus;
  blockerNote: string | null;
  deadline: LocalDate | null;
  sortOrder: number;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}
export interface ProjectCardData extends Project {
  totalTasks: number;
  doneTasks: number;
  progressPct: number;
  nextAction: Pick<Task, "id" | "title" | "dueDate" | "priority"> | null;
}

export interface CalendarEvent {
  id: ID;
  externalUid: string | null;
  source: EventSource;
  title: string;
  location: string | null;
  meetingUrl: string | null;
  body: string | null;
  startTime: IsoDateTime;
  endTime: IsoDateTime;
  isAllDay: boolean;
  responseStatus: ResponseStatus;
  lastSynced: IsoDateTime | null;
}

export interface Habit {
  id: ID;
  name: string;
  targetPerWeek: number;
  routineTime: RoutineTime;
  targetMetric: number | null;
  unit: string | null;
  sortOrder: number;
  isActive: boolean;
  createdAt: IsoDateTime;
}
export interface HabitToday extends Habit {
  completedToday: boolean;
  metricToday: number | null;
}

export interface SkillLog {
  id: ID;
  topic: string;
  sourceMaterial: string | null;
  durationMinutes: number;
  keyTakeaway: string | null;
  logDate: LocalDate;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

export interface DailyReview {
  id: ID;
  reviewDate: LocalDate;
  energyScore: number | null;
  focusScore: number | null;
  dailyWin: string | null;
  adjustmentNote: string | null;
  closedAt: IsoDateTime | null;
}
export interface EmailDigest {
  id: ID;
  entryId: string;
  conversationId: string | null;
  unread?: boolean | null;
  threadCount: number;
  senderName: string;
  senderEmail: string | null;
  subject: string;
  receivedAt: IsoDateTime;
  category: EmailCategory;
  extractiveSummary: string;
  cleanedBody: string | null;
  aiSummary: string | null;
  triageStatus: EmailTriageStatus;
  linkedProjectId: ID | null;
  linkedProjectName?: string | null;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

export interface ReminderCounts {
  overdue: number;
  dueThisWeek: number;
  actionEmails: number;
  riskyProjects: number;
}
