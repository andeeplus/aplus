# The standard

Eight principles, in the order a reviewer applies them: an earlier one wins when two conflict. Each says what it asks, how a review recognises a violation, and the class a violation usually gets (`easy`, `nit` or `rework`, as [final-review](../../final-review/SKILL.md#findings) defines them). A violation that shapes the design or behaviour is `rework`; a local one is `easy` or `nit`.

## Scope

The standard applies to the change's scope: what it adds or rewrites, meaning the lines it changes and what they now do, plus the code its unreleased workstream (program, stack or series of changes) added in earlier commits or PRs that the caller names.

- Findings in the workstream's earlier code count, and the change may fix them.
- A regression the change causes in existing code, such as a caller it breaks, is in scope.
- Code that existed before the workstream, and that the change only touches, calls or sits next to, is not a finding, even where it falls short of the standard.
- New code follows the project's conventions and the code around it. The principles shape the new code; they never ask the change to bring existing code up to them.
- Bringing an area up to the standard is an [audit](../../audit/SKILL.md)'s work. A review may note such an area once, as context, and the note never blocks.

## Posture

The caller sets the posture; each skill that applies the standard names its default.

| Posture    | Applies                                                                                                                                                                                                             |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `balanced` | Principles 1, 3 and 4. Principles 5 to 8 only where the change adds a module or a contract, and then as `nit`, unless the change makes the design clearly worse, such as by coupling concerns the code keeps apart. |
| `strict`   | Principles 1 to 8 in full.                                                                                                                                                                                          |

## 1. Correctness first

The change is right in every case it claims to handle, not only in the common path, and right matters more than delivery speed, convenience, or matching a popular tool.

- **Violation:** a fix that is mostly right, or right only in the common path; a known compromise copied from an established tool without asking whether it fits here.
- **Class:** `rework`; `easy` when the fix is local and quick.

## 2. Long-term vision

Prefer the design that stays right as the system grows, even when it costs more now: the clean contract change over the shortcut, and no design that works only for today's callers. Before 1.0, or where the project's rules allow it, a breaking but correct change beats a compatible workaround.

- **Violation:** a shortcut that a foreseeable caller or growth breaks; a compatibility path kept where the project allows the clean break.
- **Class:** `rework` when the shortcut lands in a contract; otherwise `nit`.

## 3. No workarounds

Fix the cause in the layer that owns it.

- **Violation:** a construct that masks a defect, as the [workaround checklist](workarounds.md) judges it by intent.
- **Class:** as the checklist decides: `rework`, `easy`, or no finding for intended behaviour.

## 4. No unneeded complexity

Every mechanism, option, abstraction and indirection earns its place, and the complexity a change adds is proportional to the problem it solves.

- **Violation:** a helper with one caller that adds no clarity; an option nobody uses; a layer that only forwards; a generic mechanism for one case.
- **Proportionality:**
    - weigh the lines, mechanisms and public surface added against the size and frequency of the problem;
    - a performance or architectural change brings before and after measurements, and a regression on the common path, made to fix a rare case, is a violation;
    - prefer the approach that mature projects in the same ecosystem established over a novel mechanism, and name the one followed.
- **Class:** `rework` for a disproportionate mechanism or a common-path regression; `easy` for a removable wrapper or option.

## 5. Easy to change, and solid

A likely change stays local, and behaviour is pinned.

- Knowledge that must change together, such as a rule, an invariant or a contract, has one owner. Code that only looks alike, with independent reasons to change, can stay apart.
- Judge an abstraction by a concrete change it makes easier and the coupling it removes. Keep the direct code when a general mechanism adds more concepts than it saves.
- Behaviour is pinned by tests that can fail ([testing](../../testing/SKILL.md)).
- No hidden temporal coupling: nothing depends on calls happening in an order the contract does not state.
- **Violation:** a likely change that needs edits in several places; the same rule written twice; behaviour no test pins; an unstated order between calls.
- **Class:** `nit` or `easy`; `rework` when the coupling is in a contract.

## 6. Independent modules

Each module has a clear contract and works on its own. Knowledge crosses modules through contracts.

- **Violation:** reaching into another module's internals, private state, files or rendered output; a module that only works when another is set up a certain way, without saying so in its contract.
- **Class:** `rework` when the reach is part of the design; `easy` when a public contract already exists.

## 7. Soft domain-driven design

Module boundaries and names follow the domain's concepts and the project's vocabulary, from its glossary or context file when it has one, without heavyweight domain-driven ceremony.

- **Violation:** unrelated domain concerns mixed in one unit; a new name for a concept the project already names; a boundary that cuts across a domain concept.
- **Class:** `nit` for a name; `rework` for a boundary.

## 8. Orthogonality, whenever possible

One concern per unit: changing one aspect needs no change in unrelated places. Each piece of state has one owner: no part corrects state after another part wrote it, and two parts never write the same state. Components never look each other up to coordinate.

It is a preference that grows with the code: new code keeps concerns apart, and a change never couples concerns the code already keeps apart. Untangling an area that already mixes them is its own change, not part of an unrelated one.

- **Violation:** a change that makes one concern require edits in another; two owners of one piece of state; a component that finds another at runtime to coordinate with it.
- **Class:** `rework` when the change couples concerns the code already keeps apart, or gives one piece of state two owners; otherwise `nit`.
