/// <reference types="vite/client" />
import outlookUnread007 from "./007_outlook_unread.sql?raw";
import habitsHabitnow008 from "./008_habits_habitnow.sql?raw";
import init001 from "./001_init.sql?raw";
import m2EmailBody002 from "./002_m2_email_body.sql?raw";
import eventBody003 from "./003_event_body.sql?raw";
import agentDashboard004 from "./004_agent_dashboard.sql?raw";
import agentActivityHeatmap005 from "./005_agent_activity_heatmap.sql?raw";
import taskDetails006 from "./006_task_details.sql?raw";

export interface Migration {
  version: number;
  name: string;
  sql: string;
}

export const MIGRATIONS: Migration[] = [
  { version: 1, name: "init", sql: init001 },
  { version: 2, name: "m2_email_body", sql: m2EmailBody002 },
  { version: 3, name: "event_body", sql: eventBody003 },
  { version: 4, name: "agent_dashboard", sql: agentDashboard004 },
  { version: 5, name: "agent_activity_heatmap", sql: agentActivityHeatmap005 },
  { version: 6, name: "task_details", sql: taskDetails006 },
  { version: 7, name: "outlook_unread", sql: outlookUnread007 },
  { version: 8, name: "habits_habitnow", sql: habitsHabitnow008 },
];
