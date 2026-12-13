import { CloudDownload, FolderPlus, GitBranch, RefreshCw, Trash2 } from "lucide-react";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui/Popover";
import { SectionHeader } from "../../components/ui/SectionHeader";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/Tooltip";
import type { AgentProject } from "../../db/repos/agentRepo";
import { formatRelativeTime } from "../../lib/agentFormat";
import { cn } from "../../lib/cn";
import type { GitRepoStatus } from "../../types/ipc";
import { StateBadge } from "./AgentStatusPanel";

function RepoCard({
  project,
  index,
  status,
  isActive,
  isFetching,
  isStatusError = false,
  onSelect,
  onRemove,
  onFetch,
}: {
  project: AgentProject;
  index: number;
  status: GitRepoStatus | undefined;
  isActive: boolean;
  isFetching: boolean;
  isStatusError?: boolean;
  onSelect: () => void;
  onRemove: () => void;
  onFetch: () => void;
}) {
  const fetchLabel = status?.lastFetchedMs
    ? `Fetch terakhir: ${formatRelativeTime(status.lastFetchedMs)}`
    : "Belum pernah fetch";
  const extraBranches = status
    ? status.localBranches.filter((branch) => branch !== status.currentBranch).length
    : 0;

  return (
    <div
      style={{ animationDelay: `${Math.min(index, 6) * 45}ms` }}
      className={cn(
        "task-row-in flex w-[270px] shrink-0 flex-col justify-between gap-2 rounded-[var(--radius-control)] border p-2.5 text-left transition-colors",
        isActive
          ? "border-sage-strong bg-sage-soft/25"
          : "border-sand bg-cream hover:border-sage",
      )}
    >
      <div className="flex items-start justify-between gap-1.5">
        <button
          type="button"
          aria-pressed={isActive}
          aria-label={`Pilih proyek ${project.name}`}
          onClick={onSelect}
          className="min-h-9 min-w-0 flex-1 truncate rounded-[var(--radius-control)] text-left text-sm font-semibold text-forest lg:min-h-6"
        >
          {project.name}
        </button>
        <div className="flex shrink-0 items-center gap-0.5">
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label={fetchLabel}
                disabled={isFetching}
                onClick={(event) => {
                  event.stopPropagation();
                  onFetch();
                }}
                className="pressable inline-flex h-11 w-11 items-center justify-center rounded-full text-forest-muted transition-colors hover:bg-sand/60 hover:text-forest disabled:opacity-60 lg:h-6 lg:w-6"
              >
                {isFetching ? (
                  <RefreshCw size={12} aria-hidden className="animate-spin" />
                ) : (
                  <CloudDownload size={12} aria-hidden />
                )}
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom">{fetchLabel}</TooltipContent>
          </Tooltip>
          <button
            type="button"
            aria-label={`Hapus proyek ${project.name}`}
            onClick={(event) => {
              event.stopPropagation();
              onRemove();
            }}
            className="pressable inline-flex h-11 w-11 items-center justify-center rounded-full text-forest-muted transition-colors hover:bg-danger-soft hover:text-danger lg:h-6 lg:w-6"
          >
            <Trash2 size={12} aria-hidden />
          </button>
        </div>
      </div>

      {!status ? (
        <p className="text-[10px] text-forest-muted">
          {isStatusError ? "Gagal memuat status repo." : "Memuat status…"}
        </p>
      ) : !status.isGitRepo ? (
        <StateBadge tone="warn">Bukan repo Git</StateBadge>
      ) : status.error ? (
        <div className="flex min-w-0 flex-col gap-1">
          <StateBadge tone="warn">Error</StateBadge>
          <p className="truncate text-[10px] text-danger">{status.error}</p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-1">
            <StateBadge tone="neutral">
              <GitBranch size={10} aria-hidden />
              <span className="max-w-[110px] truncate">{status.currentBranch || "—"}</span>
            </StateBadge>
            {extraBranches > 0 ? (
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    onClick={(event) => event.stopPropagation()}
                    className="pressable inline-flex min-h-9 shrink-0 items-center rounded-full bg-sand/70 px-1.5 py-0.5 text-[10px] font-medium text-forest-muted transition-colors hover:bg-sand lg:min-h-6"
                  >
                    +{extraBranches} branch
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  align="start"
                  className="max-h-48 w-52 overflow-y-auto p-1.5"
                  onClick={(event) => event.stopPropagation()}
                >
                  <p className="px-1 pb-1 text-[10px] font-semibold text-forest-muted">
                    Branch lokal
                  </p>
                  <ul className="flex flex-col gap-0.5">
                    {status.localBranches.map((branch) => (
                      <li
                        key={branch}
                        className={cn(
                          "truncate rounded px-1 py-0.5 font-mono text-[11px]",
                          branch === status.currentBranch
                            ? "bg-sage-soft/50 text-forest"
                            : "text-forest-muted",
                        )}
                      >
                        {branch}
                      </li>
                    ))}
                  </ul>
                </PopoverContent>
              </Popover>
            ) : null}
            {status.isDirty ? (
              <StateBadge tone="warn">
                S:{status.stagedCount} M:{status.unstagedCount} ?:{status.untrackedCount}
              </StateBadge>
            ) : (
              <StateBadge tone="sage">Bersih</StateBadge>
            )}
            {status.ahead > 0 || status.behind > 0 ? (
              <StateBadge tone="neutral">
                ↑{status.ahead} ↓{status.behind}
              </StateBadge>
            ) : null}
          </div>

          {status.recentCommits.length > 0 ? (
            <ul className="flex min-w-0 flex-col gap-0.5">
              {status.recentCommits.slice(0, 3).map((commit) => (
                <li key={commit.hash} className="flex min-w-0 items-center gap-1 text-[10px]">
                  <span className="shrink-0 font-mono text-forest-muted">
                    {commit.shortHash}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-forest">
                    {commit.subject}
                  </span>
                  <span className="shrink-0 text-forest-muted">
                    {formatRelativeTime(commit.committedAt)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[10px] text-forest-muted">Belum ada commit.</p>
          )}
        </>
      )}
    </div>
  );
}

export function GitProjectsStrip({
  projects,
  statuses,
  activeProjectId,
  isFetchingStatus,
  isError = false,
  fetchingRepoPaths,
  onSelectProject,
  onAddFolder,
  onRemoveProject,
  onRefreshAll,
  onFetchRepo,
}: {
  projects: AgentProject[];
  statuses: Map<string, GitRepoStatus>;
  activeProjectId: string | null;
  isFetchingStatus: boolean;
  isError?: boolean;
  fetchingRepoPaths: Set<string>;
  onSelectProject: (id: string) => void;
  onAddFolder: () => void;
  onRemoveProject: (id: string) => void;
  onRefreshAll: () => void;
  onFetchRepo: (path: string) => void;
}) {
  return (
    <Card compact className="flex h-full min-h-0 flex-col gap-2 overflow-hidden">
      <SectionHeader
        title={
          <span className="inline-flex items-center gap-1.5">
            <span>Proyek Git</span>
            <Badge variant="category" className="tabular-nums">
              {projects.length}
            </Badge>
          </span>
        }
        right={
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={onAddFolder}
              className="pressable inline-flex h-11 items-center gap-1 rounded-full bg-sage-soft/70 px-2.5 text-xs font-medium text-forest transition-colors hover:bg-sage-soft lg:h-7"
            >
              <FolderPlus size={12} aria-hidden />
              Folder
            </button>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={onRefreshAll}
                  disabled={isFetchingStatus}
                  aria-label="Refresh status repo"
                  className="pressable inline-flex h-11 w-11 items-center justify-center rounded-full text-forest-muted transition-colors hover:bg-sand/60 hover:text-forest disabled:opacity-60 lg:h-7 lg:w-7"
                >
                  <RefreshCw
                    size={12}
                    aria-hidden
                    className={isFetchingStatus ? "animate-spin" : undefined}
                  />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Refresh status repo</TooltipContent>
            </Tooltip>
          </div>
        }
      />

      {projects.length === 0 ? (
        <div className="flex flex-1 min-h-0 items-center justify-center">
          <EmptyState
            compact
            title="Belum ada folder repo Git yang dipantau."
            action={
              <Button type="button" variant="primary" onClick={onAddFolder}>
                <FolderPlus size={14} aria-hidden />
                Tambah Folder Repo
              </Button>
            }
          />
        </div>
      ) : (
        <div className="flex flex-1 min-h-0 gap-2.5 overflow-x-auto pb-1">
          {projects.map((project, i) => (
            <RepoCard
              key={project.id}
              index={i}
              project={project}
              status={statuses.get(project.path)}
              isActive={project.id === activeProjectId}
              isFetching={fetchingRepoPaths.has(project.path)}
              isStatusError={isError}
              onSelect={() => onSelectProject(project.id)}
              onRemove={() => onRemoveProject(project.id)}
              onFetch={() => onFetchRepo(project.path)}
            />
          ))}
        </div>
      )}
    </Card>
  );
}
