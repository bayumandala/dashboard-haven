import { invoke } from "@tauri-apps/api/core";
import type { OutlookFetchResult } from "../../types/ipc";
import type { EmailProvider } from "./EmailProvider";

export class OutlookNotRunningError extends Error {
  constructor(message = "Classic Outlook is not running") {
    super(message);
    this.name = "OutlookNotRunningError";
  }
}

export const outlookComProvider: EmailProvider = {
  id: "outlook-com",
  async fetchRecentEmails(hours: number) {
    const res = await invoke<OutlookFetchResult>("fetch_outlook_emails", { hours });
    if (res.status === "outlook_not_running") {
      throw new OutlookNotRunningError(res.message ?? undefined);
    }
    if (res.status === "error") {
      throw new Error(res.message ?? "Outlook fetch failed");
    }
    return res.emails;
  },
  async openOriginalEmail(entryId: string) {
    try {
      await invoke("open_outlook_email", { entryId });
    } catch (err) {
      if (String(err).includes("OUTLOOK_NOT_RUNNING")) {
        throw new OutlookNotRunningError();
      }
      throw err;
    }
  },
};
