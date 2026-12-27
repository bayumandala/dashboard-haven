import { useEffect, useState } from "react";

export function useMinute() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout>;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      timeout = setTimeout(tick, 60000 - time % 60000);
    };
    tick();
    return () => clearTimeout(timeout);
  }, []);
  return now;
}
