import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { invalidate, qk } from "../../app/queryClient";
import {
  clearAiSummary,
  linkProject,
  listDigests,
  saveAiSummary,
  setTriage,
} from "../../db/repos/emailRepo";
import { getSetting } from "../../db/repos/settingsRepo";
import { createTask } from "../../db/repos/tasksRepo";
import {
  OutlookNotRunningError,
  outlookComProvider,
} from "../../integrations/email/OutlookComProvider";
import { listSyncSources } from "../../integrations/syncRegistry";
import { todayLocal } from "../../lib/dates";
import type { EmailCategory, EmailDigest, ID } from "../../types/domain";

export type AiMode = "copy" | "byok";
export type AiProvider = "gemini" | "openai";

export interface PrivacyAiSettings {
  customKeywords: string[];
  mode: AiMode;
  provider: AiProvider;
}

export function usePrivacyAiSettings() {
  return useQuery({
    queryKey: qk.setting("privacy-ai-settings"),
    queryFn: async (): Promise<PrivacyAiSettings> => {
      const [rawKeywords, rawMode, rawProvider] = await Promise.all([
        getSetting("privacy.custom_sensitive_keywords"),
        getSetting("ai.mode"),
        getSetting("ai.provider"),
      ]);
      let customKeywords: string[] = [];
      if (rawKeywords) {
        try {
          const parsed: unknown = JSON.parse(rawKeywords);
          if (Array.isArray(parsed)) {
            customKeywords = parsed.filter((item): item is string => typeof item === "string");
          }
        } catch {
          customKeywords = [];
        }
      }
      return {
        customKeywords,
        mode: rawMode === "byok" ? "byok" : "copy",
        provider: rawProvider === "openai" ? "openai" : "gemini",
      };
    },
  });
}

export function useClearAiSummary() {
  return useMutation({
    mutationFn: (digestId: ID) => clearAiSummary(digestId),
    onSuccess: () => invalidate.emails(),
  });
}

export function useSaveAiSummary() {
  return useMutation({
    mutationFn: ({ digestId, summary }: { digestId: ID; summary: string }) =>
      saveAiSummary(digestId, summary),
    onSuccess: () => invalidate.emails(),
  });
}

export function useEmailDigests(category: EmailCategory | "Semua") {
  return useQuery({
    queryKey: qk.emailDigests(category),
    queryFn: () => listDigests({ category, includeArchived: false }),
  });
}

export function useEmailSyncNow() {
  return useMutation({
    mutationFn: async () => {
      const source = listSyncSources().find((s) => s.id === "email-outlook");
      if (!source) throw new Error("Sumber Email Classic Outlook tidak ditemukan");
      return source.syncNow();
    },
    onSuccess: () => {
      invalidate.emails();
      invalidate.sync();
    },
  });
}

export function useCreateTaskFromEmail() {
  return useMutation({
    mutationFn: async (digest: EmailDigest) => {
      const today = todayLocal();
      await createTask({
        title: digest.subject,
        priority: "Reguler",
        dueDate: today,
        projectId: digest.linkedProjectId,
        sourceEmailId: digest.id,
      });
      await setTriage(digest.id, "task_created");
    },
    onSuccess: () => {
      invalidate.tasks();
      invalidate.emails();
    },
  });
}

export function useLinkEmailProject() {
  return useMutation({
    mutationFn: ({ digestId, projectId }: { digestId: ID; projectId: ID }) =>
      linkProject(digestId, projectId),
    onSuccess: () => invalidate.emails(),
  });
}

export function useArchiveEmail() {
  return useMutation({
    mutationFn: (digestId: ID) => setTriage(digestId, "archived"),
    onSuccess: () => invalidate.emails(),
  });
}

export function useOpenOriginalEmail() {
  return useMutation({
    mutationFn: (entryId: string) => outlookComProvider.openOriginalEmail(entryId),
    onError: (error) => {
      const offline =
        error instanceof OutlookNotRunningError ||
        (error instanceof Error && error.name === "OutlookNotRunningError");
      if (offline) {
        toast.warning("Classic Outlook sedang tertutup. Buka Outlook dulu untuk melihat email asli.");
      } else {
        toast.error("Gagal membuka email asli");
      }
    },
  });
}
