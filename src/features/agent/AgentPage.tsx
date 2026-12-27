import { useMemo, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { toast } from "sonner";
import { DriftColumn } from "../../components/layout/DriftColumn";
import type { GitRepoStatus } from "../../types/ipc";
import { ActivityHeatmapCard } from "./ActivityHeatmapCard";
import { AgentHistoryPanel, AgentLogPanel } from "./AgentLogPanel";
import { AgentStatusPanel } from "./AgentStatusPanel";
import { AgyBurnRateChart } from "./AgyBurnRateChart";
import { AgyQuotaCompactCard } from "./AgyQuotaCompactCard";
import { GitProjectsStrip } from "./GitProjectsStrip";
import { OpenCodeDailyChart } from "./OpenCodeDailyChart";
import {
  useAgentProjects,
  useAgentTelemetryQuery,
  useAgentActivityHeatmapQuery,
  useAgyBurnRateQuery,
  useAgyQuotaQuery,
  useGitReposStatusQuery,
  useOpenCodeStatsQuery,
} from "./useAgentData";

export function AgentPage() {
  const [openCodeDays, setOpenCodeDays] = useState<7 | 14 | 30>(7);
  const [fetchingRepoPaths, setFetchingRepoPaths] = useState<Set<string>>(new Set());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const quota = useAgyQuotaQuery();
  const burnRate = useAgyBurnRateQuery();
  const openCodeStats = useOpenCodeStatsQuery(openCodeDays);
  const activityHeatmap = useAgentActivityHeatmapQuery();

  const {
    projects,
    activeProjectId,
    addProject,
    removeProject,
    selectProject,
    isLoading: projectsLoading,
    isError: projectsIsError,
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
    setFetchingRepoPaths((prev) => new Set(prev).add(path));
    try {
      const result = await gitStatus.fetchRepo(path);
      if (result.ok) toast.success("Fetch berhasil");
      else toast.error(result.error ?? "Fetch gagal");
    } catch (err) {
      const detail = err instanceof Error ? err.message : typeof err === "string" ? err : null;
      toast.error(detail ? `Fetch gagal: ${detail}` : "Fetch gagal");
    } finally {
      setFetchingRepoPaths((prev) => {
        const next = new Set(prev);
        next.delete(path);
        return next;
      });
    }
  };

  const handleSelectProject = async (id: string) => {
    try {
      await selectProject(id);
    } catch (err) {
      const detail = err instanceof Error ? err.message : typeof err === "string" ? err : null;
      toast.error(detail ? `Gagal memilih proyek: ${detail}` : "Gagal memilih proyek");
    }
  };

  const handleRemoveProject = async (id: string) => {
    try {
      await removeProject(id);
    } catch (err) {
      const detail = err instanceof Error ? err.message : typeof err === "string" ? err : null;
      toast.error(detail ? `Gagal menghapus proyek: ${detail}` : "Gagal menghapus proyek");
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1600px] p-3 sm:p-4 lg:h-[calc(100dvh-var(--topbar-h))] lg:overflow-y-auto">
      <h1 className="sr-only">Agen AI</h1>
      <div className="grid gap-4 lg:h-full lg:min-h-[640px] lg:grid-rows-[minmax(160px,26fr)_minmax(256px,42fr)_minmax(190px,32fr)]">
        <DriftColumn index={0} total={3} className="grid min-h-0 grid-cols-1 gap-3 lg:grid-cols-[2fr_4fr_4fr]">
          <AgyQuotaCompactCard
            items={quota.data ?? []}
            dataUpdatedAt={quota.dataUpdatedAt}
            isLoading={quota.isLoading}
            isFetching={quota.isFetching}
            isError={quota.isError}
            onRefresh={() => void quota.refetch()}
          />
          <AgyBurnRateChart
            snapshots={burnRate.data ?? []}
            isLoading={burnRate.isLoading}
            isError={burnRate.isError}
          />
          <OpenCodeDailyChart
            stats={openCodeStats.data}
            isLoading={openCodeStats.isLoading}
            isError={openCodeStats.isError}
            days={openCodeDays}
            onDaysChange={setOpenCodeDays}
          />
        </DriftColumn>

        <DriftColumn index={1} total={3} className="grid min-h-0 grid-cols-1 gap-3 lg:grid-cols-[30fr_40fr_30fr]">
          <GitProjectsStrip
            projects={projects}
            statuses={statuses}
            activeProjectId={activeProject?.id ?? null}
            isFetchingStatus={gitStatus.isFetching}
            isError={gitStatus.isError || projectsIsError}
            fetchingRepoPaths={fetchingRepoPaths}
            onSelectProject={(id) => void handleSelectProject(id)}
            onAddFolder={() => void handleAddFolder()}
            onRemoveProject={(id) => void handleRemoveProject(id)}
            onRefreshAll={() => void gitStatus.refetch()}
            onFetchRepo={(path) => void handleFetchRepo(path)}
          />
          <AgentStatusPanel
            projectName={activeProject?.name ?? null}
            telemetry={telemetry.data}
            isLoading={telemetry.isLoading || projectsLoading}
            isError={telemetry.isError || projectsIsError}
          />
          <AgentLogPanel
            projectName={activeProject?.name ?? null}
            telemetry={telemetry.data}
            isLoading={telemetry.isLoading || projectsLoading}
            isError={telemetry.isError || projectsIsError}
          />
        </DriftColumn>

        <DriftColumn index={2} total={3} className="grid min-h-0 grid-cols-1 gap-3 lg:grid-cols-[30fr_40fr_30fr]">
          <ActivityHeatmapCard
            className="lg:col-span-2"
            data={activityHeatmap.data}
            isLoading={activityHeatmap.isLoading}
            isError={activityHeatmap.isError}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
          />
          <AgentHistoryPanel
            projectName={activeProject?.name ?? null}
            telemetry={telemetry.data}
            isLoading={telemetry.isLoading || projectsLoading}
            isError={telemetry.isError || projectsIsError}
            selectedDate={selectedDate}
            onClearDate={() => setSelectedDate(null)}
          />
        </DriftColumn>
      </div>
    </div>
  );
}

export default AgentPage;
