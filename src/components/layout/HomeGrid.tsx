import type { ReactNode } from "react";

export function HomeGrid(props: {
  left: ReactNode;
  center: ReactNode;
  extra?: ReactNode;
  right: ReactNode;
  focus: boolean;
}) {
  const { left, center, extra, right, focus } = props;
  return (
    <div className="home-grid" data-focus={focus}>
      <section className="home-side" aria-label="Kalender & Agenda">
        {left}
      </section>
      <section className="home-center" aria-label="Area Fokus Utama">
        <div className="home-center-inner">
          {center}
        </div>
      </section>
      <section className="home-side home-extra" aria-label="Kolom Tambahan">
        {extra}
      </section>
      <section className="home-side" aria-label="Hub, Habit & Review">
        {right}
      </section>
    </div>
  );
}
