import { describe, expect, it } from "vitest";
import type { LocalDate } from "../types/domain";
import type { SyncSourceStatus } from "../types/integrations";
import { syncHubIndicator } from "./syncIndicator";

const today: LocalDate = "2026-12-09";

function source(
  state: SyncSourceStatus["state"],
): SyncSourceStatus {
  return {
    id: "ics-outlook",
    label: "Kalender Outlook (.ics)",
    state,
    lastSyncedAt: null,
    lastError: null,
  };
}

function atLocal(ld: LocalDate): string {
  const [y, m, d] = ld.split("-").map(Number);
  return new Date(y, m - 1, d, 7, 12).toISOString();
}

describe("syncHubIndicator", () => {
  it("returns warning when last backup status is error", () => {
    expect(
      syncHubIndicator(
        {
          backupDirSet: true,
          lastBackupStatus: "error:BACKUP_DIR_NOT_FOUND",
          lastBackupAt: atLocal(today),
          sources: [],
        },
        today,
      ),
    ).toBe("warning");
  });

  it("returns healthy when backup ok today and sources not_configured", () => {
    expect(
      syncHubIndicator(
        {
          backupDirSet: true,
          lastBackupStatus: "ok",
          lastBackupAt: atLocal(today),
          sources: [source("not_configured")],
        },
        today,
      ),
    ).toBe("healthy");
  });

  it("returns healthy when last backup was yesterday", () => {
    expect(
      syncHubIndicator(
        {
          backupDirSet: true,
          lastBackupStatus: "ok",
          lastBackupAt: atLocal("2026-12-08"),
          sources: [],
        },
        today,
      ),
    ).toBe("healthy");
  });

  it("returns neutral when backup folder is not set", () => {
    expect(
      syncHubIndicator(
        {
          backupDirSet: false,
          lastBackupStatus: null,
          lastBackupAt: null,
          sources: [source("not_configured")],
        },
        today,
      ),
    ).toBe("neutral");
  });

  it("returns warning when any source is in error state", () => {
    expect(
      syncHubIndicator(
        {
          backupDirSet: true,
          lastBackupStatus: "ok",
          lastBackupAt: atLocal(today),
          sources: [source("error")],
        },
        today,
      ),
    ).toBe("warning");
  });

  it("returns neutral when last backup is older than yesterday", () => {
    expect(
      syncHubIndicator(
        {
          backupDirSet: true,
          lastBackupStatus: "ok",
          lastBackupAt: atLocal("2026-12-06"),
          sources: [],
        },
        today,
      ),
    ).toBe("neutral");
  });
});
