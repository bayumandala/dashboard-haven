import type { ReactNode } from "react";
import { DriftColumn } from "./DriftColumn";

export function HomeGrid(props: {
  left: ReactNode;
  center: ReactNode;
  extra?: ReactNode;
  right: ReactNode;
  focus: boolean;
  expanded?: boolean;
}) {
  const { left, center, extra, right, focus } = props;
  return (
    <div className="home-grid" data-focus={focus} data-extra={props.expanded}
      data-left={!!left} data-projects={!!extra} data-right={!!right}>
      <section className="home-side home-left" aria-label="Kolom kiri">
        <DriftColumn index={0} total={4} className="h-full">
          {left}
        </DriftColumn>
      </section>
      <section className="home-center" aria-label="Area Fokus Utama">
        <DriftColumn index={1} total={4} className="lg:h-full">
          <div className="home-center-inner">
            {center}
          </div>
        </DriftColumn>
      </section>
      <section className="home-side home-extra" aria-label="Kolom Tambahan">
        <DriftColumn index={2} total={4} className="h-full">
          {extra}
        </DriftColumn>
      </section>
      <section className="home-side home-right" aria-label="Kolom kanan">
        <DriftColumn index={3} total={4} className="h-full">
          {right}
        </DriftColumn>
      </section>
    </div>
  );
}
