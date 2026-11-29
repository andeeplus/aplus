---
'aplus': patch
---

final-review: stop reusing a stamp after a tracked file changes when the gate runs from a subdirectory, measure an untracked link or nested repository without failing, leave lockfiles out of `facts` while the stamp still covers them, count a new `.txt` file as source and a license file as prose, keep a separate stamp per worktree on a detached HEAD and a flat stamp per branch, so `fix` after `fix/thing` cannot collide, never read a pipe or other special file, recognise test files in Python, Java and `tests/` folders, run in the directory it is started from rather than an inherited `INIT_CWD`, and print the shared lockfile list with `gate.mts locks`
