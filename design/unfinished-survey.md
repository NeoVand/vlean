# What Lean's data holds for unfinished and broken files

Survey, 2026-12-04, by the Lean helper with the extractor of round 6, on 16
small files written for the purpose. No design here: only what is in the data
today and what is not. It is the ground for the lens for unfinished work that
stage 2 needs (`platform.md`).

Every file finished. Exit code 2 with a summary when there is an error, 0
otherwise. 4 to 5 s with `import Mathlib`, 0.4 s with no imports.

Throughout: a message has a severity, a start position and its text. It has
no end position and no link to a step, a goal or a declaration. A
declaration with an error is marked only `sorry: true`.

| Case | In the data | Missing |
|---|---|---|
| Unsolved goal at the end | The error, at the `by`. The open goal is in the goals table as the `by` step's goal after | A link from the error to that goal |
| A tactic fails in the middle | The error with the goal in its text. The failed step, with goals before equal to goals after | A "failed" mark. The steps after it: Lean skips them, they exist only as source text |
| `sorry` | A warning per declaration, `sorry: true`. Inside a `have`: a step and its goal | A whole-proof `sorry` has no step |
| Type error in a term proof | The error text with expected and actual types | The types as data, the argument's range, any structure of the term |
| Unknown name in a statement | Lean turns it into a variable (auto-bound) and goes on; the goal mentions `sorry` | A mark on auto-bound variables |
| Syntax error mid-file | The parser recovers at the next `theorem`; later declarations are intact | The extent of the broken part; a mark on steps built from a partial parse |
| Unknown import | Only "expected token". No declarations | Lean's real message (the missing file) |
| `#eval`, `#check`, `#print` | Their output as info messages, by line | Which command an output belongs to |
| A failure hidden by `try` or `first` | The failed attempt is marked discarded | Why it failed |
| One branch of `<;>` or `all_goals` fails | The error | The failing step is not marked; with error recovery its goal looks proved |
| Out of time (`maxHeartbeats`) | The error | In one case the declaration is absent from the list altogether |
| A warning only | The text | Its range, a link to what it is about |
| An `axiom`, `native_decide` | The axiom's declaration | Axioms per declaration without the tower option; a mark for `native_decide` |

The extractor has no limit of its own on time or memory. It raises Lean's
step budget to twice the default.

What a reader of unfinished work would need, gathered: ranges on messages; a
link from each message to its step, goal and declaration; a "failed" mark
apart from "discarded"; the goal at the point of failure as a goal, not only
as text; expected and actual types as data; the steps that never ran; a mark
on goals that error recovery admitted; the import error; declarations that
were dropped; auto-bound variables; the command each output belongs to.
