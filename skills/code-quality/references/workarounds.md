# Workarounds

A workaround hides a symptom instead of fixing its cause (principle 3 of [the standard](standards.md)). Judge the intent, not the construct: a timer, retry, catch, cast or ignore comment or attribute is a workaround only when it compensates for a defect or hides one, such as an ordering problem, a race, flakiness, a bug elsewhere or an unclear contract. The same construct used as real behaviour is fine, for example:

- debounce or throttle;
- a deadline on a remote call;
- backoff and retry against an unreliable external service;
- animation or scheduling timing;
- a catch that turns an error at a boundary into a meaningful result.

For each construct or concept below found in the change's [scope](standards.md#scope), decide from the surrounding code whether it masks a defect:

- **It masks one:** `rework`, or `easy` when the fix is local, unless the cause is external, as below.
- **It is intended behaviour:** no finding.
- **The intent is not evident:** ask for it to be stated, in a short doc remark naming the requirement, not for the construct to be removed. This is `easy`.

When the masked defect lives outside the code under review, such as a platform, runtime or third-party limit, the workaround is no finding if the code cites that cause, such as an upstream issue, a doc or a version, and the workaround is the smallest one and lives in one place; otherwise it is `easy`.

The concepts to check, in any language:

1. **Two owners of one piece of state,** as [principle 8](standards.md#8-orthogonality-whenever-possible) defines it.
2. **Time as a fix.** A sleep, poll, retry, or longer timeout or deadline that hides an ordering problem, a race or a flaky test. Wait on the actual condition or event, or fix the order.
3. **Hidden failures.** An error swallowed, downgraded to a log or a warning, or turned into a default, where a caller needs to know. Let it reach the layer that can handle it.
4. **Private internals.** Parsing or rewriting another tool's or library's private output, internal names or undocumented behaviour. Use its public interface, or ask upstream for one.
5. **Patched dependencies.** Monkey-patching, overriding or forking a dependency. Fix the cause, upgrade, or report it upstream.
6. **Test-only paths.** A code path, flag, option or hook that exists only for tests. Test through the public behaviour, or make the dependency a real parameter for every caller.
7. **Type escapes.** A cast, unchecked conversion, or ignore comment or attribute that hides a contract. Make the types state what the code relies on.
8. **Compensation.** Code that corrects for a bug elsewhere. Fix the bug where it is.
9. **Hidden laziness.** Data that does work on access, such as a getter with side effects or magic on read, so copying or inspecting it triggers the work. Make the work an explicit call.
10. **Excuses in comments.** A comment that excuses a masked defect instead of fixing it. A remark that names a real requirement is the statement of intent asked for above.

[final-review's scan](../../final-review/SKILL.md#script) lists lines that match these constructs. Most hits will be legitimate: each is a lead, and only your reading of the surrounding code decides. Look past the hits too, since most workarounds match no pattern.
