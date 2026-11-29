---
'aplus': patch
---

final-review: stop reusing a stamp after a tracked file changes when the gate runs from a subdirectory, measure an untracked link or nested repository without failing, leave lockfiles out of `facts` while the stamp still covers them, count a new `.txt` file as source and a license file as prose, keep a separate stamp per worktree on a detached HEAD, stamp a branch named like an earlier branch's folder, such as `fix` after `fix/thing`, never read a pipe or other special file, recognise test files across languages, such as `test_*.py`, `conftest.py`, `FooTest.java`, `user_spec.rb` and files under `test/`, `tests/` or `spec/`, run in the directory it is started from rather than an inherited `INIT_CWD`, and print the shared lockfile list with `gate.mts locks`
