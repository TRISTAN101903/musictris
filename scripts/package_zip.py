#!/usr/bin/env python3
"""
Package MUNICTRIS source code into MUNICTRIS_SOURCE_CODE.zip cleanly and securely.
Excludes node_modules, build artifacts, secrets (.env), runtime DBs, and cache files.
"""
import os
import re
import sys
import zipfile
from pathlib import Path

PROJECT_DIR = Path(__file__).resolve().parent.parent
OUTPUT_ZIP = PROJECT_DIR.parent / "MUNICTRIS_SOURCE_CODE.zip"

EXCLUDE_DIRS = {
    "node_modules",
    "dist",
    ".vite",
    ".git",
    "__pycache__",
    "data",
    "uploads",
    "storage",
}

EXCLUDE_FILES = {
    ".env",
    ".env.local",
    ".env.production",
    ".DS_Store",
    "Thumbs.db",
    "tsconfig.tsbuildinfo",
    "MUNICTRIS_SOURCE_CODE.zip",
}

EXCLUDE_EXTENSIONS = {".sqlite", ".sqlite-wal", ".sqlite-shm", ".db", ".log", ".tsbuildinfo"}

SECRET_REGEXES = [
    re.compile(r"ghp_[A-Za-z0-9]{20,}"),
    re.compile(r"AKIA[0-9A-Z]{16}"),
    re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----"),
    re.compile(r"sk[-_]live[-_][A-Za-z0-9]{16,}"),
]


def should_exclude(path: Path, rel: Path) -> bool:
    parts = set(rel.parts)
    if parts & EXCLUDE_DIRS:
        return True
    if path.name in EXCLUDE_FILES or path.name.startswith(".env.") and path.name != ".env.example":
        return True
    if path.suffix.lower() in EXCLUDE_EXTENSIONS:
        return True
    return False


def main() -> int:
    if OUTPUT_ZIP.exists():
        OUTPUT_ZIP.unlink()

    included = []
    with zipfile.ZipFile(OUTPUT_ZIP, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for root, dirs, files in os.walk(PROJECT_DIR):
            root_path = Path(root)
            # Prune excluded directories early
            dirs[:] = [d for d in sorted(dirs) if d not in EXCLUDE_DIRS]
            for fname in sorted(files):
                fpath = root_path / fname
                rel = fpath.relative_to(PROJECT_DIR)
                if should_exclude(fpath, rel):
                    continue
                # Safety check: scan text files for accidental secret tokens
                if fpath.stat().st_size < 1_000_000:
                    try:
                        txt = fpath.read_text(encoding="utf-8")
                        for rx in SECRET_REGEXES:
                            if rx.search(txt):
                                print(f"ERROR: Secret pattern {rx.pattern!r} detected in {rel}", file=sys.stderr)
                                return 2
                    except UnicodeDecodeError:
                        pass
                arcname = Path("MUNICTRIS") / rel
                zf.write(fpath, arcname.as_posix())
                included.append(arcname.as_posix())

    size_bytes = OUTPUT_ZIP.stat().st_size
    print(f"Created {OUTPUT_ZIP} ({size_bytes} bytes, {len(included)} files)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
