import { useEffect, useState, type FormEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { toast } from "sonner";
import { invalidate, qk } from "../../app/queryClient";
import { Button } from "../../components/ui/Button";
import { Select } from "../../components/ui/Select";
import { TextField } from "../../components/ui/TextField";
import { usePrivacyAiSettings, type AiMode, type AiProvider } from "../email/useEmailDigests";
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

const MODE_OPTIONS: { value: AiMode; label: string }[] = [
  { value: "copy", label: "Salin Prompt Tersamar (Gratis, Tanpa API)" },
  { value: "byok", label: "BYOK Cloud API" },
];

const PROVIDER_OPTIONS: { value: AiProvider; label: string }[] = [
  { value: "gemini", label: "Gemini Flash" },
  { value: "openai", label: "OpenAI mini" },
];

function PrivacyAiSection() {
  const { data: settings } = usePrivacyAiSettings();
  const [keywords, setKeywords] = useState<string[]>([]);
  const [mode, setMode] = useState<AiMode>("copy");
  const [provider, setProvider] = useState<AiProvider>("gemini");
  const [newKeyword, setNewKeyword] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [keyBusy, setKeyBusy] = useState<"save" | "delete" | null>(null);

  const { data: hasKey, isError: hasKeyError, refetch: refetchHasKey } = useQuery({
    queryKey: ["ai-api-key", provider],
    queryFn: () => invoke<boolean>("has_ai_api_key", { provider }),
    enabled: mode === "byok",
  });

  useEffect(() => {
    if (settings) {
      setKeywords(settings.customKeywords);
      setMode(settings.mode);
      setProvider(settings.provider);
    }
  }, [settings]);

  const persist = async (key: string, value: string) => {
    await setSetting(key, value);
    invalidate.settings();
  };

  const handleAddKeyword = (event: FormEvent) => {
    event.preventDefault();
    const keyword = newKeyword.trim();
    if (!keyword) return;
    setNewKeyword("");
    if (keywords.some((item) => item.toLowerCase() === keyword.toLowerCase())) return;
    const next = [...keywords, keyword];
    setKeywords(next);
    void persist("privacy.custom_sensitive_keywords", JSON.stringify(next)).catch(() =>
      toast.error("Gagal menyimpan kata kunci sensitif"),
    );
  };

  const handleRemoveKeyword = (keyword: string) => {
    const next = keywords.filter((item) => item !== keyword);
    setKeywords(next);
    void persist("privacy.custom_sensitive_keywords", JSON.stringify(next)).catch(() =>
      toast.error("Gagal menyimpan kata kunci sensitif"),
    );
  };

  const handleModeChange = (value: AiMode) => {
    setMode(value);
    void persist("ai.mode", value).catch(() => toast.error("Gagal menyimpan mode ringkas AI"));
  };

  const handleProviderChange = (value: AiProvider) => {
    setProvider(value);
    void persist("ai.provider", value).catch(() => toast.error("Gagal menyimpan provider AI"));
  };

  const handleSaveKey = async () => {
    if (!apiKey.trim()) {
      toast.error("Kunci API kosong");
      return;
    }
    setKeyBusy("save");
    try {
      await invoke("set_ai_api_key", { provider, apiKey: apiKey.trim() });
      setApiKey("");
      await refetchHasKey();
      toast.success("Kunci API tersimpan");
    } catch {
      toast.error("Gagal menyimpan kunci API");
    } finally {
      setKeyBusy(null);
    }
  };

  const handleDeleteKey = async () => {
    setKeyBusy("delete");
    try {
      await invoke("delete_ai_api_key", { provider });
      await refetchHasKey();
      toast.success("Kunci API dihapus");
    } catch {
      toast.error("Gagal menghapus kunci API");
    } finally {
      setKeyBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-4 border-t border-sand pt-4">
      <h3 className="text-sm font-semibold text-forest">Privasi &amp; Ringkas AI (Lapis 2)</h3>

      <form onSubmit={handleAddKeyword} className="flex flex-col gap-2">
        <TextField
          label="Kata Kunci Sensitif Kustom"
          value={newKeyword}
          onChange={(event) => setNewKeyword(event.target.value)}
          placeholder="Tambah kata atau frasa sensitif"
          autoComplete="off"
          spellCheck={false}
        />
        <div>
          <Button type="submit" variant="soft" disabled={!newKeyword.trim()}>
            Tambah
          </Button>
        </div>
      </form>

      {keywords.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5" aria-label="Daftar kata kunci sensitif kustom">
          {keywords.map((keyword) => (
            <li
              key={keyword}
              className="inline-flex items-center gap-1 rounded-full bg-sage-soft/60 px-2.5 py-1 text-sm text-forest"
            >
              {keyword}
              <button
                type="button"
                aria-label={`Hapus kata kunci ${keyword}`}
                onClick={() => handleRemoveKeyword(keyword)}
                className="inline-flex h-6 w-6 items-center justify-center rounded-full text-forest-muted hover:bg-sand/60 hover:text-forest"
              >
                <X size={12} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-forest-muted">Belum ada kata kunci kustom</p>
      )}

      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium text-forest">Mode Ringkas AI</span>
        <Select aria-label="Mode Ringkas AI" value={mode} options={MODE_OPTIONS} onValueChange={handleModeChange} />
      </div>

      {mode === "byok" ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <span className="text-sm font-medium text-forest">Provider AI</span>
            <Select
              aria-label="Provider AI"
              value={provider}
              options={PROVIDER_OPTIONS}
              onValueChange={handleProviderChange}
            />
          </div>
          <p className="text-sm text-forest-muted">
            {hasKeyError
              ? "Gagal memuat status kunci"
              : hasKey
                ? "Tersimpan di Windows Credential Manager"
                : hasKey === false
                  ? "Belum diatur"
                  : "Memuat status kunci…"}
          </p>
          <TextField
            label="Kunci API"
            type="password"
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
            placeholder="Tempel kunci API"
            autoComplete="off"
            spellCheck={false}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              disabled={keyBusy !== null || !apiKey.trim()}
              onClick={() => void handleSaveKey()}
            >
              Simpan Kunci
            </Button>
            <Button
              variant="soft"
              disabled={keyBusy !== null || !hasKey}
              onClick={() => void handleDeleteKey()}
            >
              Hapus Kunci
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function IntegrationsSection() {
  return (
    <div className="flex flex-col gap-6">
      {SOURCES.map((def) => (
        <IcsSourceForm key={def.source} {...def} />
      ))}
      <PrivacyAiSection />
    </div>
  );
}
