"""Portable launcher. Run python launch.py from a source checkout."""

import argparse
import os
import shutil
import subprocess
import sys
import threading
import time
import webbrowser
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parent
PYTHON = ROOT / ".venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
URL = "http://127.0.0.1:4310"


def setup(refresh):
    web = ROOT / "frontend"
    if refresh or not (web / "dist/index.html").is_file():
        npm = shutil.which("npm.cmd" if os.name == "nt" else "npm")
        if not npm or not shutil.which("node"):
            sys.exit("Install Node.js 22.12 or a later LTS version and restart this terminal.")
        version = subprocess.check_output(["node", "--version"], text=True).strip()
        if tuple(map(int, version[1:].split(".")[:2])) < (22, 12):
            sys.exit("Node.js 22.12 or later is needed to build the interface.")
        subprocess.run([npm, "ci", "--no-audit", "--no-fund"], cwd=web, check=True)
        subprocess.run([npm, "run", "build"], cwd=web, check=True)
    if not PYTHON.exists():
        subprocess.run([sys.executable, "-m", "venv", str(ROOT / ".venv")], check=True)
    ready = (
        subprocess.run(
            [str(PYTHON), "-c", "import fastapi, uvicorn, httpx, dotenv, pydantic, icalendar"],
            check=False,
            stderr=subprocess.DEVNULL,
        ).returncode
        == 0
    )
    if refresh or not ready:
        subprocess.run([str(PYTHON), "-m", "ensurepip"], check=True)
        subprocess.run(
            [str(PYTHON), "-m", "pip", "install", "-r", "backend/requirements.txt"], check=True
        )


def open_when_ready():
    for _ in range(60):
        try:
            with urlopen(URL + "/api/v1/health", timeout=1) as response:
                if response.status == 200:
                    webbrowser.open(URL + "/?meeting=review")
                    return
        except OSError:
            time.sleep(0.25)


def main():
    parser = argparse.ArgumentParser(description="Start Prelude on this computer.")
    parser.add_argument(
        "--setup", action="store_true", help="Reinstall dependencies and build, then exit."
    )
    parser.add_argument("--no-open", action="store_true", help="Do not open a browser tab.")
    args = parser.parse_args()
    os.chdir(ROOT)
    if sys.version_info < (3, 11):  # noqa: UP036 - also launched by older system interpreters
        sys.exit("Use Python 3.11 or later. Python 3.12 is recommended.")
    setup(args.setup)
    if args.setup:
        return
    if not args.no_open:
        threading.Thread(target=open_when_ready, daemon=True).start()
    print("Opening Prelude at " + URL + " | Press Ctrl+C to stop.", flush=True)
    command = [
        str(PYTHON),
        "-m",
        "uvicorn",
        "backend.app:app",
        "--host",
        "127.0.0.1",
        "--port",
        "4310",
        "--no-access-log",
    ]
    try:
        sys.exit(subprocess.call(command))
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
