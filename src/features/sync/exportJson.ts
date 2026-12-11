import { save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import { dumpAll } from "../../db/repos/exportRepo";
import { todayLocal } from "../../lib/dates";

export async function exportAllToJson(): Promise<"saved" | "cancelled"> {
  const data = await dumpAll();
  const path = await save({
    defaultPath: `haven_export_${todayLocal()}.json`,
    filters: [{ name: "JSON", extensions: ["json"] }],
  });
  if (!path) {
    return "cancelled";
  }
  await writeTextFile(path, JSON.stringify(data, null, 2));
  return "saved";
}
