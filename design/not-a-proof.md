# Lean that is not a proof

Design note, 2026-12-04. Written before any build. Read `induction.md`
first; this note shares its cases and its slots.

## Why now

The goal says "paste any Lean code". On the shelf today, of 485
declarations, 61 are definitions, 9 instances, 6 inductive types (with 27
constructors and 6 recursors Lean makes for them); 162 are theorems and 214
examples. So about one in five is not a proof, and every proof on the shelf
talks about some of them.

The reader draws them all as proofs. The first reading test
(`reading-test-results.md`, finding 3) opened the page of

```lean
def reverse : List α → List α
  | []      => []
  | a :: as => reverse as ++ [a]
```

and found: "still to show `List α → List α`", "term-mode proof", a row
"Take any `a : α`, `as : List α`", an empty "By ✓", nine granted things of
which the definition uses one. The two rules, which are the whole
definition, were nowhere on the page. And on the theorem's page, pointing
at `reverse` gave its type and nothing else.

`first-principles.md` listed the kinds two days ago ("Code that is not a
proof") with one line each. This note makes them pictures.

## Words

A proof has a claim that is "to show" and facts that are "granted". A
definition has a thing "to build" and things "given". The page of a
definition never says proof, show, claim or step. The header says what the
declaration is, in the reader's words with the Lean word beside it:
"Definition" (`def`), "A type and its forms" (`inductive`), "A record"
(`structure`), "Gives … the structure …" (`instance`), "Example"
(`example`).

Given things are the ones the declaration itself names. Section variables
it does not use are not listed.

## A function given by cases

The definition is a table. One line per case, in Lean's order: the form
the argument takes, an arrow, the result.

```
Definition  reverse : List α → List α                      def
    []        ⟼   []
    a :: as   ⟼   reverse as ++ [a]
                   ●
```

- The forms on the left are the same things as the cells of an induction
  on that type (`induction.md`), drawn the same way. A newcomer who has
  seen one has seen the other.
- **Where the function calls itself**, the call is marked the way a granted
  claim is marked in an induction: the function at a smaller place. Here
  `reverse as`, under it the dot, and its card says "`reverse` at `as`,
  which is part of `a :: as`". That is all recursion is, and it is the same
  picture as the induction hypothesis because it is the same thing.
- New things a form brings (`a`, `as`) get their types on pointing, as
  everywhere.
- A result that is long is a formula box and breaks by the rules of
  `polish.md`.
- Several arguments matched at once: one column per argument on the left.
- A case Lean accepts as impossible is drawn as struck out, with Lean's
  word.

Under the table, one line when Lean had to be told why the calls end
(`termination_by`, `decreasing_by`): the measure in Lean's text, and the
proof of it as ordinary rows. When Lean found it alone (the call is on a
part of the argument) the line says so in five words.

**The card of a function is its table.** Wherever `reverse` appears in a
proof, pointing at it shows the type and the rules. A rewrite with a
function's name (`rw [reverse]`) shows which rule was used, lit in the
card. This closes the gap the reading test found between "rewrite with
`reverse`" and what `reverse` is.

## A definition given by one expression

The header, the given things, and the expression in a formula box, typeset
when the lens is on. If the expression has structure worth rows (it takes
arguments, splits, names things with `let`), the rows are the ones a
term-mode proof gets today, with the words of building.

## A type and its forms

```
A type and its forms  BinTree                               inductive
    empty
    node  ▢ ▢          BinTree, BinTree  ●●
```

- One line per constructor: its name as Lean has it, its arguments as
  slots with their types. A slot has a name only when the Lean gives it one;
  the reader invents none.
- An argument of the type itself is marked with the dot: a `BinTree` inside
  a `BinTree`. That mark is where induction on this type gets its granted
  claims, and where a function on it may call itself.
- A constructor with conditions (a proof among its arguments) shows the
  condition as a tag, as conditions are shown in a case of an induction.
- Lean's own additions (the recursor, the `below` and `brecOn` helpers) are
  not listed as declarations on the file's page. They are behind one line:
  "Lean adds 4 things for this type".
- For a type with a notation (`[]`, `a :: as`), the notation leads and the
  constructor's name follows small.

The card of a type is this list. Pointing at `List α` in any formula shows
"one of: `[]`, `a :: as`".

## A record

Fields in two groups under one header: **data** (what an inhabitant holds)
and **laws** (what must be proved about it), because a field that is a
proposition is a different kind of thing from one that is a number. Each
field: name, type, and its default when it has one. What the record extends
is a line of name chips at the top, and inherited fields are listed after
the record's own, paler.

## Giving a type a structure

"Gives `V n` the structure `DecidableEq`", then each field as it is
filled: data fields as expressions, law fields as proofs with ordinary rows
("to show", "granted": these are proofs). An instance built by induction
uses the induction picture with "to build" and "built".

## An example

A theorem without a name. Header "Example", then exactly a theorem's page.
In a book's file, where an example is an exercise or its solution, the
existing words for that stay.

## On the file's page and from far away

A file's page lists declarations in order. Each kind gets its own small
sign in the margin, so that the shape of a file (three definitions, a
type, then nine theorems about them) can be seen without reading. The
threads from a theorem to the definitions it stands on already exist; a
definition's line shows how many proofs in the file use it.

## What it needs from Lean

To check against the data before building; what is missing becomes an
extractor round.

- For a definition by cases: the alternatives in order, each with its
  patterns (text with typed pieces), the new variables, the result (text
  with terms), and the places in the result where the function calls
  itself, with the argument of each call. Whether Lean proved the calls end
  by structure or by a given measure, and the measure.
- For an inductive type: its constructors in order (today they are separate
  declarations with binders; the link from the type to them must be
  explicit), which arguments are of the type itself, the notation of each
  constructor if it has one, and the list of what Lean added.
- For a record: fields in order with data or law, defaults, parents.
- For an instance: the class, the type, and each field's value.
- For every declaration: the variables it really takes, apart from the ones
  merely in scope.

## Acceptance

- `MyListSpace3.reverse`: the two-line table; the dot under `reverse as`;
  no word of proof on the page; one given thing (`α`).
- On `reverse_append`, pointing at `reverse` shows the table; the rewrite
  with `reverse` in the `cons` chain lights the second rule.
- `BinTree`: two forms; the dots on the two slots of `node`.
- The Königsberg file's `Verts`: four forms, no arguments.
- An instance from `Sensitivity`. A record, from the first file on the
  shelf that has one.
- The stand-in reader of the reading test, on `reverse`, can say what
  `reverse [1, 2, 3]` is and why, from the page.

## A notation declared after its type (decided 2026-12-04)

`inductive Le3 … | refl (n : ℕ) : Le3 n n`, and on the next line
`infix " ≼ " => Le3`. The usual order in Lean: the notation cannot exist
before the type does. Every statement is printed in the scope of its own
declaration, so on the type's page the constructors read `Le3 n n`, as the
author wrote them, and every later theorem reads `n ≼ m`. (Until the
extractor's round 9a they were printed with whatever was in force at the
end of the file, which showed `n ≼ n` where the author could not have
written it.)

A newcomer must not meet `≼` two declarations later without having been
told. The type's page says, under its name, "also written `n ≼ m`, from
line 35 on", with the notation's own line one press away. This needs one
thing from the data that is not there yet: which declaration a notation
command stands for. Asked of the extractor; until it is there the line is
not shown, and the notation's own row on the file's page is the only
place that says it.

## Not in this

- Running a function on values ("try it": `reverse [1, 2, 3]` step by
  step). It is the natural next thing after the table and belongs with
  "try it with values".
- `do` blocks and programs with effects.
- Syntax and macro definitions (`notation`, `macro`): shown as their Lean
  text with the header "Notation".
