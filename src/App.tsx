import { Component, type CSSProperties, type ErrorInfo, type ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { AppShell } from "./app/AppShell";
import { DbGate } from "./app/DbGate";
import { queryClient } from "./app/queryClient";
import { SettingsDialog } from "./features/settings/SettingsDialog";
import { TooltipProvider } from "./components/ui/Tooltip";

interface ErrorBoundaryState {
  hasError: boolean;
}

class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("Uncaught app error:", error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="flex min-h-dvh items-center justify-center bg-cream p-6 text-forest">
          <div className="flex max-w-md flex-col items-center gap-4 rounded-[var(--radius-card)] border border-sand bg-cream p-6 text-center shadow-[var(--shadow-card)]">
            <h1 className="font-display text-lg font-bold">Terjadi kesalahan tak terduga</h1>
            <p className="text-sm text-forest-muted">
              Aplikasi mengalami gangguan. Muat ulang untuk melanjutkan.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-[var(--radius-control)] bg-sage px-4 py-2 text-sm font-semibold text-forest transition-colors hover:bg-sage-soft"
            >
              Muat Ulang
            </button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}

function App() {
  return (
    <ErrorBoundary>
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
    </ErrorBoundary>
  );
}

export default App;
