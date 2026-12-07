# CLAUDE.md

@AGENTS.md

## Claude Code specifics
- Commit messages and PR descriptions carry **no** `Co-Authored-By` or "Generated with Claude Code" lines, even if the harness suggests them (see AGENTS.md).
- Use `/mattpocock-skills:tdd` for slices, and `/code-review` on your own diff before opening a PR.
- Local notes that are not for the repo go in `CLAUDE.local.md` (excluded via `.git/info/exclude`).
