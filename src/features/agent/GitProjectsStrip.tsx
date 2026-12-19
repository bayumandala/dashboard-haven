import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Check, CloudDownload, FolderPlus, GitBranch, GripVertical, MoreHorizontal, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { IconButton } from "../../components/ui/IconButton";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui/Popover";
import { SectionHeader } from "../../components/ui/SectionHeader";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/Tooltip";
import type { AgentProject } from "../../db/repos/agentRepo";
import { formatRelativeTime } from "../../lib/agentFormat";
import { cn } from "../../lib/cn";
import { swapProjectIds } from "../../lib/projectMath";
import type { GitRepoStatus } from "../../types/ipc";
import { StateBadge } from "./AgentStatusPanel";
import { useReorderAgentProjects } from "./useAgentData";

function formatRepoSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes;
  let unitIndex = -1;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value >= 100 ? Math.round(value) : value.toFixed(1)} ${units[unitIndex]}`;
}

function handleMenuKeyDown(e: KeyboardEvent<HTMLDivElement>): void {
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Home" && e.key !== "End") {
    return;
  }
  const items = Array.from(
    e.currentTarget.querySelectorAll<HTMLButtonElement>(
      'button[role="menuitem"]:not(:disabled), button[role="menuitemradio"]:not(:disabled)',
    ),
  );
  if (items.length === 0) return;
  e.preventDefault();
  const index = items.indexOf(document.activeElement as HTMLButtonElement);
  const next =
    e.key === "Home"
      ? 0
      : e.key === "End"
        ? items.length - 1
        : e.key === "ArrowDown"
          ? (index + 1) % items.length
          : (index - 1 + items.length) % items.length;
  items[next]?.focus();
}

type GitProjectSortMode = "manual" | "name" | "recent";

const SORT_OPTIONS: { value: GitProjectSortMode; label: string }[] = [
  { value: "manual", label: "Urutan manual" },
  { value: "name", label: "Nama" },
  { value: "recent", label: "Commit terbaru" },
];

const MENU_ITEM_CLASS =
  "flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] px-2 text-left text-sm text-forest hover:bg-sand/60 disabled:opacity-50 sm:min-h-8";
const MENU_ITEM_DANGER_CLASS =
  "flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] px-2 text-left text-sm text-danger hover:bg-danger-soft/60 disabled:opacity-50 sm:min-h-8";

function RepoCard({
  project,
  index,
  status,
  isActive,
  isExpanded,
  isFetching,
  isStatusError = false,
  onSelect,
  onRemove,
  onFetch,
  isDragging,
  isDragOver,
  onPointerDown,
  onClickCapture,
}: {
  project: AgentProject;
  index: number;
  status: GitRepoStatus | undefined;
  isActive: boolean;
  isExpanded: boolean;
  isFetching: boolean;
  isStatusError?: boolean;
  onSelect: () => void;
  onRemove: () => void;
  onFetch: () => void;
  isDragging?: boolean;
  isDragOver?: boolean;
  onPointerDown?: (e: PointerEvent<HTMLDivElement>) => void;
  onClickCapture?: (e: MouseEvent<HTMLDivElement>) => void;
}) {
  const fetchLabel = status?.lastFetchedMs
    ? `Fetch terakhir: ${formatRelativeTime(status.lastFetchedMs).replace(/ lalu$/, "")}`
    : "Belum pernah fetch";
  const extraBranches = status
    ? status.localBranches.filter((branch) => branch !== status.currentBranch).length
    : 0;
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div
      data-agent-project-id={project.id}
      onClick={onSelect}
      onPointerDown={onPointerDown}
      onClickCapture={onClickCapture}
      style={{ animationDelay: `${Math.min(index, 6) * 45}ms` }}
      className={cn(
        "task-row-in flex min-h-[98px] w-full shrink-0 cursor-grab flex-col gap-[2px] rounded-[var(--radius-control)] border px-2.5 pt-1 pb-2.5 text-left transition-[opacity,box-shadow,transform,background-color,border-color] active:cursor-grabbing lg:min-h-[74px]",
        isActive
          ? "border-sage-strong bg-sage-soft/25"
          : "border-sand bg-cream hover:border-sage",
        isDragging && "scale-[0.98] opacity-60 select-none",
        isDragOver && "inset-ring-[3px] inset-ring-sage bg-sage-soft/20",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          <GripVertical size={15} aria-hidden className="shrink-0 text-forest-muted" />
          <button
            type="button"
            aria-pressed={isActive}
            aria-expanded={isExpanded}
            aria-label={`Pilih proyek ${project.name}`}
            onClick={(event) => {
              event.stopPropagation();
              onSelect();
            }}
            className="min-h-9 min-w-0 truncate rounded-[var(--radius-control)] text-left text-sm font-semibold text-forest lg:min-h-6"
          >
            {project.name}
          </button>
          {status?.latestTag ? (
            <StateBadge tone="sage">
              {status.commitsSinceTag > 0
                ? `${status.latestTag}+${status.commitsSinceTag}`
                : status.latestTag}
            </StateBadge>
          ) : null}
          {status && !status.isGitRepo ? (
            <StateBadge tone="warn">Bukan repo Git</StateBadge>
          ) : status?.isGitRepo && status.error ? (
            <StateBadge tone="warn">Error</StateBadge>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {status?.isGitRepo && !status.error ? (
            <span className="text-[10px] whitespace-nowrap tabular-nums text-forest-muted">
              {formatRepoSize(status.repoSizeBytes)} · {status.totalCommitCount} commit
            </span>
          ) : null}
          <Popover open={menuOpen} onOpenChange={setMenuOpen}>
            <PopoverTrigger asChild>
              <IconButton
                aria-label={`Aksi proyek: ${project.name}`}
                aria-haspopup="menu"
                onClick={(event) => event.stopPropagation()}
              >
                <MoreHorizontal size={18} aria-hidden />
              </IconButton>
            </PopoverTrigger>
            <PopoverContent className="w-36 p-1" align="end">
              <div
                role="menu"
                aria-label={`Aksi proyek: ${project.name}`}
                className="flex flex-col"
                onKeyDown={handleMenuKeyDown}
              >
                <button
                  type="button"
                  role="menuitem"
                  title={fetchLabel}
                  disabled={isFetching}
                  onClick={(event) => {
                    event.stopPropagation();
                    setMenuOpen(false);
                    onFetch();
                  }}
                  className={MENU_ITEM_CLASS}
                >
                  {isFetching ? (
                    <RefreshCw size={14} aria-hidden className="animate-spin" />
                  ) : (
                    <CloudDownload size={14} aria-hidden />
                  )}
                  Fetch
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={(event) => {
                    event.stopPropagation();
                    setMenuOpen(false);
                    onRemove();
                  }}
                  className={MENU_ITEM_DANGER_CLASS}
                >
                  <Trash2 size={14} aria-hidden />
                  Hapus
                </button>
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {!status ? (
        <p className="text-[10px] text-forest-muted">
          {isStatusError ? "Gagal memuat status repo." : "Memuat status…"}
        </p>
      ) : status.isGitRepo && status.error ? (
        <p className="truncate text-[10px] text-danger">{status.error}</p>
      ) : !status.isGitRepo ? null : (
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
                  className="max-h-48 w-52 overflow-y-auto p-1.5 [scrollbar-gutter:stable]"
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
          <div className="expand-grid" data-open={isExpanded}>
            <div>
              {status.recentCommits.length > 0 ? (
                <ul className="flex min-w-0 flex-col gap-0.5">
                  {status.recentCommits.slice(0, 5).map((commit, commitIndex) => (
                    <li
                      key={commit.hash}
                      style={{ animationDelay: `${Math.min(commitIndex, 8) * 90}ms` }}
                      className={cn(
                        "flex min-w-0 items-center gap-1 text-[10px]",
                        isExpanded && "task-row-in",
                      )}
                    >
                      <span className="shrink-0 font-mono text-forest-muted">
                        {commit.shortHash}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-forest">
                        {commit.subject}
                      </span>
                      <span className="shrink-0 text-forest-muted">
                        {formatRelativeTime(commit.committedAt).replace(/ lalu$/, "")}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[10px] text-forest-muted">Belum ada commit.</p>
              )}
            </div>
          </div>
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
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const dragStateRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    active: boolean;
    overId: string | null;
  } | null>(null);
  const justDraggedRef = useRef(false);
  const reorderAgentProjects = useReorderAgentProjects();
  const [sortMode, setSortMode] = useState<GitProjectSortMode>("manual");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const [sortOpen, setSortOpen] = useState(false);
  const [collapsedId, setCollapsedId] = useState<string | null>(null);

  function handleSelectCard(id: string): void {
    if (id === activeProjectId) {
      setCollapsedId((prev) => (prev === id ? null : id));
      return;
    }
    setCollapsedId(null);
    onSelectProject(id);
  }

  function selectSort(option: GitProjectSortMode): void {
    if (option === sortMode) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortMode(option);
      setSortDirection(option === "recent" ? "desc" : "asc");
    }
    setSortOpen(false);
  }

  const sortedProjects = useMemo(() => {
    if (sortMode === "manual") {
      return sortDirection === "desc" ? [...projects].reverse() : projects;
    }

    function lastCommitMs(project: AgentProject): number {
      const committedAt = statuses.get(project.path)?.recentCommits[0]?.committedAt;
      if (!committedAt) return Number.NEGATIVE_INFINITY;
      const ms = Date.parse(committedAt);
      return Number.isFinite(ms) ? ms : Number.NEGATIVE_INFINITY;
    }

    const byName = (a: AgentProject, b: AgentProject): number =>
      a.name.localeCompare(b.name, "id-ID", { sensitivity: "base" });

    const ascending = [...projects].sort((a, b) => {
      if (sortMode === "name") return byName(a, b);
      const timeA = lastCommitMs(a);
      const timeB = lastCommitMs(b);
      if (timeA !== timeB) return timeA > timeB ? 1 : -1;
      return byName(a, b);
    });
    return sortDirection === "desc" ? ascending.reverse() : ascending;
  }, [projects, sortMode, sortDirection, statuses]);

  useEffect(() => {
    function handlePointerMove(e: globalThis.PointerEvent): void {
      const state = dragStateRef.current;
      if (!state) return;

      if (!state.active) {
        const dx = e.clientX - state.startX;
        const dy = e.clientY - state.startY;
        if (dx * dx + dy * dy < 36) return;
        state.active = true;
        setDraggingId(state.id);
      }

      const el = document.elementFromPoint(e.clientX, e.clientY);
      const targetEl = el?.closest<HTMLElement>("[data-agent-project-id]");
      const overId = targetEl?.dataset.agentProjectId ?? null;
      const nextOver = overId && overId !== state.id ? overId : null;
      if (nextOver !== state.overId) {
        state.overId = nextOver;
        setDragOverId(nextOver);
      }
    }

    function handlePointerEnd(): void {
      const state = dragStateRef.current;
      if (!state) return;
      dragStateRef.current = null;

      if (state.active) {
        justDraggedRef.current = true;
        requestAnimationFrame(() => {
          justDraggedRef.current = false;
        });
        if (state.overId && state.overId !== state.id) {
          const nextIds = swapProjectIds(
            sortedProjects.map((p) => p.id),
            state.id,
            state.overId,
          );
          setSortMode("manual");
          setSortDirection("asc");
          reorderAgentProjects.mutate(nextIds);
        }
      }

      setDraggingId(null);
      setDragOverId(null);
    }

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerEnd);
    window.addEventListener("pointercancel", handlePointerEnd);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerEnd);
      window.removeEventListener("pointercancel", handlePointerEnd);
    };
  }, [sortedProjects, reorderAgentProjects]);

  function handleCardPointerDown(id: string, e: PointerEvent<HTMLDivElement>): void {
    if (e.button !== 0) return;
    dragStateRef.current = {
      id,
      startX: e.clientX,
      startY: e.clientY,
      active: false,
      overId: null,
    };
  }

  function handleCardClickCapture(e: MouseEvent<HTMLDivElement>): void {
    if (!justDraggedRef.current) return;
    e.preventDefault();
    e.stopPropagation();
  }

  return (
    <Card compact className="flex h-full min-h-0 flex-col gap-2 overflow-hidden">
      <SectionHeader
        title={
          <span className="inline-flex items-center gap-1.5">
            <span>Proyek Git</span>
            <span className="shrink-0 font-sans text-[11px] font-normal text-forest-muted tabular-nums">· {projects.length}</span>
          </span>
        }
        right={
          <div className="flex shrink-0 items-center gap-1">
            <Tooltip>
            <Popover open={sortOpen} onOpenChange={setSortOpen}>
              <PopoverTrigger asChild>
                <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label={`Sortir proyek: ${SORT_OPTIONS.find((o) => o.value === sortMode)?.label} (${sortDirection === "asc" ? "naik" : "turun"})`}
                  aria-haspopup="menu"
                  className="pressable inline-flex h-11 w-11 items-center justify-center rounded-full text-forest-muted transition-colors hover:bg-sand/60 hover:text-forest lg:h-7 lg:w-7"
                >
                  <ArrowUpDown size={12} aria-hidden />
                </button>
                </TooltipTrigger>
              </PopoverTrigger>
              <PopoverContent className="w-52 p-1" align="end">
                <div
                  role="menu"
                  aria-label="Sortir proyek"
                  className="flex flex-col"
                  onKeyDown={handleMenuKeyDown}
                >
                  {SORT_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      role="menuitemradio"
                      aria-checked={sortMode === option.value}
                      onClick={() => selectSort(option.value)}
                      className={MENU_ITEM_CLASS}
                    >
                      <span className="flex w-3.5 shrink-0 justify-center">
                        {sortMode === option.value ? (
                          sortDirection === "asc" ? (
                            <ArrowUp size={14} aria-hidden />
                          ) : (
                            <ArrowDown size={14} aria-hidden />
                          )
                        ) : null}
                      </span>
                      <span className="whitespace-nowrap">{option.label}</span>
                      {sortMode === option.value ? (
                        <Check size={14} aria-hidden className="ml-auto shrink-0" />
                      ) : null}
                    </button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
            <TooltipContent side="bottom">Urutkan</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={onAddFolder}
                  aria-label="Tambah folder repo"
                  className="pressable inline-flex h-11 w-11 items-center justify-center rounded-full text-forest-muted transition-colors hover:bg-sand/60 hover:text-forest lg:h-7 lg:w-7"
                >
                  <FolderPlus size={12} aria-hidden />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Tambah folder repo</TooltipContent>
            </Tooltip>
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
        <div className="flex flex-1 min-h-0 flex-col gap-2.5 overflow-y-auto lg:-mr-3 lg:pr-1 lg:[scrollbar-gutter:stable]">
          {sortedProjects.map((project, i) => (
            <RepoCard
              key={project.id}
              index={i}
              project={project}
              status={statuses.get(project.path)}
              isActive={project.id === activeProjectId}
              isExpanded={project.id === activeProjectId && collapsedId !== project.id}
              isFetching={fetchingRepoPaths.has(project.path)}
              isStatusError={isError}
              onSelect={() => handleSelectCard(project.id)}
              onRemove={() => onRemoveProject(project.id)}
              onFetch={() => onFetchRepo(project.path)}
              isDragging={draggingId === project.id}
              isDragOver={dragOverId === project.id}
              onPointerDown={(e) => handleCardPointerDown(project.id, e)}
              onClickCapture={handleCardClickCapture}
            />
          ))}
        </div>
      )}
    </Card>
  );
}
