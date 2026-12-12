import type { CSSProperties } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { AppShell } from "./app/AppShell";
import { DbGate } from "./app/DbGate";
import { queryClient } from "./app/queryClient";
import { SettingsDialog } from "./features/settings/SettingsDialog";
import { TooltipProvider } from "./components/ui/Tooltip";

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <DbGate>
          <AppShell />
          <SettingsDialog />
          <Toaster
            position="bottom-right"
            duration={4000}
            closeButton
            richColors
            toastOptions={{ closeButtonAriaLabel: "Tutup notifikasi" }}
            style={
              {
                "--normal-bg": "var(--color-cream)",
                "--normal-border": "var(--color-sand)",
                "--normal-text": "var(--color-forest)",
                "--success-bg": "var(--color-cream)",
                "--success-border": "var(--color-sage)",
                "--success-text": "var(--color-forest)",
                "--error-bg": "var(--color-danger-soft)",
                "--error-border": "var(--color-danger)",
                "--error-text": "var(--color-danger)",
                "--info-bg": "var(--color-sand)",
                "--info-border": "var(--color-sage-strong)",
                "--info-text": "var(--color-forest)",
                "--warning-bg": "var(--color-warn-soft)",
                "--warning-border": "var(--color-warn)",
                "--warning-text": "var(--color-warn-text)",
              } as CSSProperties
            }
          />
        </DbGate>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
