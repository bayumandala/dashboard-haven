import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { invalidate, qk } from "../../app/queryClient";
import { Button } from "../../components/ui/Button";
import { getSetting, setSetting } from "../../db/repos/settingsRepo";
import { playChime, primeAudio } from "../timer/chime";
import { POMODORO_SETTING_KEYS, usePomodoroSettings } from "../timer/usePomodoroSettings";

interface NumericSettingFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  suffix: string;
  onCommit: (next: number) => Promise<void>;
}

function NumericSettingField({
  label,
  value,
  min,
  max,
  suffix,
  onCommit,
}: NumericSettingFieldProps) {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  function commit() {
    const parsed = Number.parseInt(draft, 10);
    if (Number.isNaN(parsed)) {
      setDraft(String(value));
      return;
    }
    const clamped = Math.min(max, Math.max(min, parsed));
    setDraft(String(clamped));
    if (clamped !== value) {
      void onCommit(clamped);
    }
  }

  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs font-medium text-forest-muted">{label}</span>
      <div className="flex items-center gap-1.5">
        <input
          type="number"
          min={min}
          max={max}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            }
          }}
          className="h-9 w-full rounded-[var(--radius-control)] border border-[var(--color-control-border)] bg-cream px-3 text-sm tabular-nums text-forest"
        />
        <span className="shrink-0 text-xs text-forest-muted">{suffix}</span>
      </div>
    </label>
  );
}

export function TimerSection() {
  const settings = usePomodoroSettings();
  const { data: muteRaw } = useQuery({
    queryKey: qk.setting("timer.mute_chime"),
    queryFn: () => getSetting("timer.mute_chime"),
  });

  const muted = muteRaw === "1";

  const saveSetting = async (key: string, next: number) => {
    await setSetting(key, String(next));
    invalidate.settings();
  };

  const toggleMute = async (next: boolean) => {
    await setSetting("timer.mute_chime", next ? "1" : "0");
    invalidate.settings();
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        <NumericSettingField
          label="Pomodoro per sesi"
          value={settings.pomodoroMinutes}
          min={1}
          max={120}
          suffix="menit"
          onCommit={(v) => saveSetting(POMODORO_SETTING_KEYS.pomodoro, v)}
        />
        <NumericSettingField
          label="Short Break"
          value={settings.shortBreakMinutes}
          min={1}
          max={60}
          suffix="menit"
          onCommit={(v) => saveSetting(POMODORO_SETTING_KEYS.shortBreak, v)}
        />
        <NumericSettingField
          label="Long Break"
          value={settings.longBreakMinutes}
          min={1}
          max={90}
          suffix="menit"
          onCommit={(v) => saveSetting(POMODORO_SETTING_KEYS.longBreak, v)}
        />
        <NumericSettingField
          label="Siklus Long Break"
          value={settings.cycles}
          min={1}
          max={12}
          suffix="sesi"
          onCommit={(v) => saveSetting(POMODORO_SETTING_KEYS.cycles, v)}
        />
      </div>

      <label className="flex cursor-pointer items-center justify-between gap-4 rounded-[var(--radius-control)] bg-sand/50 px-3 py-2">
        <span className="text-sm text-forest">Bisukan suara lonceng</span>
        <input
          type="checkbox"
          checked={muted}
          onChange={(e) => void toggleMute(e.target.checked)}
          className="h-4 w-4 shrink-0 accent-sage"
          aria-label="Bisukan suara lonceng"
        />
      </label>

      <div>
        <Button
          variant="soft"
          onClick={() => {
            primeAudio();
            playChime();
          }}
        >
          Uji suara
        </Button>
      </div>
    </div>
  );
}
