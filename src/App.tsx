import { Toaster } from "sonner";
import { AppShell } from "./app/AppShell";

function App() {
  return (
    <>
      <AppShell />
      <Toaster position="bottom-right" />
    </>
  );
}

export default App;
