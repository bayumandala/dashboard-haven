#!/usr/bin/env python3
"""
Local Dispatcher Bridge: AGY (Gemini 4 Neon) -> OpenCode (relay agent).

Update untuk Monitoring Live + Anti-Hang Windows:
- stdin=subprocess.DEVNULL agar OpenCode tidak macet menunggu konfirmasi interaktif.
- Streaming stdout/stderr secara real-time ke .tmp/last_run.log & .tmp/<task>.log.
- Menulis .tmp/live_status.json dan .tmp/task_runs.json agar Streamlit dashboard
  bisa memantau status aktif, durasi berjalan, aktivitas terakhir, dan % progres.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


DEFAULT_AGENT = "relay"
DEFAULT_MODEL = "opencode/deepseek-v4.1-flash-free"
DEFAULT_TIMEOUT = 300
DEFAULT_LOG_DIR = ".tmp"
MAX_REPORT_LINES = 60
MAX_ERR_TAIL_LINES = 30


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _windows_registry_path() -> str:
    """Ambil gabungan PATH dari registry User & Machine di Windows."""
    if os.name != "nt":
        return ""
    try:
        import winreg

        reg_paths: list[str] = []
        for hive, subkey in (
            (winreg.HKEY_CURRENT_USER, r"Environment"),
            (
                winreg.HKEY_LOCAL_MACHINE,
                r"SYSTEM\CurrentControlSet\Control\Session Manager\Environment",
            ),
        ):
            try:
                with winreg.OpenKey(hive, subkey) as key:
                    val, _ = winreg.QueryValueEx(key, "Path")
                    if isinstance(val, str) and val.strip():
                        reg_paths.append(os.path.expandvars(val))
            except OSError:
                continue
        return os.pathsep.join(reg_paths)
    except Exception:
        return ""


def find_opencode_binary(explicit_bin: str | None) -> str | None:
    """Resolve binary CLI OpenCode (prioritas: argumen -> env -> PATH -> registry PATH -> lokasi instalasi Windows)."""
    candidates: list[str] = []
    if explicit_bin:
        candidates.append(explicit_bin)
    env_bin = os.environ.get("OPENCODE_BIN")
    if env_bin:
        candidates.append(env_bin)
    candidates.extend(["opencode-cli", "opencode"])

    for candidate in candidates:
        resolved = shutil.which(candidate)
        if resolved:
            return resolved
        if Path(candidate).is_file():
            return str(Path(candidate).resolve())

    if os.name == "nt":
        reg_path = _windows_registry_path()
        if reg_path:
            for candidate in candidates:
                resolved = shutil.which(candidate, path=reg_path)
                if resolved:
                    return resolved

        install_candidates: list[Path] = []
        appdata = os.environ.get("APPDATA")
        if appdata:
            cli_root = Path(appdata) / "ai.opencode.desktop" / "cli"
            if cli_root.is_dir():
                install_candidates.extend(
                    sorted(
                        cli_root.glob("*/opencode-cli.exe"),
                        key=lambda p: p.stat().st_mtime,
                        reverse=True,
                    )
                )
        localappdata = os.environ.get("LOCALAPPDATA")
        if localappdata:
            install_candidates.append(
                Path(localappdata)
                / "Programs"
                / "ai.opencode.desktop"
                / "resources"
                / "opencode-cli.exe"
            )
        for path in install_candidates:
            if path.is_file():
                return str(path.resolve())

    return None


def run_git(args: list[str], cwd: Path) -> tuple[int, str]:
    """Jalankan perintah git secara aman tanpa melempar exception."""
    git_bin = shutil.which("git")
    if not git_bin:
        return 127, ""
    try:
        proc = subprocess.run(
            [git_bin, *args],
            cwd=str(cwd),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=15,
            shell=False,
        )
        return proc.returncode, proc.stdout.strip()
    except Exception:
        return 1, ""


def get_git_status_set(cwd: Path) -> set[str]:
    code, out = run_git(["status", "--porcelain"], cwd)
    if code != 0 or not out:
        return set()
    return {line.strip() for line in out.splitlines() if line.strip()}


def extract_relay_report(stdout: str) -> str:
    """Ambil blok YAML laporan akhir dari relay jika tersedia, atau potong ringkas."""
    if not stdout.strip():
        return ""

    yaml_blocks = re.findall(r"```ya?ml\s*(.*?)```", stdout, flags=re.DOTALL | re.IGNORECASE)
    for block in reversed(yaml_blocks):
        if re.search(r"^status\s*:", block, flags=re.MULTILINE):
            return block.strip()

    matches = list(re.finditer(r"^status\s*:\s*(PASS|FAIL|BLOCKED)\b", stdout, flags=re.MULTILINE))
    if matches:
        tail = stdout[matches[-1].start():].strip()
        lines = tail.splitlines()
        return "\n".join(lines[:MAX_REPORT_LINES])

    lines = stdout.strip().splitlines()
    if len(lines) > MAX_REPORT_LINES:
        return "... (truncated, cek full log) ...\n" + "\n".join(lines[-MAX_REPORT_LINES:])
    return "\n".join(lines)


def extract_relay_status(relay_report: str) -> str | None:
    m = re.search(r"^status\s*:\s*(PASS|FAIL|BLOCKED)\b", relay_report, flags=re.MULTILINE)
    return m.group(1) if m else None


def tail_lines(text: str, limit: int = MAX_ERR_TAIL_LINES) -> str:
    lines = [ln for ln in text.strip().splitlines() if ln.strip()]
    if not lines:
        return ""
    if len(lines) > limit:
        return "... (truncated) ...\n" + "\n".join(lines[-limit:])
    return "\n".join(lines)


def atomic_write_json(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = path.with_suffix(path.suffix + ".tmp")
    try:
        tmp_path.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
        os.replace(tmp_path, path)
    except OSError:
        pass


def update_task_runs_history(log_dir: Path, task_rel: str, record: dict[str, Any]) -> None:
    history_path = log_dir / "task_runs.json"
    data: dict[str, Any] = {}
    if history_path.is_file():
        try:
            loaded = json.loads(history_path.read_text(encoding="utf-8"))
            if isinstance(loaded, dict):
                data = loaded
        except Exception:
            data = {}
    data[task_rel] = record
    atomic_write_json(history_path, data)


def write_full_log(
    log_dir: Path,
    task_stem: str,
    cmd: list[str],
    started_at: str,
    duration_sec: float,
    exit_code: int | None,
    timed_out: bool,
    stdout: str,
    stderr: str,
) -> Path:
    log_dir.mkdir(parents=True, exist_ok=True)
    header = (
        f"=== DISPATCH OPENCODE LOG ===\n"
        f"started_at   : {started_at}\n"
        f"duration_sec : {duration_sec:.2f}\n"
        f"timed_out    : {timed_out}\n"
        f"exit_code    : {exit_code}\n"
        f"command      : {cmd}\n"
        f"=============================\n\n"
        f"--- STDOUT ---\n{stdout}\n\n"
        f"--- STDERR ---\n{stderr}\n"
    )
    last_log = log_dir / "last_run.log"
    task_log = log_dir / f"{task_stem}.log"
    last_log.write_text(header, encoding="utf-8")
    task_log.write_text(header, encoding="utf-8")
    return last_log


def emit_json(payload: dict[str, Any]) -> None:
    print(json.dumps(payload, indent=2, ensure_ascii=False))


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Dispatcher lokal AGY (Neon) -> OpenCode (relay agent)."
    )
    parser.add_argument(
        "--task-file",
        required=True,
        help="Path relatif ke file micro-task .md (contoh: .tasks/01_schema.md).",
    )
    parser.add_argument(
        "--timeout",
        type=int,
        default=DEFAULT_TIMEOUT,
        help=f"Batas waktu eksekusi dalam detik (default: {DEFAULT_TIMEOUT}).",
    )
    parser.add_argument(
        "--agent",
        default=DEFAULT_AGENT,
        help=f"Nama primary agent OpenCode tujuan (default: {DEFAULT_AGENT}).",
    )
    parser.add_argument(
        "--model",
        default=DEFAULT_MODEL,
        help=f"Model ID untuk agent relay (default: {DEFAULT_MODEL}).",
    )
    parser.add_argument(
        "--attach",
        default=None,
        help="Opsional (Opsi 3): URL server opencode serve, mis. http://localhost:4096.",
    )
    parser.add_argument(
        "--bin",
        dest="opencode_bin",
        default=None,
        help="Path eksplisit ke binary opencode-cli/opencode (opsional).",
    )
    parser.add_argument(
        "--log-dir",
        default=DEFAULT_LOG_DIR,
        help=f"Folder penyimpanan log penuh (default: {DEFAULT_LOG_DIR}).",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    repo_root = Path.cwd().resolve()
    log_dir = repo_root / args.log_dir
    live_status_path = log_dir / "live_status.json"

    task_path = (
        (repo_root / args.task_file).resolve()
        if not Path(args.task_file).is_absolute()
        else Path(args.task_file).resolve()
    )
    if not task_path.is_file():
        emit_json({
            "dispatcher_status": "SETUP_ERROR",
            "error": f"File task tidak ditemukan: {args.task_file}",
        })
        return 2

    try:
        task_rel_posix = task_path.relative_to(repo_root).as_posix()
    except ValueError:
        emit_json({
            "dispatcher_status": "SETUP_ERROR",
            "error": f"File task harus berada di dalam root proyek ({repo_root}): {task_path}",
        })
        return 2

    opencode_bin = find_opencode_binary(args.opencode_bin)
    if not opencode_bin:
        emit_json({
            "dispatcher_status": "SETUP_ERROR",
            "error": "Binary opencode-cli / opencode tidak ditemukan di PATH. Set PATH atau gunakan --bin.",
        })
        return 2

    prompt = f"Jalankan task pada file {task_rel_posix}"
    cmd: list[str] = [
        opencode_bin,
        "run",
        "-m",
        args.model,
        "--agent",
        args.agent,
    ]
    if args.attach:
        cmd.extend(["--attach", args.attach])
    cmd.append(prompt)

    git_before = get_git_status_set(repo_root)
    started_at = utc_now_iso()
    t0 = time.monotonic()

    log_dir.mkdir(parents=True, exist_ok=True)
    stream_log_path = log_dir / "live_stream.log"
    stream_log_path.write_text(
        f"=== LIVE STREAM ({started_at}) ===\ntask: {task_rel_posix}\ncmd : {cmd}\n\n",
        encoding="utf-8",
    )

    live_state: dict[str, Any] = {
        "status": "RUNNING",
        "task_file": task_rel_posix,
        "task_stem": task_path.stem,
        "agent": args.agent,
        "model": args.model,
        "pid": None,
        "started_at": started_at,
        "updated_at": started_at,
        "timeout_sec": args.timeout,
        "last_line": "Memulai eksekusi OpenCode...",
        "duration_sec": 0.0,
    }
    atomic_write_json(live_status_path, live_state)

    stdout_chunks: list[str] = []
    stderr_chunks: list[str] = []
    stream_lock = threading.Lock()
    last_status_flush = [0.0]

    def reader_thread(pipe: Any, chunks: list[str], tag: str) -> None:
        if pipe is None:
            return
        try:
            for line in iter(pipe.readline, ""):
                if not line:
                    break
                chunks.append(line)
                clean = line.strip()
                with stream_lock:
                    with stream_log_path.open("a", encoding="utf-8") as sf:
                        sf.write(f"[{tag}] {line}")
                    now_m = time.monotonic()
                    if clean and (now_m - last_status_flush[0] >= 1.0):
                        live_state["last_line"] = clean[:240]
                        live_state["updated_at"] = utc_now_iso()
                        live_state["duration_sec"] = round(now_m - t0, 1)
                        atomic_write_json(live_status_path, live_state)
                        last_status_flush[0] = now_m
        finally:
            try:
                pipe.close()
            except Exception:
                pass

    timed_out = False
    exit_code: int | None = None

    env = os.environ.copy()
    env["PYTHONIOENCODING"] = "utf-8"
    cli_dir = str(Path(opencode_bin).resolve().parent)
    current_path = env.get("PATH", "")
    if cli_dir.lower() not in current_path.lower():
        env["PATH"] = f"{cli_dir}{os.pathsep}{current_path}" if current_path else cli_dir

    try:
        proc = subprocess.Popen(
            cmd,
            cwd=str(repo_root),
            env=env,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            errors="replace",
            shell=False,
        )
        live_state["pid"] = proc.pid
        live_state["updated_at"] = utc_now_iso()
        atomic_write_json(live_status_path, live_state)

        t_out = threading.Thread(target=reader_thread, args=(proc.stdout, stdout_chunks, "OUT"), daemon=True)
        t_err = threading.Thread(target=reader_thread, args=(proc.stderr, stderr_chunks, "ERR"), daemon=True)
        t_out.start()
        t_err.start()

        try:
            exit_code = proc.wait(timeout=args.timeout)
        except subprocess.TimeoutExpired:
            timed_out = True
            try:
                proc.kill()
            except Exception:
                pass
            try:
                proc.wait(timeout=5)
            except Exception:
                pass

        t_out.join(timeout=3)
        t_err.join(timeout=3)
    except OSError as exc:
        live_state["status"] = "SETUP_ERROR"
        live_state["last_line"] = str(exc)
        live_state["updated_at"] = utc_now_iso()
        atomic_write_json(live_status_path, live_state)
        emit_json({
            "dispatcher_status": "SETUP_ERROR",
            "error": f"Gagal mengeksekusi binary OpenCode: {exc}",
        })
        return 2

    stdout = "".join(stdout_chunks)
    stderr = "".join(stderr_chunks)
    duration_sec = round(time.monotonic() - t0, 2)

    log_path = write_full_log(
        log_dir=log_dir,
        task_stem=task_path.stem,
        cmd=cmd,
        started_at=started_at,
        duration_sec=duration_sec,
        exit_code=exit_code,
        timed_out=timed_out,
        stdout=stdout,
        stderr=stderr,
    )

    git_after = get_git_status_set(repo_root)
    git_delta = sorted(git_after - git_before)
    _, diff_stat = run_git(["diff", "--stat"], repo_root)

    relay_report = extract_relay_report(stdout)
    relay_status = extract_relay_status(relay_report)

    if timed_out:
        dispatcher_status = "TIMEOUT"
        final_code = 124
    elif exit_code != 0:
        dispatcher_status = "CLI_ERROR"
        final_code = exit_code if exit_code is not None else 1
    else:
        dispatcher_status = "OK"
        final_code = 0

    finished_at = utc_now_iso()
    final_line = tail_lines(relay_report or stdout or stderr, limit=1) or dispatcher_status
    live_state.update({
        "status": dispatcher_status,
        "relay_status": relay_status,
        "exit_code": exit_code,
        "duration_sec": duration_sec,
        "finished_at": finished_at,
        "updated_at": finished_at,
        "last_line": final_line[:240],
        "git_delta_count": len(git_delta),
    })
    atomic_write_json(live_status_path, live_state)

    update_task_runs_history(
        log_dir,
        task_rel_posix,
        {
            "status": dispatcher_status,
            "relay_status": relay_status,
            "exit_code": exit_code,
            "duration_sec": duration_sec,
            "started_at": started_at,
            "finished_at": finished_at,
            "git_delta_count": len(git_delta),
            "log_file": f"{args.log_dir}/{task_path.stem}.log",
        },
    )

    summary: dict[str, Any] = {
        "dispatcher_status": dispatcher_status,
        "relay_status": relay_status,
        "exit_code": exit_code,
        "duration_sec": duration_sec,
        "task_file": task_rel_posix,
        "agent": args.agent,
        "model": args.model,
        "log_file": log_path.relative_to(repo_root).as_posix(),
        "git_status_delta": git_delta,
        "git_diff_stat": diff_stat,
        "relay_report": relay_report,
    }
    if timed_out or exit_code != 0:
        summary["stderr_tail"] = tail_lines(stderr)

    emit_json(summary)
    return final_code


if __name__ == "__main__":
    sys.exit(main())