import { Plus } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { formatLongId } from "../../lib/dates";
import { cn } from "../../lib/cn";
import type { CalendarEvent, LocalDate } from "../../types/domain";
import { AgendaItem } from "./AgendaItem";
import { useAgenda } from "./useEvents";

export function AgendaList({
  selectedDate,
  onAdd,
  onEdit,
}: {
  selectedDate: LocalDate;
  onAdd?: () => void;
  onEdit?: (event: CalendarEvent) => void;
}) {
  const { data, isLoading, isError } = useAgenda(selectedDate);

  if (isLoading) {
    return <p className="px-1 py-2 text-sm text-forest-muted">Memuat agenda...</p>;
  }

  if (isError) {
    return <p className="px-1 py-2 text-sm text-danger">Gagal memuat agenda.</p>;
  }

  const entries = [...(data?.entries() ?? [])]
    .filter(([, events]) => events.length > 0)
    .sort(([a], [b]) => a.localeCompare(b));

  if (entries.length === 0) {
    return (
      <EmptyState
        title="Tidak ada agenda 7 hari ke depan"
        action={
          onAdd ? (
            <Button type="button" variant="primary" onClick={onAdd}>
              <Plus size={16} aria-hidden />
              + Tambah Event
            </Button>
          ) : undefined
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {entries.map(([date, events]) => (
        <section key={date}>
          <h3
            className={cn(
              "mb-1 px-1 text-sm text-forest-muted",
              date === selectedDate && "font-semibold text-forest",
            )}
          >
            {formatLongId(date)}
          </h3>
          <div className="flex flex-col">
            {events.map((event) => (
              <AgendaItem key={event.id} event={event} onEdit={onEdit} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
