import { useEffect, useRef, useState } from "react";
import { invalidate } from "../app/queryClient";
import { todayLocal } from "../lib/dates";
import { useUiStore } from "../stores/uiStore";
import type { LocalDate } from "../types/domain";

export function useToday(): LocalDate {
  const [today, setToday] = useState<LocalDate>(() => todayLocal());
  const todayRef = useRef(today);

  useEffect(() => {
    let timeout: number | undefined;

    function schedule(): void {
      if (timeout !== undefined) window.clearTimeout(timeout);
      const now = new Date();
      const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0);
      timeout = window.setTimeout(check, nextMidnight.getTime() - now.getTime() + 1000);
    }

    function check(): void {
      const nextToday = todayLocal();
      const previousToday = todayRef.current;
      if (nextToday !== previousToday) {
        todayRef.current = nextToday;
        setToday(nextToday);
        invalidate.all();
        const state = useUiStore.getState();
        if (state.selectedDate === previousToday) {
          state.setSelectedDate(nextToday);
        }
      }
      schedule();
    }

    function onVisibilityChange(): void {
      check();
    }

    function onFocus(): void {
      check();
    }

    schedule();
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("focus", onFocus);

    return () => {
      if (timeout !== undefined) window.clearTimeout(timeout);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  return today;
}
