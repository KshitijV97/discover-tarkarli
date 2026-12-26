#!/usr/bin/env bash
# Checks the documentation (ADR 040). Needs only bash, git and Python 3; installs nothing.
#   ./scripts/verify-docs.sh                 compare with where this branch left origin/main
#   ./scripts/verify-docs.sh --base <ref>    compare with another commit
# Exits 1 on errors (missing paths, broken links, bad diagrams). Warnings and open questions do not fail it.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
command -v python3 >/dev/null || { echo "verify-docs needs python3" >&2; exit 2; }
exec python3 - "$@" <<'PY'
import argparse, pathlib, re, subprocess, sys
from urllib.parse import unquote

args = argparse.ArgumentParser(prog="verify-docs.sh")
args.add_argument("--base", help="commit to compare with (default: where this branch left origin/main)")
base_arg = args.parse_args().base

ROOT = pathlib.Path.cwd()
MANIFEST = ROOT / "docs/MANIFEST.md"
errors, warnings, questions = [], [], []

if not MANIFEST.is_file():
    sys.exit("docs/MANIFEST.md is missing")

docs = sorted((ROOT / "docs").rglob("*.md")) + [p for p in (ROOT / n for n in ("README.md", "AGENTS.md", "CLAUDE.md", "GLOSSARY.md")) if p.is_file()]
rel = lambda p: p.relative_to(ROOT).as_posix()

FENCE = re.compile(r"^\s*(?:>\s*)?(`{3,}|~{3,})\s*([\w-]*)(.*)$")
DIAGRAMS = re.compile(
    r"^(?:(?:graph|flowchart)\s+(?:TB|TD|BT|RL|LR)\b|sequenceDiagram|classDiagram|stateDiagram(?:-v2)?|erDiagram|journey|gantt|pie\b|"
    r"mindmap|timeline|gitGraph|quadrantChart|requirementDiagram|C4\w+|sankey-beta|xychart-beta|block-beta|architecture-beta|packet-beta|kanban)")

def scan(path):
    """Splits a file into prose lines (code blanked out) and Mermaid blocks, and reports fences left open."""
    prose, diagrams, mark, block, opened = [], [], None, None, 0
    for n, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        m = FENCE.match(line)
        if mark is None and m:
            mark, opened, quoted = m[1], n, line.lstrip().startswith(">")
            block = (n, []) if m[2].lower() == "mermaid" else None
            prose.append("")
        elif mark is not None:
            if m and m[1][0] == mark[0] and len(m[1]) >= len(mark) and not m[2] and not m[3].strip():
                if block: diagrams.append(block)
                mark = block = None
            elif block: block[1].append(re.sub(r"^\s*>\s?", "", line) if quoted else line)
            prose.append("")
        else:
            prose.append(line)
    if mark is not None:
        errors.append(f"{rel(path)}:{opened}: code fence is never closed")
    return prose, diagrams

def anchors(prose):
    """Heading ids the way GitHub makes them."""
    seen, out = {}, set()
    for line in prose:
        m = re.match(r"^#{1,6}\s+(.*?)\s*#*\s*$", line)
        if not m: continue
        text = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", m[1])
        slug = re.sub(r"[^\w\- ]", "", text.lower()).replace(" ", "-")
        n = seen.get(slug, 0); seen[slug] = n + 1
        out.add(f"{slug}-{n}" if n else slug)
    return out

scanned = {p: scan(p) for p in docs}
anchor_cache = {p: anchors(s[0]) for p, s in scanned.items()}
strip_code = lambda line: re.sub(r"(`+).*?\1", lambda m: " " * len(m[0]), line)

# 1. Paths named in the manifest
def exists(token):
    p = ROOT / token
    return p.is_dir() if token.endswith("/") else p.is_file()

paths = 0
for n, line in enumerate(scanned[MANIFEST][0], 1):
    for token in re.findall(r"`([^`]+)`", line):
        token = re.sub(r"^\./", "", token)
        if re.match(r"^[\w.@\[\]()-]+(/[\w.@\[\]()-]+)*/?$", token) and ("/" in token or re.search(r"\.(md|ts|tsx|mjs|js|json|ya?ml|sh|sql|tf)$", token)):
            paths += 1
            if not exists(token): errors.append(f"docs/MANIFEST.md:{n}: `{token}` does not exist")

# 2. Relative links, with their #anchors
links = 0
for path, (prose, _) in scanned.items():
    for n, line in enumerate(prose, 1):
        clean = strip_code(line)
        targets = re.findall(r"\]\(\s*<?([^)\s>]+)>?(?:\s+\"[^\"]*\")?\s*\)", clean) + re.findall(r"^\s*\[[^\]]+\]:\s+(\S+)", clean)
        for target in targets:
            if re.match(r"^(?:[a-z][a-z0-9+.-]*:|//)", target, re.I): continue
            links += 1
            file, _, anchor = unquote(target).partition("#")
            dest = path if not file else (ROOT / file.lstrip("/") if file.startswith("/") else path.parent / file).resolve()
            if not dest.exists(): errors.append(f"{rel(path)}:{n}: broken link {target}"); continue
            if anchor and dest.suffix == ".md":
                if dest not in anchor_cache: anchor_cache[dest] = anchors(scan(dest)[0])
                if anchor not in anchor_cache[dest]: errors.append(f"{rel(path)}:{n}: no heading for {target}")

# 3. Mermaid diagrams (open fences are reported by scan)
count = 0
for path, (_, diagrams) in scanned.items():
    for n, body in diagrams:
        count += 1
        lines = [l.strip() for l in body if l.strip() and not l.strip().startswith("%%")]
        if lines and lines[0] == "---" and "---" in lines[1:]: lines = lines[lines.index("---", 1) + 1:]
        if not lines: errors.append(f"{rel(path)}:{n}: empty Mermaid diagram")
        elif not DIAGRAMS.match(lines[0]): errors.append(f"{rel(path)}:{n}: not a Mermaid diagram type: {lines[0][:60]}")
        elif len(lines) == 1: errors.append(f"{rel(path)}:{n}: Mermaid diagram has a type and nothing else")

# 4. Open questions. Examples of the marker inside `code` do not count.
for path, (prose, _) in scanned.items():
    text = "\n".join(strip_code(l) for l in prose)
    for m in re.finditer(r"\[NEEDS HUMAN INPUT(?::\s*([^\]]*))?\]", text):
        questions.append(f"{rel(path)}:{text.count(chr(10), 0, m.start()) + 1}: {' '.join((m[1] or 'no question written').split())}")

# 5. Code changed without its doc
rules, in_matrix = [], False
for line in scanned[MANIFEST][0]:
    if line.startswith("## "): in_matrix = line.strip() == "## Coverage matrix"
    if not in_matrix or not line.startswith("| ") or line.startswith("| Domain"): continue
    cells = [c.strip() for c in line.strip().strip("|").split("|")]
    doc = re.search(r"\]\(([^)#]+)", cells[1]) if len(cells) == 3 else None
    if not doc: errors.append(f"docs/MANIFEST.md: cannot read this matrix row: {line[:70]}"); continue
    rules += [(src, rel((MANIFEST.parent / doc[1]).resolve())) for src in re.findall(r"`([^`]+)`", cells[2])]
if not rules: errors.append("docs/MANIFEST.md: the coverage matrix is missing or empty")

def git(*a):
    r = subprocess.run(["git", "-c", "core.quotePath=false", *a], capture_output=True, text=True)
    return r.stdout.strip() if r.returncode == 0 else None

compared = None
if git("rev-parse", "--git-dir") is None:
    if base_arg: errors.append("--base needs a git checkout")
else:
    base = git("merge-base", base_arg, "HEAD") if base_arg else git("merge-base", "origin/main", "HEAD") or git("merge-base", "main", "HEAD") or git("rev-parse", "HEAD")
    if not base: errors.append(f"cannot compare with {base_arg or 'HEAD'}")
    else:
        compared = base[:7]
        changed = set((git("diff", "--name-only", "--no-renames", base) or "").splitlines()) | set((git("ls-files", "--others", "--exclude-standard") or "").splitlines())
        behind = {}
        for f in sorted(changed):
            hits = [(src, doc) for src, doc in rules if f == src or (src.endswith("/") and f.startswith(src))]
            if not hits: continue
            best = max(len(src) for src, _ in hits)
            for src, doc in hits:
                # A unit test beside the code changes no behaviour; e2e/ and src/test/ are mapped on purpose.
                if len(src) == best and doc not in changed and not (re.search(r"\.test\.tsx?$", f) and not src.startswith(("e2e/", "src/test/"))):
                    behind.setdefault(doc, []).append(f)
        for doc, files in sorted(behind.items()):
            more = f" and {len(files) - 3} more" if len(files) > 3 else ""
            warnings.append(f"{doc} was not updated, but these changed: {', '.join(files[:3])}{more}")

print(f"Checked {len(docs)} docs: {paths} manifest paths, {links} relative links, {count} Mermaid diagrams.")
print(f"Compared with {compared} for docs left behind.\n" if compared else "Nothing to compare with, so docs left behind were not checked.\n")
for title, items in (("Errors", errors), ("Warnings: update the doc, or say why it needs no change", warnings), ("Open [NEEDS HUMAN INPUT] questions", questions)):
    print(f"{title}: {len(items)}")
    for i in items: print(f"  - {i}")
sys.exit(1 if errors else 0)
PY
