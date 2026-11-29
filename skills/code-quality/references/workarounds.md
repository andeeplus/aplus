# Workarounds

A workaround hides a symptom instead of fixing its cause (principle 3 of [the standard](standards.md)). Each item below, in what the change adds or rewrites, is `rework`, unless its cause lives outside the code under review, such as a platform, runtime or third-party limit. When the code cites that cause, such as an upstream issue, a doc or a version, and the workaround is the smallest one and lives in one place, it is not a finding; when either is missing, it is `easy`.

Check each by concept, in any language:

1. **Two owners of one state.** One part corrects state after another part wrote it, or two parts write the same state. Give the state one owner.
2. **Time as a fix.** A sleep, poll, retry, or longer timeout or deadline that hides an ordering problem, a race or a flaky test. Wait on the actual condition or event, or fix the order.
3. **Hidden failures.** An error swallowed, downgraded to a log or a warning, or turned into a default, where a caller needs to know. Let it reach the layer that can handle it.
4. **Private internals.** Parsing or rewriting another tool's or library's private output, internal names or undocumented behaviour. Use its public interface, or ask upstream for one.
5. **Patched dependencies.** Monkey-patching, overriding or forking a dependency. Fix the cause, upgrade, or report it upstream.
6. **Test-only paths.** A code path, flag, option or hook that exists only for tests. Test through the public behaviour, or make the dependency a real parameter for every caller.
7. **Type escapes.** A cast, unchecked conversion or ignore pragma that hides a contract. Make the types state what the code relies on.
8. **Compensation.** Code that corrects for a bug elsewhere. Fix the bug where it is.
9. **Hidden laziness.** Data that does work on access, such as a getter with side effects or magic on read, so copying or inspecting it triggers the work. Make the work an explicit call.
10. **Excuses in comments.** A comment or doc remark that justifies a workaround. Remove the workaround; when its cause is external, the remark cites that cause.

When the gate gives you [final-review's scan](../../final-review/SKILL.md#script), check every hit against this list. A hit is a lead: dismiss one that is not a workaround, and look past the hits, since most workarounds match no pattern.
