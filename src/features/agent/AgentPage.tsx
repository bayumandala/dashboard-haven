import { useMemo, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { toast } from "sonner";
import type { GitRepoStatus } from "../../types/ipc";
import { AgentLogPanel } from "./AgentLogPanel";
import { AgentStatusPanel } from "./AgentStatusPanel";
import { AgyBurnRateChart } from "./AgyBurnRateChart";
import { AgyQuotaCompactCard } from "./AgyQuotaCompactCard";
import { GitProjectsStrip } from "./GitProjectsStrip";
import { OpenCodeDailyChart } from "./OpenCodeDailyChart";
import {
  useAgentProjects,
  useAgentTelemetryQuery,
  useAgyBurnRateQuery,
  useAgyQuotaQuery,
  useGitReposStatusQuery,
  useOpenCodeStatsQuery,
} from "./useAgentData";

export function AgentPage() {
  const [openCodeDays, setOpenCodeDays] = useState<7 | 14 | 30>(7);
  const [fetchingRepoPath, setFetchingRepoPath] = useState<string | null>(null);

  const quota = useAgyQuotaQuery();
  const burnRate = useAgyBurnRateQuery(168);
  const openCodeStats = useOpenCodeStatsQuery(openCodeDays);

  const {
    projects,
    activeProjectId,
    addProject,
    removeProject,
    selectProject,
    isLoading: projectsLoading,
  } = useAgentProjects();

  const activeProject =
    projects.find((project) => project.id === activeProjectId) ?? projects[0] ?? null;

  const projectPaths = useMemo(
    () => projects.map((project) => project.path),
    [projects],
  );
  const gitStatus = useGitReposStatusQuery(projectPaths);
  const statuses = useMemo(() => {
    const map = new Map<string, GitRepoStatus>();
    for (const status of gitStatus.data ?? []) map.set(status.path, status);
    return map;
  }, [gitStatus.data]);

  const telemetry = useAgentTelemetryQuery(activeProject?.path ?? null);

  const handleAddFolder = async () => {
    try {
      const selected = await open({
        directory: true,
        multiple: false,
        title: "Pilih Folder Repository Git",
      });
      if (typeof selected !== "string") return;
      const created = await addProject(selected);
      await selectProject(created.id);
      toast.success(`${created.name} ditambahkan`);
    } catch (err) {
      const detail = err instanceof Error ? err.message : typeof err === "string" ? err : null;
      toast.error(detail ? `Gagal menambah folder repo: ${detail}` : "Gagal menambah folder repo");
    }
  };

  const handleFetchRepo = async (path: string) => {
    setFetchingRepoPath(path);
    try {
      const result = await gitStatus.fetchRepo(path);
      if (result.ok) toast.success("Fetch berhasil");
      else toast.error(result.error ?? "Fetch gagal");
    } catch (err) {
      const detail = err instanceof Error ? err.message : typeof err === "string" ? err : null;
      toast.error(detail ? `Fetch gagal: ${detail}` : "Fetch gagal");
    } finally {
      setFetchingRepoPath(null);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1600px] px-3 pb-3 pt-2 lg:h-[calc(100dvh-60px)] lg:overflow-y-auto">
      <div className="grid gap-2.5 lg:h-full lg:min-h-[640px] lg:grid-rows-[minmax(160px,26fr)_minmax(256px,42fr)_minmax(190px,32fr)]">
        <div className="grid min-h-0 grid-cols-1 gap-2.5 lg:grid-cols-[2fr_4fr_4fr]">
          <AgyQuotaCompactCard
            items={quota.data ?? []}
            isLoading={quota.isLoading}
            isFetching={quota.isFetching}
            isError={quota.isError}
            onRefresh={() => void quota.refetch()}
          />
          <AgyBurnRateChart
            snapshots={burnRate.data ?? []}
            isLoading={burnRate.isLoading}
          />
          <OpenCodeDailyChart
            stats={openCodeStats.data}
            isLoading={openCodeStats.isLoading}
            days={openCodeDays}
            onDaysChange={setOpenCodeDays}
          />
        </div>

        <div className="grid min-h-0 grid-cols-1 gap-2.5 lg:grid-cols-[3fr_2fr]">
          <GitProjectsStrip
            projects={projects}
            statuses={statuses}
            activeProjectId={activeProject?.id ?? null}
            isFetchingStatus={gitStatus.isFetching}
            fetchingRepoPath={fetchingRepoPath}
            onSelectProject={(id) => void selectProject(id)}
            onAddFolder={() => void handleAddFolder()}
            onRemoveProject={(id) => void removeProject(id)}
            onRefreshAll={() => void gitStatus.refetch()}
            onFetchRepo={(path) => void handleFetchRepo(path)}
          />
          <AgentStatusPanel
            projectName={activeProject?.name ?? null}
            telemetry={telemetry.data}
            isLoading={telemetry.isLoading || projectsLoading}
          />
        </div>

        <div className="min-h-0">
          <AgentLogPanel
            projectName={activeProject?.name ?? null}
            telemetry={telemetry.data}
            isLoading={telemetry.isLoading || projectsLoading}
          />
        </div>
      </div>
    </div>
  );
}

export default AgentPage;
