import type { ComponentType } from "react";
import { DiagnosticsSection } from "./DiagnosticsSection";

export type SettingsSectionId = "diagnostics";

export interface SettingsSectionDef {
  id: SettingsSectionId;
  title: string;
  Component: ComponentType;
}

export const SETTINGS_SECTIONS: SettingsSectionDef[] = [
  { id: "diagnostics", title: "Diagnostik", Component: DiagnosticsSection },
];
