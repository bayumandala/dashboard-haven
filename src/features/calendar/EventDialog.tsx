import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { TextField } from "../../components/ui/TextField";
import { toLocalDate } from "../../lib/dates";
import {
  validateEventInput,
  type LocalEventInput,
} from "../../lib/validation";
import type { CalendarEvent, LocalDate } from "../../types/domain";
import {
  useCreateLocalEvent,
  useDeleteLocalEvent,
  useUpdateLocalEvent,
} from "./useEvents";

const pad2 = (n: number): string => String(n).padStart(2, "0");

function localTime(iso: string): string {
  const d = new Date(iso);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function nextHourDefaults(): { startTime: string; endTime: string } {
  const nextHour = (new Date().getHours() + 1) % 24;
  return {
    startTime: `${pad2(nextHour)}:00`,
    endTime: `${pad2((nextHour + 1) % 24)}:00`,
  };
}

type EventErrors = Partial<Record<keyof LocalEventInput, string>>;

export function EventDialog({
  open,
  onOpenChange,
  selectedDate,
  event,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedDate: LocalDate;
  event?: CalendarEvent | null;
}) {
  const isEdit = Boolean(event);
  const createEvent = useCreateLocalEvent();
  const updateEvent = useUpdateLocalEvent();
  const deleteEvent = useDeleteLocalEvent();

  const [title, setTitle] = useState("");
  const [date, setDate] = useState<LocalDate>(selectedDate);
  const [isAllDay, setIsAllDay] = useState(false);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:00");
  const [location, setLocation] = useState("");
  const [meetingUrl, setMeetingUrl] = useState("");
  const [errors, setErrors] = useState<EventErrors>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (event) {
      setTitle(event.title);
      setDate(toLocalDate(new Date(event.startTime)));
      setIsAllDay(event.isAllDay);
      setStartTime(localTime(event.startTime));
      setEndTime(localTime(event.endTime));
      setLocation(event.location ?? "");
      setMeetingUrl(event.meetingUrl ?? "");
    } else {
      const defaults = nextHourDefaults();
      setTitle("");
      setDate(selectedDate);
      setIsAllDay(false);
      setStartTime(defaults.startTime);
      setEndTime(defaults.endTime);
      setLocation("");
      setMeetingUrl("");
    }
  }, [open, event, selectedDate]);

  const isSaving = createEvent.isPending || updateEvent.isPending;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const input: LocalEventInput = {
      title,
      date,
      startTime,
      endTime,
      isAllDay,
      location: location.trim() ? location.trim() : undefined,
      meetingUrl: meetingUrl.trim() ? meetingUrl.trim() : undefined,
    };
    const result = validateEventInput(input);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    try {
      if (event) {
        await updateEvent.mutateAsync({ id: event.id, input });
      } else {
        await createEvent.mutateAsync(input);
      }
      toast.success("Event disimpan");
      onOpenChange(false);
    } catch {
      toast.error("Gagal menyimpan event");
    }
  }

  async function handleDelete() {
    if (!event) return;
    try {
      await deleteEvent.mutateAsync(event.id);
      toast.success("Event dihapus");
      onOpenChange(false);
    } catch {
      toast.error("Gagal menghapus event");
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={isEdit ? "Edit Event" : "Tambah Event"}
      description={isEdit ? "Ubah detail event lokal." : "Buat event lokal baru."}
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-3" noValidate>
        <TextField
          label="Judul*"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          error={errors.title}
          placeholder="Judul event"
          autoFocus
        />
        <TextField
          label="Tanggal"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          error={errors.date}
        />
        <label className="flex items-center gap-2 text-sm text-forest">
          <input
            type="checkbox"
            checked={isAllDay}
            onChange={(e) => setIsAllDay(e.target.checked)}
            className="size-4"
          />
          Sehari penuh
        </label>
        {!isAllDay ? (
          <div className="grid grid-cols-2 gap-3">
            <TextField
              label="Mulai"
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              error={errors.startTime}
            />
            <TextField
              label="Selesai"
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              error={errors.endTime}
            />
          </div>
        ) : null}
        <TextField
          label="Lokasi"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          error={errors.location}
          placeholder="Lokasi"
        />
        <TextField
          label="Link rapat"
          value={meetingUrl}
          onChange={(e) => setMeetingUrl(e.target.value)}
          error={errors.meetingUrl}
          placeholder="https://"
        />
        <div className="mt-1 flex items-center justify-between gap-2">
          {isEdit ? (
            <Button
              type="button"
              variant="danger"
              onClick={handleDelete}
              disabled={deleteEvent.isPending}
            >
              Hapus
            </Button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
            >
              Batal
            </Button>
            <Button type="submit" variant="primary" disabled={isSaving}>
              Simpan Event
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
