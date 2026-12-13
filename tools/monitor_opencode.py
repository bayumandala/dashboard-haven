#!/usr/bin/env python3
"""
Dashboard Pemantauan Live: AGY (Neon) -> OpenCode (relay / worker-coder / worker-tester).

Murni komponen bawaan Streamlit (tanpa custom CSS/tema) agar kontras aman di Dark & Light Mode.
Membaca langsung artefak dari tools/dispatch_opencode.py:
- .tmp/agent_states.json  : status live per agen + heartbeat + stale guard (owner_pid)
- .tmp/live_status.json   : ringkasan run aktif / terakhir
- .tmp/task_runs.json     : riwayat eksekusi semua micro-task
- .tmp/live_stream.log    : stream output real-time & [RELAY_EVENT]
- .tmp/<task>_review.md   : paket review 1 layar hasil gate Python
"""

from __future__ import annotations

import json
import os
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import streamlit as st


DEFAULT_AGENT_ORDER = ("relay", "worker-coder", "worker-tester", "agy-neon")

AGENT_META: dict[str, tuple[str, str]] = {
    "relay": ("Relay", "Router & Telemetry"),
    "worker-coder": ("Worker Coder", "Implementasi Kode"),
    "worker-tester": ("Worker Tester", "Audit QA & Diff"),
    "agy-neon": ("AGY Neon", "Architect & Gatekeeper"),
}

STATE_COLOR: dict[str, tuple[str, str]] = {
    # state: (label, streamlit_markdown_color)
    "WORKING": ("WORKING", "green"),
    "RETRYING": ("RETRYING", "orange"),
    "WAITING_SUBAGENT": ("WAITING SUBAGENT", "blue"),
    "WAITING_OPENCODE": ("WAITING OPENCODE", "blue"),
    "READY_TO_REVIEW": ("READY TO REVIEW", "green"),
    "READY_FOR_REVIEW": ("READY FOR REVIEW", "green"),
    "PASS": ("PASS", "green"),
    "NEEDS_FIX": ("NEEDS FIX", "red"),
    "REJECTED": ("REJECTED", "red"),
    "FAIL": ("FAIL", "red"),
    "BLOCKED": ("BLOCKED", "orange"),
    "TIMEOUT": ("TIMEOUT", "red"),
    "CLI_ERROR": ("CLI ERROR", "red"),
    "SETUP_ERROR": ("SETUP ERROR", "red"),
    "ERROR": ("ERROR", "red"),
    "INTERRUPTED": ("INTERRUPTED", "orange"),
    "STANDBY": ("STANDBY", "gray"),
    "IDLE": ("IDLE", "gray"),
}


def safe_read_json(path: Path) -> dict[str, Any]:
    """Baca JSON dengan retry singkat agar tahan file lock saat dispatcher menulis di Windows."""
    if not path.is_file():
        return {}
    for attempt in range(3):
        try:
            loaded = json.loads(path.read_text(encoding="utf-8"))
            return loaded if isinstance(loaded, dict) else {}
        except (OSError, json.JSONDecodeError):
            if attempt < 2:
                time.sleep(0.025)
    return {}


def parse_iso_utc(raw: str | None) -> datetime | None:
    if not raw or not isinstance(raw, str):
        return None
    try:
        dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except ValueError:
        return None


def seconds_since(raw: str | None) -> float | None:
    dt = parse_iso_utc(raw)
    if dt is None:
        return None
    return max(0.0, (datetime.now(timezone.utc) - dt).total_seconds())


def format_duration(sec: float | int | None) -> str:
    if sec is None:
        return "-"
    s = max(0.0, float(sec))
    if s < 60:
        return f"{s:.1f} dtk"
    mins = int(s // 60)
    rem = s % 60
    return f"{mins}m {rem:04.1f}d"


def format_relative_time(raw: str | None) -> str:
    age = seconds_since(raw)
    if age is None:
        return "-"
    if age < 5:
        return "baru saja"
    if age < 60:
        return f"{int(age)} dtk lalu"
    if age < 3600:
        return f"{int(age // 60)} mnt lalu"
    if age < 86400:
        return f"{int(age // 3600)} jam lalu"
    return f"{int(age // 86400)} hari lalu"


def is_pid_alive(pid: int | None) -> bool:
    """Cek proses aktif tanpa library eksternal (kompatibel Windows & POSIX)."""
    if not pid or pid <= 0:
        return False
    if os.name == "nt":
        try:
            import ctypes
            from ctypes import wintypes

            process_query_limited = 0x1000
            still_active = 259
            kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
            handle = kernel32.OpenProcess(process_query_limited, False, int(pid))
            if not handle:
                return ctypes.get_last_error() == 5
            try:
                exit_code = wintypes.DWORD()
                if kernel32.GetExitCodeProcess(handle, ctypes.byref(exit_code)):
                    return exit_code.value == still_active
                return False
            finally:
                kernel32.CloseHandle(handle)
        except Exception:
            return True
    try:
        os.kill(int(pid), 0)
        return True
    except ProcessLookupError:
        return False
    except PermissionError:
        return True
    except OSError:
        return False


def format_state_md(state: str | None) -> str:
    key = (state or "STANDBY").upper()
    label, color = STATE_COLOR.get(key, (key, "gray"))
    return f":{color}[**{label}**]"


def evaluate_stale_guard(meta: dict[str, Any], stale_sec: int) -> tuple[bool, str]:
    """Deteksi jika dispatcher mati mendadak saat meta.running masih True."""
    if not meta.get("running"):
        return False, ""
    owner_pid = meta.get("owner_pid")
    age = seconds_since(meta.get("updated_at"))
    pid_alive = is_pid_alive(owner_pid) if owner_pid else False

    reasons: list[str] = []
    if owner_pid and not pid_alive:
        reasons.append(f"PID {owner_pid} tidak aktif")
    if age is not None and age > stale_sec:
        reasons.append(f"heartbeat terhenti {int(age)} dtk")

    if reasons:
        return True, " • ".join(reasons)
    return False, ""


def render_agent_card(agent_key: str, entry: dict[str, Any], is_stale: bool) -> None:
    title, role = AGENT_META.get(agent_key, (agent_key, "Subagent"))
    raw_state = (entry.get("state") or "STANDBY").upper()
    active_states = {"WORKING", "RETRYING", "WAITING_SUBAGENT", "WAITING_OPENCODE"}
    display_state = "INTERRUPTED" if (is_stale and raw_state in active_states) else raw_state

    active_task = entry.get("active_task_id")
    retry_now = entry.get("current_retry") or 0
    elapsed = entry.get("elapsed_sec")
    activity = entry.get("current_activity") or "Standby"
    if is_stale and raw_state in active_states:
        activity = f"Terhenti mendadak saat mengerjakan {active_task or '-'}."

    with st.container(border=True):
        st.markdown(f"**{title}** — {format_state_md(display_state)}")
        st.caption(role)

        if active_task and display_state != "STANDBY":
            parts = [f"`{active_task}`"]
            if retry_now:
                parts.append(f"retry {retry_now}")
            if display_state in active_states:
                parts.append(format_duration(elapsed))
            st.markdown(f"**Aktif:** {' • '.join(parts)}")
        else:
            st.markdown("**Aktif:** —")

        st.caption(f"Aktivitas: {activity}")
        st.divider()

        last_task = entry.get("last_task_id")
        if last_task:
            last_verdict = entry.get("last_verdict")
            last_retry = entry.get("last_retry_count")
            last_dur = entry.get("last_duration_sec")
            last_when = format_relative_time(entry.get("last_finished_at"))

            meta_parts = [last_when]
            if last_dur is not None:
                meta_parts.append(format_duration(last_dur))
            if last_retry is not None:
                meta_parts.append(f"retry {last_retry}")

            st.markdown(f"**Tugas Terakhir:** `{last_task}` {format_state_md(last_verdict)}")
            st.caption(" • ".join(meta_parts))
        else:
            st.caption("Tugas Terakhir: belum ada riwayat.")


def render_live_section(log_dir: Path, stale_sec: int, stream_lines: int, only_events: bool) -> None:
    agent_states = safe_read_json(log_dir / "agent_states.json")
    live_status = safe_read_json(log_dir / "live_status.json")

    if not agent_states and not live_status:
        st.info(
            f"Belum ada data telemetry di `{log_dir.as_posix()}`. "
            "Jalankan satu micro-task via `python tools/dispatch_opencode.py --task-file .tasks/<file>.md` "
            "agar panel live terisi otomatis."
        )
        return

    meta = agent_states.get("meta", {}) if isinstance(agent_states.get("meta"), dict) else {}
    agents = agent_states.get("agents", {}) if isinstance(agent_states.get("agents"), dict) else {}
    is_stale, stale_reason = evaluate_stale_guard(meta, stale_sec)

    is_running = bool(meta.get("running")) and not is_stale
    verdict_now = (
        "INTERRUPTED"
        if is_stale
        else ("WORKING" if is_running else (live_status.get("verdict") or meta.get("last_verdict") or "IDLE"))
    )
    task_label = (
        meta.get("active_task_id")
        or live_status.get("task_id")
        or live_status.get("task_stem")
        or "-"
    )
    task_file = meta.get("active_task_file") or live_status.get("task_file") or "-"
    model_used = meta.get("model") or live_status.get("model") or "-"
    duration_sec = live_status.get("duration_sec")
    timeout_sec = meta.get("timeout_sec") or live_status.get("timeout_sec") or 300
    last_line = live_status.get("last_line") or "-"
    updated_rel = format_relative_time(meta.get("updated_at") or live_status.get("updated_at"))

    with st.container(border=True):
        st.markdown(f"### Pipeline: `{task_label}` — {format_state_md(verdict_now)}")
        st.caption(
            f"Task: `{task_file}` | Model: `{model_used}` | "
            f"Durasi: {format_duration(duration_sec)} / {int(timeout_sec)}s | Update: {updated_rel}"
        )
        st.markdown(f"**Baris terakhir:** `{last_line}`")
        if is_stale:
            st.warning(f"Stale Guard aktif: {stale_reason}")
        if is_running and duration_sec is not None and timeout_sec:
            ratio = min(1.0, max(0.0, float(duration_sec) / float(timeout_sec)))
            st.progress(ratio, text=f"Waktu berjalan: {format_duration(duration_sec)} dari batas {int(timeout_sec)} detik")

    c1, c2, c3, c4 = st.columns(4)
    c1.metric("Verdict Terakhir", str(live_status.get("verdict") or meta.get("last_verdict") or "-"))
    c2.metric("Relay Status", str(live_status.get("relay_status") or "-"))
    c3.metric("File Berubah", int(live_status.get("git_delta_count") or 0))
    c4.metric("Pelanggaran File", int(live_status.get("violations_count") or 0))

    st.subheader("Status Per Agen")
    ordered_keys = [k for k in DEFAULT_AGENT_ORDER if k in agents] + [
        k for k in agents.keys() if k not in DEFAULT_AGENT_ORDER
    ]
    if ordered_keys:
        cols = st.columns(min(4, len(ordered_keys)))
        for idx, ag_key in enumerate(ordered_keys):
            with cols[idx % len(cols)]:
                render_agent_card(ag_key, agents[ag_key], is_stale=is_stale)
    else:
        st.caption("Entri agen di `.tmp/agent_states.json` belum tersedia.")

    with st.expander("Live Stream Log (`.tmp/live_stream.log`)", expanded=is_running):
        stream_path = log_dir / "live_stream.log"
        if stream_path.is_file():
            try:
                raw_lines = stream_path.read_text(encoding="utf-8", errors="replace").splitlines()
                if only_events:
                    raw_lines = [ln for ln in raw_lines if "[RELAY_EVENT]" in ln]
                tail = raw_lines[-stream_lines:] if raw_lines else []
                st.code("\n".join(tail) if tail else "(belum ada baris yang cocok)", language="text")
            except OSError as exc:
                st.warning(f"Gagal membaca live_stream.log: {exc}")
        else:
            st.caption("File `.tmp/live_stream.log` belum dibuat.")


def render_static_tabs(log_dir: Path, repo_root: Path) -> None:
    live_status = safe_read_json(log_dir / "live_status.json")
    task_runs = safe_read_json(log_dir / "task_runs.json")

    tab_review, tab_history, tab_lastlog = st.tabs(
        ["Review Pack (1 Layar)", "Riwayat Task", "Full Log Terakhir"]
    )

    with tab_review:
        review_files = sorted(
            log_dir.glob("*_review.md"),
            key=lambda p: p.stat().st_mtime,
            reverse=True,
        )
        if not review_files:
            st.caption("Belum ada file `*_review.md` di folder log.")
        else:
            default_rel = live_status.get("review_pack_file")
            default_idx = 0
            if default_rel:
                default_name = Path(default_rel).name
                for i, rf in enumerate(review_files):
                    if rf.name == default_name:
                        default_idx = i
                        break

            selected = st.selectbox(
                "Pilih Review Pack",
                options=review_files,
                index=default_idx,
                format_func=lambda p: f"{p.name} ({format_relative_time(datetime.fromtimestamp(p.stat().st_mtime, tz=timezone.utc).isoformat())})",
            )
            st.caption(f"Path: `{selected.relative_to(repo_root).as_posix() if selected.is_relative_to(repo_root) else selected}`")
            try:
                content = selected.read_text(encoding="utf-8", errors="replace")
                st.markdown(content)
            except OSError as exc:
                st.error(f"Gagal membaca review pack: {exc}")

    with tab_history:
        if not task_runs:
            st.caption("Belum ada riwayat di `.tmp/task_runs.json`.")
        else:
            rows: list[dict[str, Any]] = []
            for task_rel, rec in task_runs.items():
                if not isinstance(rec, dict):
                    continue
                rows.append({
                    "Task ID": rec.get("task_id") or Path(task_rel).stem,
                    "File": task_rel,
                    "Verdict": rec.get("verdict") or rec.get("status") or "-",
                    "Relay": rec.get("relay_status") or "-",
                    "Allowed Files": rec.get("allowed_files_gate") or "-",
                    "Python Verify": rec.get("verify_gate") or "-",
                    "File Berubah": rec.get("git_delta_count", 0),
                    "Pelanggaran": rec.get("violations_count", 0),
                    "Durasi (dtk)": rec.get("duration_sec", 0.0),
                    "Selesai": rec.get("finished_at") or "-",
                })
            rows.sort(key=lambda r: str(r["Selesai"]), reverse=True)
            st.dataframe(rows, use_container_width=True, hide_index=True)

    with tab_lastlog:
        last_log = log_dir / "last_run.log"
        if not last_log.is_file():
            st.caption("Belum ada `.tmp/last_run.log`.")
        else:
            try:
                log_text = last_log.read_text(encoding="utf-8", errors="replace")
                lines = log_text.splitlines()
                show_n = st.slider("Tampilkan N baris terakhir", 50, 500, 150, step=50)
                st.code("\n".join(lines[-show_n:]), language="text")
            except OSError as exc:
                st.error(f"Gagal membaca last_run.log: {exc}")


def main() -> None:
    st.set_page_config(
        page_title="OpenCode Live Monitor",
        layout="wide",
    )

    repo_root = Path.cwd().resolve()

    with st.sidebar:
        st.title("OpenCode Monitor")
        st.caption("Telemetry real-time AGY Neon ↔ OpenCode")

        log_dir_input = st.text_input("Folder Telemetry", value=".tmp")
        log_dir = (
            Path(log_dir_input).resolve()
            if Path(log_dir_input).is_absolute()
            else (repo_root / log_dir_input).resolve()
        )

        st.divider()
        auto_refresh = st.toggle("Auto-Refresh Panel Live", value=True)
        refresh_sec = st.select_slider("Interval Refresh (dtk)", options=[1, 2, 3, 5, 10], value=2)
        stale_sec = st.slider("Batas Stale Guard (dtk)", min_value=5, max_value=60, value=15, step=5)

        st.divider()
        stream_lines = st.select_slider("Baris Live Stream", options=[30, 60, 120, 250], value=60)
        only_events = st.checkbox("Filter hanya [RELAY_EVENT]", value=False)

        if st.button("Refresh Semua Sekarang", use_container_width=True):
            st.rerun()

        st.divider()
        st.caption("Status Berkas Telemetry")
        for fname in ("agent_states.json", "live_status.json", "task_runs.json", "live_stream.log"):
            exists = (log_dir / fname).is_file()
            mark = "OK" if exists else "belum ada"
            st.text(f"• {fname}: {mark}")

    st.title("Pemantauan Agen OpenCode")

    if auto_refresh and hasattr(st, "fragment"):

        @st.fragment(run_every=refresh_sec)
        def _live_fragment() -> None:
            render_live_section(log_dir, stale_sec, stream_lines, only_events)

        _live_fragment()
    else:
        render_live_section(log_dir, stale_sec, stream_lines, only_events)
        if auto_refresh and not hasattr(st, "fragment"):
            st.caption("Streamlit < 1.37 terdeteksi: gunakan tombol 'Refresh Semua Sekarang' atau upgrade Streamlit untuk auto-refresh parsial.")

    st.divider()
    render_static_tabs(log_dir, repo_root)


if __name__ == "__main__":
    main()