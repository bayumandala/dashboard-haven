import { Cloud } from "lucide-react";
import { IconButton } from "../ui/IconButton";

export function SyncButton() {
  return (
    <IconButton aria-label="Sinkronisasi">
      <Cloud size={18} aria-hidden />
    </IconButton>
  );
}
