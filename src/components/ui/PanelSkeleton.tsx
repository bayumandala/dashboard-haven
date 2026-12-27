type Shape = "list" | "calendar" | "chart" | "summary" | "notes" | "email" | "projects";
export function PanelSkeleton({label, shape = "list"}: {label: string; shape?: Shape}) {
  const count = {list:3, calendar:35, chart:12, summary:2, notes:3, email:2, projects:3}[shape];
  return <div role="status" className="panel-skeleton" data-shape={shape}>
    <span className="sr-only">{label}</span>
    {Array.from({length:count}, (_,i) => <div key={i} aria-hidden style={shape === "chart" ? {height: (25 + i * 29 % 75) + "%"} : undefined}/>)}
  </div>;
}
