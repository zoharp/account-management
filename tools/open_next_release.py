"""Open the next patch release after a successful deploy (copied from traceability-matrix, 2026-12-16).

    python tools/open_next_release.py <deployed-version>     # e.g. 1.21.2 -> opens 1.21.3

Run by deploy.bat after the push succeeds. Idempotent: it bumps only when the newest release in
release_notes.json is still the deployed one. The second number changes only when the user says so.

Writes: release_notes.json (new empty release on top), package.json version, CLAUDE.md "Open release" line,
a rule line at the top of CHANGELOG-v1.md.
"""
from __future__ import annotations

import datetime as dt
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NOTES = ROOT / "release_notes.json"
PKG = ROOT / "package.json"
CLAUDE_MD = ROOT / "CLAUDE.md"
CHANGELOG = ROOT / "docs" / "changelog" / "CHANGELOG-v1.md"


def next_patch(v: str) -> str:
    major, minor, patch = (int(x) for x in v.split("."))
    return f"{major}.{minor}.{patch + 1}"


def open_next(deployed: str = "") -> str:
    data = json.loads(NOTES.read_text(encoding="utf-8"))
    latest = data[0]["version"]
    if deployed and deployed != latest:
        return ""
    new, today = next_patch(latest), dt.date.today().isoformat()
    data.insert(0, {"version": new, "date": today, "changes": []})
    NOTES.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    pkg = PKG.read_text(encoding="utf-8")
    PKG.write_text(re.sub(r'"version":\s*"[\d.]+"', f'"version": "{new}"', pkg, count=1), encoding="utf-8")

    try:                                           # docs: best effort, never fail the bump for them
        md = CLAUDE_MD.read_text(encoding="utf-8")
        md = re.sub(r"\*\*Open release: `[\d.]+`\*\* \(opened [\d-]+\)",
                    f"**Open release: `{new}`** (opened {today})", md)
        md = md.replace(f"goes into {latest}", f"goes into {new}").replace(f"`(in {latest})`", f"`(in {new})`")
        md = md.replace(f"before {latest} is closed", f"before {new} is closed")
        CLAUDE_MD.write_text(md, encoding="utf-8")
        cl = CHANGELOG.read_text(encoding="utf-8")
        line = (f"**Opened {new} automatically ({today})** after {latest} was deployed — every later change goes "
                f"under **{new}** (one `##` per change, `(in {new})`).\n")
        i = cl.find("\n---")
        if i > 0 and f"Opened {new} " not in cl:
            cl = cl[:i].rstrip("\n") + "\n\n" + line.rstrip("\n") + "\n" + cl[i:]
            CHANGELOG.write_text(cl, encoding="utf-8")
    except OSError:
        pass
    return new


if __name__ == "__main__":
    got = open_next(sys.argv[1] if len(sys.argv) > 1 else "")
    print(f"Opened release {got}." if got else "Release already opened - nothing to do.")
