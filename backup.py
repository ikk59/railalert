"""
项目本地版本快照脚本（二保）。

定位：Git 是主版本控制（分支 + tag，见 AGENTS.md § 刀工作流）；
本脚本用于本地不入库快照（archive/ 已 .gitignore），典型场景：
  1. 长刀中途本地保护（跑 1-2 小时后打 v{ver}-mid 快照，出错可回退）
  2. 离线归档（Git 不可用时仍能存档）
  3. 整树快照（比 Git commit 更直观地回滚整个目录树）

用法:
  python backup.py                          # 自动递增版本号 (v2.6.6 -> v2.6.7)
  python backup.py v3.0                     # 指定版本号
  python backup.py --docs-only v2.7-docs    # 仅备份 docs/ 目录到 archive/v2.7-docs/

输出: archive/v{version}/
"""
import argparse
import shutil
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ARCHIVE = ROOT / "archive"

EXCLUDE_DIRS = {
    "node_modules", "__pycache__", ".git", ".idea", ".vscode", ".trae",
    "archive", "dist", "venv", ".venv", "env",
}
EXCLUDE_FILES = {".env", ".DS_Store", "Thumbs.db", "*.pyc", "*.swp"}
EXCLUDE_SUFFIXES = {".pyc", ".pyo"}


def get_next_version() -> str:
    if not ARCHIVE.exists():
        return "v1.0"

    versions = []
    for d in ARCHIVE.iterdir():
        if d.is_dir():
            m = re.match(r"^v(\d+)\.(\d+)(?:\.(\d+))?$", d.name)
            if m:
                major = int(m.group(1))
                minor = int(m.group(2))
                patch = int(m.group(3)) if m.group(3) else None
                versions.append((major, minor, patch))

    if not versions:
        return "v1.0"

    versions.sort(key=lambda v: (v[0], v[1], v[2] if v[2] is not None else -1))
    major, minor, patch = versions[-1]
    if patch is None:
        return f"v{major}.{minor + 1}"
    return f"v{major}.{minor}.{patch + 1}"


def should_exclude(path: Path) -> bool:
    for part in path.parts:
        if part in EXCLUDE_DIRS:
            return True
    if path.suffix in EXCLUDE_SUFFIXES:
        return True
    if path.name in EXCLUDE_FILES:
        return True
    return False


def backup_full(version: str) -> None:
    """Full project backup (default)."""
    dest = ARCHIVE / version
    if dest.exists():
        print(f"[ERROR] 目标已存在: {dest}")
        return

    dest.mkdir(parents=True, exist_ok=True)

    files_copied = 0
    for src in ROOT.iterdir():
        rel = src.relative_to(ROOT)
        parts = set(rel.parts)
        if parts & EXCLUDE_DIRS:
            continue
        if src.name in EXCLUDE_FILES:
            continue

        dst = dest / rel

        if src.is_dir():
            shutil.copytree(
                src, dst,
                ignore=shutil.ignore_patterns(
                    *EXCLUDE_DIRS,
                    *EXCLUDE_FILES,
                    "*.pyc",
                ),
                dirs_exist_ok=False,
            )
            count = sum(1 for _ in dst.rglob("*") if _.is_file())
            files_copied += count
            print(f"  [DIR]  {rel}/  ({count} files)")
        else:
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dst)
            files_copied += 1
            print(f"  [FILE] {rel}")

    print(f"\n[DONE] 备份完成: archive\\{version}\\  ({files_copied} files)")


def backup_docs_only(version: str) -> None:
    """Only snapshot docs/ directory (lightweight, for doc-only rollback)."""
    src = ROOT / "docs"
    if not src.exists():
        print(f"[ERROR] 源目录不存在: {src}")
        return

    dest = ARCHIVE / version
    if dest.exists():
        print(f"[ERROR] 目标已存在: {dest}")
        return

    dest.mkdir(parents=True, exist_ok=True)
    dst = dest / "docs"
    shutil.copytree(src, dst, dirs_exist_ok=False)
    count = sum(1 for _ in dst.rglob("*") if _.is_file())
    print(f"  [DIR]  docs/  ({count} files)")
    print(f"\n[DONE] docs-only 备份完成: archive\\{version}\\docs\\  ({count} files)")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="项目版本备份脚本",
        epilog=(
            "示例:\n"
            "  python backup.py                  自动递增版本号\n"
            "  python backup.py v3.0             指定版本号\n"
            "  python backup.py --docs-only v2.7-docs  仅备份 docs/ 目录"
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument(
        "version",
        nargs="?",
        default=None,
        help="目标版本号（不传则自动递增）",
    )
    parser.add_argument(
        "--docs-only",
        action="store_true",
        help="仅备份 docs/ 目录（轻量快照）",
    )
    args = parser.parse_args()

    if args.version is None:
        version = get_next_version()
        print(f"[INFO] Auto version: {version} (override: python backup.py v3.0)\n")
    else:
        version = args.version

    if args.docs_only:
        backup_docs_only(version)
    else:
        backup_full(version)


if __name__ == "__main__":
    main()
