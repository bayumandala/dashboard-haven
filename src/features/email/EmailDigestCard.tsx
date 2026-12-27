import { useWorkspace } from "../../stores/workspace";
import { MailOpen as ReadIcon, Mail as UnreadIcon } from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {
  Archive,
  ChevronDown,
  ExternalLink,
  MoreHorizontal,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { toastWithUndo } from "../../components/ui/createdToast";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui/Popover";
import { cn } from "../../lib/cn";
import { toLocalDate } from "../../lib/dates";
import type { EmailCategory, EmailDigest, LocalDate } from "../../types/domain";
import { useProjectsForSelect } from "../projects/useProjects";
import { AiSummaryDialog } from "./AiSummaryDialog";
import {
  useArchiveEmail,
  useClearAiSummary,
  useCreateTaskFromEmail,
  useLinkEmailProject,
  useOpenOriginalEmail,
  useSaveAiSummary,
} from "./useEmailDigests";

const CATEGORY_BADGE: Record<EmailCategory, string> = {
  Action: "bg-danger-soft text-danger",
  Schedule: "bg-sage-soft text-forest",
  FYI: "bg-sand text-forest-muted",
};

function formatReceived(receivedAt: string, today?: LocalDate): string {
  const date = new Date(receivedAt);
  if (Number.isNaN(date.getTime())) return "";
  const time = new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
  if (!today) {
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  }
  const receivedDay = toLocalDate(date);
  if (receivedDay === today) return time;
  const yesterday = toLocalDate(new Date(new Date(`${today}T00:00:00`).getTime() - 86_400_000));
  if (receivedDay === yesterday) return `Kemarin, ${time}`;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

const MENU_ITEM_CLASS =
  "flex h-8 items-center gap-2 rounded-[var(--radius-control)] px-2 text-left text-sm text-forest hover:bg-sand/60 disabled:opacity-50";

const TOGGLE_TEXT_CLASS =
  "whitespace-nowrap text-[10px] font-medium underline underline-offset-2";

function ExpandableText({
  text,
  className,
  toggleLabel,
  toggleClassName = "text-forest",
  collapsedPrefix = "",
  expandedHeading,
  expanded: controlledExpanded,
  onExpandedChange,
}: {
  text: string;
  className?: string;
  toggleLabel: string;
  toggleClassName?: string;
  collapsedPrefix?: string;
  expandedHeading?: ReactNode;
  expanded?: boolean;
  onExpandedChange?: (open: boolean) => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const mirrorRef = useRef<HTMLParagraphElement>(null);
  const [internalExpanded, setInternalExpanded] = useState(false);
  const expanded = controlledExpanded ?? internalExpanded;
  const toggleExpanded = () => {
    if (onExpandedChange) {
      onExpandedChange(!expanded);
    } else {
      setInternalExpanded(!expanded);
    }
  };
  const [overflowing, setOverflowing] = useState(false);
  const [truncatedText, setTruncatedText] = useState(text);
  const [containerWidth, setContainerWidth] = useState(0);

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      const width = Math.floor(el.clientWidth);
      setContainerWidth((prev) => (prev === width ? prev : width));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const mirror = mirrorRef.current;
    if (!mirror || containerWidth === 0) return;
    let cancelled = false;

    const measure = () => {
      if (cancelled) return;
      const mirrorLeft = mirror.getBoundingClientRect().left;
      const pillProbe = document.createElement("span");
      pillProbe.className = TOGGLE_TEXT_CLASS;
      pillProbe.textContent = "lebih banyak";
      mirror.replaceChildren(pillProbe);
      const maxLastX = containerWidth - pillProbe.offsetWidth - 8;

      const rectsFor = (candidate: string, withEllipsis: boolean) => {
        mirror.replaceChildren();
        if (!expanded && collapsedPrefix) {
          const prefix = document.createElement("span");
          prefix.className = "font-bold";
          prefix.textContent = collapsedPrefix;
          mirror.append(prefix);
        }
        mirror.append(
          document.createTextNode(withEllipsis ? `${candidate}…` : candidate),
        );
        const range = document.createRange();
        range.selectNodeContents(mirror);
        return Array.from(range.getClientRects()).filter((r) => r.height > 0);
      };
      const lastXOf = (rects: DOMRect[]) =>
        rects.length === 0 ? 0 : rects[rects.length - 1].right - mirrorLeft;
      // Range rects terpecah per elemen inline: span prefix dan text node
      // di baris yang sama menghasilkan dua rect. Hitung baris dari posisi top.
      const lineCountOf = (rects: DOMRect[]) => {
        const tops: number[] = [];
        for (const rect of rects) {
          if (!tops.some((top) => Math.abs(top - rect.top) < 4)) tops.push(rect.top);
        }
        return tops.length;
      };

      const fullOverflows = lineCountOf(rectsFor(text, false)) > 2;
      setOverflowing(fullOverflows);
      if (!fullOverflows) {
        setTruncatedText(text);
        return;
      }
      if (expanded) return;

      // Panjang maksimum yang tetap muat 2 baris (termasuk "…").
      let lo = 0;
      let hi = text.length;
      let bestLen = 0;
      while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2);
        if (lineCountOf(rectsFor(text.slice(0, mid), true)) <= 2) {
          bestLen = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }

      let answerLen = bestLen;
      const bestRects = rectsFor(text.slice(0, bestLen), true);
      if (lineCountOf(bestRects) >= 2 && lastXOf(bestRects) > maxLastX) {
        // Cari awal baris kedua, lalu persempit di dalam baris kedua saja
        // supaya potongan tetap berada di baris kedua dan berakhir sebelum pill.
        let lo2 = 0;
        let hi2 = bestLen;
        let firstTwo = bestLen;
        while (lo2 <= hi2) {
          const mid = Math.floor((lo2 + hi2) / 2);
          if (lineCountOf(rectsFor(text.slice(0, mid), true)) >= 2) {
            firstTwo = mid;
            hi2 = mid - 1;
          } else {
            lo2 = mid + 1;
          }
        }
        let lo3 = firstTwo;
        let hi3 = bestLen;
        answerLen = firstTwo;
        while (lo3 <= hi3) {
          const mid = Math.floor((lo3 + hi3) / 2);
          const rects = rectsFor(text.slice(0, mid), true);
          if (lineCountOf(rects) <= 2 && lastXOf(rects) <= maxLastX) {
            answerLen = mid;
            lo3 = mid + 1;
          } else {
            hi3 = mid - 1;
          }
        }
      }
      setTruncatedText(text.slice(0, answerLen).trimEnd());
    };

    measure();
    void document.fonts?.ready.then(measure);
    return () => {
      cancelled = true;
    };
  }, [text, expanded, containerWidth]);

  const pillButton = (label: string, className?: string) => (
    <button
      type="button"
      aria-expanded={expanded}
      aria-label={`${expanded ? "lebih sedikit" : "lebih banyak"}: ${toggleLabel}`}
      onClick={toggleExpanded}
      className={cn(TOGGLE_TEXT_CLASS, toggleClassName, "transition-colors hover:text-forest-muted", className)}
    >
      {label}
    </button>
  );

  return (
    <div ref={wrapRef} className="relative">
      <p
        aria-hidden
        ref={mirrorRef}
        className={cn(className, "invisible absolute top-0 left-0")}
        style={{ width: containerWidth }}
      />
      {expanded ? expandedHeading : null}
      <p className={cn(className, !expanded && "line-clamp-2")}>
        {expanded ? (
          text
        ) : (
          <>
            <span className="font-bold">{collapsedPrefix}</span>
            {overflowing ? `${truncatedText}…` : text}
          </>
        )}
      </p>
      {!expanded && overflowing
        ? pillButton("lebih banyak", "absolute right-0 bottom-0")
        : null}
      {expanded ? pillButton("lebih sedikit", "mt-0.5 ml-auto block w-fit") : null}
    </div>
  );
}

export interface EmailDigestCardProps {
  digest: EmailDigest;
  today?: LocalDate;
  extraActions?: ReactNode;
  onAiSummary?: (digest: EmailDigest) => void;
  style?: CSSProperties;
}

export function EmailDigestCard({ digest, today, extraActions, onAiSummary, style }: EmailDigestCardProps) {
  const openOriginal = useOpenOriginalEmail();
  const createTaskFromEmail = useCreateTaskFromEmail();
  const linkProject = useLinkEmailProject();
  const archiveEmail = useArchiveEmail();
  const clearAiSummary = useClearAiSummary();
  const saveAiSummary = useSaveAiSummary();
  const { data: projects } = useProjectsForSelect();
  const [menuOpen, setMenuOpen] = useState(false);
  const [projectListOpen, setProjectListOpen] = useState(false);
  const [localAiDigest, setLocalAiDigest] = useState<EmailDigest | null>(null);
  const [aiExpanded, setAiExpanded] = useState(false);

  useEffect(() => {
    if (!digest.aiSummary) setAiExpanded(false);
  }, [digest.aiSummary]);

  async function handleDeleteAiSummary(): Promise<void> {
    const summary = digest.aiSummary;
    if (!summary || clearAiSummary.isPending) return;
    try {
      await clearAiSummary.mutateAsync(digest.id);
      toastWithUndo("Ringkasan AI dihapus", digest.subject, async () => {
        await saveAiSummary.mutateAsync({ digestId: digest.id, summary });
      });
    } catch {
      toast.error("Gagal menghapus ringkasan AI");
    }
  }

  const handleAiSummary = () => {
    closeMenu();
    if (onAiSummary) {
      onAiSummary(digest);
    } else {
      setLocalAiDigest(digest);
    }
  };

  function closeMenu(): void {
    setMenuOpen(false);
    setProjectListOpen(false);
  }

  function handleMenuKeyDown(e: KeyboardEvent<HTMLDivElement>): void {
    const isNext = e.key === "ArrowDown";
    const isPrev = e.key === "ArrowUp";
    if (!isNext && !isPrev) return;
    e.preventDefault();
    const items = Array.from(
      e.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]:not(:disabled)'),
    );
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0 || items.length === 0) return;
    const next = isNext ? (index + 1) % items.length : (index - 1 + items.length) % items.length;
    items[next]?.focus();
  }

  const isTaskCreated = digest.triageStatus === "task_created";
  const localRead = useWorkspace(s => s.readEmails.includes(digest.id));
  const read = digest.unread == null ? localRead : !digest.unread;
  const receivedLabel = formatReceived(digest.receivedAt, today);
  const senderLabel = digest.senderName || digest.senderEmail || "";

  return (
    <article
      style={style}
      data-read={read}
      className="email-row-in flex flex-col gap-1.5 border-b border-sand px-1 py-3 last:border-0 hover:bg-sand-soft/50"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className={cn(
            "inline-flex h-5 shrink-0 items-center rounded-full px-1.5 text-xs leading-none font-medium",
            CATEGORY_BADGE[digest.category],
          )}
        >
          {digest.category}
        </span>
        <span
          title={senderLabel ? `${senderLabel} · ${digest.subject}` : digest.subject}
          className="flex min-w-32 flex-1 flex-col gap-0.5"
        >
          {senderLabel ? (
            <>
              <span className="max-w-full min-w-0 truncate text-xs leading-5 font-medium text-forest-muted">
                <strong className="font-semibold text-forest">{senderLabel}</strong>
              </span>
              <span aria-hidden className="hidden">
                ·
              </span>
            </>
          ) : null}
          <span className="line-clamp-2 w-full break-words text-sm leading-5 font-medium text-forest">
            {digest.subject}
          </span>
        </span>
        {digest.unread != null ? <span role="img" className="text-sage-strong" aria-label={read ? "Dibaca di Outlook" : "Belum dibaca di Outlook"} title={read ? "Dibaca di Outlook saat sinkronisasi terakhir" : "Belum dibaca di Outlook saat sinkronisasi terakhir"}>
          {read ? <ReadIcon size={15}/> : <UnreadIcon size={15}/>}
        </span> : <button type="button" aria-pressed={read} aria-label={read ? "Tandai belum dibaca di Haven" : "Tandai dibaca di Haven"}
          title={read ? "Tandai belum dibaca di Haven" : "Tandai dibaca di Haven"}
          className="grid size-8 place-items-center rounded-lg text-sage-strong hover:bg-sage-mist"
          onClick={() => useWorkspace.setState(s => ({
            readEmails: read ? s.readEmails.filter(id => id !== digest.id) : [digest.id, ...s.readEmails].slice(0, 2000)
          }))}>
          {read ? <ReadIcon size={15}/> : <UnreadIcon size={15}/>}
        </button>}
        {receivedLabel ? (
          <span className="ml-auto shrink-0 text-xs tabular-nums text-forest-muted">{receivedLabel}</span>
        ) : null}
        {digest.threadCount > 1 ? (
          <span className="inline-flex h-5 shrink-0 items-center rounded-full bg-sand px-1.5 text-xs leading-none text-forest-muted">
            {digest.threadCount} pesan
          </span>
        ) : null}
        <Popover
          open={menuOpen}
          onOpenChange={(open) => {
            setMenuOpen(open);
            if (!open) setProjectListOpen(false);
          }}
        >
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={`Aksi email: ${digest.subject}`}
              aria-haspopup="menu"
              className="pressable relative inline-flex h-5 w-8 shrink-0 items-center justify-center rounded-full text-forest-muted transition-colors hover:bg-sand/60 hover:text-forest"
            >
              <MoreHorizontal size={18} aria-hidden className="shrink-0" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-48 p-1">
            <div
              role="menu"
              aria-label={`Aksi email: ${digest.subject}`}
              onKeyDown={handleMenuKeyDown}
              className="flex flex-col"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  closeMenu();
                  openOriginal.mutate(digest.entryId);
                }}
                disabled={openOriginal.isPending}
                className={MENU_ITEM_CLASS}
              >
                <ExternalLink size={14} aria-hidden />
                Buka Email Asli
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={handleAiSummary}
                className={MENU_ITEM_CLASS}
              >
                <Sparkles size={14} aria-hidden />
                {digest.aiSummary ? "Ringkas Ulang AI" : "Ringkas AI"}
              </button>
              {digest.aiSummary ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    closeMenu();
                    void handleDeleteAiSummary();
                  }}
                  disabled={clearAiSummary.isPending}
                  className="flex h-8 items-center gap-2 rounded-[var(--radius-control)] px-2 text-left text-sm text-danger hover:bg-danger-soft/60 disabled:opacity-50"
                >
                  <Trash2 size={14} aria-hidden />
                  Hapus Ringkasan AI
                </button>
              ) : null}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  closeMenu();
                  createTaskFromEmail.mutate(digest);
                }}
                disabled={isTaskCreated || createTaskFromEmail.isPending}
                className={MENU_ITEM_CLASS}
              >
                {isTaskCreated ? "Sudah jadi tugas" : "+ Jadi Tugas"}
              </button>
              <button
                type="button"
                aria-expanded={projectListOpen}
                aria-haspopup="true"
                aria-label="Kaitkan proyek"
                onClick={() => setProjectListOpen((prev) => !prev)}
                className={cn(MENU_ITEM_CLASS, "justify-between")}
              >
                <span>+ Proyek</span>
                <ChevronDown
                  size={14}
                  aria-hidden
                  className={cn("shrink-0 transition-transform", projectListOpen && "rotate-180")}
                />
              </button>
              {projectListOpen ? (
                !projects || projects.length === 0 ? (
                  <p className="px-2 py-1.5 text-sm text-forest-muted">Belum ada proyek aktif</p>
                ) : (
                  <div className="flex max-h-60 flex-col overflow-y-auto pb-1 pl-3">
                    {projects.map((project) => (
                      <button
                        key={project.id}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          closeMenu();
                          linkProject.mutate({ digestId: digest.id, projectId: project.id });
                        }}
                        className={MENU_ITEM_CLASS}
                      >
                        <span className="min-w-0 flex-1 truncate">{project.name}</span>
                      </button>
                    ))}
                  </div>
                )
              ) : null}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  closeMenu();
                  archiveEmail.mutate(digest.id);
                }}
                disabled={archiveEmail.isPending}
                className={cn(MENU_ITEM_CLASS, "text-forest-muted hover:text-forest")}
              >
                <Archive size={14} aria-hidden />
                Arsipkan
              </button>
              {extraActions ? <div className="flex flex-col">{extraActions}</div> : null}
            </div>
          </PopoverContent>
        </Popover>
      </div>

      {digest.extractiveSummary && (!digest.aiSummary || aiExpanded) ? (
        digest.aiSummary ? (
          <p className="text-xs text-forest-muted">{digest.extractiveSummary}</p>
        ) : (
          <ExpandableText
            text={digest.extractiveSummary}
            toggleLabel="isi email"
            className="text-xs text-forest-muted"
            toggleClassName="text-forest-muted"
          />
        )
      ) : null}
      {digest.aiSummary ? (
        <div className="rounded-lg border-l-[3px] border-[#8FB28B] bg-[#EDE8D9] px-3 py-2">
          <ExpandableText
            text={digest.aiSummary}
            expanded={aiExpanded}
            onExpandedChange={setAiExpanded}
            toggleLabel="ringkasan AI"
            className="whitespace-pre-line text-xs text-forest-muted"
            toggleClassName="text-forest-muted"
            collapsedPrefix="Ringkasan AI: "
            expandedHeading={
              <p className="text-xs font-bold text-forest-muted">{"Ringkasan AI: "}</p>
            }
          />
        </div>
      ) : null}
      {digest.linkedProjectName ? (
        <p className="text-xs text-forest-muted">Proyek: {digest.linkedProjectName}</p>
      ) : null}

      {localAiDigest ? (
        <AiSummaryDialog
          digest={localAiDigest}
          open={true}
          onOpenChange={(open) => {
            if (!open) setLocalAiDigest(null);
          }}
        />
      ) : null}
    </article>
  );
}
