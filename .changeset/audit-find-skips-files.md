---
'aplus': patch
---

audit: `new-audit.mts --find` skips files in the audit dir, such as a `.DS_Store`, instead of failing with `ENOTDIR`.
