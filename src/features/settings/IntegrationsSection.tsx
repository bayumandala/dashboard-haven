import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { invalidate, qk } from "../../app/queryClient";
import { Button } from "../../components/ui/Button";
import { TextField } from "../../components/ui/TextField";
import { getSetting, setSetting } from "../../db/repos/settingsRepo";
import {
  createIcsSyncSource,
  normalizeIcsUrl,
} from "../../integrations/calendar/IcsCalendarProvider";

type IcsSource = "outlook" | "google";

interface SourceDef {
  source: IcsSource;
  label: string;
  settingKey: string;
}

const SOURCES: SourceDef[] = [
  {
    source: "outlook",
    label: "Kalender Outlook (Kerja)",
    settingKey: "ics.outlook_url",
  },
  {
    source: "google",
    label: "Kalender Google (Pribadi)",
    settingKey: "ics.google_url",
  },
];

function validateUrl(value: string): string | undefined {
  try {
    normalizeIcsUrl(value);
    return undefined;
  } catch (err) {
    return err instanceof Error ? err.message : "URL .ics tidak valid";
  }
}

function IcsSourceForm({ source, label, settingKey }: SourceDef) {
  const { data: saved } = useQuery({
    queryKey: qk.setting(settingKey),
    queryFn: () => getSetting(settingKey),
  });
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);
  const [busyAction, setBusyAction] = useState<"save" | "test" | null>(null);

  useEffect(() => {
    if (saved !== undefined) {
      setValue(saved ?? "");
    }
  }, [saved]);

  const handleSave = async () => {
    const validationError = validateUrl(value);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(undefined);
    setBusyAction("save");
    try {
      await setSetting(settingKey, value.trim());
      invalidate.sync();
      toast.success("URL .ics tersimpan");
    } catch {
      toast.error("Gagal menyimpan URL .ics");
    } finally {
      setBusyAction(null);
    }
  };

  const handleDelete = async () => {
    setBusyAction("save");
    try {
      await setSetting(settingKey, "");
      setValue("");
      setError(undefined);
      invalidate.sync();
      toast.success("URL .ics dihapus");
    } catch {
      toast.error("Gagal menghapus URL .ics");
    } finally {
      setBusyAction(null);
    }
  };

  const handleTestAndSync = async () => {
    const validationError = validateUrl(value);
    if (validationError) {
      setError(validationError);
      toast.error(validationError);
      return;
    }
    setError(undefined);
    setBusyAction("test");
    try {
      if (value.trim() !== (saved ?? "")) {
        await setSetting(settingKey, value.trim());
        invalidate.sync();
      }
      const status = await createIcsSyncSource(source).syncNow();
      if (status.state === "ok") {
        toast.success("Sinkronisasi berhasil");
      } else if (status.state === "not_configured") {
        toast.error("URL .ics belum dikonfigurasi");
      } else {
        toast.error(status.lastError ?? "Sinkronisasi gagal");
      }
    } catch {
      toast.error("Sinkronisasi gagal");
    } finally {
      setBusyAction(null);
    }
  };

  const busy = busyAction !== null;

  return (
    <div className="flex flex-col gap-3">
      <TextField
        label={label}
        error={error}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="https://atau webcal://…"
        inputMode="url"
        autoComplete="off"
        spellCheck={false}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          variant="primary"
          disabled={busy}
          onClick={() => void handleSave()}
        >
          Simpan
        </Button>
        <Button
          variant="soft"
          disabled={busy || (!saved && !value.trim())}
          onClick={() => void handleDelete()}
        >
          Hapus
        </Button>
        <Button
          variant="soft"
          disabled={busy}
          onClick={() => void handleTestAndSync()}
        >
          Uji & Sync
        </Button>
      </div>
    </div>
  );
}

export function IntegrationsSection() {
  return (
    <div className="flex flex-col gap-6">
      {SOURCES.map((def) => (
        <IcsSourceForm key={def.source} {...def} />
      ))}
    </div>
  );
}
