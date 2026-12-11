import type { ReactNode } from "react";

export function HomeGrid(props: { left: ReactNode; center: ReactNode; right: ReactNode; focus: boolean }) {
  const { left, center, right, focus } = props;
  return (
    <div className="home-grid" data-focus={focus}>
      <section className="home-side" aria-label="Kalender & Agenda">
        {left}
      </section>
      <section className="home-center">
        <div className="home-center-inner" aria-label="Area Fokus Utama">
          {center}
        </div>
      </section>
      <section className="home-side" aria-label="Hub, Habit & Review">
        {right}
      </section>
    </div>
  );
}
