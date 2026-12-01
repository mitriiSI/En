#!/usr/bin/env python3
"""Move the history lecture and its cards to 27 November on mitii.ru."""

import argparse
import json
import os
import shutil
import stat
import tempfile
from pathlib import Path


REGISTRY = Path("/srv/mitii/data/sections.json")
BACKUPS = Path("/srv/mitii-deploy/backups")
SUBJECT = "istoriya-rossii"
TARGETS = {"dumy-stolypin": "markdown", "dumy-stolypin-cards": "cards"}
LECTURE_PATH = "content/istoriya-rossii-dumy-stolypin.md"
OLD_DATE = "2026-11-20"
NEW_DATE = "2026-11-27"


def change_catalog(data):
    subjects = [section for section in data["sections"] if section["id"] == SUBJECT]
    if len(subjects) != 1:
        raise ValueError("Expected one History of Russia section")
    items = subjects[0]["items"]
    comparison = [item for item in items if item["id"] == "pervaya-mirovaya"]
    if len(comparison) != 1 or comparison[0].get("date") != "2026-11-25":
        raise ValueError("Unexpected date for the preceding lecture")

    changes = []
    for item_id, item_type in TARGETS.items():
        matches = [item for item in items if item["id"] == item_id]
        if len(matches) != 1 or matches[0].get("type") != item_type:
            raise ValueError(f"Unexpected entry for {item_id}")
        item = matches[0]
        if item_type == "markdown" and item.get("src") != LECTURE_PATH:
            raise ValueError("Unexpected lecture source")
        if item.get("sort") not in (None, OLD_DATE, NEW_DATE):
            raise ValueError(f"Unexpected sort override for {item_id}")
        old = item.get("date")
        suffix = {OLD_DATE: "(20.11)", NEW_DATE: "(27.11)"}.get(old)
        if suffix is None or not item["title"].endswith(suffix):
            raise ValueError(f"Unexpected date or title for {item_id}")
        if old != NEW_DATE or item.get("sort") == OLD_DATE:
            changes.append((item, suffix))

    for item, suffix in changes:
        item["title"] = item["title"][:-len(suffix)] + "(27.11)"
        item["date"] = NEW_DATE
        if item.get("sort") == OLD_DATE:
            item["sort"] = NEW_DATE
    return [item["id"] for item, _ in changes]


def update(registry, backups, apply=False):
    if registry.is_symlink() or not registry.is_file():
        raise ValueError("Catalog is missing or is a symbolic link")
    base = registry.read_bytes()
    mode = stat.S_IMODE(registry.stat().st_mode)
    data = json.loads(base)
    changes = change_catalog(data)
    if not changes:
        print("Already dated 27 November.")
        return
    print(("Updating " if apply else "Would update ") + ", ".join(changes))
    if not apply:
        return
    backups.mkdir(mode=0o700, parents=True, exist_ok=True)
    backup_dir = Path(tempfile.mkdtemp(prefix="catalog-2026-11-27-", dir=backups))
    with tempfile.NamedTemporaryFile(dir=registry.parent, delete=False) as handle:
        temp = Path(handle.name)
    try:
        temp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        temp.chmod(mode)
        if registry.read_bytes() != base:
            raise ValueError("Catalog changed during update. Run again.")
        shutil.copy2(registry, backup_dir / "sections.json")
        os.replace(temp, registry)
    finally:
        temp.unlink(missing_ok=True)
    print(f"Backup: {backup_dir / 'sections.json'}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="Write the catalog after validation")
    args = parser.parse_args()
    try:
        update(REGISTRY, BACKUPS, args.apply)
    except (OSError, ValueError, KeyError, TypeError) as error:
        parser.exit(1, f"Catalog update stopped: {error}\n")


if __name__ == "__main__":
    main()
