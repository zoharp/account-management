"""Add one change to the open release — no AI file reading needed (copied from traceability-matrix, 2026-12-16).

    python tools/add_changelog.py --title "Presentations: X" --body-file C:/tmp/body.md --summary "short index text" [--note "✨ ..."]
    python tools/add_changelog.py --title "Docs: X" --body "one or two lines" --summary "..."

- Changelog: inserts `## <title> (in <open version>, <today>)` + body as the newest entry
  (just below the first `---` line of docs/changelog/CHANGELOG-v1.md).
- Index: docs/changelog/README.md gets a row for the open version, or `; <summary>` appended to it.
- Release note (only with --note / --note-file): appended to the open release's "changes" in release_notes.json
  (what the in-app modal shows; no customer data or account names). Internal-only changes: leave --note out.
Open version = release_notes.json[0].version (never typed by hand; opened by tools/open_next_release.py after a deploy).
Part of the "document" flow: the Sonnet helper writes the text, this script places it.
"""
import argparse, datetime, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NOTES = ROOT / "release_notes.json"
CHANGELOG = ROOT / "docs/changelog/CHANGELOG-v1.md"
INDEX = ROOT / "docs/changelog/README.md"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--title", required=True)
    ap.add_argument("--body")
    ap.add_argument("--body-file")
    ap.add_argument("--summary", help="short text for the README index row (default: the title)")
    ap.add_argument("--note")
    ap.add_argument("--note-file")
    a = ap.parse_args()

    body = Path(a.body_file).read_text(encoding="utf-8") if a.body_file else (a.body or "")
    note = Path(a.note_file).read_text(encoding="utf-8").strip() if a.note_file else a.note
    summary = (a.summary or a.title).replace("|", "/")

    data = json.loads(NOTES.read_text(encoding="utf-8"))
    version = data[0]["version"]
    today = datetime.date.today().isoformat()

    text = CHANGELOG.read_text(encoding="utf-8")
    marker = "\n---\n"
    at = text.find(marker)
    if at < 0:
        sys.exit("FAIL: no '---' line in the changelog")
    at += len(marker)
    entry = f"\n## {a.title} (in {version}, {today})\n{body.strip()}\n"
    CHANGELOG.write_text(text[:at] + entry + text[at:], encoding="utf-8")
    print(f"[OK] changelog: '{a.title}' under {version}")

    idx = INDEX.read_text(encoding="utf-8")
    row = re.compile(rf"^\| `{re.escape(version)}` \| [^|]* \| (.*) \|$", re.M)
    m = row.search(idx)
    if m:
        idx = idx[:m.end(1)] + f"; {summary}" + idx[m.end(1):]
    else:
        head = re.search(r"^\|---\|---\|---\|$", idx, re.M)
        if not head:
            sys.exit("FAIL: no table in the changelog README")
        idx = idx[:head.end()] + f"\n| `{version}` | {today} | {summary} |" + idx[head.end():]
    INDEX.write_text(idx, encoding="utf-8")
    print(f"[OK] index row for {version}")

    if note:
        changes = data[0].setdefault("changes", [])
        if note in changes:
            print("[SKIP] release note already there")
        else:
            changes.append(note)
            data[0]["date"] = today
            NOTES.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            print(f"[OK] release note added to {version}")


if __name__ == "__main__":
    main()
