import { Dialog } from "../../components/ui/Dialog";
import { cn } from "../../lib/cn";
import { useUiStore } from "../../stores/uiStore";
import { SETTINGS_SECTIONS } from "./sections";

export function SettingsDialog() {
  const settingsOpen = useUiStore((s) => s.settingsOpen);
  const settingsSection = useUiStore((s) => s.settingsSection);
  const openSettings = useUiStore((s) => s.openSettings);
  const closeSettings = useUiStore((s) => s.closeSettings);

  const active =
    SETTINGS_SECTIONS.find((s) => s.id === settingsSection) ?? SETTINGS_SECTIONS[0];
  const ActiveComponent = active.Component;

  return (
    <Dialog
      open={settingsOpen}
      onOpenChange={(open) => {
        if (!open) closeSettings();
      }}
      title="Pengaturan"
      contentClassName="sm:w-[min(92vw,780px)]"
      description="Tekan Ctrl Shift P untuk mengatur tampilan dan panel Home."
    >
      <div className="flex flex-col gap-4 sm:flex-row">
        <nav
          aria-label="Seksi pengaturan"
          className="shrink-0 border-b border-sand pb-3 sm:w-40 sm:border-r sm:border-b-0 sm:pr-4 sm:pb-0"
        >
          <ul className="grid grid-cols-2 gap-1 sm:grid-cols-1">
            {SETTINGS_SECTIONS.map((section) => (
              <li key={section.id}>
                <button
                  type="button"
                  aria-current={section.id === active.id ? "true" : undefined}
                  onClick={() => openSettings(section.id)}
                  className={cn(
                    "min-h-11 sm:min-h-9 w-full rounded-[var(--radius-control)] px-3 text-left text-sm font-medium text-forest",
                    section.id === active.id
                      ? "bg-sage-soft font-semibold"
                      : "text-forest-muted hover:bg-sand/60 hover:text-forest",
                  )}
                >
                  {section.title}
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0 flex-1">
          <ActiveComponent />
        </div>
      </div>
    </Dialog>
  );
}
