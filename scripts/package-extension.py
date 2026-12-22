"""Package the built Chrome extension with manifest.json at the ZIP root."""

import json
import os
import subprocess
import sys
import time
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


ZIP_EPOCH = 315532800  # 1980-01-01, the first date a ZIP can store.


def commit_time():
    """Give every version its own date. Tools such as `unzip -u` and rsync skip files whose date did not change."""
    seconds = os.environ.get("SOURCE_DATE_EPOCH")
    if not seconds:
        try:
            seconds = subprocess.check_output(["git", "log", "-1", "--no-show-signature", "--format=%ct"], text=True)
        except (OSError, subprocess.CalledProcessError):
            raise SystemExit("Run this in a Git checkout, or set SOURCE_DATE_EPOCH to the time of the release")
    return time.gmtime(max(int(seconds), ZIP_EPOCH))[:6]


def read_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def package(tag, output):
    dist = Path("dist")
    manifest = read_json(dist / "manifest.json")
    version = read_json("package.json")["version"]
    if tag != f"v{version}" or manifest["version"] != version:
        raise SystemExit("Tag, package.json and built manifest versions must match")

    required = {
        "manifest.json", "popup.js", "popup.css", "uqr.LICENSE.txt", "icons.LICENSE.txt",
        "LICENSE.txt", "CC-BY-4.0.txt", "TRADEMARKS.md", "NOTICE.txt",
        manifest["action"]["default_popup"], *manifest["icons"].values(),
        *(f"_locales/{locale}/messages.json" for locale in ("en", "zh_CN", "zh_TW")),
    }
    for script in manifest["content_scripts"]:
        required.update(script.get("js", []))
        required.update(script.get("css", []))
    files = {p.relative_to(dist).as_posix() for p in dist.rglob("*") if p.is_file()}
    if files != required:
        raise SystemExit(f"Missing or unexpected extension files: {sorted(files ^ required)}")

    # The same commit gives the same entry order, dates and permissions on every system.
    date_time = commit_time()
    with ZipFile(output, "w") as archive:
        for name in sorted(files):
            entry = ZipInfo(name, date_time=date_time)
            entry.create_system = 3  # Unix, which the permissions belong to. Python on Windows would write 0.
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, (dist / name).read_bytes(), ZIP_DEFLATED, compresslevel=9)

    with ZipFile(output) as archive:
        if archive.testzip() or set(archive.namelist()) != required:
            raise SystemExit("ZIP validation failed")
    print(f"Packaged {tag} ({len(files)} files) in {output}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("Usage: python3 scripts/package-extension.py <tag> <output.zip>")
    package(sys.argv[1], sys.argv[2])
