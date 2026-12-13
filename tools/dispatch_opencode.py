#!/usr/bin/env python3
"""
Local Dispatcher Bridge v2: AGY (Gemini 4 Neon) -> OpenCode (relay agent).

Fitur Utama:
- Parsing metadata micro-task (.md) murni stdlib (YAML frontmatter & fallback Markdown).
- Snapshot git status --porcelain=v1 -uall + hash SHA-256 agar deteksi perubahan file akurat 100%.
- Live Telemetry Dashboard: menulis .tmp/agent_states.json (per agen + heartbeat 1 detik + stale guard)
  sambil tetap menjaga kompatibilitas .tmp/live_status.json, .tmp/task_runs.json, dan .tmp/live_stream.log.
- Gate Deterministik Python: validasi allowed_files & eksekusi ulang verification_command secara independen.
- Verdict & exit code ketat: READY_FOR_REVIEW (0), REJECTED (1), SETUP_ERROR (2), TIMEOUT (124), CLI_ERROR (non-0).
- Paket review 1 file di .tmp/<task_stem>_review.md untuk memperingan review di AGY Neon.
"""

from __future__ import annotations

import argparse
import fnmatch
import hashlib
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
DEFAULT_VERIFY_TIMEOUT = 120
DEFAULT_LOG_DIR = ".tmp"
MAX_REPORT_LINES = 80
MAX_ERR_TAIL_LINES = 30
MAX_DIFF_LINES_IN_PACK = 250
HEARTBEAT_INTERVAL_SEC = 1.0

ANSI_RE = re.compile(r"\x1b\[[0-9;?]*[ -/]*[@-~]")
DEFAULT_TRACKED_AGENTS = ("relay", "worker-coder", "worker-tester", "agy-neon")


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def strip_ansi(text: str) -> str:
    return ANSI_RE.sub("", text)


def normalize_rel_path(raw: str) -> str:
    cleaned = raw.strip().strip("`\"'")
    cleaned = cleaned.replace("\\", "/")
    while cleaned.startswith("./"):
        cleaned = cleaned[2:]
    return cleaned.rstrip("/")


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
    """Resolve binary CLI OpenCode (prioritas: argumen -> env -> PATH -> registry PATH -> instalasi Windows)."""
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


def _extract_list_field(lines: list[str], field_name: str, normalize_paths: bool = False) -> list[str]:
    """Ekstrak list YAML atau daftar bullet Markdown untuk key tertentu."""
    results: list[str] = []
    in_section = False
    header_re = re.compile(
        rf"^(?:#{{1,4}}\s*)?(?:[-*]\s*)?(?:\*\*)?{re.escape(field_name)}(?:\*\*)?\s*:?\s*(.*)$",
        flags=re.IGNORECASE,
    )

    for line in lines:
        stripped = line.strip()
        if not in_section:
            m = header_re.match(stripped)
            if m:
                rest = m.group(1).strip()
                if rest.startswith("[") and rest.endswith("]"):
                    for part in rest[1:-1].split(","):
                        val = normalize_rel_path(part) if normalize_paths else part.strip().strip("`\"'")
                        if val and val.lower() not in ("none", "null"):
                            results.append(val)
                    break
                elif rest and not rest.startswith("#"):
                    val = normalize_rel_path(rest) if normalize_paths else rest.strip().strip("`\"'")
                    if val and val.lower() not in ("none", "null"):
                        results.append(val)
                    break
                else:
                    in_section = True
                    continue
        else:
            if not stripped:
                if results:
                    break
                continue
            if stripped.startswith("---") or stripped.startswith("#"):
                break
            m_item = re.match(r"^[-*]\s+(.+)$", stripped)
            if m_item:
                item_raw = m_item.group(1).strip()
                m_bt = re.match(r"^`([^`]+)`", item_raw)
                if m_bt:
                    token = m_bt.group(1)
                else:
                    token = re.split(r"\s+[#(—-]", item_raw, maxsplit=1)[0]
                val = normalize_rel_path(token) if normalize_paths else token.strip().strip("`\"'")
                if val and val.lower() not in ("none", "null"):
                    results.append(val)
            elif re.match(r"^[a-zA-Z0-9_-]+\s*:", stripped):
                break
            else:
                break

    seen: set[str] = set()
    unique: list[str] = []
    for item in results:
        if item not in seen:
            seen.add(item)
            unique.append(item)
    return unique


def parse_task_metadata(task_path: Path) -> dict[str, Any]:
    """Ekstrak task_id, worker_sequence, allowed_files, dan verification_command dari .md."""
    text = task_path.read_text(encoding="utf-8", errors="replace")

    # Prioritaskan YAML frontmatter jika tersedia, fallback ke seluruh dokumen
    fm_match = re.match(r"^---\s*\r?\n(.*?)\r?\n---", text, flags=re.DOTALL)
    frontmatter_text = fm_match.group(1) if fm_match else ""
    search_sources = [frontmatter_text, text] if frontmatter_text else [text]

    task_id = task_path.stem
    for src in search_sources:
        m_id = re.search(
            r"^\s*(?:[-*]\s*)?(?:\*\*)?task_id(?:\*\*)?\s*:\s*(.+?)\s*$",
            src,
            flags=re.MULTILINE | re.IGNORECASE,
        )
        if m_id:
            val = m_id.group(1).strip().strip("`\"'")
            if val:
                task_id = val
                break

    verification_command: str | None = None
    for src in search_sources:
        m_ver = re.search(
            r"^\s*(?:[-*]\s*)?(?:\*\*)?verification_command(?:\*\*)?\s*:\s*(.+?)\s*$",
            src,
            flags=re.MULTILINE | re.IGNORECASE,
        )
        if m_ver:
            val = m_ver.group(1).strip().strip("`\"'")
            if val.lower() not in ("", "none", "null", "n/a", "-"):
                verification_command = val
            break

    allowed_files: list[str] = []
    worker_sequence: list[str] = []
    for src in search_sources:
        src_lines = src.splitlines()
        if not allowed_files:
            allowed_files = _extract_list_field(src_lines, "allowed_files", normalize_paths=True)
        if not worker_sequence:
            worker_sequence = _extract_list_field(src_lines, "worker_sequence", normalize_paths=False)

    return {
        "task_id": task_id,
        "worker_sequence": worker_sequence or ["worker-coder", "worker-tester"],
        "allowed_files": allowed_files,
        "verification_command": verification_command,
    }


def run_git(args: list[str], cwd: Path) -> tuple[int, str]:
    """Jalankan perintah git secara aman tanpa octal-escaping path UTF-8."""
    git_bin = shutil.which("git")
    if not git_bin:
        return 127, ""
    try:
        proc = subprocess.run(
            [git_bin, "-c", "core.quotepath=false", *args],
            cwd=str(cwd),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=20,
            shell=False,
        )
        return proc.returncode, proc.stdout
    except Exception:
        return 1, ""


def _hash_file(path: Path) -> str:
    if not path.is_file():
        return "MISSING"
    h = hashlib.sha256()
    try:
        with path.open("rb") as f:
            for chunk in iter(lambda: f.read(65536), b""):
                h.update(chunk)
        return h.hexdigest()
    except OSError:
        return "UNREADABLE"


def _parse_porcelain_entry(line: str) -> tuple[str, str]:
    status = line[:2]
    raw_path = line[3:].strip()
    if " -> " in raw_path:
        raw_path = raw_path.split(" -> ", 1)[1].strip()
    if raw_path.startswith('"') and raw_path.endswith('"'):
        raw_path = raw_path[1:-1]
    return status, normalize_rel_path(raw_path)


def snapshot_git_workspace(cwd: Path, ignore_prefix: str) -> dict[str, tuple[str, str]]:
    """Ambil snapshot {rel_path: (git_status, sha256)} untuk semua file dirty/untracked."""
    code, out = run_git(["status", "--porcelain=v1", "-uall"], cwd)
    if code != 0 or not out:
        return {}
    snap: dict[str, tuple[str, str]] = {}
    prefix_norm = normalize_rel_path(ignore_prefix)
    for line in out.splitlines():
        if len(line) < 4:
            continue
        status, rel_path = _parse_porcelain_entry(line)
        if not rel_path:
            continue
        if prefix_norm and (rel_path == prefix_norm or rel_path.startswith(prefix_norm + "/")):
            continue
        snap[rel_path] = (status, _hash_file(cwd / rel_path))
    return snap


def compute_changed_files(
    before: dict[str, tuple[str, str]],
    after: dict[str, tuple[str, str]],
) -> tuple[list[str], list[str]]:
    """Kembalikan (files_changed_now, new_untracked_files) berdasarkan delta status & SHA-256."""
    changed: list[str] = []
    untracked: list[str] = []
    all_paths = sorted(set(before.keys()) | set(after.keys()))
    for path in all_paths:
        b = before.get(path)
        a = after.get(path)
        if b != a:
            changed.append(path)
            if a is not None and a[0] == "??":
                untracked.append(path)
    return changed, untracked


def _match_allowed_pattern(fpath: str, pattern: str) -> bool:
    if fpath == pattern or fnmatch.fnmatch(fpath, pattern):
        return True
    if pattern.endswith("/**"):
        prefix = pattern[:-3].rstrip("/")
        if fpath == prefix or fpath.startswith(prefix + "/"):
            return True
    return False


def check_allowed_files(files_changed: list[str], allowed_files: list[str]) -> tuple[str, list[str]]:
    """Validasi kepatuhan semua file yang berubah terhadap daftar allowed_files."""
    if not allowed_files:
        return "SKIPPED_NO_SPEC", []
    violations = [
        fpath
        for fpath in files_changed
        if not any(_match_allowed_pattern(fpath, pattern) for pattern in allowed_files)
    ]
    return ("PASS" if not violations else "FAIL"), violations


def run_verification_command(
    command: str | None,
    cwd: Path,
    timeout_sec: int,
) -> dict[str, Any]:
    """Jalankan verification_command secara independen dan deterministik dari Python."""
    if not command:
        return {
            "gate": "SKIPPED",
            "command": None,
            "exit_code": None,
            "duration_sec": 0.0,
            "output_tail": "Tidak ada verification_command pada file task.",
        }

    t0 = time.monotonic()
    try:
        proc = subprocess.run(
            command,
            cwd=str(cwd),
            stdin=subprocess.DEVNULL,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout_sec,
            shell=True,
        )
        dur = round(time.monotonic() - t0, 2)
        combined = "\n".join(part for part in (proc.stdout.strip(), proc.stderr.strip()) if part)
        return {
            "gate": "PASS" if proc.returncode == 0 else "FAIL",
            "command": command,
            "exit_code": proc.returncode,
            "duration_sec": dur,
            "output_tail": tail_lines(strip_ansi(combined), limit=25) or "OK",
        }
    except subprocess.TimeoutExpired:
        dur = round(time.monotonic() - t0, 2)
        return {
            "gate": "FAIL",
            "command": command,
            "exit_code": 124,
            "duration_sec": dur,
            "output_tail": f"Verification timeout setelah {timeout_sec}s.",
        }
    except Exception as exc:
        dur = round(time.monotonic() - t0, 2)
        return {
            "gate": "FAIL",
            "command": command,
            "exit_code": 1,
            "duration_sec": dur,
            "output_tail": f"Gagal menjalankan verification_command: {exc}",
        }


def terminate_process_tree(proc: subprocess.Popen[Any]) -> None:
    """Hentikan proses beserta child process-nya dengan bersih (khususnya di Windows)."""
    if os.name == "nt":
        try:
            subprocess.run(
                ["taskkill", "/F", "/T", "/PID", str(proc.pid)],
                capture_output=True,
                timeout=10,
                shell=False,
            )
            return
        except Exception:
            pass
    try:
        proc.kill()
    except Exception:
        pass


def extract_relay_report(stdout: str) -> str:
    """Ambil blok YAML laporan akhir dari relay setelah membersihkan ANSI escape codes."""
    clean_out = strip_ansi(stdout)
    if not clean_out.strip():
        return ""

    yaml_blocks = re.findall(r"```ya?ml\s*(.*?)```", clean_out, flags=re.DOTALL | re.IGNORECASE)
    for block in reversed(yaml_blocks):
        if re.search(r"^status\s*:", block, flags=re.MULTILINE):
            return block.strip()

    matches = list(re.finditer(r"^status\s*:\s*(PASS|FAIL|BLOCKED)\b", clean_out, flags=re.MULTILINE))
    if matches:
        tail = clean_out[matches[-1].start():].strip()
        lines = tail.splitlines()
        return "\n".join(lines[:MAX_REPORT_LINES])

    lines = clean_out.strip().splitlines()
    if len(lines) > MAX_REPORT_LINES:
        return "... (truncated, cek full log) ...\n" + "\n".join(lines[-MAX_REPORT_LINES:])
    return "\n".join(lines)


def extract_relay_status(relay_report: str) -> str | None:
    m = re.search(r"^status\s*:\s*(PASS|FAIL|BLOCKED)\b", relay_report, flags=re.MULTILINE)
    return m.group(1) if m else None


def parse_subagents_run(relay_report: str) -> list[tuple[str, str, int]]:
    """Ekstrak daftar (nama_subagent, status, retry_count) dari blok YAML relay untuk rekonsiliasi."""
    if not relay_report:
        return []
    m_sec = re.search(r"^subagents_run\s*:\s*\n((?:\s+-.*\n?)+)", relay_report, flags=re.MULTILINE)
    if not m_sec:
        return []
    parsed: list[tuple[str, str, int]] = []
    for line in m_sec.group(1).splitlines():
        m = re.match(
            r"^\s*-\s*([a-zA-Z0-9_-]+)\s*:\s*(PASS|FAIL|BLOCKED)(?:\s*\(retry\s*:\s*(\d+)\))?",
            line.strip(),
            flags=re.IGNORECASE,
        )
        if m:
            parsed.append((m.group(1), m.group(2).upper(), int(m.group(3)) if m.group(3) else 0))
    return parsed


def tail_lines(text: str, limit: int = MAX_ERR_TAIL_LINES) -> str:
    lines = [ln for ln in text.strip().splitlines() if ln.strip()]
    if not lines:
        return ""
    if len(lines) > limit:
        return "... (truncated) ...\n" + "\n".join(lines[-limit:])
    return "\n".join(lines)


def atomic_write_json(path: Path, payload: dict[str, Any]) -> None:
    """Tulis JSON secara atomik dengan retry singkat agar aman dari file lock Streamlit di Windows."""
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = path.with_suffix(path.suffix + f".{os.getpid()}.tmp")
    content = json.dumps(payload, indent=2, ensure_ascii=False)
    for attempt in range(4):
        try:
            tmp_path.write_text(content, encoding="utf-8")
            os.replace(tmp_path, path)
            return
        except OSError:
            if attempt < 3:
                time.sleep(0.025)
    try:
        if tmp_path.exists():
            tmp_path.unlink()
    except OSError:
        pass


def _default_agent_entry() -> dict[str, Any]:
    return {
        "state": "STANDBY",
        "active_task_id": None,
        "active_task_file": None,
        "current_retry": 0,
        "started_at": None,
        "elapsed_sec": 0.0,
        "current_activity": "Standby",
        "last_task_id": None,
        "last_task_file": None,
        "last_verdict": None,
        "last_retry_count": 0,
        "last_duration_sec": None,
        "last_finished_at": None,
    }


def load_or_init_agent_states(path: Path, extra_agents: list[str] | None = None) -> dict[str, Any]:
    """Muat .tmp/agent_states.json eksisting agar riwayat last_* tiap agen tetap awet antar run."""
    data: dict[str, Any] = {}
    if path.is_file():
        try:
            loaded = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(loaded, dict):
                data = loaded
        except Exception:
            data = {}

    if not isinstance(data.get("meta"), dict):
        data["meta"] = {}
    if not isinstance(data.get("agents"), dict):
        data["agents"] = {}

    names = list(DEFAULT_TRACKED_AGENTS)
    for name in extra_agents or []:
        if name not in names:
            names.append(name)

    for name in names:
        existing = data["agents"].get(name)
        merged = _default_agent_entry()
        if isinstance(existing, dict):
            merged.update(existing)
        data["agents"][name] = merged

    return data


def finish_agy_review(agent_states_path: Path, verdict: str = "PASS") -> int:
    """Tutup status READY_TO_REVIEW / NEEDS_FIX milik agy-neon menjadi STANDBY."""
    if not agent_states_path.is_file():
        print("SKIP: agent_states.json belum ada")
        return 0

    agent_states = load_or_init_agent_states(agent_states_path)
    entry = agent_states["agents"].get("agy-neon")
    if not entry or entry.get("state") not in ("READY_TO_REVIEW", "NEEDS_FIX"):
        print(f"SKIP: agy-neon sedang {entry.get('state') if entry else 'UNKNOWN'}")
        return 0

    now = datetime.now(timezone.utc)
    now_iso = now.isoformat()
    duration_sec = entry.get("last_duration_sec")
    started = entry.get("started_at")
    if started:
        try:
            dt = datetime.fromisoformat(started.replace("Z", "+00:00"))
            duration_sec = round(max(0.0, (now - dt).total_seconds()), 2)
        except ValueError:
            pass

    task_id = entry.get("active_task_id") or entry.get("last_task_id")
    task_file = entry.get("active_task_file") or entry.get("last_task_file")

    entry.update({
        "state": "STANDBY",
        "active_task_id": None,
        "active_task_file": None,
        "current_retry": 0,
        "started_at": None,
        "elapsed_sec": 0.0,
        "current_activity": "Standby",
        "last_task_id": task_id,
        "last_task_file": task_file,
        "last_verdict": verdict,
        "last_retry_count": 0,
        "last_duration_sec": duration_sec,
        "last_finished_at": now_iso,
    })
    agent_states["meta"]["updated_at"] = now_iso
    atomic_write_json(agent_states_path, agent_states)
    print(f"OK: agy-neon -> STANDBY ({verdict}, task={task_id})")
    return 0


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


def write_review_pack(
    log_dir: Path,
    repo_root: Path,
    task_id: str,
    task_rel: str,
    task_stem: str,
    verdict: str,
    model: str,
    duration_sec: float,
    relay_status: str | None,
    allowed_files_gate: str,
    violations: list[str],
    files_changed_now: list[str],
    new_untracked: list[str],
    verify_result: dict[str, Any],
    relay_report: str,
) -> Path:
    """Bangun paket review 1 file di .tmp/<task_stem>_review.md untuk AGY Neon & human review."""
    diff_stat = ""
    diff_body = ""
    tracked_changed = [f for f in files_changed_now if f not in new_untracked]
    if tracked_changed:
        _, diff_stat = run_git(["diff", "--stat", "--", *tracked_changed], repo_root)
        _, raw_diff = run_git(["diff", "--", *tracked_changed], repo_root)
        diff_lines = raw_diff.splitlines()
        if len(diff_lines) > MAX_DIFF_LINES_IN_PACK:
            diff_body = (
                "\n".join(diff_lines[:MAX_DIFF_LINES_IN_PACK])
                + f"\n... (terpotong {len(diff_lines) - MAX_DIFF_LINES_IN_PACK} baris; jalankan `git diff` untuk lengkapnya)"
            )
        else:
            diff_body = raw_diff.strip()

    untracked_sections: list[str] = []
    for ufile in new_untracked:
        full_u = repo_root / ufile
        if full_u.is_file():
            try:
                content_lines = full_u.read_text(encoding="utf-8", errors="replace").splitlines()
                snippet = "\n".join(content_lines[:60])
                if len(content_lines) > 60:
                    snippet += f"\n... (+{len(content_lines) - 60} baris lainnya)"
                untracked_sections.append(f"#### File Baru: `{ufile}`\n```\n{snippet}\n```")
            except OSError:
                untracked_sections.append(f"#### File Baru: `{ufile}` (tidak dapat dibaca)")

    lines: list[str] = [
        f"# Review Pack: {task_id}",
        f"- **Verdict:** `{verdict}`",
        f"- **Task File:** `{task_rel}`",
        f"- **Model Relay:** `{model}` | **Durasi OpenCode:** `{duration_sec}s`",
        "",
        "## Status Gate Otomatis",
        "| Gate | Status | Catatan |",
        "| :--- | :--- | :--- |",
        f"| Relay & Worker | `{relay_status or 'MISSING'}` | Laporan akhir dari OpenCode |",
        f"| Allowed Files (Python) | `{allowed_files_gate}` | {('Pelanggaran: ' + ', '.join(violations)) if violations else 'Sesuai spesifikasi'} |",
        f"| Verification (Python) | `{verify_result['gate']}` | Exit `{verify_result['exit_code']}` ({verify_result['duration_sec']}s) |",
        "",
        "## File Berubah pada Run Ini",
    ]
    if files_changed_now:
        lines.extend(f"- `{p}`{' (BARU)' if p in new_untracked else ''}" for p in files_changed_now)
    else:
        lines.append("- *(tidak ada perubahan file)*")

    lines.extend([
        "",
        "## Laporan Relay & Audit Tester",
        "```yaml",
        relay_report or "(tidak ada laporan YAML terdeteksi)",
        "```",
        "",
        "## Hasil Verifikasi Independen (Python)",
        f"- Command: `{verify_result['command'] or 'none'}`",
        "```text",
        verify_result["output_tail"],
        "```",
    ])

    if diff_stat.strip():
        lines.extend(["", "## Git Diff Stat", "```text", diff_stat.strip(), "```"])
    if diff_body:
        lines.extend(["", "## Unified Diff (Ringkas)", "```diff", diff_body, "```"])
    if untracked_sections:
        lines.extend(["", "## Preview File Baru", *untracked_sections])

    pack_path = log_dir / f"{task_stem}_review.md"
    pack_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return pack_path


def emit_json(payload: dict[str, Any]) -> None:
    print(json.dumps(payload, indent=2, ensure_ascii=False))


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Dispatcher lokal AGY (Neon) -> OpenCode (relay agent) + Live Telemetry & Gate Python."
    )
    parser.add_argument(
        "--task-file",
        default=None,
        help="Path relatif ke file micro-task .md (contoh: .tasks/01_schema.md).",
    )
    parser.add_argument(
        "--timeout",
        type=int,
        default=DEFAULT_TIMEOUT,
        help=f"Batas waktu eksekusi OpenCode dalam detik (default: {DEFAULT_TIMEOUT}).",
    )
    parser.add_argument(
        "--verify-timeout",
        type=int,
        default=DEFAULT_VERIFY_TIMEOUT,
        help=f"Batas waktu verification_command Python dalam detik (default: {DEFAULT_VERIFY_TIMEOUT}).",
    )
    parser.add_argument(
        "--skip-python-verify",
        action="store_true",
        help="Lewati eksekusi ulang verification_command oleh Python (tidak disarankan).",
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
        help="Opsional: URL server opencode serve, mis. http://localhost:4096.",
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
        help=f"Folder penyimpanan log, status live, dan review pack (default: {DEFAULT_LOG_DIR}).",
    )
    parser.add_argument(
        "--finish-review",
        action="store_true",
        help="Tutup status review agy-neon menjadi STANDBY setelah review selesai.",
    )
    parser.add_argument(
        "--verdict",
        choices=["PASS", "FAIL"],
        default="PASS",
        help="Verdict hasil review AGY Neon untuk --finish-review (default: PASS).",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    repo_root = Path.cwd().resolve()
    log_dir = repo_root / args.log_dir
    live_status_path = log_dir / "live_status.json"
    agent_states_path = log_dir / "agent_states.json"

    if args.finish_review:
        return finish_agy_review(agent_states_path, verdict=args.verdict)

    if not args.task_file:
        emit_json({
            "verdict": "SETUP_ERROR",
            "dispatcher_status": "SETUP_ERROR",
            "error_tail": "Argumen --task-file wajib diisi kecuali saat menjalankan --finish-review.",
        })
        return 2

    task_path = (
        (repo_root / args.task_file).resolve()
        if not Path(args.task_file).is_absolute()
        else Path(args.task_file).resolve()
    )
    if not task_path.is_file():
        emit_json({
            "verdict": "SETUP_ERROR",
            "dispatcher_status": "SETUP_ERROR",
            "error_tail": f"File task tidak ditemukan: {args.task_file}",
        })
        return 2

    try:
        task_rel_posix = task_path.relative_to(repo_root).as_posix()
    except ValueError:
        emit_json({
            "verdict": "SETUP_ERROR",
            "dispatcher_status": "SETUP_ERROR",
            "error_tail": f"File task harus berada di dalam root proyek ({repo_root}): {task_path}",
        })
        return 2

    opencode_bin = find_opencode_binary(args.opencode_bin)
    if not opencode_bin:
        emit_json({
            "verdict": "SETUP_ERROR",
            "dispatcher_status": "SETUP_ERROR",
            "error_tail": "Binary opencode-cli / opencode tidak ditemukan di PATH. Set PATH atau gunakan --bin.",
        })
        return 2

    meta = parse_task_metadata(task_path)
    task_id = meta["task_id"]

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

    snap_before = snapshot_git_workspace(repo_root, args.log_dir)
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
        "verdict": "RUNNING",
        "task_id": task_id,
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

    # Inisialisasi .tmp/agent_states.json sambil menjaga histori last_* antar run
    agent_states = load_or_init_agent_states(
        agent_states_path,
        extra_agents=[args.agent, *meta["worker_sequence"]],
    )
    agent_states["meta"] = {
        "running": True,
        "owner_pid": os.getpid(),
        "child_pid": None,
        "active_task_id": task_id,
        "active_task_file": task_rel_posix,
        "model": args.model,
        "timeout_sec": args.timeout,
        "started_at": started_at,
        "updated_at": started_at,
        "last_verdict": agent_states["meta"].get("last_verdict"),
    }

    for ag_name, entry in agent_states["agents"].items():
        if ag_name == args.agent:
            entry.update({
                "state": "WORKING",
                "active_task_id": task_id,
                "active_task_file": task_rel_posix,
                "current_retry": 0,
                "started_at": started_at,
                "elapsed_sec": 0.0,
                "current_activity": f"Memulai orkestrasi {task_id}...",
            })
        elif ag_name == "agy-neon":
            entry.update({
                "state": "WAITING_OPENCODE",
                "active_task_id": task_id,
                "active_task_file": task_rel_posix,
                "current_retry": 0,
                "started_at": started_at,
                "elapsed_sec": 0.0,
                "current_activity": f"Menunggu hasil OpenCode untuk {task_id}",
            })
        else:
            entry.update({
                "state": "STANDBY",
                "active_task_id": None,
                "active_task_file": None,
                "current_retry": 0,
                "started_at": None,
                "elapsed_sec": 0.0,
                "current_activity": "Standby",
            })

    agent_t0: dict[str, float] = {args.agent: t0, "agy-neon": t0}
    seen_return_events: set[str] = set()
    active_subagent: list[str | None] = [None]
    atomic_write_json(agent_states_path, agent_states)

    stdout_chunks: list[str] = []
    stderr_chunks: list[str] = []
    stream_lock = threading.Lock()
    stop_heartbeat = threading.Event()
    last_status_flush = [0.0]

    def _refresh_elapsed_locked(now_m: float, now_iso: str) -> None:
        live_state["duration_sec"] = round(now_m - t0, 1)
        live_state["updated_at"] = now_iso
        agent_states["meta"]["updated_at"] = now_iso
        for ag_name, entry in agent_states["agents"].items():
            if entry.get("state") in ("WORKING", "RETRYING", "WAITING_SUBAGENT", "WAITING_OPENCODE"):
                start_m = agent_t0.get(ag_name, t0)
                entry["elapsed_sec"] = round(now_m - start_m, 1)

    def _handle_relay_event_locked(clean_line: str, now_m: float, now_iso: str) -> bool:
        m = re.search(r"\[RELAY_EVENT\]\s*(.+)", clean_line)
        if not m:
            return False
        kv = dict(re.findall(r"(\w+)=([^\s]+)", m.group(1)))
        phase = kv.get("phase", "").upper()
        relay_entry = agent_states["agents"].setdefault(args.agent, _default_agent_entry())

        if phase == "START":
            ev_task = kv.get("task", task_id)
            relay_entry.update({
                "state": "WORKING",
                "active_task_id": ev_task,
                "active_task_file": task_rel_posix,
                "current_activity": f"Membaca & memulai task {ev_task}",
            })
            active_subagent[0] = None

        elif phase == "CALL":
            sub = kv.get("subagent", "").strip()
            retry_str = kv.get("retry", "0")
            retry_n = int(retry_str) if retry_str.isdigit() else 0
            if sub:
                sub_entry = agent_states["agents"].setdefault(sub, _default_agent_entry())
                sub_state = "RETRYING" if retry_n > 0 else "WORKING"
                sub_entry.update({
                    "state": sub_state,
                    "active_task_id": task_id,
                    "active_task_file": task_rel_posix,
                    "current_retry": retry_n,
                    "started_at": now_iso,
                    "elapsed_sec": 0.0,
                    "current_activity": f"Menjalankan {task_id} (retry {retry_n})",
                })
                agent_t0[sub] = now_m
                active_subagent[0] = sub
                relay_entry.update({
                    "state": "WAITING_SUBAGENT",
                    "current_retry": retry_n,
                    "current_activity": f"Menunggu {sub} (retry {retry_n})",
                })

        elif phase == "RETURN":
            sub = kv.get("subagent", "").strip()
            st = kv.get("status", "UNKNOWN").upper()
            retry_str = kv.get("retry", "0")
            retry_n = int(retry_str) if retry_str.isdigit() else 0
            if sub:
                sub_entry = agent_states["agents"].setdefault(sub, _default_agent_entry())
                sub_dur = round(now_m - agent_t0.get(sub, now_m), 2)
                sub_entry.update({
                    "state": "STANDBY",
                    "active_task_id": None,
                    "active_task_file": None,
                    "current_retry": 0,
                    "started_at": None,
                    "elapsed_sec": 0.0,
                    "current_activity": f"Selesai {task_id} ({st})",
                    "last_task_id": task_id,
                    "last_task_file": task_rel_posix,
                    "last_verdict": st,
                    "last_retry_count": retry_n,
                    "last_duration_sec": sub_dur,
                    "last_finished_at": now_iso,
                })
                seen_return_events.add(sub)
                if active_subagent[0] == sub:
                    active_subagent[0] = None
                relay_entry.update({
                    "state": "WORKING",
                    "current_activity": f"Menerima laporan {sub}: {st}",
                })

        elif phase == "DONE":
            st = kv.get("status", "UNKNOWN").upper()
            active_subagent[0] = None
            relay_entry.update({
                "state": "WORKING",
                "current_activity": f"Menyusun laporan akhir ({st})",
            })

        _refresh_elapsed_locked(now_m, now_iso)
        live_state["last_line"] = clean_line[:240]
        atomic_write_json(live_status_path, live_state)
        atomic_write_json(agent_states_path, agent_states)
        last_status_flush[0] = now_m
        return True

    def heartbeat_thread() -> None:
        while not stop_heartbeat.wait(HEARTBEAT_INTERVAL_SEC):
            with stream_lock:
                now_m = time.monotonic()
                now_iso = utc_now_iso()
                _refresh_elapsed_locked(now_m, now_iso)
                atomic_write_json(live_status_path, live_state)
                atomic_write_json(agent_states_path, agent_states)

    def reader_thread(pipe: Any, chunks: list[str], tag: str) -> None:
        if pipe is None:
            return
        try:
            for line in iter(pipe.readline, ""):
                if not line:
                    break
                chunks.append(line)
                clean = strip_ansi(line).strip()
                with stream_lock:
                    with stream_log_path.open("a", encoding="utf-8") as sf:
                        sf.write(f"[{tag}] {line}")
                    if not clean:
                        continue
                    now_m = time.monotonic()
                    now_iso = utc_now_iso()
                    if _handle_relay_event_locked(clean, now_m, now_iso):
                        continue
                    # Perbarui aktivitas agen yang sedang aktif
                    target_ag = active_subagent[0] or args.agent
                    target_entry = agent_states["agents"].get(target_ag)
                    if target_entry and target_entry.get("state") in ("WORKING", "RETRYING"):
                        target_entry["current_activity"] = clean[:200]
                    if now_m - last_status_flush[0] >= 1.0:
                        live_state["last_line"] = clean[:240]
                        _refresh_elapsed_locked(now_m, now_iso)
                        atomic_write_json(live_status_path, live_state)
                        atomic_write_json(agent_states_path, agent_states)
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

    t_hb = threading.Thread(target=heartbeat_thread, daemon=True)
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
        with stream_lock:
            live_state["pid"] = proc.pid
            live_state["updated_at"] = utc_now_iso()
            agent_states["meta"]["child_pid"] = proc.pid
            agent_states["meta"]["updated_at"] = live_state["updated_at"]
            atomic_write_json(live_status_path, live_state)
            atomic_write_json(agent_states_path, agent_states)

        t_out = threading.Thread(target=reader_thread, args=(proc.stdout, stdout_chunks, "OUT"), daemon=True)
        t_err = threading.Thread(target=reader_thread, args=(proc.stderr, stderr_chunks, "ERR"), daemon=True)
        t_out.start()
        t_err.start()
        t_hb.start()

        try:
            exit_code = proc.wait(timeout=args.timeout)
        except subprocess.TimeoutExpired:
            timed_out = True
            terminate_process_tree(proc)
            try:
                proc.wait(timeout=5)
            except Exception:
                pass

        stop_heartbeat.set()
        t_out.join(timeout=3)
        t_err.join(timeout=3)
        t_hb.join(timeout=2)
    except OSError as exc:
        stop_heartbeat.set()
        now_iso = utc_now_iso()
        live_state.update({
            "status": "SETUP_ERROR",
            "verdict": "SETUP_ERROR",
            "last_line": str(exc)[:240],
            "updated_at": now_iso,
        })
        agent_states["meta"].update({"running": False, "owner_pid": None, "updated_at": now_iso, "last_verdict": "SETUP_ERROR"})
        for ag_name, entry in agent_states["agents"].items():
            entry.update({
                "state": "ERROR" if ag_name == args.agent else "STANDBY",
                "active_task_id": None,
                "active_task_file": None,
                "started_at": None,
                "elapsed_sec": 0.0,
                "current_activity": str(exc)[:200] if ag_name == args.agent else "Standby",
            })
        atomic_write_json(live_status_path, live_state)
        atomic_write_json(agent_states_path, agent_states)
        emit_json({
            "verdict": "SETUP_ERROR",
            "dispatcher_status": "SETUP_ERROR",
            "error_tail": f"Gagal mengeksekusi binary OpenCode: {exc}",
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

    snap_after = snapshot_git_workspace(repo_root, args.log_dir)
    files_changed_now, new_untracked = compute_changed_files(snap_before, snap_after)
    allowed_files_gate, violations = check_allowed_files(files_changed_now, meta["allowed_files"])

    relay_report = extract_relay_report(stdout)
    relay_status = extract_relay_status(relay_report)

    # Gate Verifikasi Independen Python
    if timed_out or exit_code != 0 or args.skip_python_verify:
        verify_result = {
            "gate": "SKIPPED",
            "command": meta["verification_command"],
            "exit_code": None,
            "duration_sec": 0.0,
            "output_tail": "Dilewati karena timeout/CLI error atau --skip-python-verify.",
        }
    else:
        now_iso = utc_now_iso()
        live_state["last_line"] = f"Menjalankan gate verifikasi Python: {meta['verification_command'] or 'none'}"
        live_state["updated_at"] = now_iso
        agent_states["agents"][args.agent]["current_activity"] = live_state["last_line"][:200]
        agent_states["meta"]["updated_at"] = now_iso
        atomic_write_json(live_status_path, live_state)
        atomic_write_json(agent_states_path, agent_states)
        verify_result = run_verification_command(
            meta["verification_command"],
            repo_root,
            args.verify_timeout,
        )

    # Penentuan Verdict Ketat & Exit Code
    rejection_reasons: list[str] = []
    if timed_out:
        dispatcher_status = "TIMEOUT"
        verdict = "TIMEOUT"
        final_code = 124
        rejection_reasons.append(f"OpenCode timeout > {args.timeout}s")
    elif exit_code != 0:
        dispatcher_status = "CLI_ERROR"
        verdict = "CLI_ERROR"
        final_code = exit_code if exit_code is not None else 1
        rejection_reasons.append(f"OpenCode CLI exit code {exit_code}")
    else:
        dispatcher_status = "OK"
        if relay_status != "PASS":
            rejection_reasons.append(f"relay_status={relay_status or 'MISSING'}")
        if allowed_files_gate == "FAIL":
            rejection_reasons.append(f"pelanggaran allowed_files: {violations}")
        if verify_result["gate"] == "FAIL":
            rejection_reasons.append(
                f"verification_command gagal (exit {verify_result['exit_code']})"
            )

        if rejection_reasons:
            verdict = "REJECTED"
            final_code = 1
        else:
            verdict = "READY_FOR_REVIEW"
            final_code = 0

    review_pack_path = write_review_pack(
        log_dir=log_dir,
        repo_root=repo_root,
        task_id=task_id,
        task_rel=task_rel_posix,
        task_stem=task_path.stem,
        verdict=verdict,
        model=args.model,
        duration_sec=duration_sec,
        relay_status=relay_status,
        allowed_files_gate=allowed_files_gate,
        violations=violations,
        files_changed_now=files_changed_now,
        new_untracked=new_untracked,
        verify_result=verify_result,
        relay_report=relay_report,
    )

    _, diff_stat = run_git(["diff", "--stat"], repo_root)
    finished_at = utc_now_iso()
    final_line = "; ".join(rejection_reasons) if rejection_reasons else "READY_FOR_REVIEW"

    # Rekonsiliasi Akhir .tmp/agent_states.json
    for sub_name, sub_status, sub_retry in parse_subagents_run(relay_report):
        sub_entry = agent_states["agents"].setdefault(sub_name, _default_agent_entry())
        if sub_name not in seen_return_events:
            sub_entry.update({
                "last_task_id": task_id,
                "last_task_file": task_rel_posix,
                "last_verdict": sub_status,
                "last_retry_count": sub_retry,
                "last_finished_at": finished_at,
            })

    for ag_name, entry in agent_states["agents"].items():
        if ag_name == "agy-neon":
            if verdict == "READY_FOR_REVIEW":
                entry.update({
                    "state": "READY_TO_REVIEW",
                    "active_task_id": task_id,
                    "active_task_file": task_rel_posix,
                    "current_retry": 0,
                    "started_at": finished_at,
                    "elapsed_sec": 0.0,
                    "current_activity": f"Siap direview: {task_id} ({len(files_changed_now)} file berubah)",
                })
            else:
                entry.update({
                    "state": "NEEDS_FIX",
                    "active_task_id": task_id,
                    "active_task_file": task_rel_posix,
                    "current_retry": 0,
                    "started_at": finished_at,
                    "elapsed_sec": 0.0,
                    "current_activity": f"{verdict}: {final_line}"[:200],
                })
        elif ag_name == args.agent:
            entry.update({
                "state": "STANDBY",
                "active_task_id": None,
                "active_task_file": None,
                "current_retry": 0,
                "started_at": None,
                "elapsed_sec": 0.0,
                "current_activity": "Standby",
                "last_task_id": task_id,
                "last_task_file": task_rel_posix,
                "last_verdict": relay_status or verdict,
                "last_duration_sec": duration_sec,
                "last_finished_at": finished_at,
            })
        else:
            entry.update({
                "state": "STANDBY",
                "active_task_id": None,
                "active_task_file": None,
                "current_retry": 0,
                "started_at": None,
                "elapsed_sec": 0.0,
                "current_activity": "Standby",
            })

    agent_states["meta"].update({
        "running": False,
        "owner_pid": None,
        "child_pid": None,
        "active_task_id": None,
        "active_task_file": None,
        "updated_at": finished_at,
        "last_verdict": verdict,
    })
    atomic_write_json(agent_states_path, agent_states)

    live_state.update({
        "status": dispatcher_status,
        "verdict": verdict,
        "relay_status": relay_status,
        "exit_code": exit_code,
        "duration_sec": duration_sec,
        "finished_at": finished_at,
        "updated_at": finished_at,
        "last_line": final_line[:240],
        "git_delta_count": len(files_changed_now),
        "violations_count": len(violations),
        "review_pack_file": review_pack_path.relative_to(repo_root).as_posix(),
        "agent_states_file": agent_states_path.relative_to(repo_root).as_posix(),
    })
    atomic_write_json(live_status_path, live_state)

    update_task_runs_history(
        log_dir,
        task_rel_posix,
        {
            "task_id": task_id,
            "status": dispatcher_status,
            "verdict": verdict,
            "relay_status": relay_status,
            "allowed_files_gate": allowed_files_gate,
            "verify_gate": verify_result["gate"],
            "exit_code": exit_code,
            "duration_sec": duration_sec,
            "started_at": started_at,
            "finished_at": finished_at,
            "git_delta_count": len(files_changed_now),
            "violations_count": len(violations),
            "log_file": f"{args.log_dir}/{task_path.stem}.log",
            "review_pack_file": review_pack_path.relative_to(repo_root).as_posix(),
        },
    )

    summary: dict[str, Any] = {
        "verdict": verdict,
        "dispatcher_status": dispatcher_status,
        "task_id": task_id,
        "task_file": task_rel_posix,
        "duration_sec": duration_sec,
        "model": args.model,
        "gates": {
            "relay_status": relay_status or "MISSING",
            "allowed_files": allowed_files_gate,
            "violations": violations,
            "python_verification": verify_result["gate"],
            "python_verify_exit_code": verify_result["exit_code"],
        },
        "rejection_reasons": rejection_reasons,
        "files_changed_now": files_changed_now,
        "git_diff_stat": diff_stat.strip(),
        "review_pack_file": review_pack_path.relative_to(repo_root).as_posix(),
        "agent_states_file": agent_states_path.relative_to(repo_root).as_posix(),
        "log_file": log_path.relative_to(repo_root).as_posix(),
        "relay_report": relay_report,
    }
    if timed_out or exit_code != 0 or verify_result["gate"] == "FAIL":
        summary["error_tail"] = tail_lines(strip_ansi(stderr) or verify_result["output_tail"])

    emit_json(summary)
    return final_code


if __name__ == "__main__":
    sys.exit(main())