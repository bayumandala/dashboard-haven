import type { ReactNode } from "react";
import { CloudDownload, FolderPlus, GitBranch, RefreshCw, Trash2 } from "lucide-react";
import { Card } from "../../components/ui/Card";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui/Popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/Tooltip";
import type { AgentProject } from "../../db/repos/agentRepo";
import { formatRelativeTime } from "../../lib/agentFormat";
import { cn } from "../../lib/cn";
import type { GitRepoStatus } from "../../types/ipc";

function stripBadgeClass(tone: "sage" | "warn" | "neutral"): string {
  if (tone === "sage") return "bg-sage-soft/70 text-forest";
  if (tone === "warn") return "bg-warn-soft text-warn-text";
  return "bg-sand/70 text-forest-muted";
}

function StateBadge({
  tone,
  children,
  title,
}: {
  tone: "sage" | "warn" | "neutral";
  children: ReactNode;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium",
        stripBadgeClass(tone),
      )}
    >
      {children}
    </span>
  );
}

function RepoCard({
  project,
  status,
  isActive,
  isFetching,
  onSelect,
  onRemove,
  onFetch,
}: {
  project: AgentProject;
  status: GitRepoStatus | undefined;
  isActive: boolean;
  isFetching: boolean;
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
      role="button"
      tabIndex={0}
      aria-pressed={isActive}
      aria-label={`Pilih proyek ${project.name}`}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect();
        }
      }}
      className={cn(
        "flex w-[270px] shrink-0 cursor-pointer flex-col justify-between gap-2 rounded-[var(--radius-control)] border p-2.5 text-left transition-colors",
        isActive
          ? "border-sage-strong bg-sage-soft/25"
          : "border-sand bg-cream hover:border-sage",
      )}
    >
      <div className="flex items-start justify-between gap-1.5">
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-forest">
          {project.name}
        </span>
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
                className="pressable inline-flex h-6 w-6 items-center justify-center rounded-full text-forest-muted transition-colors hover:bg-sand/60 hover:text-forest disabled:opacity-60"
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
            className="pressable inline-flex h-6 w-6 items-center justify-center rounded-full text-forest-muted transition-colors hover:bg-danger-soft hover:text-danger"
          >
            <Trash2 size={12} aria-hidden />
          </button>
        </div>
      </div>

      {!status ? (
        <p className="text-[10px] text-forest-muted">Memuat status…</p>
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
                    className="inline-flex shrink-0 items-center rounded-full bg-sand/70 px-1.5 py-0.5 text-[10px] font-medium text-forest-muted transition-colors hover:bg-sand"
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
  fetchingRepoPath,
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
  fetchingRepoPath: string | null;
  onSelectProject: (id: string) => void;
  onAddFolder: () => void;
  onRemoveProject: (id: string) => void;
  onRefreshAll: () => void;
  onFetchRepo: (path: string) => void;
}) {
  return (
    <Card compact className="flex h-full min-h-0 flex-col gap-2 overflow-hidden">
      <div className="flex items-center gap-2">
        <h3 className="font-display shrink-0 text-sm font-semibold text-forest">Proyek Git</h3>
        <span className="inline-flex shrink-0 items-center rounded-full bg-sage-soft/70 px-1.5 py-0.5 text-[10px] font-medium text-forest tabular-nums">
          {projects.length}
        </span>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onAddFolder}
            className="pressable inline-flex h-7 items-center gap-1 rounded-full bg-sage-soft/70 px-2 text-xs font-medium text-forest transition-colors hover:bg-sage-soft"
          >
            <FolderPlus size={12} aria-hidden />
            + Folder
          </button>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onRefreshAll}
                disabled={isFetchingStatus}
                aria-label="Refresh status repo"
                className="pressable inline-flex h-7 w-7 items-center justify-center rounded-full text-forest-muted transition-colors hover:bg-sand/60 hover:text-forest disabled:opacity-60"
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
      </div>

      {projects.length === 0 ? (
        <div className="flex flex-1 min-h-0 flex-col items-center justify-center gap-2 text-center">
          <p className="text-xs text-forest-muted">
            Belum ada folder repo Git yang dipantau.
          </p>
          <button
            type="button"
            onClick={onAddFolder}
            className="pressable inline-flex h-8 items-center gap-1 rounded-[var(--radius-control)] bg-sage px-3 text-xs font-medium text-forest transition-colors hover:bg-sage/90"
          >
            <FolderPlus size={12} aria-hidden />
            + Tambah Folder Repo
          </button>
        </div>
      ) : (
        <div className="flex flex-1 min-h-0 gap-2.5 overflow-x-auto pb-1">
          {projects.map((project) => (
            <RepoCard
              key={project.id}
              project={project}
              status={statuses.get(project.path)}
              isActive={project.id === activeProjectId}
              isFetching={fetchingRepoPath === project.path}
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

export default GitProjectsStrip;
