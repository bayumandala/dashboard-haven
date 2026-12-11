#!/usr/bin/env python3
"""
Local Dispatcher Script (Opsi 2) untuk menjembatani AGY (Gemini 4 Neon)
ke OpenCode CLI (agent `relay`) secara aman di Windows PowerShell.
"""

import argparse
import json
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path


def run_git(args: list[str], cwd: Path) -> str:
    try:
        res = subprocess.run(
            ["git", *args],
            cwd=str(cwd),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=15,
        )
        return res.stdout.strip()
    except Exception:
        return ""


def get_changed_files(cwd: Path) -> list[str]:
    out = run_git(["status", "--porcelain"], cwd)
    if not out:
        return []
    files = []
    for line in out.splitlines():
        if len(line) > 3:
            files.append(line[3:].strip())
    return files


def coerce_text(value: str | bytes | None) -> str:
    if value is None:
        return ""
    if isinstance(value, bytes):
        return value.decode("utf-8", errors="replace")
    return value


def resolve_cli_binary(cli_name: str) -> str | None:
    found = shutil.which(cli_name)
    if found:
        return found

    if os.name == "nt":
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

            if reg_paths:
                combined = os.pathsep.join(reg_paths)
                found = shutil.which(cli_name, path=combined)
                if found:
                    return found
        except Exception:
            pass

        if cli_name.lower() in {"opencode-cli", "opencode-cli.exe"}:
            candidates: list[Path] = []
            appdata = os.environ.get("APPDATA")
            if appdata:
                cli_root = Path(appdata) / "ai.opencode.desktop" / "cli"
                if cli_root.is_dir():
                    candidates.extend(
                        sorted(
                            cli_root.glob("*/opencode-cli.exe"),
                            key=lambda p: p.stat().st_mtime,
                            reverse=True,
                        )
                    )
            localappdata = os.environ.get("LOCALAPPDATA")
            if localappdata:
                candidates.append(
                    Path(localappdata)
                    / "Programs"
                    / "ai.opencode.desktop"
                    / "resources"
                    / "opencode-cli.exe"
                )
            for candidate in candidates:
                if candidate.is_file():
                    return str(candidate)

    return None


def tail_lines(text: str, max_lines: int) -> str:
    lines = text.strip().splitlines()
    if len(lines) <= max_lines:
        return "\n".join(lines)
    return "\n".join(lines[-max_lines:])


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Dispatch file micro-task .md ke OpenCode agent relay."
    )
    parser.add_argument(
        "--task-file",
        required=True,
        help="Path relatif ke file micro-task .md (contoh: .tasks/01_schema.md)",
    )
    parser.add_argument(
        "--timeout",
        type=int,
        default=300,
        help="Batas waktu eksekusi dalam detik (default: 300)",
    )
    parser.add_argument(
        "--agent",
        default="relay",
        help="Nama primary agent OpenCode (default: relay)",
    )
    parser.add_argument(
        "--model",
        default="opencode/deepseek-v4.1-flash-free",
        help="ID model untuk agent relay (default: opencode/deepseek-v4.1-flash-free)",
    )
    parser.add_argument(
        "--cli",
        default="opencode-cli",
        help="Nama binary CLI OpenCode (default: opencode-cli)",
    )
    args = parser.parse_args()

    repo_root = Path.cwd()
    task_path = (repo_root / args.task_file).resolve()

    if not task_path.exists() or not task_path.is_file():
        print(
            json.dumps(
                {
                    "status": "BLOCKED",
                    "error": f"File task tidak ditemukan: {args.task_file}",
                },
                indent=2,
                ensure_ascii=False,
            )
        )
        return 2

    cli_bin = resolve_cli_binary(args.cli)
    if not cli_bin:
        print(
            json.dumps(
                {
                    "status": "BLOCKED",
                    "error": f"Binary '{args.cli}' tidak ditemukan di PATH maupun lokasi instalasi default.",
                },
                indent=2,
                ensure_ascii=False,
            )
        )
        return 2

    tmp_dir = repo_root / ".tmp"
    tmp_dir.mkdir(parents=True, exist_ok=True)
    log_file = tmp_dir / "last_run.log"

    # Gunakan path relatif dengan slash standar agar konsisten dibaca agent
    rel_task_path = Path(args.task_file).as_posix()
    prompt = f"Jalankan task pada file {rel_task_path}"

    cmd = [
        cli_bin,
        "run",
        "-m",
        args.model,
        "--agent",
        args.agent,
        prompt,
    ]

    git_before = set(get_changed_files(repo_root))
    start_time = time.time()

    env = os.environ.copy()
    env["PYTHONIOENCODING"] = "utf-8"
    cli_dir = str(Path(cli_bin).resolve().parent)
    current_path = env.get("PATH", "")
    if cli_dir.lower() not in current_path.lower():
        env["PATH"] = f"{cli_dir}{os.pathsep}{current_path}" if current_path else cli_dir

    try:
        proc = subprocess.run(
            cmd,
            cwd=str(repo_root),
            stdin=subprocess.DEVNULL,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=args.timeout,
            env=env,
        )
        duration = round(time.time() - start_time, 2)
        stdout = coerce_text(proc.stdout)
        stderr = coerce_text(proc.stderr)
        exit_code = proc.returncode
        status = "OK" if exit_code == 0 else "ERROR"
    except subprocess.TimeoutExpired as exc:
        duration = round(time.time() - start_time, 2)
        stdout = coerce_text(exc.stdout)
        stderr = coerce_text(exc.stderr)
        exit_code = 124
        status = "TIMEOUT"

    # Simpan log lengkap ke .tmp/last_run.log agar context window Neon tetap bersih
    log_content = (
        f"=== COMMAND ===\n{' '.join(cmd)}\n\n"
        f"=== EXIT CODE: {exit_code} ({duration}s) ===\n\n"
        f"=== STDOUT ===\n{stdout}\n\n"
        f"=== STDERR ===\n{stderr}\n"
    )
    log_file.write_text(log_content, encoding="utf-8")

    git_after = get_changed_files(repo_root)
    new_or_modified = sorted(set(git_after) - git_before)
    diff_stat = run_git(["diff", "--stat"], repo_root)

    summary = {
        "status": status,
        "exit_code": exit_code,
        "duration_sec": duration,
        "task_file": rel_task_path,
        "log_file": ".tmp/last_run.log",
        "files_changed_now": new_or_modified,
        "all_dirty_files": git_after,
        "git_diff_stat": diff_stat or "none",
        "relay_output": tail_lines(stdout, 50),
    }

    if status != "OK":
        summary["error_tail"] = tail_lines(stderr or stdout, 30)

    print(json.dumps(summary, indent=2, ensure_ascii=False))
    return 0 if status == "OK" else 1


if __name__ == "__main__":
    sys.exit(main())