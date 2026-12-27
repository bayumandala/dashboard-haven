import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, GripVertical, Command, Scan, Minimize, SlidersHorizontal } from "lucide-react";
import { TABS } from "../../app/tabs";
import { groups, panels, useWorkspace, type Panel } from "../../stores/workspace";
import { useUiStore } from "../../stores/uiStore";
import { Dialog } from "../ui/Dialog";
import { IconButton } from "../ui/IconButton";

const columns = ["Kiri", "Utama", "Tambahan", "Kanan"];
function movePanel(id: Panel, column: number, before?: Panel) {
  if (id === before) return;
  useWorkspace.setState(s => {
    const order = s.order.map(group => group.filter(item => item !== id));
    const target = order[column];
    target.splice(before ? target.indexOf(before) : target.length, 0, id);
    return {order};
  });
}

export function WorkspaceMenu() {
  const [view, setView] = useState<"commands" | "layout" | null>(null);
  const [index, setIndex] = useState(0);
  const [query, setQuery] = useState("");
  const [dragging, setDragging] = useState<Panel | null>(null);
  const prefs = useWorkspace();
  const { activeTab, focusMode, deep, setFocus, setTab, requestCaptureFocus, openSettings } = useUiStore();
  const focused = activeTab === "home" && focusMode;
  function showCommands() { setIndex(0); setQuery(""); setView("commands"); }
  function focus(mode: "normal" | "focus" | "deep") { setTab("home"); setFocus(mode); }
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (e.defaultPrevented || e.repeat || document.querySelector('[role="dialog"]')) return;
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "p") {
        e.preventDefault();
        showCommands();
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  const commands = [
    { name: "Catat tugas", key: "Ctrl K", run: () => window.setTimeout(() => requestCaptureFocus("ctrl-k"), 180) },
    { name: "Atur tampilan dan panel", run: () => setView("layout") },
    { name: "Fokus", run: () => focus("focus") },
    { name: "Fokus mendalam", run: () => focus("deep") },
    { name: "Keluar fokus", run: () => focus("normal") },
    ...TABS.map(t => ({ name: t.label, run: () => setTab(t.id) })),
    { name: "Pengaturan", run: () => openSettings() },
  ].filter(c => c.name.toLowerCase().includes(query.trim().toLowerCase()));
  function choose(index: number) {
    const command = commands[index];
    if (!command) return;
    setView(null);
    command.run();
  }
  return <>
    {activeTab === "home" && <IconButton title={focused ? "Keluar fokus" : "Fokus"} aria-label={focused ? "Keluar fokus" : "Fokus"} onClick={() => focus(focused ? "normal" : "focus")}>
      {focused ? <Minimize size={17}/> : <Scan size={17}/>}
    </IconButton>}
    <IconButton title="Perintah dan tampilan (Ctrl Shift P)" aria-label="Perintah dan tampilan" onClick={showCommands}>
      <Command size={17}/>
    </IconButton>
    <Dialog open={!!view} onOpenChange={open => { if (!open) setView(null); }}
      title={view === "layout" ? "Tampilan Haven" : "Perintah cepat"}
      description={view === "layout" ? "Seret panel ke kolom tujuan atau pilih kolom dari daftar. Centang panel yang ingin ditampilkan." : "Ctrl Shift P membuka menu. Gunakan panah dan Enter untuk memilih. Ctrl K mencatat tugas. Shift Enter menyimpan ke hari ini."}>
      {view === "layout" ? <div className="space-y-4">
        {([["compact","Tampilan ringkas"],["texture","Tekstur kertas"],["botanical","Ilustrasi musiman"],["quiet","Tunda pengingat tugas selama fokus"]] as const).map(([key,label]) =>
          <label key={key} className="flex items-center gap-3"><input type="checkbox" checked={prefs[key]} onChange={() => useWorkspace.setState({[key]: !prefs[key]})}/>{label}</label>)}
        {prefs.order.map((group,i) => <section key={i} className="panel-group"
          onDragOver={e => { if (dragging) e.preventDefault(); }}
          onDrop={e => {
            if (!dragging) return;
            e.preventDefault();
            const row = (e.target as HTMLElement).closest<HTMLElement>("[data-row]");
            movePanel(dragging, i, row?.dataset.row as Panel | undefined);
            setDragging(null);
          }}>
          <h3 className="mb-2 text-sm">Kolom {columns[i].toLowerCase()}</h3>
          {!group.length && <p className="py-2 text-sm text-forest-muted">Taruh panel di sini</p>}
          {group.map((id,j) => <div key={id} data-row={id} className="flex flex-wrap items-center gap-1 rounded-lg py-1 hover:bg-sage-mist">
            <span draggable onDragStart={e => {setDragging(id); e.dataTransfer.setData("text/plain",id); e.dataTransfer.effectAllowed="move";}}
              onDragEnd={() => setDragging(null)} className="cursor-grab p-1 text-forest-muted" aria-hidden><GripVertical size={16}/></span>
            <label className="flex min-w-28 flex-1 items-center gap-2 text-sm"><input type="checkbox" checked={!prefs.hidden.includes(id)}
              onChange={e => useWorkspace.setState({hidden: e.target.checked ? prefs.hidden.filter(x => x !== id) : [...prefs.hidden,id]})}/>{panels[id]}</label>
            <select className="min-h-9 rounded-lg bg-sand-soft px-2 text-sm" value={i} aria-label={"Kolom untuk " + panels[id]}
              onChange={e => movePanel(id, Number(e.target.value))}>
              {columns.map((name,k) => <option value={k} key={name}>{name}</option>)}
            </select>
            {[-1,1].map(delta => <IconButton key={delta} disabled={!group[j+delta]} aria-label={(delta < 0 ? "Naikkan " : "Turunkan ") + panels[id]}
              onClick={() => movePanel(id,i,group[delta < 0 ? j-1 : j+2])}>
              {delta < 0 ? <ArrowUp size={15}/> : <ArrowDown size={15}/>}
            </IconButton>)}
          </div>)}
        </section>)}
        <button className="text-sage-strong underline" onClick={() => useWorkspace.setState({order:groups,hidden:[],collapsed:[]})}>Pulihkan susunan panel</button>
      </div> : <>
        <input autoFocus aria-label="Cari perintah" className="mb-2 h-11 w-full rounded-xl border border-control-border px-3" value={query} placeholder="Cari halaman atau aksi…" onChange={e => {setIndex(0); setQuery(e.target.value);}}
          onKeyDown={e => {
            if (e.nativeEvent.isComposing || !commands.length) return;
            if (e.key === "Enter") choose(index);
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              const next = (index + (e.key === "ArrowDown" ? 1 : -1) + commands.length) % commands.length;
              setIndex(next);
              document.getElementById("command-" + next)?.scrollIntoView({block: "nearest"});
            }
          }}/>
        {!commands.length && <p role="status">Perintah tidak ditemukan.</p>}
        {commands.map((c,i) => <button id={"command-" + i} key={c.name} data-highlight={index === i} className="flex min-h-10 data-[highlight=true]:bg-sage-mist w-full items-center gap-2 rounded-xl px-3 text-left hover:bg-sage-mist focus-visible:bg-sage-mist" onClick={() => choose(i)}>
          {c.name.startsWith("Atur") && <SlidersHorizontal size={16}/>}
          {c.name}{deep && c.name === "Fokus mendalam" && " · aktif"}
          {"key" in c && <kbd className="ml-auto">{String(c.key)}</kbd>}
        </button>)}
      </>}
    </Dialog>
  </>;
}
