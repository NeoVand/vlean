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
"Definition" (`def`), "A type and its forms" (`inductive`), "A statement
and its rules" (an `inductive` whose values are proofs), "A record"
(`structure`), "Gives … the structure …" (`instance`), "Example"
(`example`), "Notation" (`notation`, `infix` and their kin).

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

### What Lean now gives (the extractor's round 9b, accepted 2026-12-04)

Checked here: the extractor's checker passes on all 39 files; against the
round before, nothing changed outside the places named below; one real
example of each read by eye.

- A notation's own symbols and the declaration it stands for (`≼` is
  `Le3`). Nine on the shelf; one cannot be resolved, because its right side
  is itself a notation, and says nothing.
- For every argument, whether its name is the author's or Lean's. One
  test, used everywhere a name might be shown.
- A form printed twice, with and without notation. They differ exactly
  where there is a notation to show. A record's braces count:
  `{ x := x, y := y }` is how a `Point` is written.
- Whether an inductive's values are proofs.
- Every `#` command with the term it asks about, the names in it, and the
  messages Lean answered with (60 on the shelf; the book asks in batches of
  2 to 15).
- Every pattern of a definition by cases as Lean read it, so that
  `a :: as` is known to be `List.cons` (181 on the shelf, none missing).
- Which universe names the author wrote. Of 94 on the shelf, 6. The other
  88 are names like `u_1` that Lean made up for `Type*`.

**A universe the author left open is drawn open.** `{α : Type*}` comes
back from Lean as `α : Type u_1`, and a newcomer meets `u_1` as if it
meant something. Where an argument's printed type is exactly `Type u` or
`Sort u` and the author did not write `u`, the reader shows `Type*` or
`Sort*`, which is what the author wrote and what Mathlib's readers know.
Its card gives Lean's name. Inside a larger formula nothing is touched.

Still missing, for a later round: a helper defined with `where` has no
table of its own; a call written through `<|` is not marked as the
definition using itself; whether an instance's name is the author's.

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

## Decided on seeing the first pages (2026-12-04)

The pages were built and looked at on a test file with one of each kind
(`spike/Bench/Kinds.lean`) and on the book's section on inductive types.
Six things the note had not said.

**What an instance needs is shown.** `instance [Size α] : Size (List α)`
gives lists a size because their elements have one. That argument is the
content of the declaration. On the page of an instance, a definition, a
type or a record, every instance argument stands in the "given" line, in
Lean's text and Lean's order: "given `α : Type`, `[Size α]`". Its name is
shown only when the author wrote one. (On a theorem's statement such an
argument is a condition when it is a proposition, and counted otherwise;
whether the count should become the same list is open.)

**Given, and taken.** What a type is given has a name its forms speak of:
`Tree α` is given `α`. Its other arguments are places each form or rule
fills in its own way. `Le3 : ℕ → ℕ → Prop` is given nothing and takes two
numbers: the page says "takes `ℕ`, `ℕ`", each in Lean's text and order,
with no name invented. Which is which is told by the name. An argument the
author named is given; one Lean had to name is taken. Lean's own count of
parameters is not what decides: for `Le3` Lean finds that every rule
leaves the first number alone and quietly makes it a parameter, and a page
saying "given `ℕ`, takes `ℕ`" would report that, not the declaration. The
words parameter and index are not on the page.

**A statement and its rules.** An inductive whose values are proofs
(its sort is `Prop`) is not "a type and its forms". `Le3 n m` is a
statement, and `refl` and `step` are the only rules that prove it. The
header is "A statement and its rules", the count reads "2 rules". The
picture is the same list; the dot under an argument of the same family
means "a proof of this statement, granted", which is exactly what an
induction on it grants.

**A notation is its own text.** Lean names a notation with a made-up name
(`«term_≼_»`). The reader never shows it. Wherever the declaration is
named, on the file's page, in the links to the previous and next
declaration, on its own page, it is the text of its command
(`infix:50 " ≼ " => Le3`), in the mono face, under the header "Notation".

**"Written" only for a real notation.** A form's line says "written
`a :: as`" when Lean prints the form another way than the plain
application. Lean's dot form of the same application
(`left.node value right`) is not a notation and is not shown. Until the
data says which it is, the reader compares the printed text with the two
plain spellings and shows "written" only when it is neither.

**A definition left open says so.** The book's exercise file has
`def reverse : List α → List α := sorry`. Its page showed that line under
the plain header "Definition". What Lean did not check is never drawn as
done: a declaration the data marks as resting on `sorry` carries the mark
and words an exercise carries on a theorem's page, with the link to the
book's solution, and its card in a proof says the same in one line.

## Beside the declaration: "In this file"

On a proof's page the right half holds the board: what is known at the
chosen step. A definition has no steps, and its page was one narrow column
with half the screen empty. What a reader wants next from a definition is
what the code leaves out: what it is made of, and what is done with it.
The file already tells both, and the reader's model of a file already
holds them (which later declarations mention a definition, and whether in
their statement or only in their proof).

The right half of the page, from 1100 px up, and under the declaration
below that, is headed "In this file" and holds up to five short lists, in
this order. A list with nothing in it is not drawn.

| List | What is in it |
|---|---|
| Built from | the file's own declarations this one mentions, as names with their cards |
| Defined with it | later definitions whose type mentions it (for a type: the functions on it) |
| Its structures | for a type: the instances given to it, by class name ("Size", "DecidableEq, derived"). For a class: the types given it |
| Facts about it | later theorems whose statement mentions it: sign, name, statement, each a link |
| Also used in | later declarations that mention it only in a proof or body: names |

- The heading says "in this file" because that is all the data knows. A
  library has many more facts about `Nat.Prime` than one file; the page
  does not pretend otherwise.
- A list longer than five shows five and "show N more", as the board does.
  The count stands in the list's heading.
- A statement in "Facts about it" is the theorem's statement as the file's
  page draws it, breaking by the rules of `polish.md`, never cut.
- When nothing later mentions the declaration: one line, "Nothing later in
  this file mentions it", the same sentence a result gets.
- This is the mathematician's "where is it used" for a definition, in no
  action at all.

Not here yet: trying the definition on values. That belongs with running
Lean for the reader.

## Questions to Lean (`#check`, `#eval`, `#print`)

A line that begins with `#` is the author asking Lean something and Lean
answering. It proves nothing and defines nothing, and in a book it is half
the teaching: a section opens with `#check le_trans` so that the reader has
seen the lemma before the first example uses it. Counted on the shelf:
fifty-six such lines in the eleven sections of the book, none in the
fifteen famous proofs. Until now the reader left them out.

**A question is a row of the file's page**, in its place in the source:

```
?  QUESTION   le_trans                 a ≤ b → b ≤ c → a ≤ c        #check   line 12
?  QUESTION   sumTo 4                  10                           #eval    line 30
```

- Left, what was asked, in Lean's text with its names as names (each has
  its card). Right of it, Lean's answer, exactly the message Lean gave,
  drawn as a formula when it is one. The Lean word (`#check`, `#eval`)
  stands where every row's Lean word stands.
- For `#check name` the answer repeats the name ("le_trans : …"); the row
  shows the name once and the statement after it.
- **Several in a row are one group**, folded in the outline: "7 questions:
  `le_refl`, `le_trans`, `lt_of_le_of_lt`, …", opened by a press. The book
  asks in batches, and seven rows that each say one lemma would bury the
  examples they prepare.
- A question about a name is where that name is introduced to this file's
  reader. The threads may start there: a later proof that uses `le_trans`
  can point back to the row that showed it. To try once the rows exist; it
  is not promised.
- The sign answers for itself where it stands: "`#check` asks Lean what
  kind of thing this is. `#eval` asks for its value. `#print` asks how it
  was defined."

**On a definition's page**, the questions of the file that try it are a
sixth list of "In this file", before "Facts about it": "Tried: `sumTo 4`
gives `10`". It is the nearest thing to running the function that a
read-only page has, and it is the author's own example.

**A question has no page of its own.** Its row is all of it.

What it needs from Lean: which message answers which command, and the
names in the command as names. Asked of the extractor (round 9b). Nothing
is built before that data is in.

## Decided on seeing round 9b on the page (2026-12-04, evening)

The pages now read the new data: a form's card comes from the pattern's own
term, "whose name" is Lean's flag, "written" appears only where the two
printings differ, and Le3's page says "also written with ≼, from line 35
on". Three things showed on the first pictures.

**A place is not said twice.** The card for `conj A B` read "the form
`PropForm.conj`: A A, B B", and for `n + 1` "`Nat.succ`: n n": the place's
name, then the value in it, which are the same word. When the author's name
for a place and the value in it are the same text, it stands once. When
they differ, both stand. When the name is Lean's, only the value.

**A card lists what its own pattern brings.** The card of `conj A B` also
listed `v`, which the second argument's pattern brings. Under "new here" a
pattern's card names what is bound inside that pattern and nothing else.

**A notation for a declaration is said once.** On Le3 the notation stood
under the name and again under "Also used in". Where a notation is for the
declaration itself, the line under the name is its place. Tree's notation
is for one of its forms, so there the column is the only place and it
stays.

Seen and left for the next reading test: a record's "written
{ x := x, y := y }" is Lean's own printing and true, but a newcomer may
read `x := x` as saying nothing. A literal pattern (`0`) has no card,
because the data gives it no form.

## Not in this

- Running a function on values ("try it": `reverse [1, 2, 3]` step by
  step). It is the natural next thing after the table and belongs with
  "try it with values".
- `do` blocks and programs with effects.
- Syntax and macro definitions (`notation`, `macro`): shown as their Lean
  text with the header "Notation".
