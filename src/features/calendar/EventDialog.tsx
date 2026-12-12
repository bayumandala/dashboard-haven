import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { TextField } from "../../components/ui/TextField";
import { toastCreated, toastWithUndo } from "../../components/ui/createdToast";
import { formatLongId, toLocalDate } from "../../lib/dates";
import {
  validateEventInput,
  type LocalEventInput,
} from "../../lib/validation";
import type { CalendarEvent, LocalDate } from "../../types/domain";
import {
  useCreateLocalEvent,
  useDeleteLocalEvent,
  useRestoreLocalEvent,
  useEventLocations,
  useUpdateLocalEvent,
} from "./useEvents";
import { DatePickerField, TimePickerField } from "./DateTimePickers";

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
  const restoreEvent = useRestoreLocalEvent();

  const [title, setTitle] = useState("");
  const [date, setDate] = useState<LocalDate>(selectedDate);
  const [isAllDay, setIsAllDay] = useState(false);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:00");
  const [location, setLocation] = useState("");
  const [locationFocused, setLocationFocused] = useState(false);
  const [meetingUrl, setMeetingUrl] = useState("");
  const [errors, setErrors] = useState<EventErrors>({});
  const { data: savedLocations = [] } = useEventLocations(open);

  const locationQuery = location.trim().toLowerCase();
  const locationSuggestions = savedLocations.filter(
    (loc) =>
      loc.toLowerCase() !== locationQuery &&
      (locationQuery === "" || loc.toLowerCase().includes(locationQuery)),
  );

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
        toast.success("Event disimpan");
      } else {
        const created = await createEvent.mutateAsync(input);
        toastCreated(
          "Event dibuat",
          `${formatLongId(date)}${isAllDay ? "" : `, ${startTime}`}`,
          () => deleteEvent.mutateAsync(created.id),
        );
      }
      onOpenChange(false);
    } catch {
      toast.error("Gagal menyimpan event");
    }
  }

  async function handleDelete() {
    if (!event) return;
    try {
      await deleteEvent.mutateAsync(event.id);
      toastWithUndo("Event dihapus", event.title, () => restoreEvent.mutateAsync(event.id));
      onOpenChange(false);
    } catch {
      toast.error("Gagal menghapus event");
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={isEdit ? "Edit Agenda" : "Tambah Agenda"}
      description={isEdit ? "Ubah detail event lokal." : "Buat agenda lokal baru."}
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-3" noValidate>
        <TextField
          label="Judul*"
          labelClassName="font-extrabold"
          aria-required="true"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          error={errors.title}
          placeholder="Judul agenda"
          autoFocus
        />
        <DatePickerField
          label="Tanggal"
          labelClassName="font-extrabold"
          value={date}
          onChange={setDate}
          error={errors.date}
        />
        <label className="flex items-center gap-2 text-sm font-extrabold text-forest">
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
            <TimePickerField
              label="Mulai"
              labelClassName="font-extrabold"
              value={startTime}
              onChange={setStartTime}
              error={errors.startTime}
            />
            <TimePickerField
              label="Selesai"
              labelClassName="font-extrabold"
              value={endTime}
              onChange={setEndTime}
              error={errors.endTime}
            />
          </div>
        ) : null}
        <div className="relative">
          <TextField
            label="Lokasi"
            labelClassName="font-extrabold"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            onFocus={() => setLocationFocused(true)}
            onBlur={() => setLocationFocused(false)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && locationFocused) {
                e.stopPropagation();
                setLocationFocused(false);
              }
            }}
            error={errors.location}
            placeholder="Lokasi"
            autoComplete="off"
          />
          {locationFocused && locationSuggestions.length > 0 ? (
            <div
              role="listbox"
              aria-label="Saran lokasi"
              className="grow-down absolute left-0 right-0 top-full z-30 mt-1 max-h-40 overflow-y-auto rounded-[var(--radius-card)] border border-sand bg-cream p-1 shadow-[var(--shadow-overlay)]"
            >
              {locationSuggestions.map((loc) => (
                <button
                  key={loc}
                  type="button"
                  role="option"
                  aria-selected={false}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setLocation(loc);
                    setLocationFocused(false);
                  }}
                  className="flex w-full truncate rounded-[var(--radius-control)] px-2.5 py-1.5 text-left text-sm text-forest hover:bg-sand/60"
                >
                  {loc}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <TextField
          label="Link rapat"
          labelClassName="font-extrabold"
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
              className="font-sans font-extrabold"
              onClick={() => onOpenChange(false)}
            >
              Batal
            </Button>
            <Button type="submit" variant="primary" className="font-sans font-extrabold" disabled={isSaving}>
              Simpan Agenda
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
