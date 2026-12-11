import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { AppShell } from "./app/AppShell";
import { DbGate } from "./app/DbGate";
import { queryClient } from "./app/queryClient";
import { SettingsDialog } from "./features/settings/SettingsDialog";

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <DbGate>
        <AppShell />
        <SettingsDialog />
        <Toaster position="bottom-right" />
      </DbGate>
    </QueryClientProvider>
  );
}

export default App;
