import { invoke } from "@tauri-apps/api/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addAgentProject,
  getActiveAgentProjectId,
  listAgentProjects,
  listAgyQuotaSnapshots,
  recordAgyQuotaSnapshots,
  removeAgentProject,
  reorderAgentProjects,
  setActiveAgentProjectId,
  type AgentProject,
} from "../../db/repos/agentRepo";
import { getSetting } from "../../db/repos/settingsRepo";
import type {
  ActivityHeatmapResponse,
  AgentTelemetryResponse,
  GitFetchResult,
  GitRepoStatus,
  OpenCodeDailyStatsResponse,
} from "../../types/ipc";
import { parseAgyQuota, type QuotaItem } from "../quota/quotaParser";

const AGENT_PROJECTS_KEY = ["agent-projects"] as const;

export async function fetchAndRecordAgyQuota(
  onRecorded?: (() => void) | unknown,
): Promise<QuotaItem[]> {
  const raw = await invoke<unknown>("get_agy_quota");
  const items = parseAgyQuota(raw);

  const snapshots = items.map((item) => ({
    modelGroup: item.modelGroup ?? item.label.split(" - ")[0] ?? item.label,
    windowLabel: item.windowLabel ?? "Default",
    remainingPct: item.percent,
    resetAt: item.resetAt ?? null,
  }));
  // Fire-and-forget: kegagalan pencatatan tidak boleh menggagalkan tampilan kuota.
  const notify = typeof onRecorded === "function" ? onRecorded : undefined;
  void recordAgyQuotaSnapshots(snapshots)
    .then((inserted) => {
      if (inserted > 0) notify?.();
    })
    .catch(() => undefined);

  return items;
}

export function useAgyQuotaQuery() {
  const qc = useQueryClient();
  return useQuery({
    queryKey: ["agy-quota"],
    queryFn: () =>
      fetchAndRecordAgyQuota(() => {
        void qc.invalidateQueries({ queryKey: ["agy-quota-snapshots"] });
      }),
    refetchInterval: 300_000,
    staleTime: 30_000,
    retry: 1,
    refetchIntervalInBackground: false,
  });
}

export function useAgyBurnRateQuery(hoursBack?: number | null) {
  return useQuery({
    queryKey: ["agy-quota-snapshots", hoursBack ?? "all"],
    queryFn: () => listAgyQuotaSnapshots(hoursBack),
  });
}

export function useOpenCodeStatsQuery(days: 7 | 14 | 30) {
  return useQuery({
    queryKey: ["opencode-daily-stats", days],
    queryFn: async () => {
      const overridePath = await getSetting("opencode_db_path");
      return invoke<OpenCodeDailyStatsResponse>("get_opencode_daily_stats", {
        days,
        overridePath,
      });
    },
    refetchInterval: 300_000,
    refetchIntervalInBackground: false,
  });
}

export function useAgentProjects() {
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: AGENT_PROJECTS_KEY,
    queryFn: async () => {
      const [projects, activeProjectId] = await Promise.all([
        listAgentProjects(),
        getActiveAgentProjectId(),
      ]);
      return { projects, activeProjectId };
    },
  });

  const invalidateProjects = () =>
    qc.invalidateQueries({ queryKey: AGENT_PROJECTS_KEY });

  const addMutation = useMutation({
    mutationFn: (path: string): Promise<AgentProject> => addAgentProject({ path }),
    onSuccess: invalidateProjects,
  });
  const removeMutation = useMutation({
    mutationFn: async (id: string) => {
      const activeId = await getActiveAgentProjectId().catch(() => null);
      await removeAgentProject(id);
      if (activeId === id) {
        await setActiveAgentProjectId(null);
      }
    },
    onSuccess: invalidateProjects,
  });
  const selectMutation = useMutation({
    mutationFn: (id: string) => setActiveAgentProjectId(id),
    onSuccess: invalidateProjects,
  });

  return {
    ...query,
    projects: query.data?.projects ?? [],
    activeProjectId: query.data?.activeProjectId ?? null,
    addProject: addMutation.mutateAsync,
    removeProject: removeMutation.mutateAsync,
    selectProject: selectMutation.mutateAsync,
  };
}

export function useReorderAgentProjects() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (orderedIds: string[]) => reorderAgentProjects(orderedIds),
    onSuccess: () => qc.invalidateQueries({ queryKey: AGENT_PROJECTS_KEY }),
  });
}

export function useGitReposStatusQuery(paths: string[]) {
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ["git-repos-status", paths],
    queryFn: () => invoke<GitRepoStatus[]>("get_git_repos_status", { paths }),
    enabled: paths.length > 0,
    refetchInterval: 300_000,
    refetchIntervalInBackground: false,
  });

  const fetchMutation = useMutation({
    mutationFn: (path: string) =>
      invoke<GitFetchResult>("fetch_git_repo", { path }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["git-repos-status"] }),
  });

  return {
    ...query,
    fetchRepo: fetchMutation.mutateAsync,
  };
}

export function useAgentTelemetryQuery(projectPath: string | null) {
  return useQuery({
    queryKey: ["agent-telemetry", projectPath],
    queryFn: () =>
      invoke<AgentTelemetryResponse>("get_agent_telemetry", { projectPath }),
    enabled: Boolean(projectPath),
    refetchInterval: (query) => (query.state.data?.isRunning ? 2_000 : 10_000),
    refetchIntervalInBackground: false,
  });
}

export function useAgentActivityHeatmapQuery() {
  return useQuery({
    queryKey: ["agent-activity-heatmap"],
    queryFn: async () => {
      const opencodeOverridePath = await getSetting("opencode_db_path");
      return invoke<ActivityHeatmapResponse>("get_agent_activity_heatmap", {
        opencodeOverridePath,
      });
    },
    refetchInterval: 300_000,
    staleTime: 60_000,
    refetchIntervalInBackground: false,
  });
}
