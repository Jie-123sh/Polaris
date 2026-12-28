"""Pack the latest Polaris source tree (with .git history, README.md and demo.mp4)
into the submission folder, excluding secrets, node_modules and local databases.

Usage (from repository root):
    python scripts/pack-submission.py
"""
from __future__ import annotations

import hashlib
import os
import subprocess
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT.parent / "03_Submission" / "02_Project_Code"
ZIP_NAME = "CS385_final_project_team14_MU_832404116_832404104_832404103.zip"

SKIP_DIRS = {"node_modules", ".expo", ".expo-shared", "dist", ".build", ".ocr", ".tools"}
SKIP_SUFFIXES = (
    ".db", ".db-journal", ".db-wal", ".db-shm",
    ".log", ".traineddata", ".apk", ".pdf",
)


def should_skip(rel_parts: tuple[str, ...], filename: str) -> bool:
    low = filename.lower()
    if low.startswith(".env") and low != ".env.example":
        return True
    if low.endswith(SKIP_SUFFIXES):
        return True
    # Exclude the stale language packs sitting in server/ root; runtime uses .ocr/ cache
    if rel_parts and rel_parts[0] == "server" and low.endswith(".traineddata"):
        return True
    return False


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    dst = OUT_DIR / ZIP_NAME
    head = subprocess.run(
        ["git", "rev-parse", "--short", "HEAD"],
        cwd=ROOT, capture_output=True, text=True, check=True,
    ).stdout.strip()

    count = 0
    with zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED, compresslevel=6, allowZip64=True) as z:
        for cur_root, dirs, files in os.walk(ROOT):
            dirs[:] = sorted(d for d in dirs if d not in SKIP_DIRS)
            rel_root = Path(cur_root).relative_to(ROOT)
            parts = () if str(rel_root) == "." else rel_root.parts
            for fname in sorted(files):
                if should_skip(parts, fname):
                    continue
                full = Path(cur_root) / fname
                arc = "/".join(("Polaris", *parts, fname))
                z.write(full, arc)
                count += 1

    with zipfile.ZipFile(dst) as z:
        names = set(z.namelist())
        for required in ("Polaris/.git/HEAD", "Polaris/README.md", "Polaris/demo.mp4"):
            assert required in names, f"missing {required} in zip"
        assert not any(n.endswith("/.env") for n in names), ".env leaked into zip"

    size_mb = dst.stat().st_size / 1024 / 1024
    sha = hashlib.sha256(dst.read_bytes()).hexdigest()[:12]
    print(f"Packed HEAD {head} -> {dst}")
    print(f"Files: {count} | Size: {size_mb:.1f} MB | SHA256(12): {sha}")


if __name__ == "__main__":
    main()
