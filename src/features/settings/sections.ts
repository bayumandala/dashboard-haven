import type { ComponentType } from "react";
import { BackupSection } from "./BackupSection";
import { DiagnosticsSection } from "./DiagnosticsSection";
import { TimerSection } from "./TimerSection";
import { IntegrationsSection } from "./IntegrationsSection";

export type SettingsSectionId = "diagnostics" | "timer" | "integrations" | "backup";

export interface SettingsSectionDef {
  id: SettingsSectionId;
  title: string;
  Component: ComponentType;
}

export const SETTINGS_SECTIONS: SettingsSectionDef[] = [
  { id: "diagnostics", title: "Diagnostik", Component: DiagnosticsSection },
  { id: "timer", title: "Timer", Component: TimerSection },
  { id: "integrations", title: "Integrasi", Component: IntegrationsSection },
  { id: "backup", title: "Backup", Component: BackupSection },
];
