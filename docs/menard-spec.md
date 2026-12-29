# Menard — Language Specification

A small, statically typed language that compiles to LLVM bitcode, with first-class closures, explicit type parameters, and a precise garbage collector. The compiler is written in Menard. A reference interpreter runs that compiler, and the native binary built from its output compiles the same source again. The two executions emit byte-identical bitcode.

> *Menard did not want to write another Quixote, which is easy. He wanted to write the Quixote: to arrive, by a separate and independent act of authorship, at a text word for word identical to Cervantes'.*
> — the argument of Borges' *Pierre Menard, Author of the Quixote*, paraphrased

That is the compiler's fixed point. There is one compiler, written once. It is executed by two routes, and both, given the compiler's own source, emit the same bytes. The guide to writing Menard is [guide.md](guide.md). This document is the rules.

---

## 0. Executive summary

Menard is a language small enough to keep in one person's head, expressive enough to be pleasant to write, and able to compile itself.

The frontend is the surface in [syntax.md](syntax.md). Type parameters are declared, never inferred: top-level and explicit-parameter local functions generalize; ordinary local lets do not. The syntax is closed: no macros. There is one integer type and one float type. The emitter is naive on purpose, and LLVM does the optimisation. Closures and the collector are part of the language, each behind a narrow interface. The compiler is written only in Menard. The reference interpreter runs it; the native binary linked from its output compiles the same source. `bc0 == bc1`.

That comparison shows the two executions agree. [§2.14](#214-what-the-bootstrap-gate-proves-and-what-it-does-not) says what it does not show: a deterministically wrong compiler passes it every time. The interpreter, a separate implementation, is the correctness oracle.

---

## 1. Project intention

### 1.1 What Menard is

- A language for writing programs: closures, heap data, records and variants with type parameters, exhaustive matching, a standard library, and diagnostics with source spans.
- A self-hosting compiler: the Menard compiler is written in Menard and compiles itself to LLVM bitcode. It is the only compiler. The reference interpreter runs it, and the native binary takes over from there.
- A build tool written in the language (`mn`, §2.15): emit bitcode, invoke the C toolchain, link the runtime, produce a binary.
- Aimed at the same *class* of programs as Go, Deno, and Bun — tools, network services, and libraries in Menard — while keeping agreement (`bc0 == bc1`) as the load-bearing claim.
- Small on purpose. Finishability is the constraint that chose this shape. A feature that would double the backend, and that self-hosting does not need, stays out.
- Not a general-purpose systems language. The host seam is a small OS / runtime ABI (`mn_*`); capability grows in the Platform API (`stdlib/`) written in Menard.

### 1.2 Success criteria

All eight hold, and each is testable.

**Agreement — proven by the bootstrap gate:**

1. The compiler compiles itself identically by both routes: the IR emitted by **stage0** (the compiler running on the interpreter) and by **stage1** (the native binary built from stage0's IR) is **byte-identical** — `bc0 == bc1` — and consequently `stage1` and `stage2` are byte-identical binaries (§3.5). Proof: `Makefile::check-fixed-point`.
2. The determinism obligations of §2.11 hold, and are checked in CI rather than asserted in prose. Proof: `tests/phase2/determinism.test.ts::O: map keys are sorted, not insertion order`; `tests/phase2/determinism.test.ts::I: an absolute path and an alias name are absent from bitcode`; `tests/phase2/determinism.test.ts::T: one float spelling per bit pattern, and -0.0 stays distinct`; `tests/phase2/determinism.test.ts::A: overflow wraps and division by zero panics`; `tests/phase2/determinism.test.ts::B: extern is confined to seam modules or /ffi/ trees`; `tests/phase2/determinism.test.ts::S: the hash mix is a source constant`.
3. The **artifact the installed Menard driver produces is byte-identical to the artifact the staged stage1 compiler produces** for the same source (§2.15). `make check-fixed-point` builds `examples/loop-sum.mnd` with `./mn` and with `$(BUILD_DIR)/fp/stage1` and compares the two files byte for byte. Proof: `Makefile::check-fixed-point`.

**Correctness — proven by the oracle and the test suite, not by the gate:**

4. The **reference interpreter** agrees with the compiled program on the corpus: every corpus program produces the same output when interpreted as when compiled by stage0 and by stage1. Stage2 is byte-identical to stage1, so it is the same compiler. Proof: `tests/corpus/oracle.test.ts::interpreter, stage0 bitcode, and stage1 bitcode agree`.
5. Programs using closures, type-parametric records and variants, GC'd heap objects, exhaustive `match` and the standard library run correctly. Proof: `tests/phase2/language-forms.test.ts::accepts a recursive record, a named pattern, and a multi-value match`.
6. The collector is **precise** (no conservative scanning) and a stress corpus runs in bounded memory. Proof: `tests/gc-stress/bound.test.ts::major collections retain a bounded live set`.

**Project hygiene:**

7. A clean checkout bootstraps with one command, `make bootstrap`, from **source alone**: Bun and the pinned LLVM toolchain are the only prerequisites, and no pre-built compiler binary is committed or downloaded. Proof: `tests/docs/spec-conformance.test.ts::bootstrap builds mn from source without a committed or downloaded compiler binary`; `tests/docs/contributing.test.ts::every command in CONTRIBUTING resolves to a live Makefile target, CLI mode or CI step`.
8. All parse and type errors report a source span. Proof: `tests/docs/spec-conformance.test.ts::every negative fixture diagnostic carries a source span`; `tests/unit/diagnostic/catalogue.test.ts::sample spans are not the universal placeholder 0/1`.

### 1.3 Non-goals

Menard separates what it deliberately admits from what it refuses permanently. The
following capabilities are **admitted and part of the language or library**; none
is a non-goal:

- **Cooperative concurrency** — tasks, structured cancellation, parking,
  bounded mailboxes, actors, and supervisors (`std/task`, `std/actor`,
  `std/sched`, `std/supervisor`). The concurrency model is single-threaded
  cooperative scheduling, not OS threads.
- **Network and TLS** — `std/net` and `std/http`, with **OpenSSL** linkage
  (`-lssl -lcrypto`), certificate verification by default and SNI. The seam is
  native-only; the interpreter returns `Err(Unsupported)` (CONC-03, CONC-10).
- **`defer`** — block-scoped LIFO cleanup on structured exits (LANG-15).
- **Local explicit-parameter functions** — `let f[a](x: a) -> a = x` generalizes;
  ordinary local `let`s remain monomorphic (LANG-11).
- **Evaluation** — `mn eval` evaluates one expression in a module context and
  `mn repl` is a Menard-driven interactive mode over the same evaluator; both
  reuse the compiler front end and need no TypeScript interpreter.
- **Test runner ergonomics** — `mn test` discovers `@test` and `@test-native`
  cases and supports `--filter`, `--list`, `--failed`, `--json`, `--seed`,
  `--shuffle`, `--native-only`, and `--timeout`; seeded generative tests use
  pure-Menard `std/random` (LIB-13).
- **Foreign FFI at a named boundary** — non-`mn_*` `extern` declarations live
  only in modules under `/ffi/` (for example OpenSSL wrappers and the SQLite
  proving ground), and ambient `mn_*` calls live only in the seam modules
  `sys`, `io`, `fs`, `proc`, `time`, `sched`, and `net` (§2.7). There is no
  general-purpose FFI outside those two boundaries.

**Refused permanently.** These are closed; each is an attractive detour that the
language is better for having declined:

- **Macros** and user-defined syntax (§2.9).
- **OS threads and multicore execution** — the compiler and collector are
  single-threaded by design; concurrency is cooperative.
- **A package manager or package registry** — dependencies are plain source
  imports; there is no registry client or version solver.
- **Inferred generics** — Hindley–Milner inference and implicit
  let-generalization; type parameters are declared, never inferred (§2.3).
- **Higher-kinded type parameters**, **type classes**, ad-hoc overloading,
  **effect systems**, subtyping, row polymorphism, structural union types, and
  classes or inheritance.
- **Exceptions**, finalizers, and weak references.
- **`null`** (§2.10), **additional integer types**, **a `Byte` type**,
  **unboxed fields**, **general mutable arrays**, and **debug text as a value**
  (§2.16).
- **`self-hosting the runtime`** and **a second compiler** in any other language
  (§3.5).
- **Shell-string command execution, `fork`, signal handling, child timeouts on
  the public process API, per-spawn environment or working directory, and
  streaming child I/O** (§2.15). Process execution is argv-vector only; the test
  runner's own per-case deadline is part of the harness, not a general
  process-control surface.
- **A general FFI beyond the seam modules and `/ffi/`** — the closed list above
  is the whole foreign boundary.

Every refusal in the second list is a permanent boundary; the accepted
capabilities in the first list are part of the language or library and are
covered by the conformance map ([spec-conformance.md](spec-conformance.md)).

### 1.4 Guiding principle

> Every feature must be payable by one implementer. If a feature doubles backend work without being required for the language as it stands, it waits.

**Specified, not implemented.** None of these is required to compile the compiler or to write the programs in `examples/`:

- `Arr`, and `arr-new` / `arr-length` / `arr-nth` (§2.8.2)
- `map-entries` (§2.8.2). `Map.keys` returns that same order, and `Map.to-list` returns the entries as pairs
- the library function `find-on-path` (§2.8.3)

---

## 2. The language

### 2.1 Lexical syntax

Lexical syntax, layout, and the concrete forms of declarations and expressions
are specified in [`syntax.md`](syntax.md). `;` begins a line comment. A file
may open with a `#!` line, and that line is ignored. Binary
operators require whitespace on both sides, so `a-b` stays one identifier.
Indentation is significant for `if` continuations and for `match` and `type`
arms. There are no macros.

The surface lowers into the core forms in [syntax.md §8](syntax.md#8-lowering)
before desugaring. That lowering is the contract this specification's later
sections describe.

Source files use the extension **`.mnd`**.

**Casing is enforced, not conventional:**

| Kind | Case | Examples |
|---|---|---|
| Type constructor, variant constructor | **Upper** initial | `Int`, `List`, `Tree`, `(Leaf x)`, `StringBuffer` |
| Value, function, field, module path | **lower** initial | `fst`, `parse-expr`, `map`, `and` |
| Type variable | **lower** initial | `[a]`, `[k v]` |

The check lives in the parser and the typer, not the lexer: whether `Foo` is a
type or a constructor is decided by the form it appears in, and the lexer cannot
know. The rule costs nothing at runtime — types are erased — and it catches
`Int`/`int` transpositions, which are otherwise silent name-resolution errors.
It also makes signatures readable at a glance: lowercase names inside a type
expression are type variables.

**Identifier characters, and the `!` hygiene rule.** `!` is a legal identifier
character — `set!` requires it — but it may appear **only as the final
character**. `Buf.append!` is fine; `a!b` is a lexical error. This is hygiene, not
semantics: see §2.15 for the one thing a trailing `!` means.

### 2.2 Values, representation and arithmetic

Every value occupies **one 64-bit word**. Representation is uniform, which is
what makes generic user code, the collector and the emitter all tractable.

| Kind | Shape | Notes |
|---|---|---|
| `Int` | tagged immediate | **63-bit signed** |
| `Bool`, `Char`, `Unit` | tagged immediate | |
| `Float` | `bytes`: header + 8-byte f64 payload | boxed; **static** when a literal |
| `Sym` | pointer to a `bytes` object holding the name bytes | always **static**, interned by name |
| `Str` | `bytes`: header + byte length + bytes | **static** when a literal |
| record | `ordinary`: header + word-sized fields | heap |
| variant | `ordinary`: header + word-sized payload slots | **header-only when nullary, and then static** |
| `Ref` | `ordinary`: header + one slot | heap |
| `StringBuffer` | `ordinary`: header + byte-object pointer + length + capacity | heap |
| `Fn` | `closure`: header + code pointer + environment pointer | heap |

#### The representation invariants

Four global invariants hold for every value in every Menard program. They are
what allow the collector to work without per-type field maps (§4.3), so they are
load-bearing rather than conventional:

1. **Every immediate is odd.** The tag bit is the low bit, set for immediates.
2. **Every object is even and 8-byte aligned** — heap objects and static objects
   alike. The allocator returns nothing less aligned than 8, and every static
   object is emitted with `align 8`. A slot may hold either, and the collector's
   "even, non-zero" test must see one as even.
3. **The empty word — 0 — is the only even word that is not the address of an
   object or a function.** Address 0 is never a heap object and never a static
   one, so neither the allocator nor the emitter can produce it. It is **not a
   Menard value**: it is never printed, never compared, never returned by any
   operation, and no Menard program can construct it, observe it, or pass it
   anywhere. See below for what it is *for*.
4. **The only even words a slot may hold are** pointers into the heap, pointers
   to static objects, the empty word, and — in a closure's slot 0 only — a code
   pointer, which the collector skips by layout kind. **Byte payloads are not
   words in slots at all**: they are the bodies of `bytes`-kind objects, and the
   collector never reads them.

Invariants 1–4 are asserted in the heap-verify build. Violating any of them
produces a collector that frees live objects.

#### The empty word

**Menard has no `null`** (§2.10): absence is `(Maybe T)`, `deref` cannot fail,
no operation returns null, and the language therefore has no null-pointer
failure mode at all. So the empty word is **not a reference to anything** —
there is no null object for it to point at. It is the allocator's initialiser
and the collector's classification rule, and calling it "null" invites exactly
the mistake of thinking it is a value.

It exists for one reason, which has nothing to do with language semantics:
**partially-initialised and recycled memory must be safe to trace.**

The mechanism is unavoidable. A freshly allocated object is filled **field by
field**, and filling a field may itself allocate — `Cons(Leaf(1), Leaf(2))`
allocates the two leaves before it has finished the cons. So the collector can
run while an object has unwritten slots. Without a distinguished word, those
slots hold whatever was in that memory before: a **stale pointer** into a freed
object, or an **even non-pointer** such as a code pointer. Either is traced, and
either fails **silently and deterministically in every native build** — and the
interpreter, which has no heap, never exhibits it. That is precisely §2.14's
blind spot: the compiler's own run is unlikely to trip it in an output-affecting
way, so it is the class of bug the gate cannot be relied on to see.

With the empty word, the worst case is a wasted read.

The empty word is also a real slot. A `Map` child that is absent, and a slot
that has not been filled yet, are both `0`. Heap-verify does not forbid that.
It asserts that every scanned slot word is an immediate, the empty word, or an
aligned object of the declared layout kind. A misaligned pointer, a nursery
pointer after a collection, or a word that is none of those three is a panic.

#### 2.2.1 Objects: layout kind, location, and the static pool

Every object — heap or static — begins with a **shape pointer** to a static
descriptor. The descriptor holds the nominal type id, the **constructor tag**,
the object size, a **layout kind**, and a **location**.

**Layout kind** — how the collector reads the object:

| Kind | Slots | Collector rule |
|---|---|---|
| `ordinary` | word-sized fields | odd → skip; **empty word → skip**; even non-zero → trace |
| `closure` | code pointer, environment pointer, captured words | **skip slot 0**, then as `ordinary` |
| `bytes` | none — the payload is bytes, with the length in the header | scan nothing |

**Location** — where the object lives, an orthogonal bit:

| Location | Rule |
|---|---|
| heap | allocated by `mn_alloc`; traced; swept when unmarked |
| **static** | emitted into the program image, 8-byte aligned; never swept, never marked, never written; **a pointer to one is a leaf** |

**Two axes, not one.** Layout and location are independent questions, and an
enumeration that tried to answer both at once could not express the objects this
design needs. An interned symbol name is a `bytes` object that is also static —
one axis calls it "not a closure", the other calls it "not in the heap" — and a
`Str` literal is the same pair. The collector therefore asks two questions, each
with a one-line answer, rather than consulting a list of special cases.

**One descriptor per constructor.** The constructor tag lives in the descriptor,
not in the object, so **a nullary variant is header-only** — a single word. This
matters in a way it did not when variants carried an inline tag: for a
constructor with no payload, the tag word would be the object's *only* slot, and
its layout would decide whether the collector scanned it. Removing the word
removes the question, and saves a word on every variant object — which is every
`Ast` node.

**Accepted cost:** one extra load per `match` (header → descriptor → tag), which
LLVM usually hoists or folds. Traded for a word saved on every variant object and
the disappearance of the tag-word layout question.

**`Float` is a `bytes` object.** An f64 payload is arbitrary bits, and arbitrary
bits are very often an even, non-zero word: `1.0` is `0x3FF0000000000000`, `2.0`
is `0x4000000000000000`, `0.5` is `0x3FE0000000000000`. Under `ordinary` layout
each would be traced as a pointer to an object that does not exist — a crash, and
not a rare one. Invariant 4's rule that **byte payloads are not words in slots**
is exactly what makes this safe, and it is the same rule that already covers
`Str` and a `StringBuffer`'s backing store.

**The static pool.** The constants of the program:

- `Str` **literals**;
- `Float` **literals**;
- interned `Sym` names;
- **every nullary variant constructor** — `None`, and each payload-free
  constructor such as `Empty`, `NotFound`, `Permission`.

The last entry is worth stating generally. Because every value is one word and no
operation consults per-type metadata — types are erased — `Maybe Int` and
`Maybe Str` have identical layout, so **one static `None` serves every
instantiation**. No specialisation, no per-instantiation singletons.

**What the static pool buys is allocation deletion, not GC throughput.** `Str` is
not interned, so without this every *evaluation* of a literal allocates:
`String.concat("foo", x)` in a loop allocates `"foo"` on every iteration, and a
constructor constant is reallocated every time it is returned — which for `None`
is every failed lookup in `Map.lookup` and `arr-nth`. A compiler's most frequent
allocations are its constants, and static objects remove them entirely.

**Static-ness is invisible to the language.** No operation may distinguish a
static `Str` from a heap one, a literal from a computed value, or a static
nullary constructor from a freshly built one. There is no address comparison, no
`is-static`, and none may be added: the moment static-ness is observable it
becomes a semantic difference, and the interpreter — which has no static pool at
all — would stop agreeing with the compiled program. This invisibility is also
what makes deduplication safe.

**Deduplication and emission order are canonical.** Static objects are
**deduplicated by byte content** and **emitted sorted by byte content**. Both are
emitted bytes and therefore determinism obligations (§2.11): the pool is built by
the compiler, and the compiler runs both under the interpreter and natively, so
its order must not depend on any container's traversal order or any address. A
pool emitted in an order the two executions do not share would fail the gate with
no compiler bug behind it. Sorting is chosen because it is total, cheap, and
shrinks the image.

**Not in the descriptor: a GC field map.** With user type parameters (§2.3) a
static field map cannot exist — `Leaf` in a `(Tree Str)` holds a pointer the
collector must trace, and `Leaf` in a `(Tree Int)` holds an immediate it must
not. The collector decides by slot content and layout kind (§4.3), which is why
invariants 1–4 above are invariants.

**A pointer to a shape descriptor serves three purposes at once:** `match` gets
its tag, layout has exactly one source of truth, and the collector learns what to
skip and whether the object is its business.

**Fence.** No static object holds word slots. Everything in the static pool is
`bytes`-kind or a header-only `ordinary`, so the rule is satisfied by
construction. If a static object with word slots is ever wanted, the invariant *a
static object's slots hold only immediates, the empty word, or other static
objects* becomes required, and must be asserted in heap-verify.

#### Why `Int` is 63 bits, and why there is only one integer type

- **The machine word is already 64-bit.** Nothing needs "forcing" in the
  backend. The real question is how many of those 64 bits the *language's* `Int`
  may use.
- **The tag bit does three jobs.** It discriminates immediates from pointers for
  `match`, for generic user code, and — decisively — for the collector. It is not
  a spare bit.
- **A narrower `Int` buys nothing.** In this representation, `add` is one
  instruction regardless of nominal width. There is no performance argument for
  `Int32` in the *backend*; it would not be faster, only narrower. (The TS host
  is a different story — see §3.9 — but the interpreter's speed is a bootstrap
  and iteration cost, not a correctness property.)
- **A wider `Int` costs real money.** A full 64-bit value cannot sit beside a
  tag, so it requires either boxing (an allocation per arithmetic operation, and
  GC pressure) or abandoning the uniform representation — and abandoning it would
  break the invariants above, taking the collector's mechanism with it.
- **One integer type.** Providing `Int32` *and* `Int64` would force explicit
  conversions everywhere (there are no implicit conversions), duplicate the
  arithmetic paths in the typer and the emitter, and — most seriously — create a
  **second axis on which the interpreter and the backend can disagree**,
  doubling the class of fixed-point bugs.
- **Integer width and float boxing are one decision, not two.** The alternative
  to a tag bit is NaN-boxing, which unboxes `Float` but leaves only ~48 bits of
  payload — making `Int` *narrower*, not wider. For a compiler, integer width is
  worth more than float speed. Hence: 63-bit `Int`, boxed `Float`.
- **The same argument forbids a `Byte` type** (§2.3). A byte is a second integer
  type with the same conversion noise and the same second agreement axis, and
  the project pays for it in the typer, the predicates, the derive engine, the
  interpreter and the runtime — even though it would be free in the *representation*, since it
  fits the tag exactly as `Int` does. Being precise about where the cost lands
  is the point: representation-free, surface-expensive.

#### Arithmetic: which operations are free

The language's `Int` is arithmetic **modulo 2^63**, values written signed in
`[-2^62, 2^62 − 1]`. Overflow wraps; it never traps. The backend's tagged form is
`t(v) = (v << 1) | 1` held in an `i64`.

**`+` and `−` are free.** Both identities are exact in the tagged domain:

```
t(a) + t(b) − 1  ==  t(a + b)
t(a) − t(b) + 1  ==  t(a − b)
```

The tagged add is a plain `add i64` with no masking and no untagging. Note *why*
it works: `t` maps `Z/2⁶³` bijectively onto the odd residues mod `2⁶⁴`, and
odd + odd − 1 is odd, so the tagged result stays in the image. The wraparound
that appears is the machine's, and it is the wraparound the language specifies.

**Nothing else is free.** In particular, **multiplying two tagged words is
wrong.** `t(a)·t(b) = 4ab + 2a + 2b + 1`, which equals `2ab + 1` only when
`ab + a + b ≡ 0 (mod 2⁶³)` — true by accident on small operands, false in
general. A naive tagged multiply passes casual testing and fails on larger
values. The interpreter, which multiplies untagged bigints, would disagree with
it — but only on operands the compiler's own run never produces, and a compiler
multiplies small numbers. So it **passes the bootstrap gate**, deterministically,
every time. This is the single most dangerous arithmetic mistake available in
this design; see §2.14.

**The rule for every other operation** (`*`, `/`, `%`, `<<`, `>>`):

1. **untag** each operand — arithmetic shift right by 1;
2. perform the **native 64-bit operation**;
3. **reduce to 63 bits** (the same operation `BigInt.asIntN(63, …)` performs —
   sign-extend from bit 62);
4. **retag**.

No 128-bit intermediate is needed, and the reason is worth stating because the
obvious objection is wrong. The exact product of two 63-bit values needs up to
126 bits, but the *language* never asks for the exact product — it asks for the
product **mod 2^63**, which is determined entirely by the low bits, and those fit
in 64. Concretely: `mul i64` on the untagged operands yields the product mod
2^64, whose reduction mod 2^63 is exactly the required value, because `2^63`
divides `2^64`.

**Division and remainder are specified, not inherited.** They are **truncated
toward zero**, with the remainder taking the sign of the dividend. Division or
remainder by zero is a defined `panic`, not undefined behaviour — which matters
because LLVM's `sdiv` by zero *is* undefined, so the guard must be emitted
explicitly rather than relied on. The classic hardware trap for `INT64_MIN / −1`
cannot fire, because untagged operands are 63-bit and never reach `INT64_MIN`.
The interpreter and the backend implement this same convention; the TypeScript
host's `bigint` division already truncates toward zero, so the two agree by
default — but the agreement is required, not assumed.

**Integer arithmetic: the rules.** `Int` values are signed 63-bit integers in
`[-2^62, 2^62 − 1]`; `min-int` is `-4611686018427387904` and `max-int` is
`4611686018427387903`. Every operation below is normative, with its result
written out:

| Rule | Example | Result |
|---|---|---|
| Division truncates toward zero | `7 / 2`, `-7 / 2` | `3`, `-3` |
| Remainder takes the sign of the dividend | `-7 % 3`, `7 % -3` | `-1`, `1` |
| Overflow wraps modulo 2^63 | `max-int + 1`, `min-int - 1` | `min-int`, `max-int` |
| `min-int / -1` wraps | `min-int / -1` | `min-int` |
| `abs(min-int)` wraps | `abs(min-int)` | `min-int` |
| Division or remainder by zero panics | `1 / 0`, `1 % 0` | `path:line: panic: division by zero` |
| Float division by zero is a value | `f/(1.0, 0.0)`, `f/(-1.0, 0.0)`, `f/(0.0, 0.0)` | `inf`, `-inf`, `nan` |

The `min-int / -1` rule follows from the wrapping rule rather than from a trap:
the mathematical quotient `2^62` is not representable in 63 bits, and untagged
operands are 63-bit so the native `INT64_MIN / -1` trap is never reached. It
wraps to `min-int` in both back ends. Likewise `abs` is `if (n < 0) -> -n | n`
in `stdlib/basics.mnd`, so `abs(min-int)` is `min-int`. A division or remainder
by zero panic carries the source span as `path:line: panic: division by zero`.
`Float` division never panics: it produces the IEEE special values, whose one
canonical spelling (`nan`, `inf`, `-inf`) is §2.13's (LANG-02).
Zero is not special: `0 - 0 == 0`.

**Shifts are total.** The shift amount is taken as an unsigned 63-bit quantity;
if it is ≥ 63 the result is defined rather than undefined — `<<` yields 0, and
arithmetic `>>` yields 0 or −1 according to the sign of the left operand. This
rule is trivial to implement identically in the interpreter and the backend,
which is the point.

#### The host must not model the tag

The tag is a **backend representation detail**. The host (the reference
interpreter) models `Int` as an **untagged** bigint reduced to 63
bits, and never constructs, inspects or reasons about a tagged word. Applying
`BigInt.asIntN(63, …)` to a *tagged* value is a silent width bug; applying it to
an untagged value is correct. Keeping the tag out of the host entirely removes
the opportunity.

**Accepted costs:** `Int` range is 63-bit signed; `Float` is boxed; **fields are
never unboxed**. All three are acceptable because Menard is a self-hosting
language, not a systems language.

### 2.3 Types

Primitives: `Int Float Bool Char Str Sym Unit`.

Built-in compounds: `List T`, `Map K V`, `Maybe T`, `Result T E`, `Ref T`,
`Arr T n`.

Built-in reference type: `StringBuffer` (§2.8.2).

Flat products: `T1 * T2 * … * Tn` with `n ≥ 2`. `*` binds tighter than `->`.
Literals are `(e1, e2, …)`; `()` is `Unit`; `(e)` is grouping. Projection is
1-based (`e.1`…`e.n`). Tuple patterns appear in `match`, `let`, and parameters.
Multi-scrutinee `match (xs, ys)` stays allocation-free and is not a product
value. A value of type `a * b` is matched as one scrutinee:
`match (p) | (x, y) -> …`.

Nominal types, **with explicit type parameters**:

```
type Tree[a] =
  | Leaf(a)
  | Node(Tree a, Tree a)
  | Empty

record Env[v] {
  parent: Maybe (Env v)
  bindings: Map Str v
}
```

Rules:

- **Type parameters are declared with `[a]` and applied by juxtaposition
  (`Tree a`). A nested application is parenthesized (`List (Int * Str)`).**
  Square brackets declare; juxtaposition applies. This keeps the two readable
  at a glance.
- **Parameters are declared, never inferred.** A definition states its
  parameters; a *use site* needs no annotation and is solved by unification
  against the declared scheme. The rule is: top-level and explicit-parameter local functions generalize; ordinary local lets do not. An explicit-parameter local function
  `let f[a](x: a) -> a = x` binds the declared scheme and instantiates it on
  each use; an ordinary local `let f = fn (x) = x` is monomorphic. There is no
  implicit let-generalization and no Hindley–Milner inference. Local `let` obeys
  the value restriction: only syntactic values — never calls such as `ref([])` —
  may be generalized, so a `let`-bound `(Ref T)` can never become polymorphic.
- **Parameters range over types, not type constructors.** `[a]` is a type; there
  is no `[f]` that could be applied to an argument. No higher-kinded parameters.
- **No type classes, no ad-hoc overloading, no effect system.** `show`, the
  canonical order and equality are derived by the compiler (§2.12), never
  supplied by the user.
- **No subtyping and no row polymorphism.** A record's field set is exactly what
  it declares. `rec.fst` reads the field in declaration order. A positive int
  after `.` projects a product component. The same `.` with a name selects an
  export of `import path as Name`. Neither form is a method call.
- **Every `type` and `record` name in a module is registered before its fields
  or payloads are parsed.** A record may mention itself (`Env` above). Two
  declarations in one file may mention each other, in either order. A second
  definition of the same name is an error. Types are erased; this changes
  nothing in the backend.
- **Nullary constructors are values, not functions.** A constructor with no
  payload (`None`, `Red`, `Empty`) is a first-class value written as its bare
  name, with no parentheses; calling it as `None()` or `Red()` is
  `E_TYPE_NULLARY_CALL` (LANG-07). A constructor with a payload is applied in
  call syntax, `Some(1)`.
- Signatures on top-level `defn` are mandatory; `let` bindings and lambda
  parameters infer locally.
- **Expected function types propagate into unannotated lambda parameters.**
  Call-argument checking has two passes: non-lambda arguments are inferred and
  unified with the instantiated parameter types first, and deferred lambda
  arguments are then checked against the substituted expected `Fn` types. The
  same expected-type path checks a lambda body against its declared or expected
  return type, so a returned lambda inherits the outer return type. A lambda
  parameter's projection or tuple pattern uses the expected parameter type when
  known. Propagation is one call site deep after non-lambda arguments are
  solved; it does not reach a lambda passed through further higher-order calls,
  stored where no expected `Fn` type arrives, constrained only by an empty
  collection, or returned from an `if`/`match` branch. Projections inside an
  `if`/`match` body do use the parameter type fixed before the body is checked.
  When a projection's receiver is an unannotated lambda parameter whose type is
  still open, the checker emits `E_TYPE_AMBIGUOUS_LAMBDA` at the parameter span
  with message `lambda parameter <name> has no known type` and help
  `annotate parameter <name> with its record or product type`; the projection
  yields a fresh open type and a chained projection does not cascade another
  diagnostic. Annotated parameters, generic type parameters outside a lambda
  parameter, and known non-record/non-product receivers keep `E_TYPE_MISMATCH`.
- **No implicit conversions, no truthiness.** Conditions are `Bool`, always.
- `match` is exhaustiveness-checked. **Guarded arms do not count as coverage**
  and are documented as such.
- **Duplicate keys overwrite; last write wins.** Iteration order at the language
  level is defined **only through the derived canonical order** (§2.11.O), and
  `Map.keys` / `map-entries` return that order — so no Menard program can ever
  observe hash order. See the persistence rule below.
- **`(Map K V)` requires `K` orderable** (§2.12). This is stronger than "keys
  must be orderable to *show* the map", and deliberately so: it means a
  non-orderable key can never make iteration nondeterministic, and it removes the
  need for a separate equality-and-hash story for `Ref` and `Fn` keys.
- **Strings are raw bytes, and are never normalised.** Equality and order are
  both defined over that byte sequence, and nothing else. Menard performs no
  Unicode normalisation anywhere, at any point, for any purpose. This is a
  correctness rule, not an optimisation: if equality were normalisation-aware
  while order was byte-based, two strings could compare equal yet order
  differently, and map behaviour would depend on the spelling of a key.
- Every `Ast` node carries a `Span` (byte offsets) for diagnostics.

#### Immutability, and the two reference types

Values are immutable. There are exactly **two** exceptions, and they are
enumerated rather than described, because "immutable except X" is only checkable
if `X` is a closed list:

| Type | Semantics | `=` |
|---|---|---|
| `(Ref T)` | one mutable cell; `ref`/`deref`/`set!` | by **identity** |
| `StringBuffer` | a mutable byte buffer (§2.8.2) | by **identity** |

Both are **reference** types: passing one shares the cell, and mutating it
through one name is visible through another. Everything else — including `Map`,
which is the point of the persistence rule below — has **value** semantics.

Neither is **showable** nor **orderable**, which is what keeps mutable state out
of emitted output (§2.11.I). Both are **equatable**, by identity. Their contents
*are* inspectable while debugging, through a separate printer that cannot reach
output — §2.16.

#### `Str` is bytes; `Char` is a scalar value

These rules make byte-level I/O well defined:

- **A `Str` need not be valid UTF-8.** It is an arbitrary byte sequence; UTF-8
  is a *convention the library interprets*, never an invariant the type carries
  or the reader enforces. `read-file` can return anything, and the reader must
  be able to represent what it reads. (Consequence: `show` of a `Str` may itself
  produce invalid UTF-8, since it escapes only `\` and `"`.) **It may also
  contain NUL bytes**, which has one hard consequence at the OS boundary — see
  §2.15, where a NUL in an argument is an error rather than a truncation.
- **A string literal decodes a fixed set of escapes, then stores bytes.**
  The sequences are in [syntax.md](syntax.md) §1.4: `\\`, `\"`, `\n`, `\r`,
  `\t`, and `\u{` hex `}` for one Unicode scalar written as UTF-8 (one to six
  hex digits, `U+0000`–`U+10FFFF`, surrogates excluded). Any other byte
  between the quotes is stored as itself, so a literal can still hold a
  newline, a NUL, or invalid UTF-8. `$` is a byte. There is no interpolation.
  `show` (§2.13) still escapes only `\` and `"`.
- **`Char` is a Unicode *scalar value*** — a code point excluding the surrogate
  range `U+D800–U+DFFF`. A character literal is one scalar between `'` quotes
  (`'A'`, `'😀'`, or one escape `\n` `\r` `\t` `\'` `\\` `\u{` hex `}`); the
  spelling is in [syntax.md](syntax.md) §1.4. An unclosed `'name` is still a
  symbol. `Char.to-code(c) -> Int` returns its scalar value and
  `Char.from-code(n) -> Maybe Char` returns `Some` only for a valid scalar
  (`0`–`0x10FFFF`, excluding `0xD800`–`0xDFFF`). The `Char` predicates and case
  mappings in `std/char` are ASCII-only; `Char.to-upper('\u{E9}')` is
  `'\u{E9}'`, and no Unicode case table or normalisation is consulted.
- **UTF-8 text decoding and encoding are explicit, total-or-fallible, and
  scalar-based.** `String.from-char` and `String.from-chars` are **total**
  encoders; `String.chars(s) -> Result (List Char) Utf8Error` and
  `String.char-count(s) -> Result Int Utf8Error` are the **fallible** decoders.
  `Utf8Error` is the closed variant `InvalidByte(Int) | Truncated(Int)`:
  `InvalidByte(offset)` names the byte index of the first byte of the first
  ill-formed sequence (lone continuation `0x80`–`0xBF`, invalid lead `0xC0` /
  `0xC1` / `0xF5`–`0xFF`, missing or bad continuation, overlong encoding,
  surrogate, or value above `U+10FFFF`); `Truncated(offset)` names the lead-byte
  index when the input ends before the sequence is complete. A present invalid
  byte wins over truncation: `E0 80` is `InvalidByte(0)`, while `E0` and
  `E2 82` are `Truncated(0)`. `chars` and `char-count` share one strict
  validator and report the same error and byte offset; `char-count` scans
  without allocating a list, and `length` stays the byte length.
  `String.chars-replacing(s) -> List Char` is the total O(n) decoder: each
  ill-formed maximal subpart becomes one `U+FFFD` (WHATWG policy), and a failing
  continuation byte is re-examined as the start of the next sequence — `C2 41`
  is `[U+FFFD, 'A']`, `E2 82 41` is `[U+FFFD, 'A']`, `E0 80 80` and
  `ED A0 80` are three `U+FFFD` each, and truncated `E2 82` is one `U+FFFD`.
  `String.from-chars(cs)` encodes each scalar in order and matches
  `String.from-char` on every singleton. All four operations are O(n) and
  tail-recursive so large inputs do not grow the stack. None adds or strips a
  BOM (a BOM is an ordinary scalar), none normalises, combining marks are
  separate scalars, and no grapheme cluster segmentation exists.
- **There is no `Byte` type.** Bytes are `Int`s in a documented `0..255` range,
  reached through `String.byte`. The compiler's byte-critical paths — reader,
  hashing, I/O — are exactly the paths where a range assertion is a test. If
  readability is wanted, `alias Byte = Int` is free: nullary and transparent, so
  it guarantees nothing, but the display view (§2.3) will show `Byte` in
  diagnostics.
- **The reader is byte-oriented and never uses `Char`.** A `Char`-oriented
  reader could not represent invalid UTF-8, and would compute byte offsets
  wrongly on non-ASCII source — which would break spans, and spans are how every
  diagnostic is reported.

A `Str` **literal** is a static object rather than a heap allocation (§2.2.1).
The type is unchanged and the distinction is unobservable; it is a property of
where the bytes live.

#### The persistence rule for `Map`

`Map` is a **value**, in the same sense as `List`. That is not free, and it is
the one place where the runtime must do real data-structure work.

`Map.set` cannot mutate in place. If it did, then

```
let a = Map.empty()
let b = a
Map.set(a, "k", 1)     ; b would also change
```

would silently alias, and the language's central promise would be false for
exactly the data type the *compiler itself* uses most. Two honest options:

- **Structurally-shared persistent map** (ordered AVL tree) in the runtime,
  giving `O(log n)` updates with value semantics. **This is the specification.**
  Costed in §7, and it is implemented twice (§2.15 note). Key order is language
  `compare` (§2.12); every orderable type is a valid key.
- **Escape hatch, free of charge:** because `Ref` exists, the *prelude* can
  implement mutable scope chains as association lists behind a `Ref` when a
  program wants O(1) extension and does not care about persistence. The compiler
  may well do this for its own environment chains.

What is **not** permissible is leaving `Map` with reference semantics and calling
the language immutable. That is precisely the kind of "deterministic, both
routes agree, and wrong" defect §2.14 warns about: if the interpreter's `Map`
and the runtime's shared the mistake, the compiler would bootstrap perfectly
while aliasing its own symbol tables.

#### Type aliases

```
alias Ints = List Int
alias Env = Map Str Binding
alias Pass = (Ast, Env) -> Ast
```

An alias introduces **no new type** — only a spelling for an existing one.

| Rule | Why |
|---|---|
| **Fully transparent.** `alias A = B` is exactly `B`. | Otherwise it would be a nominal type, and user nominal types are declared only via `record` and `type`. |
| **Nullary — no parameters.** | An alias with parameters is a type-level lambda, and that is a type-level function, which is out. `alias IntTree = Tree Int` is fine. |
| **Cycles are errors.** `alias T = T` is rejected. Recursion through a nominal type is fine. | Eager expansion would diverge otherwise. |
| **Expanded before every semantic check**, including the showable/orderable/equatable predicates (§2.12) and type identity. | A predicate must not be able to disagree with itself depending on how a type was spelled. |
| **Never affects `show` output** (§2.13), which prints the underlying nominal name. | If an alias changed printed output, `show` would depend on how a type was spelled — and the interpreter, which prints runtime values with no record of that spelling, would disagree with the compiled program: a fixed-point failure caused by a *convenience* feature. |
| **Mangling uses the expanded type** (§2.7). | Two identical types under different aliases must mangle identically, or symbols duplicate or go missing. |

**Two views of every type.** The single rule that makes aliases safe is that a
type has a *canonical* face and a *display* face:

- **Canonical** — fully expanded, alias-free. Used for type identity,
  unification, mangling, the §2.12 predicates, the derive engine, and everything
  emitted. This is what keeps the fixed point safe.
- **Display** — retains alias names. Used **only** in compiler diagnostics.
  Never compared, never emitted.

The display rule is deliberately the cheapest deterministic one available:
**report the spelling the programmer wrote in the annotation, expanding one
level at a time as the diagnostic moves inward, preferring the current module's
own aliases.** It derives from source text rather than from a choice among
candidate aliases, so there is nothing to break a tie over.

Diagnostics are human-facing and outside the fixed point — the same line §2.14
draws — but they must still be *deterministic*, because §3.7's negative type
tests compare messages byte-for-byte. Hence a fixed rule rather than an ad-hoc
choice.

### 2.4 Control flow

**Everything is an expression.** `cond`, `if`, `match` and `loop` yield
values; a block and `while` exist for effect and yield the last expression,
or `Unit` for `while`. `cond` is the laid-out test. `if` is the inline
value, with a parenthesized test because that test has no newline to end it.

```
let sign(n: Int) -> Str =
  cond
    | n < 0 -> "negative"
    | n == 0 -> "zero"
    | else -> "positive"

let abs(n: Int) -> Int =
  if (n < 0) -> -n | n

let sum-to(n: Int) -> Int =
  loop (i = 0, acc = 0)
    if (i > n) -> acc | recur(i + 1, acc + i)

let tree-size[a](t: Tree a) -> Int =
  match (t)
    | Empty -> 0
    | Leaf(_) -> 1
    | Node(l, r) -> 1 + tree-size(l) + tree-size(r)

let count-down(n: Int) -> Unit = {
  let i = ref(n)
  while (deref(i) > 0) {
    print(deref(i))
    set!(i, deref(i) - 1)
  }
}

match (parse(src))
  | Ok(ast) -> emit(ast)
  | Err(e) -> print-error(e)
```

| Construct | Semantics | LLVM lowering |
|---|---|---|
| `let` | sequential bindings | `alloca` + `mem2reg` |
| block | sequence, yields last | straight-line stores |
| `if` | expression, `Bool` only | `br` + alloca, promoted to `phi` |
| `&&` / `\|\|` | short-circuit | `br` per operand |
| `loop` / `recur` | tail iteration, guaranteed TCO | basic blocks + `musttail` |
| `while` | sugar over `if` + `loop`, always yields `Unit` | same as `loop` |
| `match` | decision tree, exhaustive | `switch` on the descriptor's constructor tag; pointer compares for nullary cases; compares for `Str` |
| `return` | early exit from the enclosing function, running `defer` cleanups | `br` to unified exit block |
| `?` | postfix propagation of `None` / `Err` from the enclosing function | rewritten to a `match` whose failure arm is `return` |
| `??` | binary fallback; right side runs only on `None` / `Err` | rewritten to a `match` with the default in the missing arm |
| `defer` | block-scoped cleanup, LIFO on block exit | runtime `mn_task_defer_push` / `mn_task_defer_leave` |
| `panic` | terminal | runtime call + `unreachable` |

**`while`, `return`, and `recur` are normative.** The rules below are the
semantics both hosts implement; `tests/semantic/return.mnd` and the negative
`recur` fixture pin them.

- **`while (test) { body }` exists and is sugar.** It evaluates `test` before
  every iteration. If `test` is `true`, it evaluates `body` and starts the next
  iteration; if `test` is `false`, it yields `Unit`. It is exactly
  `loop () if (test) -> do { body; recur() } | ()` after desugaring, so its
  result is `Unit` and it cannot produce a value. Use `loop` when the iteration
  yields a value. The compiler itself uses `while`; it is not absent from the
  language. A `Ref` is the ordinary way to carry mutable state across
  iterations.
- **`return e` exits the enclosing function** with `e`'s value (or `Unit` when
  there is no argument), once. No expression after `return` in the same
  sequence, branch, or arm is evaluated. Before control reaches the caller, the
  `defer` cleanups of every block being exited run in LIFO order: the innermost
  defer runs first, then the next outer one. A `return` from a `loop`, a
  `match` arm, a block, or a nested function is the same early exit; it never
  merely produces a value that falls through to the rest of the sequence.
- **`recur` starts the nearest enclosing `loop` body again.** All `recur`
  arguments are evaluated first, in parallel. Before the loop bindings are
  rebound and the body starts from the top, the `defer` cleanups of every
  block the `recur` exits run in LIFO order, innermost first — the same rule
  as `return`; a `defer` in a block that encloses the `loop` does not run.
  `recur` remains guaranteed tail iteration: running those cleanups does not
  turn the iteration into a non-tail call. `recur` is legal **only in tail
  position** of its enclosing `loop` body. Tail position is the loop body
  itself, either arm of an `if`, every arm of a `match` or `cond`, and the last
  expression of a `do` block; it is not an operand, call argument, `let`
  initializer, an earlier expression in a `do` sequence, or the body of a
  `while` (which already has its own implicit `recur`). A `recur` anywhere else
  is rejected at typecheck time with `E_TYPE_RECUR_TAIL`, in both typers. A
  `recur` argument list must match the enclosing loop's binding count.

**`?` and `??` are normative.** The rules below are the semantics both hosts
implement; `tests/semantic/ques.mnd`, `tests/corpus/ques.mnd` and the negative
`?` fixtures pin them.

- **Surface and precedence.** `expr ?` is postfix unary and binds tighter than
  every infix operator, including `|>`; `x ?` needs whitespace before `?` and
  whitespace, end, or a delimiter after it. `expr ?? default` is binary,
  right-associative at precedence 0, and looser than `|>`; `??` needs
  whitespace on both sides. Thus `(f(x) ?) + 1` propagates `f(x)` before the
  addition, `(x |> f()) ?` propagates the pipe result, and
  `xs |> List.head() ?? 0` defaults the piped value. Both readers parse the
  surface forms to core `(? expr)` and `(?? expr default)`; both desugarers
  check arity (`?` one operand, `??` two) and leave the core forms for typing.
- **Typing `??`.** `??` supplies a default and has no return-type requirement.
  If the left operand is `Maybe a`, the expression has type `a`; if it is
  `Result a e`, the expression has type `a`; the right operand must unify
  with `a`. On `Err` the error payload is discarded, and the right operand is
  evaluated only on `None`/`Err`. An unconstrained left type variable binds to
  `Maybe a` with a fresh `a`. Any other left type is `E_TYPE_MISMATCH`
  (`expected a Maybe or Result, found ...`). `?` is not accepted as a
  defaulting form.
- **Typing `?`.** `?` requires the enclosing function's return type `rt`.
  If the operand is `Maybe p`, `rt` must be `Maybe r` with `p` and `r`
  unified (if `rt` is an unconstrained variable, unify it with the operand's
  `Maybe` type; if both are unconstrained, choose `Maybe` with fresh
  variables); the expression has type `p`, `Some(v)` yields `v`, and `None`
  early-returns `None` of type `rt`. If the operand is `Result p e`, `rt`
  must be `Result r e_ret` with `p` unified with `r` and the error types
  unified **exactly** (`e` with `e_ret`); there is no implicit error
  conversion. The expression has type `p`, `Ok(v)` yields `v`, and `Err(e)`
  early-returns `Err(e)` of type `rt`. A shape or error-type mismatch emits
  `E_TYPE_QUESTION_RETURN` with help naming `rt` and pointing at
  `Result.map-error` for a deliberate conversion. If `rt` is not a compatible
  `Maybe`/`Result` (including `Int`, `Unit`, `Bool`, an unresolved concrete
  return type, or `main`), `?` emits `E_TYPE_QUESTION_RETURN` on the `?`
  expression's span, with help like `this function returns Int; change its
  return type to Maybe or Result, or handle the value with ?? or match`. An
  operand that is neither `Maybe` nor `Result` (nor an unconstrained variable)
  is `E_TYPE_MISMATCH` (`expected a Maybe or Result, found ...`). The
  return-type context is saved and restored around every top-level `defn`
  body and every lambda, so `?` inside a loop, match arm, block, or nested
  function uses the innermost enclosing function and a nested function does
  not leak its return type to its caller.
- **Lowering.** The core forms survive desugaring and are expanded during the
  self-hosted typer's post-check rewrite. `?` on `Maybe` lowers to
  `(match lhs (Some b) b (None) (return None))`; `?` on `Result` lowers to
  `(match lhs (Ok b) b (Err b) (return (Err b)))` with a fresh hygienic
  binder. `??` lowers to `(match lhs (Some b) b (None) default)` for `Maybe`
  and `(match lhs (Ok b) b (Err _) default)` for `Result`; the default is in
  the missing/error arm only, so it is never evaluated on `Some`/`Ok`. The
  `return` uses LANG-12's unified exit and runs every exited `defer` cleanup
  LIFO; no new opcode, emitter special case, or runtime ABI symbol is added.
  A rejected `?` never reaches the emitter. The host interpreter evaluates
  `?` by propagating `None`/`Err(e)` through `unwindReturn` and `??` by
  evaluating the left once and the right only on failure, discarding `Err`'s
  payload.

```
let first-or-zero(xs: List Int) -> Int =
  match (List.head(xs))
    | Some(x) -> x
    | None -> 0

let first-or-fail(xs: List Int) -> Maybe Int {
  let head = List.head(xs) ?
  Some(head + 1)
}

let parsed-or-zero(s: Str) -> Int =
  Int.from-str(s) ?? 0

let parse-or-fail(s: Str) -> Result Int Str {
  let n = Result.from-maybe("not a number", Int.from-str(s)) ?
  Ok(n + 1)
}
```

In this example `List.head(xs) ?` propagates `None` from `first-or-fail`
instead of defaulting; `Int.from-str(s) ?? 0` is the explicit fallback; and
`Result.from-maybe("not a number", Int.from-str(s)) ?` propagates `Err(e)`
unchanged from `parse-or-fail`.

**No `break`, no `continue`.** `recur` is `continue`; not recurring is `break`;
`return` escapes. Two concepts instead of four.

**No exceptions** has a large backend payoff: no `invoke`, no landing pads, no
unwind tables, no personality function. Every call is a plain `call`.

`match` patterns supported: variant, literal (`Int`/`Str`/`Sym`), binding,
wildcard, nested, or-patterns, and `when` guards.

### 2.5 The complete special-form set

Because there are no macros (§2.9), **every piece of sugar lives in the
compiler**. The surface is the closed set in [`syntax.md`](syntax.md). After
lowering, the compiler sees this closed set of core heads:

```
defn  defrec  variant  alias  import  pub  extern
let   do      if       and     or
loop  recur   while    match   return  defer  panic
ref   deref   set!     quote   fn
?     ??
```

`while` and `&&` / `||` (lowered to `and` / `or`) are sugar over `if` and
`loop`, expanded during desugaring (before typing); `while` yields `Unit` and
is defined by the desugaring `loop () if (test) -> do body; recur() | ()` in
§2.4. `return` is the enclosing function's early exit and `recur` is the only
form that may recur to a `loop`; both are normative in §2.4. `recur` is valid
only in tail position of its enclosing `loop` body, and a non-tail `recur` is
`E_TYPE_RECUR_TAIL`.

**`defer` is normative.** `defer expr` is a statement inside a block. It does
not evaluate `expr` as a cleanup at registration; it registers `expr` as a
zero-argument thunk on the current block's defer stack. The rules below are
implemented by both hosts and pinned by `tests/semantic/return.mnd`,
`tests/defer/` and the negative top-level fixture.

- **Syntax and type.** `defer` is statement-only. A top-level `defer` is a
  reader parse error, `E_PARSE` with message `expected an expression`. The
  expression is typechecked when the statement is reached, but its value is
  discarded; any expression type is allowed and the statement yields `Unit`.
  A `defer` does not create a tail position: a `recur` inside its expression
  is `E_TYPE_RECUR_TAIL`.
- **Scope.** Each block has its own defer stack. Nested blocks have nested
  stacks; a `defer` in a `match` or `if` arm scopes to that arm's block; each
  iteration of a `loop` body is its own block instance. A `defer` registers
  only on the innermost enclosing block.
- **Order and exits.** A block's stack runs last-in-first-out — LIFO — when
  the block exits normally, when `return` exits it, and when `recur` exits the
  loop-body block(s). Cleanups run innermost block first, and before `return`
  reaches the caller or `recur` rebinds the loop bindings (after `recur`'s
  arguments are evaluated). Each cleanup that runs is removed from its stack,
  so it runs once. When the current task is cancelled — including while it is
  parked inside a block — the remaining cleanups of every active defer scope
  run in LIFO order.
- **Not on `panic` or `exit`.** `panic` and `exit` terminate the process
  without running any pending `defer` cleanup, in both hosts. If a cleanup
  itself panics, the panic propagates and later cleanups do not run.
- **Tail calls.** `recur` is still guaranteed tail iteration: the cleanups of
  the scopes it exits run before the loop bindings are rebound and control
  branches to the loop header, so iterating does not grow the stack. A `defer`
  in a block that encloses a `loop` is not run when the loop recurs; it runs
  when that outer block exits.

**Nullary constructors are values.** A variant constructor declared with no
payload (`None`, `Red`, `Empty`, `JsonNull`) is a first-class value spelled by
its bare name with no parentheses; the call form `None()` is
`E_TYPE_NULLARY_CALL`, not a valid constructor application (LANG-07). A
constructor with payload fields is applied in call syntax, `Some(1)` or
`Rgb(1, 2, 3)`, and constructor applications are exempt from the closure
arity limit (§2.6). Constructor patterns use the same bare spelling for
nullary constructors (`| None ->`, `| Red ->`).

`|>` is the same kind of
sugar: the right-hand side is a call, and the left-hand value is appended as
its last argument. `[e1, e2, …]` and `[]`
are sugar for a `Cons` / `Nil` chain, in expression position and in `match`
patterns. `{k => v, …}`, `{...m, …}`, and `{}` are sugar for `map-new`,
`map-set`, and, for a spread, one `let`/`loop` over `map-keys` and
`map-get`. Entries apply left to right and a later entry replaces the same
key. `expr ?` is postfix and `expr ?? default` is binary right-associative at
precedence 0; both are core forms `(? expr)` and `(?? expr default)` until
typechecking. The typer rewrites `?` to one `match` on `Maybe`
(`Some`/`None`) or `Result` (`Ok`/`Err(b)`) whose missing/error arm is
`return` — `(match lhs (Some b) b (None) (return None))` or
`(match lhs (Ok b) b (Err b) (return (Err b)))` — and `??` to the same
`match` with the default in the missing/`Err(_)` arm. The fallback runs only
on `None`/`Err` (its payload discarded), and the left side is evaluated once.
`?` binds tighter than every infix operator, including `|>`, while `??` binds
looser than `|>`.
`h :: t` is the same chain, associating to the right, in
expressions and in patterns. A bracket list on a `let`, `record`, or `type`
name is a type-parameter list and is not expanded. `h :: t` is the open list
pattern. `expr.field` lowers to a field slot. `import path as Name` binds
`Name` to that module's exports, and `Name.f` is a call of the export.

Infix `+`, `*`, `-`, `/`, and the calls `f+`, `f*`, `f-`, `f/`, and
`String.concat` lower to binary intrinsics, left-associative, so `a + b + c`
is the same as `(a + b) + c`. A one-argument call `f-(x)` is negation
(`f-(0.0, x)`); prefix `-` on a non-literal is the same negation for `Int`.
`/` and `f/` require at least two arguments. Comparisons of the same
operator chain, so `a < b < c` is `a < b && b < c` and each middle operand
is evaluated twice. A two-argument call is left as the binary intrinsic,
which is all the typer and the backend see.

A top-level `let` or an `extern` may end its parameter list with one rest
parameter. The parameter is last, and the type is a `List`:

```
let sum(...xs: List Int) -> Int =
  body
let join(sep: Str, ...parts: List Str) -> Str =
  body
```

Packing runs after desugaring and before typing, and the parameter inside
the body is an ordinary list. `sum(1, 2, 3)` packs `Cons(1, Cons(2, Cons(3, Nil())))`.
`sum()` packs `Nil()`. `sum(xs)` is still a one-element call, so a value
that is already a list is wrapped in another list. `...` before an argument
splices that list, and the spliced expression is evaluated once:

```
sum(...xs)           ; the elements of xs
sum(1, ...xs)        ; 1, then the elements of xs
sum(...xs, 1)        ; the elements of xs, then 1
sum(...xs, ...ys)
```

A splice that is not a suffix of the rest arguments is appended. A lambda
cannot take `...`. `...` that is not the last parameter, or whose type is
not written as a `List`, is `E_TYPE_REST`. A splice on a function with no
rest parameter, a splice in a fixed argument, or a bare `...` is
`E_TYPE_SPREAD`. This is compiler sugar over one list parameter, not a
macro and not a new special form. The `...` here is three ASCII dots, the
identifier `...`. It is not the documentation ellipsis used for `print`.

Note what is **not** here: `show`, `print`, `println`, `=`, `compare` and `dump`
are **compiler-known intrinsics** (§2.8.1), not special forms, because they are
type-directed rather than syntactic. **No process or OS operation is a special
form either** — `spawn` is an ordinary function over the host seam (§2.15).

**The trailing `!` is not a special form.** It is a naming convention with one
defined meaning (§2.15), it appears in no type, and the compiler does not check
it.

### 2.6 Closures

Standard closure conversion: every `fn` becomes a top-level function taking a
hidden environment pointer; free variables are copied into a heap environment
record at closure creation.

```
let adder(n: Int) -> (Int) -> Int =
  fn (m) = n + m
```

lowers to roughly:

```
adder_impl:
  %env = call ptr @mn_alloc(i64 16, ptr @shape_fn1)
  store i64 %n, ptr %env, 8
  %clo = call ptr @mn_alloc(i64 24, ptr @shape_closure)
  store ptr @adder_lam0, ptr %clo, 8     ; slot 0 = code. layout = closure
  store ptr %env,        ptr %clo, 16    ; slot 1 = environment (traced)
  ret ptr %clo

adder_lam0(ptr %env, i64 %m) -> i64:
  %n = load i64, ptr %env, 8
  ret i64 (add i64 %n, i64 %m)
```

**Slot 0 is a code pointer, and it is even.** The collector does not trace it —
the closure's layout kind tells it to skip slot 0 (§2.2.1). A collector that
trusted the tag bit alone would mark a `.text` address as a heap object.

**Immutability makes capture a copy** — no mutable cells, no synchronisation.
Mutation goes through `(Ref T)` or a `StringBuffer` (§2.8.2): capture the
reference by value, mutate the cell behind it.

`let rec` requires knot-tying: allocate the environment, then patch in the
self-reference.

No currying. Functions take a flat argument list.

**Eight-argument limit.** A `fn` takes at most eight parameters; a parameter
list with more is `E_TYPE_CLOSURE_ARITY`, reported at the ninth parameter. A
call through a closure value — an anonymous `fn`, a named local function, a
local alias, a closure stored in a record and applied through a projection,
or a function value imported through a module alias or re-export — takes at
most eight arguments; a call with more is `E_TYPE_CLOSURE_ARITY` at the ninth
argument instead of `E_TYPE_ARITY`, while its arguments are still inferred.
Named local functions are checked before closure conversion, so empty-capture
lifting does not bypass the limit. A named top-level `defn` is not a closure:
a direct call to it is exempt and may take and receive more than eight
arguments. Constructor applications (variant payload fields) are exempt even
with more than eight payload arguments, and `print`/`println` variadics keep
their existing handling. Exactly eight parameters and exactly eight arguments
remain valid.

**A polymorphic function is compiled once.** Because every value is one word
(§2.2) and the collector does not consult static per-type metadata (§4.3), a
`let length[a](…)` has **one** compiled body, shared by every
instantiation. Instantiation is a typechecker concern only — see §3.3 and §7.

### 2.7 Modules, exports and foreign functions

- One file = one module, explicit `import`, **no import cycles**. `/` and `:` are
  identifier characters, so a bare import spec is one symbol. A string is still a
  path. There are three path forms, and a qualified form that binds a name
  to the module's exports instead of merging those values:

```
import std/list                         ; stdlib/list.mnd, from the working directory or a parent
import "./lexer.mnd"                    ; beside the importing file
import "./lexer.mnd" as Lexer           ; Lexer.read resolves read in that module
import github:owner/repo@v1.2.0/console ; ~/.menard/deps/owner/repo/v1.2.0/console.mnd
```

  `as` is special only after the path. `Lexer.read(src)` is a call of the
  export, not a method. `pair.fst` is the same `.` on a record value: the
  field is selected by declaration order.

  An aliased import binds the module's exports under the alias. **Values,
  types and constructors are all qualified**: `import std/json as Json` gives
  `Json.encode`, `Json.Json`, and `Json.JsonFloat(1.5)`. The unqualified
  `JsonFloat(1.5)` is not in scope; a bare import is how a module's names are
  merged. **Exports include re-exports**: names published with `pub import`
  are available under the alias as `Alias.Name` (for example
  `import std/net as Net` yields `Net.IoError` when `std/net` re-exports
  `IoError`). Combining `import M as A` with `pub import M (…)` does not
  unbind `A.Ctor` for constructors `M` still exports.

  Qualified exports have distinct function bindings in separate compilation,
  so `Maybe.map` can coexist with `map` from a bare `std/list` import.
  Direct bare imports take precedence over transitive value bindings; their
  type signatures and native link targets must select the same export.

  - `std/name` maps to `stdlib/name.mnd`. The path does not depend on the
    importing file. The working directory is tried first, then each parent,
    so a command run inside `stdlib/` still finds the library. A missing
    `.mnd` suffix is added; a hyphen in the name stays in the filename.
  - `github:owner/repo@version/module` maps into `~/.menard/deps` (or
    `.menard/deps` when `HOME` is unset). A cache miss downloads that tag's
    tarball. A second version of the same `owner/repo` in one program is an
    error. The module path may contain slashes and may not contain `..`.
  - Anything else is a path relative to the importing file.

  Every module is loaded as if it imported `std/basics`, except `basics` itself.
  `std/basics` defines its own names and does not re-export other libraries.
- **`extern` binds a C symbol.** The declared name *is* the link-time symbol, so
  it must be a legal C identifier: no `!`, no `-`. Higher-level names live on
  ordinary Menard wrappers (§2.15):

```
extern mn_exists(path: Str) -> Bool
pub let exists(path: Str) -> Bool =
  mn_exists(path)
```

- Mangled symbol names: `mn_<modulehash>_<name>`, with a stable hash of the
  module path so unrelated modules cannot collide. The hash is a fixed constant
  algorithm with **no per-run seed** (§2.11). Type names never mangle — types are
  erased — and where a mangled name must encode a type (a derived function,
  §2.12) it uses the **expanded** type, never an alias.

**Exports are explicit: private by default, `pub` to publish.**

| Declaration | Exportable? | Notes |
|---|---|---|
| `let`, `record`, `type` | yes, with `pub` | The module's interface |
| `alias` | yes, with `pub` | See below |
| `extern` | **no** | C symbols are an implementation detail; wrap them |
| Derived functions (`show`, `=`, `compare`, `dump`) | **n/a — always internal** | Compiler-generated, not module API; always linkable so they work across modules |

The reason to publish an alias is not correctness — aliases are transparent, so
an importer can always write the expansion. It is that a public alias is the
module's **vocabulary**: the word importers are entitled to use in their own
signatures, and to see in their own error messages (§2.3).

One rule that saves a confusing error: **a `pub` signature may not mention a
nominal type this module declares and does not publish.** A builtin is allowed.
A public type imported from another module is allowed, because the importer can
name it. A private nominal declared here is not: importers would get a function
they cannot name a type for and therefore cannot call. (The alternative — an
abstract type, usable only as an opaque value — is a coherent feature that the
language declines. It is **not** needed for anything in §2.8.2: `Map` and
`StringBuffer` are built-in nominal types, which the typer knows directly.)

`pub` may prefix a bare import. `pub import path` re-exports every public name
of that module. `pub import path (A, B)` re-exports those names; a type also
re-exports its constructors. A qualifier and a name list do not combine, and
`pub` still may not prefix `extern`. A selective name list requires `pub`:
there is no private selective import; re-export is the selective form. A
repeated re-export is allowed, the same way a repeated `pub alias` is allowed.
Any other duplicate `pub` name is an error. A name in the list that the
imported module does not publish is an import error.

**And `extern` is confined** (§2.15): either to the seam's modules
(`stdlib/sys.mnd`, `stdlib/io.mnd`, `stdlib/fs.mnd`, `stdlib/proc.mnd`,
`stdlib/time.mnd`, `stdlib/sched.mnd`, `stdlib/net.mnd`) declaring **`mn_*` only**
(Runtime ABI), or to **FFI modules** whose path contains `/ffi/` and is
not under `stdlib/`, declaring **non-`mn_*` only** (foreign link symbols). The
runtime's own headers stay internal. That confinement is the marker of the
ambient vs foreign boundary (§2.11.B), and it is *checkable*, where a naming
convention would not be. Foreign calls convert at an explicit bridge; they are
not the Runtime ABI calling convention. `stdlib/net.mnd` is the network seam
module: it declares only `mn_*` (`mn_tcp_*`, `mn_udp_*`, `mn_tls_*`) and links
**OpenSSL** (`-lssl -lcrypto`) for its TLS operations; `std/net` and `std/http`
are native-only, and the interpreter returns the typed `Err(Unsupported)`
(§2.15, CONC-10).

### 2.8 The surface: four tiers

Menard's operations come from four places, and the placement rule is the whole
story of "what belongs in the compiler":

| Tier | Rule | Implemented | In this specification? |
|---|---|---|---|
| **§2.8.1 Compiler-known intrinsics** | Needs **per-type synthesis** or special variadic stdout typing | Twice: the compiler's derive engine and the interpreter's value-directed evaluation | **Yes** — these are language |
| **§2.8.2 Runtime-backed built-ins** | Needs in-place mutation or an opaque C representation | Twice: the C runtime and the interpreter | **Yes** — signatures and semantics |
| **§2.8.3 Prelude** | Expressible in Menard | **Once** — one source, run by the interpreter and compiled by the compiler | Listed only |
| **§2.15 Host seam** | Touches the OS | Twice: `libc` and the interpreter's host API | **Yes** — mechanism, floor, error taxonomy |

The principle behind it: **whatever is implemented twice belongs in the
specification.** The compiler is written once, but the *meaning* of the language
is implemented twice — by the interpreter, which evaluates it, and by the
compiler plus the C runtime, which translate it — so the typing rules, the
intrinsics and the evaluation semantics are specified in detail. A prelude
function is written once, so the gate and the oracle already cover it and prose
would only go stale.

The second row's rule has a second clause: an operation belongs there when it
needs in-place mutation **and** the compiler itself is a client that needs it in
a hot path. That is not an open door — it is a criterion with a named client,
which is why the tier stays as small as it is. Note that **everything in the
seam is `extern`-backed and therefore *outside* Menard's type theory**: the
seam's cost is that it is a second implementation, not that it enlarges the
language.

#### 2.8.1 Compiler-known intrinsics

The set is **six operations**. Membership is decided by needing either the
**derive engine** (type-directed synthesis over the shape of a type) or
**special typing that the prelude cannot express** (variadic stdout emission with
a per-argument showable check). Neither class can be reified honestly in the
language.

```
let show[a](v: a) -> Str          ; requires showable a  (§2.12)
let print(a: …) -> Unit           ; variadic; see below
let println(a: …) -> Unit         ; print, then one 0x0a
let eq[a](x: a, y: a) -> Bool     ; written ==; total (§2.12); identity for Ref/Fn/buffers
let compare[a](x: a, y: a) -> Int ; requires orderable a; <0, 0, >0
let dump[a](v: a) -> Unit         ; loose debug text, fd 2 only (§2.16); no predicate
```

**`print` and `println`.** Zero or more arguments, left to right, written to
fd 1 as **raw bytes** — no automatic quoting, and `print` adds **no** newline:

- a `Str` argument is emitted **as its bytes** (so `print("hi")` writes `hi`);
- any other argument must be **showable** (§2.12); the bytes of `show(a)` are
  written instead (so `print(42)` writes `42`, and `print("x=", 1)` writes `x=1`).

`println(a, …)` is identical, then one `\n` (`0x0a`). `println()` alone writes
just that newline. Both return `Unit`.

Native compilation retains the inferred argument types when lowering these
calls. Computed strings are written just like string literals; booleans,
collections, records, and variants are formatted by type rather than interpreted
as integer words. Strings inside collections and record payloads are quoted,
with quotes and backslashes escaped. Lists use literal syntax such as
`["one", "two"]`, with `[]` for an empty list, rather than nested `Cons`/`Nil`
constructors. Nested lists and lists inside records use the same formatting,
matching the reference interpreter.
Formatting an erased, unresolved type parameter still reports an explicit
native-runtime error; the runtime word alone cannot distinguish an `Int` from
a `Bool` or `Unit`. Concrete instantiations of generic records and variants
retain their payload types for printing.

`show` itself is unchanged: `show("hi")` is still the quoted spelling `"hi"`.
Use `print(show(s))` when the quoted form is what should reach stdout.

`show`, `=`, `compare` and `dump` are **derived per type**: records
field-by-field in declaration order, variants by tag then payload, lists in index
order, maps by sorted keys. They are the *third* traversal machinery in the
compiler, distinct from both the typer and the emitter, and they are
**parametrised** (§2.8.4). `dump` is the same traversal with a **loose**
policy — it is not a second engine (§2.16). `print` / `println` call into that
machinery only for non-`Str` arguments.

The type-directed operations must agree with the representation about static
objects in exactly one respect: a static `Str` and an equal heap `Str` are
indistinguishable to `show`, `=` and `compare` (§2.2.1). They compare on bytes
and never on address, so this is satisfied by construction — and it is the reason
the static pool can be deduplicated.

Everything a reader might expect here and does not find — `length`, `map`,
`fold`, `sort`, `contains`, `append` — is expressible with `match` and `recur`,
so it lives in `std/list` (§2.8.3).

**None of the six carries a `!`** (§2.15). `print`, `println` and `dump` touch a
stream, but a stream is not a value you hold, so their effect is not *mutation* —
which is the only thing `!` marks. `show`, `=` and `compare` are pure and touch
nothing.

#### 2.8.2 Runtime-backed operations

These need either in-place mutation or an opaque representation, so they cannot
be written in Menard at acceptable cost. `std/string` and `std/string-buffer`
publish their byte and buffer operations as direct runtime calls, and
`std/char` publishes `to-code` and `from-code` that way. `std/map` publishes
`empty`, `size`, and `keys` that way. `set`, `lookup`, and `has` are Menard
wrappers. The nominal types are built in; the operations are not ambient names,
except the four intrinsics a map literal lowers to (`map-new`, `map-set`,
`map-get`, `map-keys`). Those schemes exist so a literal needs no import.
`map-set(map, key, value)`, `map-get(map, key)`, and `map-has(map, key)`
take the map first. The published functions in `std/map` are ordinary
Menard wrappers, and the map is their last parameter, so a pipe can fill it.
The Unicode codecs (`chars`, `chars-replacing`, `char-count`, `from-chars`) are
pure Menard in `std/string`, built over `String.byte`, `StringBuffer`, and
`Char.to-code`/`Char.from-code`; they add no runtime operations of their own.

```
; std/string — byte-level access and Unicode codecs (§2.3)
length(s: Str) -> Int                           ; bytes
byte(i: Int, s: Str) -> Int                     ; 0..255
slice(start: Int, len: Int, s: Str) -> Str      ; bounds outside s are clamped
concat(a: Str, b: Str) -> Str                   ; further arguments nest to the left
from-char(c: Char) -> Str                       ; total
chars(s: Str) -> Result (List Char) Utf8Error   ; strict O(n) decode
chars-replacing(s: Str) -> List Char            ; total, U+FFFD per maximal subpart
char-count(s: Str) -> Result Int Utf8Error      ; strict O(n), no list allocation
from-chars(cs: List Char) -> Str                ; total O(n) UTF-8 encoding

; std/char — scalar conversion and ASCII-only predicates/case (§2.3)
to-code(c: Char) -> Int                         ; runtime-backed
from-code(n: Int) -> Maybe Char                 ; runtime-backed, None outside scalar range
is-digit / is-upper / is-lower / is-alpha / is-whitespace
to-upper(c: Char) -> Char / to-lower(c: Char) -> Char

; Arr — specified, not implemented (§1.4)
arr-new[a](n: Int, v: a) -> Arr a n
arr-length[a, n](xs: Arr a n) -> Int
arr-nth[a, n](xs: Arr a n, i: Int) -> Maybe a

; std/map — persistent, value semantics, keys orderable (§2.3)
; Published wrappers. The map is last. Intrinsics keep the map first.
empty[k, v]() -> Map k v
set[k, v](k2: k, v2: v, m: Map k v) -> Map k v          ; calls map-set(m, k2, v2)
lookup[k, v](k2: k, m: Map k v) -> Maybe v              ; calls map-get(m, k2)
has[k, v](k2: k, m: Map k v) -> Bool                    ; calls map-has(m, k2)
size[k, v](m: Map k v) -> Int
keys[k, v](m: Map k v) -> List k
map-entries[k, v](m: Map k v) -> List k, List v ; not implemented (§1.4)

; std/string-buffer — a reference type with in-place append (§2.3)
new() -> StringBuffer
append!(sb: StringBuffer, s: Str) -> Unit          ; ! — visible mutation
append-byte!(sb: StringBuffer, b: Int) -> Unit     ; ! — 0..255
length(sb: StringBuffer) -> Int                    ; bytes
clear!(sb: StringBuffer) -> Unit                   ; ! — visible mutation
to-str(sb: StringBuffer) -> Str                    ; non-destructive, cached
take-str!(sb: StringBuffer) -> Str                 ; ! — transfers storage; buffer becomes empty
```

**Note which of these carry `!`,** because it is the cleanest illustration of the
rule in §2.15: the mutators that change state a caller can still observe do, and
`to-str` does not, because it is non-destructive. That distinction is the one
a reader most needs — *who owns the backing store?* — and it is exactly the
distinction a single blanket marker would destroy.

Three deliberate choices among the maps:

- **`keys` and `map-entries` return the derived canonical order** — the same
  total order as `compare` (§2.12). The map is an ordered AVL tree, so an
  in-order walk yields that order in `O(k)` with no separate sort and no hash
  function. The interpreter and the C runtime must agree on `compare`; they do
  not need to agree on tree shape. That is a whole agreement axis removed by
  §2.11.O.
- **`map-entries` returns two parallel lists**, not a list of pairs, so that the
  built-in surface does not depend on a product spelling. `(List (k * v))` is a
  fine prelude function over it.
- **`Arr` is immutable and fixed-size**, so it has no growth operation. A
  growable byte buffer therefore does not appear as an array operation; it is
  `StringBuffer`, below.

#### `StringBuffer`: why it is built in

A mutable string buffer could be written in the prelude — a `Ref` to a chunk
list, joined once at the end. That is linear time, it passes the gate, and it is
correct. It is a built-in anyway, for three reasons in order of importance:

1. **`take-str!` is `O(1)`, always.** `Str` and the buffer's backing store
   share one representation (layout kind `bytes`, §2.2.1), so transferring
   ownership is a pointer move, not a copy. This saves the largest single
   allocation the compiler makes.
2. **`to-str` is `O(1)` on repeat.** It caches, so converting the same buffer
   twice does not re-join.
3. **Append allocates no cons cell.** A prelude buffer over a chunk list
   allocates one cons per append, which is the dominant cost under a
   bump-allocating nursery and the hottest allocation site in the compiler.

So the built-in buys constants and one avoided copy, not asymptotic safety. It
is on this tier because the *compiler is the client* and the emitter is its hot
loop; that is the criterion, and it is the same criterion that admits `Map`.

**It does not require an abstract or `extern`-backed type.** A **built-in
nominal type** — the same treatment `Map` receives — needs no new language
feature at all: the typer knows the type, the operations live in the runtime, and
nothing about it is abstract. The cost is a few hundred lines implemented twice
(§7), which is the same class of cost as `Map`; and `Map` is on this tier
*precisely* because it needs in-place mutation, so consistency requires the same
verdict here.

**Semantics, stated precisely**, because it is implemented twice:

- **Reference semantics**, like `Ref`. Two names for one buffer observe each
  other's mutations.
- **Append is amortised `O(1)`**; the backing store doubles on demand.
- **The backing store is always heap-owned and writable.** A `StringBuffer` never
  adopts the payload of a static object (§2.2.1); `.rodata` is never written.
  Every `Str` a buffer hands out either shares heap storage — which forces a copy
  before the next in-place write — or is itself freshly allocated.
- **`take-str!` transfers** the backing store and leaves the buffer
  **empty and valid**. It is *not* an affine/consume operation, and there is no
  use-after-finish hazard: the buffer remains a working, empty buffer. Aliases
  observe it empty, which is the same observation `clear!` produces.
- **Copy-on-write after a non-destructive `to-str`.** Because a `Str` handed
  out by `to-str` *shares* the backing store, the buffer's **next append must
  copy before writing in place**. Without this rule an append would mutate an
  immutable `Str` that a caller already holds — a silent corruption, invisible to
  the gate. `take-str!` has no such constraint, because it hands over
  ownership. Note that the cache `to-str` maintains is **invisible** to the
  caller, which is why it is not mutation in the §2.15 sense and why it carries
  no `!`.
- **Not showable, not orderable, equatable by identity** (§2.12). A mutable
  value has no stable spelling, so showing one is banned; and that ban is a
  compile error, which is what keeps a buffer out of emitted bytes (§2.11.I).
  Its contents remain inspectable while debugging: `dump(sb)` and
  `to-str(sb)`, §2.16.

**Why not a general `MutBytes` instead** — a mutable byte array as the built-in,
with `StringBuffer`, growth and `to-str` all in the prelude on top? It is a
*smaller and more general* primitive, and it would also unlock efficient growable
arrays. It is rejected because it opens a **general mutation door** — every
operation on any array becomes a candidate output-path hazard — rather than one
purpose-built cell whose predicates (§2.12) are non-showable and non-orderable by
construction. Generality here costs more discipline than it saves in lines.
Growable arrays are refused (§1.3).

**And the floor is met without any of this.** A compiler can simply stream chunks
to stdout with `write` (§2.15), needing no buffer at all — the OS buffers.
`StringBuffer` is an optimisation for programs that assemble before writing,
which the emitter does.

#### 2.8.3 The standard library

The standard library is ordinary Menard under `stdlib/`. It is where everything
expressible in the language goes. There is no prelude barrel: `std/basics` is
the only module brought in implicitly, and it publishes a short set of names
(`id`, `not`, `min`, `max`, `abs`, `clamp`). Every other module is an explicit
import (§2.7).

**Stability tiers.** Every library module carries exactly one header marker:
`@stable` promises its signature and behaviour, `@experimental` means its surface
may change, and `@internal` carries no promise and is not for user code. Importing
an `@internal` module from user code is refused by `tools/stability-lint.ts`.
`std/net` (including TLS), `std/http`, and `std/rest` are native-only: under
`mn inter` every `Result`-returning network call returns `Err(Unsupported)` and
close operations are inert.

| Import | Tier | Publishes |
|---|---|---|
| `std/basics` | `@stable` | `id`, `always`, `not`, `min`, `max`, `abs`, `clamp` (implicit) |
| `std/tuple` | `@stable` | `map-fst`, `map-snd`, `map-both` over `a * b` |
| `std/list` | `@stable` | `length`, `is-empty`, `head`, `tail`, `singleton`, `repeat`, `range`, `nth`, `append`, `reverse`, `map`, `indexed-map`, `filter`, `filter-map`, `partition`, `intersperse`, `fold`, `sum`, `product`, `minimum`, `maximum`, `zip`, `unzip`, `member`, `sort`, `sort-by`, `find`, `any`, `all`, `concat`, `flat-map`, `take`, `drop`, `foldr`, `map2`, `map3`, `map4`, `map5`, `take-while`, `drop-while`, `scanl`, `chunks`, `unique`, `group-by`, `count`, `find-index`, `zip-with` |
| `std/map` | `@stable` | `empty`, `singleton`, `set`, `lookup`, `has`, `size`, `is-empty`, `keys`, `values`, `from-list`, `to-list`, `map`, `filter`, `fold`, `remove`, `merge`, `update`, `partition`, `union`, `intersect`, `diff`, `foldr` |
| `std/set` | `@stable` | `empty`, `singleton`, `insert`, `remove`, `member`, `size`, `is-empty`, `union`, `intersection`, `difference`, `is-subset`, `to-list`, `from-list`, `filter`, `fold`, `map`, `foldr`, `partition` |
| `std/string` | `@stable` | `length`, `byte`, `slice`, `concat`, `from-char`, `Utf8Error`, `chars`, `chars-replacing`, `char-count`, `from-chars`, `from-int`, `from-int-base`, `is-digit-byte`, `hex-value`, `is-empty`, `starts-with`, `ends-with`, `contains`, `drop`, `drop-right`, `left`, `right`, `repeat`, `replace`, `trim`, `trim-left`, `trim-right`, `index-of`, `index-of-from`, `split`, `split-using`, `join`, `lines`, `words`, `reverse`, `pad-left`, `pad-right`, `pad`, `indexes`, `to-upper`, `to-lower` |
| `std/char` | `@stable` | `to-code`, `from-code`, `is-digit`, `is-upper`, `is-lower`, `is-alpha`, `is-whitespace`, `to-upper`, `to-lower` |
| `std/int` | `@stable` | `from-str`, `to-float`, `pow`, `from-str-base` |
| `std/float` | `@stable` | `from-str`, `to-str`, `is-nan`, `is-infinite`, `is-finite`, `nan`, `infinity`, `epsilon`, `f<`, `f<=`, `f>`, `f>=`, `abs`, `min`, `max`, `sqrt`, `floor`, `ceil`, `round`, `trunc`, `to-int` |
| `std/random` | `@stable` | `Random` handle, `seed`, `int`, `int-between`, `float`, `bool`, `choice`, `shuffle` (pure Menard, not for cryptography) |
| `std/string-buffer` | `@stable` | `new`, `append!`, `append-byte!`, `length`, `clear!`, `to-str`, `take-str!`, `append-show!` |
| `std/result` | `@stable` | `map`, `and-then`, `map2`, `map3`, `map4`, `map5`, `map-error`, `to-maybe`, `from-maybe` |
| `std/maybe` | `@stable` | `map`, `and-then`, `map2`, `map3`, `map4`, `map5` |
| `std/io` | `@stable` | the host-seam standard streams and file reads/writes (§2.15) |
| `std/fs` | `@stable` | path predicates and rename (§2.15 host-seam wrapper) |
| `std/time` | `@stable` | clock and Menard calendar helpers (§2.15 host-seam wrapper) |
| `std/path` | `@stable` | POSIX-only path and URL-shaped string helpers (Menard); Windows paths are out of scope |
| `std/json` | `@stable` | JSON types (`Json`, `JsonPos`, `JsonError`); `encode(v)` and `encode-pretty(v)` return `Result Str JsonError` with sorted keys, canonical finite `Float.to-str` text (§2.13), and `UnsupportedFloat` for `nan`/`inf`/`-inf`; `decode(s)` returns `Result Json JsonError` with errors carrying `JsonPos` offset/line/column, and `error-message` names the expected token or number grammar (Menard) |
| `std/proc` | `@stable` | argv process spawning, timed capture and exit-status helpers (§2.15 host-seam wrapper) |
| `std/sys` | `@stable` | environment and process helpers (§2.15 host-seam wrapper) |
| `std/console` | `@stable` | `tty-color`, `paint` |
| `std/cli` | `@stable` | flag and positional parsing over an argument list |
| `std/test` | `@stable` | discovery, pass/fail counts, the summary line, `TestResult`, `for-all`, seed helpers `default-seed`, `run-seed`, `derive-seed`, `seed`, and the `@test`/`@test-native` runner model (`--filter`, `--list`, `--failed`, `--json`, `--seed`, `--shuffle`, `--native-only`, `--timeout`) |
| `std/task` | `@experimental` | cooperative `Task`, `Scope`, spawn/join, timers and cancellation |
| `std/actor` | `@experimental` | bounded `Mailbox`, `Pid`, `Ask`, cast/call and named actors |
| `std/supervisor` | `@experimental` | OTP-lite child specs, start/stop/restart and restart policy |
| `std/net` | `@experimental` | **native-only** TCP, UDP, and OpenSSL TLS over the net/TLS seam (§2.15) |
| `std/http` | `@experimental` | **native-only** HTTP/1.1 client and server, limits and admission (§2.15) |
| `std/rest` | `@experimental` | **native-only** REST helpers layered on `std/http` (§2.15) |
| `std/sched` | `@internal` | internal cooperative scheduler seam; no promise and not for user code |

`std/float` is runtime-bearing alongside `std/string`, `std/char`, `std/map`,
and `std/string-buffer`, but it is not a seam module: it declares no `extern`
and never calls `mn_*` directly. Its nine runtime operations (`parse-decimal`,
`is-nan`, `is-infinite`, `to-int-trunc`, `sqrt`, `floor`, `ceil`, `round`,
`trunc`) are internal compiler-known wrappers with C and host counterparts.
`to-str` is `show` (no second formatter); `std/int` imports `std/float` for
`Int.to-float`, never the reverse.

`std/char` likewise declares no `extern`; its two runtime operations
`to-code` and `from-code` are internal compiler-known wrappers (extern slots
155 and 156, `mn_char_code` and `mn_char_from_code`) with C and host
counterparts. Its predicates and case mappings are pure Menard and ASCII-only.
In `std/string`, the byte accessors and buffer operations are runtime-backed;
`chars`, `chars-replacing`, `char-count`, and `from-chars` are pure Menard over
those primitives, O(n) and tail-recursive, and share the strict decoder/encoder
policy in §2.3.

`std/random` is pure Menard with no runtime operation, no `extern`, and no
OS-entropy source. A `Random` handle holds four `Ref` limbs, so it is neither
showable nor orderable; every draw advances only that handle. SplitMix64 is
deterministic for an explicit seed and is not for cryptography. `std/test`
builds seeded generative tests on it: the run seed defaults to `0`, each named
test derives a seed from the run seed and its name, and `Test.for-all` returns a
`TestResult` with the first failing value and seed. The runner's `--seed N`
supplies that run seed (default `0`, printed in the run header); failure output
prints the seed and the failing generated value, `--shuffle` derives a
deterministic order from the same seed, and `@test-native` cases report
`skipped` by default and run only under `--native-only`.

The **Runtime ABI** (`mn_*`) and the **Platform API** (`stdlib/`) are different
contracts. Programs depend on `std/…`. A small runtime does not imply a small
standard library: foundational libraries live in Menard under `stdlib/` when
expressible there. See [runtime-abi.md](runtime-abi.md).

The collection, the string, the `Maybe`, and the `Result` are the last parameter, so `|>` can fill them. A missing `Maybe` or a failed `Result` uses `??` for a fallback (the `Err` payload is dropped on the fallback path); `?` propagates the failure from a function returning the same container. `to-maybe` remains when a real `Maybe` is needed downstream. `member` is the list predicate and `contains` is the string predicate, so the two can be imported together. `map` on lists, results, maybes, and maps is the same name in four modules; a program imports one of them, or qualifies it.

**`sort` takes no comparator.** It uses the derived canonical order — with
`compare` if a Menard-level comparator is wanted internally, but there is no
caller-supplied predicate anywhere in an output path (§2.11.O).

```
; expressible, so an ordinary library function. Carries ! because it mutates its argument.
let append-show![a](sb: StringBuffer, v: a) -> Unit =
  append!(sb, show(v))                   ; requires showable a
```

Two more library functions earn a mention because §2.15 depends on them:

```
; Specified, not implemented (§1.4).
; The driver's own search in src/mn.mnd is not this function.
let find-on-path(name: Str) -> Maybe Str =
  ... reads getenv("PATH") and probes candidate paths ...

; std/proc. A process status as an exit code, folding signal death the way a shell does.
let status-exit-code(s: SpawnStatus) -> Int =
  match (s)
    | Exited(n) -> n
    | Signalled(n) -> 128 + n
```

Neither carries a `!`: `find-on-path` reads the environment and returns a value
without changing anything a caller holds, and `status-exit-code` is pure.
`find-on-path` is the honest form of a rule this specification holds elsewhere:
the ambient lookup lives **in the program** where it can be read, tested and
diffed — not inside a runtime primitive where it is invisible.

#### 2.8.4 Instantiation and the derive engine

**Instantiation.** "Declared, not inferred" removes *inference*. It does not
remove instantiation: to type `map(f, xs)` where
`map : ((a) -> b) -> (List a) -> List b`, the checker must solve for
`a` and `b` at the use site. This is unification of a declared scheme against
argument types — finite, local, and needing no implicit generalization step.
Explicit-parameter local functions carry their declared scheme and instantiate
the same way at each use. Crucially it
is a **typer-only** cost: the backend compiles each polymorphic body **once**
(§2.6), so there is no monomorphization, no code duplication, and no
compile-time blow-up. Uniform one-word values plus a tag-based collector are what
make that free — and they are also what let a nullary constructor be shared
across instantiations (§2.2.1).

**The derive engine** synthesizes `show`, `=`, `compare` and `dump` per-type,
memoised, recursive over the type DAG. It is **parametrised**: `show` for a
`(Tree a)` needs `show` for `a`, so a derived function for a polymorphic type is
generated per instantiation, and derived functions are mutually recursive. It is
written **once**, in the compiler. The interpreter needs no derive engine — it
has the runtime value in hand, and walks it — but its value-directed `show`, `=`,
`compare` and `dump` are a second implementation of the same definitions, and
the two must agree byte for byte. Two consequences:

- The **showable**, **orderable** and **equatable** predicates (§2.12) are
  checked at *instantiation sites*: `Tree Int` may be showable while
  `Tree (Ref Int)` is not. `dump` has **no predicate** (§2.16).
- Derived functions are generated code, and generated code may be specialised
  per instantiation for free — they call `show_Int` directly rather than routing
  through a runtime type check. This is where the small per-instantiation code
  generation budget goes, and it is bounded by the set of instantiations the
  program actually uses.

A derived function must also be **static-blind**: it compares and prints on
structure and bytes, never on address, so a deduplicated static literal is
indistinguishable from a heap `Str` (§2.2.1).

**Accepted cost:** with no macros and no inferred generics, the prelude will
contain duplication that a more expressive language would factor out. Take the
duplication. It is cheaper than either feature.

### 2.9 Extensibility: deliberately closed

Menard has no macros and no user-defined syntax.

Rationale: macros impose a cognitive burden on **every reader of every program**
written in the language, forever. The alternative — a fixed set of special forms
in the compiler — pays that cost *per idiom that is added*, in the compiler and
in the interpreter.
For a language whose purpose is to be finished and understood, that is the right
trade.

**The cost is paid per idiom, not once, and that should be stated plainly.**
Every new control-flow idiom — `unless`, `with-*`, `let*`, anything — is either a
new special form, which must be implemented in the interpreter *before* the
compiler may use it, and forces a full re-bootstrap to verify, or
hand-duplication in the prelude. Macros are precisely the mechanism that lets a
language absorb such idioms without touching the compiler, and banning them
inverts that economics. The ban is kept anyway, because the cost is paid by
*implementers* in compiler time while the benefit accrues to *every reader
forever*.

Consequences, all accepted:

- **The special-form list (§2.5) is the extension mechanism.** Adding sugar
  means changing the interpreter and the compiler, and re-bootstrapping.
- **Homoiconicity is absent.** The surface is a closed concrete syntax with a
  small reader — not code-as-data. Nothing in the design depends on quoted
  code. `quote` survives only for data literals (`'red`).
- **The prelude cannot add syntax**, so library code is more repetitive (§2.8.3).
- **Diagnostics are generic.** A fixed form set funnels every error through the
  same machinery; there is no macro layer in which to give a construct a bespoke
  message. Accepted as a developer-velocity cost.
- **A reader of Menard knows the entire syntax.** This is the benefit, and it is
  the point.
- **Test annotations are comments, not syntax extensions.** `; @test`,
  `; @test-native`, `; @test-import`, and `; @module` are extracted by the
  `mn test` driver; the reader still sees comments and no user-defined syntax is
  added.

### 2.10 Semantics notes

- **Values are immutable**, except the two reference types `(Ref T)` and
  `StringBuffer` (§2.3). `Map` obeys immutability by persistence, which is a
  runtime obligation, not a convention.
- **Evaluation order is left-to-right**, specified, because determinism matters
  for the fixed point.
- **Integer arithmetic wraps at 63 bits**; the operation-by-operation rules,
  including `min-int / -1`, `abs(min-int)`, division by zero and the `Float`
  specials, are in [§2.2](#arithmetic-which-operations-are-free).
- **Whether a value is static or heap-allocated is not observable.** `Str` and
  `Float` literals, interned `Sym`s and nullary constructors are static objects
  (§2.2.1); everything else is heap-allocated. No operation can tell the
  difference, and none may be added that does.
- **Every nullary variant constructor is a constant**, including `None` and
  every payload-free constructor of a user variant. It is not reallocated when
  it is returned.
- **There is no `null`, and there is no null-pointer failure mode.** Absence is
  `(Maybe T)`; `deref` cannot fail; no operation returns a null value; nothing
  needs a null check. The collector's **empty word** (§2.2) is a representation
  sentinel, not a value: it cannot be written, read, printed or compared by any
  Menard program. The distinction is the point — a language can have a
  distinguished word in its heap representation without having that word in its
  semantics.
- **A Menard program may run other programs, but only as a list of arguments**
  (§2.15). There is no shell, no `fork`, and no way to express "run this string".
- **Naming convention:** a trailing `!` marks **observable mutation**, and
  nothing else (§2.15). Talking to the operating system does not qualify, because
  a stream is not a value you hold.
- **`defer` runs on structured exits, not on `panic` or `exit`.** A `defer`
  registers a thunk on its block's stack and yields `Unit`; its expression's
  value is discarded. The stack runs LIFO when the block exits normally, by
  `return`, by `recur`, or on task cancellation; `panic` and `exit` skip
  pending cleanups, and a panicking cleanup stops later ones (§2.5). Because
  the cleanup reads its captures at exit time, a `Ref` it closes over is seen
  with its exit-time value.
- Output is deterministic (§2.11).

### 2.11 Determinism

The gate `bc0 == bc1` requires **four independent properties**, and each one
fails silently and independently. The gate runs one compiler on two runtimes —
the interpreter and the C runtime — so anything the compiler's output inherits
from its runtime rather than from its source is a way for the two to differ. Two
further obligations, weaker and differently shaped, cover the I/O boundary and
internal seeds.

| # | Obligation | Fails when |
|---|---|---|
| **O** | **Order** | Any traversal reaching output iterates in hash/insertion order |
| **I** | **Identity** | An address, allocation index, or intern slot index reaches output |
| **T** | **Text** | `Float` or `Str` has more than one spelling for the same value |
| **A** | **Arithmetic** | The interpreter and the backend compute different values (§2.2) |

#### 2.11.O — Order

Maps are unordered at the language level (§2.3). Determinism therefore belongs to
**traversal**, not to the container — but the compiler must be able to traverse
*any* structure deterministically, without the caller having to remember to say
how.

Menard has no typeclasses, and output paths take **no caller-supplied
predicate**. Instead:

- **Structural derivation.** `show`, and the canonical order used by all output
  paths, are derived from the *shape of a type*: records field-by-field in
  declaration order, variants by tag then payload, lists and arrays in index
  order, and maps by a **total order on their keys**.
- **One canonical order, no overrides**, in anything that reaches emitted
  output. A caller-supplied predicate is deliberately not offered: it would be
  viral, silently omittable, and would let the interpreted and native
  executions disagree. §2.14
  argues why relocating the discipline to call sites is strictly worse.
- **The static pool has one canonical order.** Static objects are deduplicated by
  byte content and emitted sorted by byte content (§2.2.1), so the image does not
  depend on the order in which the compiler happened to encounter literals, nor
  on any container order that differs between the interpreter and the runtime.
- **Printing is not the only consumer.** Diagnostics, symbol emission, cache
  keys and test comparisons all need a deterministic order. Attaching
  determinism to the *type* covers all of them; a call-site predicate covers only
  the sites you remembered.
- **A map ordered "as a value" is ordered by its sorted entries.** The order on a
  map *value*, when one is needed — for example when a map is itself a key in an
  outer map (§2.12) — is **lexicographic over its entries sorted by key**. It is
  *content-derived*, never iteration-derived. This is consistent with maps having
  no language-level iteration order: the order belongs to the value's structure,
  not to how it was built.
- **`Map.keys` and `map-entries` hand out that same order** (§2.8.2), which is
  what makes map iteration deterministic for *user* code as well as for the
  compiler. This is the rule that removes the hash function from the agreement
  surface: hash order is unobservable, so the interpreter and the runtime need
  not agree on it.

#### 2.11.I — Identity

No run-dependent identity may reach output. Concretely, the following must never
appear in anything emitted, in any form, including in error messages that are
themselves compared:

- heap addresses, pointer values, or allocation indices — and equally the
  **address of a static object**, whose placement, deduplication and emission
  order are canonical instead (§2.2.1);
- intern table slot indices (symbols are identified by *name*);
- iteration positions in a hash table;
- anything derived from a hash table's internal layout;
- the identity of a `Ref` or a `StringBuffer` (§2.3) — neither is showable, so
  neither can be printed as a value in any position that reaches emitted bytes;
- **whether any `Str`, `Float` or nullary constructor is static or heap** — the
  distinction is invisible to the language, so it must not be visible in its
  output either;
- **alias names in any position that affects emitted bytes** (§2.3) — aliases
  live in the display view and nowhere else;
- **the absolute path of any file** — including a source file, a runtime object,
  or a toolchain program. Paths in the IR derive from the module path *as the
  user gave it*, never from a resolved absolute path (§2.15).

This obligation governs **emitted bytes**, which is a narrower set than "anything
ever written out". §2.16 defines a debug printer whose output goes to stderr and
which may therefore contain addresses; that output is not an emitted byte and is
excluded from every comparison. The distinction is the whole reason §2.16 exists,
and the rule that preserves it is that debug text has **no way to become a
value**.

The only identities permitted in output are **names and indices defined by the
program itself**. Where a derived or instantiated name must encode a type, it
encodes the **expanded** type (§2.7).

This is enforced by types, not by discipline: see §2.12 for the *showable*
predicate, and §2.16 for the isolation of debug-only printing.

#### 2.11.T — Text

Every value that is shown must have **exactly one spelling**. The normative
rules are in §2.13. In particular:

- `Float` is shown in a **single canonical shortest-round-trip decimal form**,
  and the spelling depends only on the bit pattern (§2.13). The C runtime is
  the reference; the interpreter mirrors it.
- Non-finite values are ordinary `Float`s: arithmetic may produce them
  (including float division by zero). They show as `nan`, `inf`, or `-inf`,
  and those spellings are literals.
- `−0.0` and `0.0` are distinct bit patterns and print distinctly; the rule is
  fixed rather than left to the formatter.
- `Str` is shown with a fixed, minimal escaping, is never normalised, and need
  not be valid UTF-8 (§2.3).

#### 2.11.A — Arithmetic

The width and the operation semantics of §2.2 hold **identically** in the
reference interpreter and in the code the backend emits. A mismatch here only
ever surfaces on overflow or on a specific operand pattern, which makes it a late
and baffling failure — and, if the compiler's own run never produces that
pattern, an *invisible* one to the gate (§2.14).
Overflow-adjacent arithmetic gets its own corpus (§3.7).

#### 2.11.B — Boundary

A fifth obligation, weaker and differently shaped from the other four. Menard
programs may read the OS (§2.15): files, streams, environment, arguments, and
child processes. Those values enter the program from outside, so two runs are
comparable only when the outside is **held fixed**. The rule is about reaching
output, not about avoiding input:

> **Ambient state may enter a program. It may never reach emitted bytes unless it
> entered through an argument the fixed point also supplies.**

Practically: the gate runs stage0 and stage1 in the same environment with the
same inputs (§3.6), the compiler emits no path, no timestamp, no locale-dependent text
and no `strerror` string (§2.15), and the interpreter can run against a virtual
filesystem so that corpus tests are hermetic (§2.15).

**This obligation is governed by a structural marker rather than a naming one.**
Everything it applies to is an `extern`-backed wrapper confined to
`stdlib/sys.mnd`, `io.mnd`, `fs.mnd`, `proc.mnd`, `time.mnd`, `sched.mnd` and
`net.mnd` (§2.15), so the boundary is visible to the compiler and to a lint.

**The spawning case is the clearest instance of this rule.** A child process
inherits the environment and the working directory, so a child's behaviour is
ambient — but the *compiler's bitcode* is not, because bitcode emission never consults a
child. The driver's success depends on the toolchain; the artifact does not. That
asymmetry is what makes §2.15's `spawn` safe for the fixed point.

#### 2.11.S — Seeds

For completeness, since hashing is used internally: every hash seed is a **fixed
constant** in the source, never derived from time, pid, address, environment, or
randomness. The compiler is single-threaded. No timestamps, build IDs, absolute
paths, or locale-dependent formatting may reach output. These are belt-and-braces
rules: obligation **O** means internal hash layout should never be observable in
the first place, but a fixed seed means that if some traversal is ever missed by
O, the failure is a caught divergence rather than an intermittent one.

**Payoff:** because determinism comes from the type rather than from the
container, **`Map` may be implemented in any way at all** — a plain hash table
internally, with no insertion-order bookkeeping, provided the *value* semantics
of §2.3 are honoured. The constraint lives in one place (the derived order), not
at every emission site.

### 2.12 Three predicates: showable, orderable, equatable

There are **three** predicates, and they have different shapes:

| Predicate | Question | Used by |
|---|---|---|
| **Showable(T)** | Does T have exactly one spelling? | `show`, non-`Str` args to `print`/`println`, map keys when shown |
| **Orderable(T)** | Is there a total order consistent with equality? | `compare`, `sort`, `Map` **keys**, canonical emission |
| **Equatable(T)** | Is equality defined on T? | `=`, `contains` |

All three are **positive, recursive predicates over types** — not lists of
exclusions — because a reader must be able to decide the question for an
arbitrary type without reconstructing the rule. All three are evaluated on
**expanded** types (§2.3) and at **instantiation sites** (§2.8.4): a
parameterised type satisfies a predicate exactly when its instantiation does.

**Orderable(T)** — a total order consistent with equality:

| Type | Orderable? | Order |
|---|---|---|
| `Int`, `Bool`, `Char` | yes | numeric / scalar value |
| `Unit` | yes | trivial |
| `Str` | yes | raw bytes, lexicographic, no normalisation |
| `Sym` | yes | **by name, byte-wise** — never by address or slot index |
| `Float` | **yes** | monotonic bit order (below) |
| `Ref`, `StringBuffer`, `Fn` | **no** | mutable, identity-bearing, or code identity, hence run-dependent |
| record | if all fields orderable | lexicographic, declaration order |
| variant | if all payloads orderable | constructor tag (below), then payload |
| `(List T)`, `(Arr T n)` | if `T` orderable | lexicographic, then length |
| `(Maybe T)`, `(Result T E)` | if components orderable | constructor tag (below), then payload |
| `(Map K V)` | if `K` and `V` orderable | **lexicographic over entries sorted by `K`** (§2.11.O) |
| user nominal type with parameters | if the instantiation is | per the above rules |

**Constructor tag** means the numeric tag assigned to each constructor. Built-ins
have fixed tags (`Nil`=0, `Cons`=1, `None`=2, `Some`=3, `Ok`=4, `Err`=5, then
the IoError/Spawn table). User constructors — including those of surface `type`
variants, and the same rule for the built-in `Maybe` / `Result` cases above —
receive successive tags in **declaration order** within the compilation unit
(starting after the reserved runtime range). Distinct constructors therefore
compare by that declaration order, not by constructor name. Lists remain
lexicographic-then-length (§2.12 table row for `(List T)`); `Cons`/`Nil` are not
ordered by their numeric tags when treated as lists.

**Showable(T)** — has exactly one spelling:

The same table, with two changes: `Float` **is** showable (canonical text,
§2.13), and `(Map K V)` requires `K` *orderable* and `V` *showable* — because
showing a map means emitting its entries in sorted order, which needs an order on
the keys, not merely a spelling. `StringBuffer` is not showable, and neither is
`Ref`.

**Built-in composites are derived.** `(List T)`, `(Maybe T)`, `(Result T E)`,
`(Map K V)`, and products are showable by the same derive path as user records
and variants (§2.8.4): the plan records each instantiation
(`(List Int)`, `(Maybe Int)`, `(Map Str (Maybe Int))`, `Int * Str`, …), the
emitter memoises one printer per instantiation, and nested fields call that
type-directed printer rather than the scalar `mn_show` fallback. A native build
that left composites on `mn_show` would print `#<obj>`; that class of bug is
invisible to the bootstrap gate (§2.14).

**Why `Ref` and `StringBuffer` are not showable.** For both types, **the value
*is* the identity**; the contents are other values. So `show` could not be a
function of the value:

- Two distinct buffers holding identical bytes are distinct values that would
  print identically, breaking §2.13's requirement that the text be injective
  over a value's bits.
- Any contents-based order would be inconsistent with the equality §2.12 defines
  for them (identity), so they cannot be orderable either.
- And showability **composes**: a showable buffer makes every record, list and
  map containing one showable, so a buffer's *current contents* could reach an
  emitted byte several files away from the mistake. `Buf.take-str!` and
  `Buf.to-str` cross that boundary explicitly and are greppable; `show` would be
  silent.

The need that motivates the question — *I want to see the buffer while
debugging* — is real, and it is met by §2.16, which is a **different printer with
a different contract**: loose, stderr-only, unable to become a value, and
therefore unable to reach the artifact.

**Equatable(T)** — equality is defined on **every** type, which is why this is a
third predicate and not a subset of the other two. For orderable types it is
**consistency-required**: `x = y` exactly when `compare x y = 0`. For the rest:

- `(Ref T)` — **identity**: two refs are equal when they are the same cell.
- `StringBuffer` — **identity**: same buffer.
- `(Fn …)` — **identity**: same code pointer and same environment pointer.
- records, variants, lists, maps — structural, component-wise.

Equality on `Ref`, `StringBuffer` and `Fn` is identity-based, and that is *safe*,
because its result is a `Bool` and never a printed address. What is forbidden is
the identity reaching output — which is why these types are non-showable, not
non-equatable. `contains` on a list of refs is therefore legal and deterministic.

**No predicate can see static-ness.** A `Str` literal that has been deduplicated
against another occurrence compares equal to a heap-computed `Str` with the same
bytes, because `Str` equality and order are defined on bytes (§2.3). A static
nullary constructor compares equal to itself and distinct from its siblings, on
the descriptor's tag. Nothing in this section changes, and nothing may be added
that would.

`Ref`, `StringBuffer` and `Fn` are **neither orderable nor showable**. This is
what prevents the most dangerous version of the identity leak: a record such as
`{ name: Str, owner: (Ref T) }` nested inside an emitted list would otherwise
print a heap address, the interpreter and the native compiler would print
different ones, and `bc0 != bc1` — with the defect occurring nowhere near the
gate that catches it.

**Float is orderable under a monotonic bit transform.** Every NaN produced by
arithmetic, parsing, or JSON decode is canonicalised to one quiet NaN bit
pattern (`0x7FF8000000000000`), so `nan = nan` and `compare(nan, nan) = 0`. An
IEEE-754 binary64 value maps to an unsigned key
`if (sign) ~bits else bits | 0x8000000000000000`, compared as `uint64`. That
gives the monotonic order `-inf < finite < +inf < nan`, with finite values
ordered numerically (`-inf < finite negative < -0.0 < 0.0 < finite positive
< +inf < nan`): `-0.0 < 0.0`, and every NaN compares greater than every
non-NaN and equal to every other NaN. Equality is bit equality and agrees with
`compare` exactly: `-0.0 = 0.0` is false. This is not IEEE 754 `totalOrder`
(which orders NaN sign/payload); the simpler rule is deliberate because all
NaNs are canonicalised to one payload. The predicates `f<` / `f<=` / `f>` /
`f>=` agree with `compare`; infix `<=` is not an operator on `Float`. There is
no `Float.compare`: `compare` is the only comparator, and `std/float` publishes
only those named helpers plus `min`/`max`, which fold the same total order.
With no arguments `Float.min()` and `Float.max()` return the constants `DBL_MIN`
(smallest positive normal double) and `DBL_MAX` (largest finite double).

**Ties and consistency.** The order must be *total on distinct values*, because
ties reintroduce nondeterminism. Two rules secure this:

1. Every orderable type is compared on a representation whose equality is the
   same equivalence — which is why `Str` equality and `Str` order are both
   defined over unnormalised bytes, and why `Sym` is compared by name rather than
   by the identity of its intern slot.
2. `Float` uses the same bits for equality and for the order key above, so
   `x = y` exactly when `compare(x, y) = 0`.

**Termination.** The predicates are structural over a finite type DAG (recursive
types are permitted; the type graph is finite and its cycles are nominal).
Derivation is **memoised per instantiated type name**, never inline-unrolled, so
`(Tree Int)` derives once rather than diverging. `(Map (Map (Str Int) Bool) V)`
is a legal key type, and the inner map's order is its sorted-entry lexicographic
order.

**Errors are at the point of use.** A non-orderable key in a map, and a
non-showable value passed to an emission path, are **compile errors**, not
runtime traps. Because `(Map K V)` requires `K` orderable (§2.3), the first of
those is really a rule about `Map.empty` and `Map.set`.

### 2.13 Canonical text forms (normative)

Two implementations — the interpreter's printer and the compiler's derive
engine over the C runtime — must produce identical bytes. These rules are therefore
normative rather than a description of a formatter. **Aliases never appear here**
(§2.3): a record is shown by its declared nominal name. Neither does **static
placement**: a deduplicated literal and a heap `Str` with the same bytes have the
same spelling, because the spelling is defined on bytes alone.

| Value | Spelling |
|---|---|
| `Int` | decimal, signed, no leading `+`, no padding |
| `Bool` | `true` / `false` |
| `Unit` | `()` |
| `Char` | a character literal: `'A'` for ASCII printable (except `'` and `\`); named escapes `'\n'` `'\r'` `'\t'` `'\\'` `'\''`; otherwise `'\u{HEX}'` with uppercase hex and no padding. Injective over scalars; distinguishable from Sym (`'A` has no closing quote) and from Int (no quotes / decimal) |
| `Str` | `"` … `"`, with `\` and `"` backslash-escaped and nothing else escaped; non-ASCII bytes emitted raw |
| `Sym` | `'` followed by the name bytes, unescaped |
| `Float` | shortest round-trip decimal under a fixed grammar: optional `-`, digits, optional fraction, optional `e`/`E` with a mandatory sign on the exponent; always a float lexeme (contains `.` or `e`); `0.0` / `-0.0` distinct in text and under `=`; non-finites are `nan`, `inf`, `-inf`; every NaN is one quiet payload (`0x7FF8000000000000`) so `nan = nan` (§2.12). The shortest round-trip rule is implemented by Ryu in the C runtime (`mn_format_float`), which is normative; the interpreter must match it byte for byte. |
| nullary constructor | bare name: `None`, `Red`, `Empty`, `JsonNull` — no parentheses |
| constructor with payload | call syntax: `Some(1)`, `Ok(3)`, `Rgb(1, 2, 3)` — comma-space between fields |
| record | `Point(1, 2)` — declaration order, same call syntax |
| `(List T)` / `(Arr T n)` | `[1, 2, 3]` — comma-space between elements |
| `(Map K V)` | `{"a" => 1, "b" => 2}` in sorted key order, the same spelling as a map literal |
| product / n-tuple | `(1, "a", true)` |
| `(Maybe T)` / `(Result T E)` | `None`, `Some(1)`, `Err("x")`, `Ok(3)` |
| `Ref`, `StringBuffer`, `Fn` | **no spelling — a compile error to show** (§2.12). Debug output is a separate contract: §2.16 |

**Constructor-call text (LANG-01).** Nullary constructors are bare names with no
parentheses: `None`, `Red`, `Empty`, `JsonNull`. Constructors with payloads and
records use call syntax with comma-space between fields: `Some(1)`, `Ok(3)`,
`Point(1, 2)`, `Rgb(1, 2, 3)`. Lists, maps, and products use their literal
forms: `[1, 2]`, `{"a" => 1, "b" => 2}` in sorted key order, and
`(1, "a", true)`. `Ref`, `Fn`, and `StringBuffer` have no canonical text form;
showing one is a compile error (§2.12), and their debug spelling belongs only to
§2.16.

**Round-trip.** Every spelling in this table is a valid Menard expression that
reads back through the reader as a value equal to the original under `=`. Nested
values compose: `[Some(1)]`, `Box(None)`, `Point(1, [2])`. A source literal may
spell the same bytes with the escapes in [syntax.md](syntax.md) §1.4; those
spellings are decoded before the value exists. `show` keeps the one spelling in
the table, raw bytes included, so a string that is not valid UTF-8 still has a
spelling. `Float` text obeys LANG-02: `nan`, `inf`, and `-inf` are the only
non-finite lexemes; `-0.0` and `0.0` are distinct in text and under `=`; and the
shortest round-trip grammar reads back to the same f64 bits.

What is **not** revisable is that the interpreter and the compiled program
implement the *same* table, and that the table is total and injective over the
bits of a value. The shortest-round-trip rule for `Float` is singled out because
it is the one entry most likely to differ between an implementation using the
host's native formatting and one using a hand-written formatter.

### 2.14 What the bootstrap gate proves, and what it does not

`bc0 == bc1` is the project's headline criterion, and it is worth being precise
about its power.

**It proves agreement.** One compiler, executed by the reference interpreter
(stage0) and executed as native code built from its own output (stage1),
produces byte-identical bitcode for its own source. The two executions share nothing
but the compiler's source text: one runs on the interpreter's evaluator and its
TypeScript built-ins, the other on emitted LLVM bitcode and the C runtime. This is
strong evidence for all four determinism obligations (§2.11) and for the
fidelity of the self-host.

**It is partly a correctness check, and it is worth knowing exactly which
part.** One side of the comparison is the oracle. So a miscompile of any
construct the compiler *itself* uses, on values the compiler itself produces, in
a way that reaches the compiler's output, makes stage1 behave differently from
stage0 and fails the gate. For the subset of the language the compiler
exercises, the gate is a differential test of the backend against the oracle, on
the largest program the project has.

**It does not prove correctness.** The gate is blind to three classes of bug:

- **Bugs in the compiler's own logic.** Both executions run the same source, so
  a desugaring that drops a case, a typer that accepts the wrong program, or an
  emitter rule that is wrong for every program is wrong identically in stage0
  and stage1 — and the IR they agree on is wrong.
- **Backend bugs the compiler's run never reaches.** A construct the compiler
  does not use, an operand range it never produces, or a failure that does not
  affect its output is outside the comparison.
- **Bugs the interpreter and the runtime share.** A `Map` that aliases instead of
  persisting (§2.3) in both, or a canonical text form (§2.13) both get wrong,
  agrees with itself.

One concrete instance of the second class is **`show` of a built-in composite
printing `#<obj>`** while the interpreter prints `Some(1)` / `[1, 2]`: the
compiler's own artifact does not depend on `show` of those values, so
`bc0 == bc1` stays green. The hermetic corpus (`tests/corpus/show.mnd`) and the
interpreter-versus-native oracle are what catch it, not the gate.

§2.2 supplies a concrete instance of the second class: a naive multiply of two
tagged words is natural to write, wrong, and **perfectly deterministic** — and it
is right on the small operands a compiler multiplies. It passes the gate and
produces wrong numbers forever. A `Float` box given `ordinary` layout is the same
shape of error: the compiler barely uses floats, the interpreter has no heap to
scan, and the comparison never sees it. So is a collector that frees a live
object in a pattern the compiler's run does not produce, and an unwritten slot
traced as a pointer (§2.2).

Consequences, and they are structural rather than cosmetic:

- **Correctness evidence lives elsewhere**: the reference interpreter (§5)
  run against every corpus program, the semantic test suite, and review. The
  gate is chiefly an *agreement* oracle, not a *correctness* oracle. §1.2
  separates the two deliberately.
- **The interpreter is load-bearing**, not a nice-to-have. The interpreter is
  the only artefact in the project whose job is to be *right* rather than to
  *agree* — and it also runs the compiler source to produce stage0.
- **The corpus extends the gate's reach.** Every corpus program is run by the
  interpreter and compiled by stage0 and by stage1, and all three outputs must
  match. That is the same differential test the gate performs, applied to code
  that exercises what the compiler does not.
- **Deterministic-wrong needs its own test discipline.** A bug in the compiler's
  logic is invisible to any comparison between two executions of that logic, by
  construction. What catches it is boundary-value corpora (overflow, division,
  shift edges, aliasing) checked against the oracle, and readable, reviewed
  emission code.

**Derived order versus call-site predicates.** Output paths do not take a
caller-supplied ordering predicate, and the reason is that a predicate does not
remove the hard part — it *relocates* it. Every call site still needs a total
order, each written separately, and the audited discipline moves from "did
you sort at all?" — which the derived design removes entirely — to "did every
site sort with the *same* total order?", which is strictly harder and has no
central definition to check against. Inconsistent orders are as fatal to the
fixed point as absent ones. The derived design converts an unbounded per-site
discipline into a bounded, central, per-type definition. The one legitimate
residual use of a caller-supplied order is human-facing display, which is outside
the fixed point and stays there.

### 2.15 The host seam

A self-hosting compiler cannot be written without an OS interface: it reads
source, writes IR, takes flags from `argv` and sets an exit code. So this surface
is on the critical path to self-hosting, not a later nicety — **the compiler is
the first client.**

#### Marking: `!` for mutation, `extern` for the OS

Two different things need to be visible in source, and they get two different
markers rather than one shared one.

**`!` marks observable mutation.** Precisely:

> `!` marks a call that changes state the caller can still observe afterwards:
> mutation of a value reachable from an argument. *Observable* is the operative
> word — memoisation the caller cannot see does not qualify (`Buf.to-str`), and
> neither does talking to the operating system, because a stream is not a value
> you hold.

This is the convention's classic meaning: Scheme's `!` is mutation (`set!`,
`set-car!`, `string-set!`), and there is no `display!` or `read-char!` in Scheme.
Extending it to cover *purity* would be a gesture at an effect system — the
feature §1.3 excludes — and the gesture could not be completed, because the
convention does not propagate: a function calling `print` is not itself marked,
so a reader of a call to that function would learn nothing.

**The consequence is that `!` is rare, and every use of it means the same
thing.**

| Operation | `!`? | Why |
|---|---|---|
| `set!` | **yes** | The anchor case |
| `Buf.append!`, `Buf.append-byte!`, `Buf.clear!`, `Buf.take-str!`, `Buf.append-show!` | **yes** | The buffer is visible through the argument |
| `Buf.to-str` | **no** | Non-destructive — the sharp distinction from `Buf.take-str!` |
| `print`, `println`, `write`, `dump`, `read-file`, `write-file`, `exit`, `spawn`, … | **no** | They touch the OS, not an argument |

The published surface — `stdlib/` — therefore uses `!` on **one special form and
five functions**. Applying the rule there is a decision about six names, not a
judgement call on every I/O call. A lint checks that surface. `Buf.append-show!`
is the fifth function: it lives in `std/string-buffer` and mutates the buffer it
is given (§2.8.3). The compiler's own helpers (`emit!`, `bitsink-flush!`, and the rest)
are local imperative names, and this convention does not propagate into them.
The transitive case — "this calls something that mutates its argument" — is an
effect system, which stays out. The mitigation is the size of the published list.

Neither `panic` nor `exit` carries `!`: the program stopping is not mutation of a
value reachable from an argument.

**The OS boundary is marked by `extern`.** Every ambient operation is an
`extern`-backed wrapper. Seam `extern` bindings are confined to `stdlib/sys.mnd`,
`io.mnd`, `fs.mnd`, `proc.mnd`, `time.mnd`, `sched.mnd` and `net.mnd` and declare
**`mn_*` only** (§2.7). Foreign FFI may declare non-`mn_*` `extern` only in
modules whose path contains `/ffi/` (not under `stdlib/`). So the boundary is
**structural and enforceable**: a module cannot reach `write(2)` without
importing a seam module, and a CI lint can refuse a misplaced `extern`.
`std/time` wraps the wall clock (`mn_now_ms`); filesystem metadata such as
`mtime` stays on `std/fs`. Cooperative task deadlines use a separate monotonic
clock (`mn_mono_ms`) and `mn_task_wait_until` / `mn_task_sleep_ms` on the
internal task seam (`std/sched`) — not the public process-spawn surface (Tier 2
still refuses arbitrary child timeouts). The harness seam `spawn-capture-timeout`
is the single deadline-bearing spawn helper: it kills its own captured child on
the `mn test --timeout` deadline and returns `SpawnError.TimedOut`, without
exposing signal control or a timeout variant of `spawn`. Public timeout wrappers
live on `std/task`, `std/actor`, `std/net`, and `std/http`. On timeout, mailbox
queues and TCP fds stay intact unless a documented rule says otherwise (e.g. a
failed `connect-timeout` closes the socket). The interpreter advances a virtual
monotonic clock to the next deadline when idle so tests stay deterministic.

One thing is given up, and it should be stated plainly: one-glyph greppability
for "can touch the outside world". The replacement is a grep for `extern`, or
better a lint, and the audit is *stronger*, because imports and externs are
checked by a tool while a naming convention is checked by nobody.

**Why only mutation, and not ambient writes?** Because marking ambient *writes*
alone would be backwards for this project. The fixed point's hazard is an *input*
reaching an output — a `read-file` is the live threat, and a `write-file` is how
the compiler does its job. Marking writes and not reads is exactly the wrong way
round, and marking both is the conflation this rule removes.

**Why not a naming prefix** (`io-print`, `sys-write`)? Visual noise on a large
fraction of the compiler's statements, when the module boundary already carries
the same information in a form the compiler checks.

#### The surface, in tiers

**Tier 0 — the bootstrap floor.** All a self-hosting compiler needs. Note what is
*absent*: no directory listing (imports use explicit relative paths), no
environment, no process spawning, no stdin. The interpreter must provide this
tier over the **real** filesystem as well as the virtual one, because stage0 is
the compiler running on the interpreter (§3.5): it reads real source files, takes
real arguments, writes real IR and sets a real exit code.

These names are **module exports**, not part of the global environment.
`print`, `println`, and `dump` stay ambient (§2.8.1). `IoError`, the spawn
types, and `write` / `exit` / `read-file` exist only by importing the module
that publishes them. The interpreter still implements the `mn_*` symbols behind
the wrappers.

```
; std/sys
exit(code: Int) -> Unit
arg-count() -> Int
arg(i: Int) -> Str
getenv(name: Str) -> Maybe Str

; std/io — named streams, not the raw descriptor numbers
pub let stdin = 0
pub let stdout = 1
pub let stderr = 2
write(fd: Int, s: Str) -> Result Unit IoError          ; raw bytes to any fd
read-file(path: Str) -> Result Str IoError
write-file(path: Str, data: Str) -> Result Unit IoError
```

**Tier 1 — the utility surface.**

```
getenv(name: Str) -> Maybe Str                         ; §2.11.B: may not reach output
read-stdin() -> Result Str IoError
list-dir(path: Str) -> Result (List Str) IoError       ; canonical order (§2.11.O)
exists(path: Str) -> Bool
append-file(path: Str, data: Str) -> Result Unit IoError
remove(path: Str) -> Result Unit IoError
rename(from: Str, to: Str) -> Result Unit IoError
```

**Tier 1½ — process spawning.** The argv functions specified in the next
subsection.

**Tier 2 — outside the surface.** Streaming *child* I/O, arbitrary child
timeouts, `kill`, signal handling, per-spawn working directory or environment,
OS threads, a general `chdir!`. The one deadline-bearing helper,
`spawn-capture-timeout`, exists only for the `mn test` harness: it kills its own
captured child on a relative millisecond deadline and returns
`SpawnError.TimedOut`; there is no public `kill`, no signal control, and no
timeout variant of `spawn`. Two things are refused **permanently**, not
deferred:

- **Shell-string execution** (`system`-style, "run this string"). Never.
- **`fork`.** Never, for the reason in the next subsection.

#### Network and TLS

`std/net` (TCP, UDP, and TLS) and `std/http` are the native network surface.
They are **native-only**: the interpreter has no virtual network, so every
`Result`-returning `Net.*` operation returns `Err(Unsupported)` (`IoError` tag
36), the `Unit`-returning close operations are documented no-ops, and
`Http.request` / `Http.serve` surface `Err(NetErr(Unsupported))` (CONC-10).
The hermetic oracle corpus excludes network and HTTP programs for that reason.

- **Seam and linkage.** The seam lives in `stdlib/net.mnd`, which declares only
  `mn_*` externs and is the only module that may reach sockets or TLS; a
  program cannot use the network without importing `std/net` (or a library that
  wraps it). `mn_tcp_*`, `mn_udp_*`, and `mn_tls_*` are backed by the C runtime
  and **OpenSSL**, linked with `-lssl -lcrypto` (platform include/lib paths are
  printed by `mn --print-toolchain`). There is no separate
  platform TLS stub and no general-purpose FFI path through this seam.
- **TLS verifies by default (CONC-03).** `Net.tls-client(fd, host)` takes the
  expected hostname and requires a peer certificate (`SSL_VERIFY_PEER`), verifies
  the chain against the **system trust store**
  (`SSL_CTX_set_default_verify_paths`), checks the hostname
  (`X509_VERIFY_PARAM_set1_host`), and sends **SNI**
  (`SSL_set_tlsext_host_name`). Failures are typed through the existing
  `IoError` cases, never a new `TlsError`: chain, hostname, or missing peer
  certificate is `TlsVerifyFailed`; a TLS protocol failure during the handshake
  (`SSL_ERROR_SSL`, non-verify, not unexpected EOF) is `TlsHandshakeFailed`;
  transport during the handshake is `Other(errno)` (else `EIO`); a clean TLS
  shutdown on read (`SSL_ERROR_ZERO_RETURN`) is `Ok("")`; an abrupt close,
  reset, or truncated TLS record on read is `Other(errno)` / `Other(EIO)`,
  never `Ok("")` (CONC-19). OpenSSL error queue text is drained and never
  printed to stdout or stderr.
- **Insecure opt-out is development-only.** `Net.tls-client-insecure` skips
  peer verification and hostname checking; it is never the default, and it
  still sends SNI so local SNI-aware servers work. `MENARD_TLS_CA_FILE` adds
  extra PEM trust roots for tests and operations, and `MENARD_TLS_SNI_NAME` /
  `MENARD_TLS_SNI_CERT` / `MENARD_TLS_SNI_KEY` select an alternate server
  certificate by SNI; these hooks are environment variables, not public Menard
  API.
- **Parkable, with deadlines (CONC-02).** Network waits and TLS handshakes park
  through the task seam (`mn_net_poll` / `mn_park_fd`) rather than blocking the
  mutator; public timeout variants take a relative millisecond deadline and
  surface `IoError.Timeout`. A stalled peer cannot hold the single mutator
  forever. `tls-server` loads its certificate and key from paths; a missing
  path is `NotFound`.

#### Process spawning: argv, not a shell

A self-hosting language whose top-level build command is a shell script has moved
its own integration test *out* of the language. The driver exercises lists,
strings, file I/O, `Result`, exit codes and the whole seam; that is a program
which should be written in the language it ships, and it is a better test of the
runtime than any corpus file.

The distinction that matters is not *whether* a child process starts. It is
**what the caller writes**:

| Form | The caller writes | Verdict |
|---|---|---|
| Shell string | `"cc -O2 -o out out.bc"` | **Refused, permanently** |
| **argv vector** | `["cc", "-O2", "-o", out, ir]` | **Admitted** |

A shell string is unbounded ambient state in one string: the shell does word
splitting, quoting, globbing, variable expansion, command substitution and `PATH`
lookup, and none of it is visible in the Menard source or controllable by a test.
The argv form has **already been split by the caller**, so there is no re-parsing
step and nothing to inject. This is not merely "less dangerous than `system`" —
for a build it is *the safer design*, because the argument list is data the
compiler can see, type-check, print and diff. The strongest argument against
exec-ing is an argument against the **string** form.

```
; std/proc
spawn(argv: List Str) -> Result SpawnStatus SpawnError
spawn-capture(argv: List Str, stdin: Str) -> Result SpawnOutput SpawnError
spawn-capture-timeout(argv: List Str, stdin: Str, timeout: Int) -> Result SpawnOutput SpawnError

type SpawnStatus =
  | Exited(Int)       ; the child's own exit code, 0..255 on POSIX
  | Signalled(Int)    ; reports signal death; it never acts on it

record SpawnOutput {
  status: SpawnStatus
  stdout: Str
  stderr: Str
}

type SpawnError =
  | NotFound
  | NotExecutable
  | Permission
  | InvalidArgument
  | TooManyArguments
  | TimedOut
  | Unsupported
```

The forms above are the whole surface: one lets the child use our stdio, one
pipes it and feeds it a `Str` on stdin, and the harness-only deadline variant
kills its captured child and returns `TimedOut` after a relative millisecond
deadline (a non-positive timeout means no deadline). Everything a build or the
test harness needs is here; everything else is refused (§1.3). Note that
`NotFound` and `Permission` are nullary, so they are static singletons (§2.2.1)
— the child's failure path allocates nothing.

Ten rules, each of which must hold identically in the C runtime and in the
interpreter. The first six are the ones that make two implementations agree; the
rest are the ones that keep this from becoming a process-control library.

1. **No shell, ever.** argv is passed through unmodified. There is no string
   form.
2. **No implicit `PATH` lookup.** `argv[0]` is resolved exactly as the OS
   resolves a path — absolute, or relative to the child's inherited working
   directory. A bare name therefore means *the file `./name`*, not "whatever
   `PATH` says". A caller that wants a `PATH` search calls `(find-on-path)` from
   the prelude (§2.8.3), which reads `PATH` **in visible Menard code**. The rule
   follows the same principle as `dump`'s isolation: ambient influence that
   determines *which program runs* should be written down, not hidden in a
   primitive. It is also what makes the driver's toolchain choice auditable — a
   build system's "which `clang` did I actually get?" is a real class of bug, and
   this design cannot have it.
3. **The child's environment is inherited, and this is a hole the caller owns.**
   `clang` needs `PATH`, `TMPDIR` and so on to function, so inheriting is the
   only workable default. The distinction from rule 2 is the point: the
   environment may affect *how* a known program behaves, but not *which* program
   runs. §2.11.B governs the consequence — a child's behaviour may not reach
   emitted bytes — and it cannot, because bitcode emission never spawns. Passing an
   explicit environment is refused (§1.3).
4. **The child's working directory is inherited.** There is no `chdir!`: it is
   a process-global mutation that would make the meaning of every relative path
   depend on where the program has previously been. A per-spawn working
   directory is refused (§1.3).
5. **A `Str` containing a NUL byte cannot be an argument.** `Str` is arbitrary
   bytes (§2.3) and POSIX argv is NUL-terminated, so this is where the two meet.
   Passing one is `InvalidArgument` — **never silent truncation**, which is the
   failure this rule exists to prevent. This is the only place in the language
   where a `Str` is judged rather than passed through, and it fails loudly.
   Likewise, an empty `argv` is `InvalidArgument`.
6. **Exit statuses are not conflated.** The kernel reports a normal exit and a
   signal death as different things and they are kept apart, because they *are*
   different: a build that treats `SIGSEGV` as "exit 11" reports a crash as a
   status. The shell's `128 + n` folding is **not** adopted by the primitive; a
   driver that wants that convention applies it itself, in Menard, where it is
   visible (`status-exit-code`, §2.8.3). `exit` takes its code **truncated to
   8 bits**, identically in the runtime and the interpreter.
7. **No `fork`.** This is a garbage-collected runtime, and `fork` copies the heap
   *and the collector's and allocator's state* into the child: a half-filled
   object, a shadow stack that no longer corresponds to the new machine stack, a
   nursery pointer into a copy-on-write region. None of it is safe and none of it
   is needed for a build. `posix_spawn` — which the C runtime uses, and which is
   precisely "a fresh image with a fresh heap" — covers the use case. The
   interpreter cannot usefully fork either, so this rule also happens to be what
   lets the two implementations agree on what a child *is*.
8. **No signals, no general timeout, no streaming.** `Signalled` is *reported*
   and that is all: the parent installs no handlers and forwards nothing.
   `spawn-capture` takes stdin as a whole `Str` up front. The harness-only
   `spawn-capture-timeout` adds one narrow deadline that kills its own captured
   child and reports `TimedOut`; it is not a general process-control surface. A
   hung child still hangs the build; arbitrary child timeouts and signal handling
   are refused (§1.3). Refusing these is also what keeps this surface from
   growing into a process-control library — each one is a plausible-sounding
   addition that does not serve a compiler.
9. **Errors are a closed Menard variant, never `errno` and never a message.**
   Same discipline as `IoError` below, and for the same reason: the *Menard*
   taxonomy is the contract, and a locale-dependent `strerror` must never reach a
   compared diagnostic.
10. **`Unsupported` is the interpreter's escape hatch.** The interpreter can be
    run with spawning disabled, in which case every call returns
    `(Unsupported)`. That is what makes the hermetic corpus claim (§3.7)
    enforceable rather than aspirational.

**What this does to the fixed point: nothing — and the asymmetry is the reason.**
The compiler's *output* never consults a child. `spawn` is a **driver**
operation: the driver runs the compiler, the compiler emits bitcode, and bitcode emission
is a pure function of the source text. So obligations O, I, T and A (§2.11) are
untouched, and §2.11.B's rule does the work: the toolchain may determine whether
the build *succeeds*, never what the compiler *emits*. Two rules do follow:

- **A child must not inherit fd 1 when fd 1 is the artifact.** The driver's
  streaming path (`mn emit`) spawns nothing; a child's stdout and stderr would
  otherwise interleave with emitted IR on the same descriptor. Same class as
  §2.16's "`dump` never goes to fd 1", and checkable the same way — by grep.
- **Child output must never be compared.** Captured `clang` stderr contains paths
  and versions. A diagnostic built from captured child output is not
  deterministic, exactly as a `dump`-derived one is not.

**And the path hazard this creates.** Once a driver hands paths to `clang`, an
absolute path has a route into the artifact: through the IR's `source_filename`
and module identifier, which the compiler emits. Hence the rule in §2.11.I:
**paths in the IR derive from the module path as the user gave it, never from a
resolved absolute path.** The gate supplies the same path to stage0 and stage1,
so this is deterministic by construction; a build that resolved paths first would
not be — and the interpreter and the runtime would resolve them differently.

**Cost:** ~160 lines of C, ~150 of TypeScript, and a `SpawnError` taxonomy
implemented twice. It is smaller than `Map` and it is the same kind of work — a
second implementation of a narrow interface.

#### The driver (`mn`)

The client that justifies the whole seam. Written in Menard, shipped with the
compiler, ~350 lines:

```
mn emit  <file.mnd>              ; bitcode to stdout. Spawns nothing.
mn check <file.mnd>              ; typecheck only, no output
mn build <file.mnd> [-o out]     ; emit bitcode, spawn cc, link, rename
mn run   <file.mnd> [args…]      ; build, then spawn the binary
mn <file.mnd> [arg…]             ; same as run; every following word is an argument
mn --version                     ; Menard semver, git sha, build date, bun/clang/openssl/llvm, target
mn --print-toolchain             ; cc, runtime include/lib, bun, llvm, openssl paths/version
```

Its rules, all of which fall out of the subsections above:

- **No shell.** `cc` is invoked with an argv list built in Menard.
- **No `PATH` lookup for `cc` or for the runtime object.** Both come from flags
  (`--cc`, `--runtime`) with build-time defaults recorded by the build. The
  default is a path, not a name, and `mn --print-toolchain` prints what it will
  use — which is the auditability rule 2 exists to make possible.
- **Intermediates go beside the output, never in `TMPDIR`.** `out.bc` and the
  linker's output are built at temporary paths next to `-o`, then `rename`d
  into place. `rename` is atomic, so an interrupted or failed build **never
  leaves a stale artifact** — which is what makes it safe to interrupt
  `make bootstrap`, and what stops a later gate run from comparing a half-written
  binary.
- **`mn emit` spawns nothing**, so no child can inherit the descriptor carrying
  the artifact.
- **`mn run` maps the child's status to its own exit code** via
  `status-exit-code` (§2.8.3), and then `exit`s with it. `Signalled n`
  becomes `128 + n` — the shell convention, adopted *at the driver layer only*,
  in a named prelude function, and never in the primitive.
- **The driver is inside the coupled surface.** If the gate's artifacts are
  produced by the driver, then the driver's `argv` construction, path handling
  and spawn ordering are part of what must be deterministic, and §1.2's third
  success criterion is the test: the driver's artifact must be byte-identical to
  the harness's.

#### `IoError`: a closed Menard variant, never `strerror`

```
type IoError =
  | NotFound
  | Permission
  | Exists
  | IsADirectory
  | NotADirectory
  | InvalidPath
  | TooLarge
  | Timeout        ; deadline on a parkable wait (task / net)
  | Unsupported    ; host cannot perform the op (e.g. net under mn inter)
  | Other(Int)     ; Int is a Menard code, never errno
```

Two rules, both load-bearing:

- **No `strerror`, no errno, no OS message text.** `strerror` is locale-dependent,
  and §3.7's negative tests compare messages byte-for-byte. The runtime maps
  `errno` into this variant; the interpreter maps Bun's exception `code` into
  it. The *Menard* taxonomy is the contract.
- **This is a fifth agreement obligation (§2.11.B), alongside arithmetic.**
  The interpreter sees a JS exception; the runtime sees `errno`. Both must produce the
  *same* case for the same failure. Interrupted reads are retried rather than
  surfaced; partial writes are looped. Neither host's detail may reach behaviour.

The six nullary cases are static singletons (§2.2.1); `Other(n)` is not, since
it carries a code.

#### Six rules

1. **`print` / `println` emit; `write` targets a fd; `show` spells.** A `Str`
   passed to `print` or `println` is written as **raw bytes** (no quotes). Any
   other argument must be showable and is emitted as the bytes of `show(a)`.
   Neither form adds a newline except `println`, which appends one `0x0a`.
   `write` remains the host-seam primitive for raw bytes to an **arbitrary** fd
   (so IR goes out with `write(stdout, ir)`, not through `show`). `show` alone never
   touches a stream — it only builds the unique spelling (§2.13).
2. **stdout and stderr are byte streams.** No newline translation, no encoding
   conversion, no locale — otherwise the gate breaks across platforms. Files are
   opened in binary mode for the same reason.
3. **Paths are raw `Str` bytes, never normalised, and never reach emitted bytes.**
   Diagnostics use paths relative to a root, or prefix-mapped (§3.6).
4. **Nothing ambient reaches emitted bytes** (§2.11.B): no environment value, cwd,
   time, hostname, locale, errno text, or absolute path. The audit is over
   `extern`, not over a name.
5. **Output ordering is deterministic.** `list-dir` returns the canonical order
   (§2.11.O), not the OS's. Buffers are flushed before exit; stdout and stderr
   are separate streams with no interleaving guarantee.
6. **The interpreter implements the same surface, over a virtual filesystem**, so
   corpus tests stay hermetic and byte-comparable (§3.7), **and over the real
   filesystem** when it hosts stage0 (§3.5). This is the second implementation of
   the seam — see the note below.

**The dual-implementation note.** Collectively, §2.8.2 and §2.15 are the parts of
the surface implemented **twice**: the C runtime and the interpreter each must
provide `Map`, `StringBuffer`, the string operations, the OS seam and the two
spawn forms, agreeing exactly. That is the same tax as the language's evaluation
semantics, which the interpreter and the backend also each implement, and it is
why the built-in surface is kept as small as the tier rules allow. It is also the
one part of the design where "just add a function" is not cheap. The tax is paid
**once per operation**, not once per compiler: there is one compiler, and it is a
*client* of this surface, never a second provider of it.

### 2.16 Debug output

Debugging needs to see inside `Ref`, `Fn` and `StringBuffer` values, which `show`
must refuse (§2.12). So debug output is a **separate printer with a different
contract**, and its isolation is structural rather than conventional.

#### Why a separate printer, rather than relaxing `show`

The reasons `show` is closed to `Ref` and `StringBuffer` are in §2.12, and they
are not pedantry: for both types the value *is* the identity, so a contents-based
`show` would not be a function of the value, would break the injectivity §2.13
requires, would be inconsistent with the identity equality §2.12 defines, and —
because showability composes — would let a buffer's current contents reach an
emitted byte through any container holding one.

Debugging wants the opposite of every one of those properties. So it gets its own
operation rather than a weakened `show`.

#### The operation

```
let dump[a](v: a) -> Unit    ; loose structural text to fd 2 (stderr)
```

- **Compiler-known intrinsic** (§2.8.1), because it must inspect values the type
  system calls opaque — and a prelude function cannot reify a `Ref`'s or a
  closure's representation.
- **It is the same traversal as `show`, with a loose policy.** One derive engine,
  one memoisation table, one termination argument; the policy differs. So the cost
  is small (§7), and the two printers cannot drift in the parts they share.
- **No predicate.** Any type is dumpable, including `Tree (Ref Int)` and
  function types. There is nothing to check because nothing is promised.
- **No `!`,** under the rule in §2.15: it touches a stream, which is not a value
  you hold, so it is not mutation.

Looseness, precisely — `dump` agrees with `show` (§2.13) on every showable value,
and extends it:

| Value | `dump` output |
|---|---|
| `Ref` | `(Ref <contents>)` — dereferenced, **never the address** unless the contents are themselves opaque |
| `StringBuffer` | `(StringBuffer "contents…" N)` — the contents, `show`-escaped, plus byte length |
| `Fn` | `(Fn <symbol-or-address> env=<dump of environment>)` |
| `Sym` | same as `show` |
| anything else | whatever `show` produces |

Two entries deserve comment.

- **The closure's environment is included.** Debugging closure conversion and
  capture (§2.6) is a real, predictable need in this project, and the environment
  is the thing that goes wrong. Dumping it costs nothing.
- **`Fn` names are addresses by default.** Recovering a *symbol* name at runtime
  needs a table the default build does not carry; `--debug-symbols` could emit
  and consult one. Note that an address here is **legal**, because of the
  isolation rule below.

`dump` does **not** report static-ness. A deduplicated literal and an equal heap
`Str` dump identically, because the difference is invisible to the language
(§2.2.1) — and fd 2 is not an excuse to leak it, since the point of the rule is
that no operation may notice.

#### The isolation rule, which is the whole design

> **`dump` writes only to fd 2. Debug text has no way to become a value.**

- There is **no `Debug` type** and **no accessor** that turns debug text back into
  a `Str`. The only consumer of a dump is the fd-2 writer.
- Therefore debug text cannot reach an emitted byte — not by accident, not
  through a container, not through a `show`, not through an alias. Obligation
  **I** (§2.11.I) is untouched.
- The payoff is the property you want when debugging: **a forgotten `dump` cannot
  break the fixed point.** No cleanup pass is needed before a bootstrap run, and a
  debug call left in a hot path costs one write to fd 2 and nothing else. That is
  why `dump` is safe to sprinkle.
- **Consequence, stated because it is unusual:** `dump` output is the only thing
  in the system permitted to be **non-reproducible** — it may contain addresses,
  and it may differ between the interpreter and a native build. That is
  permitted *because* it cannot be an emitted byte.
- A **two-step design** — a built-in nominal `Debug` type, so that debug text
  could be passed around and composed — is rejected. It buys composability
  at the cost of a built-in type whose value can leak the moment an accessor is
  added. Programmatic access is refused (§1.3); introducing it would require a
  deliberately chosen accessor rather than an accidental one.

#### Two kinds of text on stderr, with opposite rules

This is the trap this design introduces, and it is worth its own paragraph
because it is silent:

| | Compiler diagnostics | `dump` output |
|---|---|---|
| Stream | stderr | stderr |
| Deterministic? | **Yes — required** (§3.7 byte-compares messages) | **No** — may contain addresses |
| May be compared in tests? | yes | **never** |

So: **never call `dump` from a diagnostic path**, or the negative tests become
flaky; and **never byte-compare `dump` output** — capture fd 2 instead if a test
genuinely needs to assert on it. The three-mechanism summary is: `show` is the
canonical text in the artifact, diagnostics are deterministic human text beside
the artifact, and `dump` is non-reproducible text that must never be either.

#### Cycles and depth

`show`'s termination argument depends on **immutability**: immutable structures
cannot be cyclic, so structural traversal terminates by construction. `Ref`
breaks exactly that assumption — a `Ref` can be made to point at a structure
containing itself. `dump` therefore needs a **fixed depth cap** (16), printing
`...` on truncation, rather than a visited set. A cap is preferred because it
needs no per-call state, cannot itself diverge on a large cyclic graph, and is
trivially identical in both hosts.

`Ref` is the only mechanism in Menard that makes cycles constructible. Static
objects in particular cannot: they are immutable and their contents are fixed at
compile time. Any change that made cycles constructible in a *showable* type
would move `show` outside the fixed point and make the gate fail intermittently —
which is one more reason the reference-type list is closed (§2.3).

#### Not elided

`dump` calls are **never compiled away**. A `--no-debug` elision is refused
because eliding a call skips **evaluating its argument**, and in a language with
effect-ful calls the argument may have effects — so elision would be a semantic
change, and reasoning about when it is safe is the effect-system question §1.3
rules out. If a call is unwanted, delete it; if it is hot, the call site is cheap
enough.

#### Name

`dump` rather than `print-debug`, deliberately: it is **greppable**. You want to
find every debug call in a codebase, and `dump` cannot be confused with `print`
or `write` in a grep. The name carries no promise about the *format*, which is
unspecified beyond the table above and may change freely.

---

## 3. Implementation strategy

### 3.1 Pipeline

This is the pipeline of **the** compiler — the only one, written in Menard under
`src/`. The same source runs in two ways: on the reference interpreter (stage0,
§3.5), and as a native binary built from its own output. Nothing in the pipeline
knows or may depend on which.

```mermaid
flowchart LR
    A["source .mnd"] --> B["reader<br/>Ast + Span"]
    B --> C["desugar<br/>special forms"]
    C --> D["typer<br/>instantiation, may-collect"]
    D --> E["closure conversion<br/>shape descriptors"]
    E --> F["rooting analysis<br/>shadow-stack push/pop"]
    F --> G["emit LLVM bitcode (.bc)<br/>alloca + mem2reg, static pool"]
    G --> H["clang -O2"]
    I["runtime.c<br/>alloc, GC, intern, strings, maps, buffers"] --> H
    H --> J["native binary"]
```

Below the point where **bitcode** leaves the compiler, the **driver** (§2.15) takes over:
it writes the `.bc` bytes, spawns the toolchain, links the runtime and renames the result
into place. The compiler proper stops at the bitcode box. Textual LLVM (`llvm-dis`)
is a human debug aid only — never the compared artifact or the driver's input.

**Pass ordering constraints** (violating these causes subtle miscompiles):

1. Desugaring and `match` expansion happen **before** typing. Rest-parameter
   packing happens after desugaring and before typing: a call is rewritten
   into one list argument, and the typer never sees `...`.
2. Alias expansion happens **before** typing — the typer only ever sees canonical
   types (§2.3). The display view is assembled from recorded source spellings at
   diagnostic time.
3. Closure conversion happens **after** typing.
4. Rooting analysis happens **after** closure conversion — closure conversion is
   what creates the environment pointers that are live across allocations.

The **static pool** (§2.2.1) is built during the final emission pass, since it is
a property of the program image rather than of any source-level structure.

### 3.2 Frontend

Reader, span tracking, tree printing, `--dump-after=<pass>` for every pass. The
dump flag is not a nicety; it is the primary debugging tool for §3.8. The reader
enforces the casing rule and the `!` hygiene rule (§2.1), and works in **bytes**
(§2.3).

The reader is also where `Str` and `Float` literals are first identified as
candidates for the static pool, since it is what knows their bytes (§2.2.1).

**The interpreter has its own front end** — reader, desugar and typer, in
TypeScript (§3.9) — because it must parse, check and run programs, the compiler
among them, without a compiler. So the front end is the one part of the pipeline
with two implementations. They must accept and reject exactly the same programs,
and report the same diagnostic code at the same primary span; the negative corpus
(§3.7) checks both against the same fixtures.

### 3.3 Typer

- Local inference for `let` and lambdas; declared signatures at top level.
- **Instantiation, not inference.** Type parameters are declared (§2.3); use
  sites are solved by unification of the declared scheme against argument types.
  Top-level and explicit-parameter local functions generalize; ordinary local
  lets do not. There is no implicit generalization step and no Hindley–Milner
  inference. The value restriction applies: only syntactic values may be
  generalized, so a `let`-bound `(Ref T)` such as `ref([])` can never become
  polymorphic.
- **No pointer maps.** The collector does not consult per-type field maps
  (§4.3), so the typer does not compute them.
- Computes **capture analysis** for closure conversion.
- Computes **may-collect** per function: does this function reach the allocator?
  Functions that don't need no rooting at all — in a compiler, that is most of
  them (reader, matcher, printer).
- Implements the **showable**, **orderable** and **equatable** predicates
  (§2.12) on expanded types, at instantiation sites, rejecting violations at the
  point of use. Including the `Map` key rule and the non-showability of `Ref`,
  `Fn` and `StringBuffer`. `dump` **requires no predicate** (§2.16).
- Records the **display view** of every annotation (§2.3) for diagnostics.
- Enforces export rules (§2.7): a `pub` signature may not mention a private
  nominal type.
- Emits exhaustiveness errors with the missing constructor named.

The typer also assigns each constructor its **layout kind** and, for nullary
constructors, its **static** location (§2.2.1) — the one place these are decided,
so that the emitter and the collector cannot disagree about them.

The typechecker is the largest single component. Budget accordingly.

The interpreter's typer implements the same typing rules, without the
compiler-only outputs (capture analysis, may-collect, layout kinds). It checks
every program before the interpreter runs it — including the compiler, before
stage0 starts — so the compiler's source is type-checked by an independent
implementation on every bootstrap, and the compiler then checks itself.

### 3.4 Backend

- **The compiler's product is LLVM bitcode (`.bc`), not textual IR (`.ll`).**
  An in-memory module is serialized with a Menard bitcode writer. `llvm-dis` may
  assist humans in debugging; it is never an input to the driver or to the
  agreement gate. The gate compares bitcode bytes: `bc0 == bc1` (§3.5).

- **Emit naive IR; let LLVM optimise.** One `alloca` per local, load/store on
  every access, and let `mem2reg` produce SSA. **Never hand-build phi nodes or
  reason about dominance frontiers** — this single choice removes the largest
  conceptual cliff in LLVM frontends.
- **Compile each polymorphic function exactly once.** No monomorphization, no
  code duplication (§2.6, §2.8.4). The only per-instantiation code generation is
  in the derive engine, which is generated code by construction. A static nullary
  constructor is likewise emitted once, shared by every instantiation.
- **Emit the static pool as LLVM globals**, each with `align 8` and a shape
  pointer to a static descriptor (§2.2.1). Alignment is required by invariant 2:
  a slot may hold one, and the collector's "even, non-zero" test must see it even.
  **Deduplicate by byte content and emit sorted by byte content** — both are
  emitted bytes, so both are determinism obligations (§2.11).
- **The constructor tag is read from the shape descriptor**, so a nullary variant
  is a single header word and `match` switches on the descriptor's tag (or
  compares shape pointers directly for nullary cases).
- Arithmetic emits the rules of §2.2 **literally**: `add`/`sub` on tagged words
  with no mask; every other operation untags, performs the native 64-bit op,
  reduces to 63 bits, and retags. `sdiv`/`srem` are preceded by an explicit zero
  check that panics, because LLVM's behaviour there is undefined, not merely
  unspecified.
- **Evaluate a constructor's fields before allocating it, and store them all
  with no intervening allocation.** This is the *no-partial-publication*
  discipline of §2.2, and it is what keeps the empty word out of published
  objects. Objects are built innermost-first. A static object is exempt because
  it is fully formed at compile time — and, being immutable and fully written,
  it trivially satisfies the rule.
- `switch` for `match` on tags and integer literals; comparison chains for `Str`.
- `musttail` for `recur`.
- C calling convention everywhere; the environment pointer is an ordinary first
  argument inside Menard code.
- **The IR's `source_filename` and module identifier derive from the module path
  as given**, never a resolved absolute path (§2.11.I, §2.15). This is easy to
  get wrong by calling a path-normalising helper "for tidiness", and it is a
  fixed-point failure when you do.
- Opaque pointers (`ptr`). Assume LLVM 17+ and **pin the exact version in the
  build**; record it in `--version` output (alongside Bun, clang, OpenSSL, and
  the target triple).
- **Link the TLS seam against OpenSSL.** The native link step adds `-lssl
  -lcrypto` (plus platform include/lib paths from the toolchain probe) so the
  runtime's `mn_tls_*` wrappers implement §2.15's verify-by-default, hostname
  check, SNI, typed failures, and parkable waits. The interpreter returns typed
  `Err(Unsupported)` for the network surface; that is a dual-host agreement
  boundary, not a fourth TLS implementation.

### 3.5 Bootstrap chain

There is one compiler, `C`, written in Menard. There is no bootstrap compiler in
any other language. The reference interpreter `I` runs `C` until `C` can run
itself:

| Stage | What it is | Built from |
|---|---|---|
| **stage0** | `C` running on the interpreter | the source of `C`, and nothing else |
| **stage1** | a native binary | `bc0`: stage0's bitcode for the source of `C`, linked with the runtime |
| **stage2** | a native binary | `bc1`: stage1's bitcode for the source of `C`, linked with the runtime |

```mermaid
flowchart TD
    SRC["compiler source (src/)<br/>Menard, written once"] --> S0["stage0<br/>the compiler on the interpreter"]
    SRC --> S1run
    S0 -->|"compiles its own source → bc0"| S1["stage1 binary<br/>clang(bc0 + runtime)"]
    S1 --> S1run["stage1 compiles the same source → bc1"]
    S0 --> CMP{"cmp bc0 bc1"}
    S1run --> CMP
    CMP -->|identical| OK["Agreement proven<br/>stage2 = clang(bc1) is stage1, byte for byte<br/>(not correctness — §2.14)"]
    CMP -->|differs| BAD["The interpreter and the native build disagree<br/>about what the compiler does. Bisect by pass dumps."]
```

The fixed point is

$$\mathit{bc}_0 = \mathit{bc}_1$$

byte-identical bitcode, and it is the project's definition of *agreement*.

**Why equality is expected one stage earlier than in a conventional
bootstrap.** In a bootstrap that starts from a *different* compiler, stage1 is
built by that other compiler and may legitimately differ from stage2, so the
fixed point is only reached at `stage2 == stage3`. Here stage0 and stage1 are the
**same program** — the source of `C` — given the **same input** — the source of
`C`. The only thing that differs is how the program is executed. So their outputs
must already be identical, and any difference is a disagreement between the
interpreter and the compiled code about what `C` does: a miscompile, an
interpreter bug, or a determinism failure (§2.11). The shape is that of
diverse double-compiling, with the interpreter as the diverse route.

**Consequences.** If `bc0 == bc1`, then `stage2 = clang(bc1)` is `stage1`, byte
for byte, provided the toolchain is itself deterministic. `make
check-fixed-point` builds stage2 and compares the binaries anyway, because it is
cheap and it is the check on that proviso. A third stage adds nothing.

**The bootstrap is source-only.** Nothing but the source of `C`, the prelude,
the runtime's C source and the interpreter's TypeScript source enters a
bootstrap. No compiler binary is committed, downloaded or cached between
bootstraps, so there is no binary whose provenance must be trusted: every
bootstrap starts from the interpreter.

**The interpreter is the reference semantics.** It must be *correct rather than
clever*, because when stage0 and stage1 disagree, the interpreter decides who is
wrong. In particular, its arithmetic must match the runtime's **exactly**,
including the 63-bit width and the operation-by-operation rules of §2.2 — and it
must model `Int` **untagged**, never constructing a tagged word (§2.2). It has no
static pool: it treats literals as ordinary values, which is exactly the
invisibility §2.2.1 requires.

**The interpreter is also a build host**, and that adds requirements an oracle
alone would not have. Each is an acceptance criterion of the interpreter stage
(§5), because the compiler cannot be developed on an interpreter that fails them:

- **The bootstrap floor over the real filesystem** — `argv`, `read-file`,
  `write`, `write-file`, `exit` (§2.15, tier 0) — and **modules**: one file per
  module, `import`, no cycles (§2.7). The compiler is a multi-module program that
  reads files and writes IR.
- **Recursion bounded by memory, not by the host's stack.** The compiler
  recurses over syntax trees and walks long lists. The interpreter's evaluator
  must not map Menard calls onto JavaScript calls one-for-one, or a deep enough
  input overflows the JavaScript stack; it keeps an explicit continuation stack
  instead. `loop`/`recur` runs in constant space.
- **Asymptotically honest built-ins.** `Map.set` is `O(log n)` with structural
  sharing (§2.3), `Buf.append!` is amortised `O(1)` (§2.8.2). A built-in that is
  correct but quadratic makes stage0 unusable long before it makes a test fail.
- **Throughput sufficient for stage0 to compile the compiler in minutes.**
  Stage0 is how the compiler is developed and tested (§5); a previous native
  build may be used for speed, but stage0 runs on every bootstrap and in CI, so
  its speed is a real cost throughout. It is tracked by a benchmark in the test
  suite.

**What is not permitted: bootstrapping from a previous native build.** A stage1
from an earlier checkout may be used to *develop* the compiler quickly, but a
bootstrap — and every gate run — starts from stage0. Otherwise a bug in an old
binary could propagate into a new one without ever being executed by the
interpreter, and the source-only property would be gone.

**Who invokes `clang` is a free choice, and the gate does not care.** A shell
driver and the Menard driver `mn` (§2.15) both produce the same artifact from the
same IR, provided both supply the same `argv` and the same environment — so
`make bootstrap` may use whichever is available, and the self-hosting acceptance
test is that they agree (§1.2, criterion 3).

### 3.6 Determinism requirements

The fixed point fails on nondeterminism long before it fails on miscompiles.
These are mandatory for every emission, and each maps to an obligation in §2.11:

| Requirement | Obligation |
|---|---|
| Output order is the type's, not the container's. Never emit from a traversal whose order depends on hash layout. | **O** |
| **Static objects are deduplicated by byte content and emitted sorted by byte content** (§2.2.1). | **O**, **I** |
| No addresses, allocation indices, intern slot indices, or hash-table positions in any output, including compared diagnostics. Symbols are identified by name. | **I** |
| `Ref`, `Fn` and `StringBuffer` values never reach output — they are non-showable (§2.12). | **I** |
| Debug text (`dump`) never reaches fd 1 and has no way to become a value (§2.16). | **I** |
| **Alias names never reach emitted bytes**; derived and instantiated names encode the expanded type. | **I** |
| **No absolute paths in the IR** — `source_filename` and module ids derive from the module path as given (§3.4). | **I** |
| **A spawned child never inherits the descriptor carrying the artifact**, and captured child output is never compared (§2.15). | **I**, **B** |
| `argv` lists handed to children are built deterministically, in a fixed order, from flags and inputs. | **I** |
| One spelling per value (§2.13). `Float` shortest-round-trip; NaN impossible; `−0.0` fixed. | **T** |
| Arithmetic is 63-bit and identically defined in the interpreter and the backend. | **A** |
| `IoError` and `SpawnError` cases are identical in the interpreter and the runtime; no `strerror`, no errno text, no locale. | **B** |
| No environment value, cwd, timestamp, hostname or absolute path reaches emitted bytes. | **B**, **I** |
| The audit for the two rows above is over **`extern` and module imports**, not over a name (§2.15). | **B** |
| **Network and TLS are native-only and native-typed**: the interpreter returns `Err(Unsupported)`, OpenSSL error text never reaches stdout/stderr, and `std/net` / `std/http` are excluded from the hermetic oracle corpus (§2.15). | **B** |
| **A child never inherits a descriptor carrying the artifact**, and network/TLS hides no ambient input into emitted bytes — bitcode emission never opens a socket. | **I**, **B** |
| `list-dir` and `Map.keys` hand out the canonical order, never the OS's or the hash's. | **O** |
| Hash seeds are fixed constants; no RNG, clock, pid, environment, or locale in output. | O, I |
| Symbol and definition emission order is **stable and explicit**. | **O** |
| Instantiation order and derived-function naming are deterministic, and depend on nothing that differs between the interpreter and the runtime. | O, I |
| **Nothing the compiler emits depends on how it is being executed** — no interpreter-only or runtime-only behaviour, no host-specific iteration order, no probe of which host is running. | **O**, **I** |
| No absolute paths in output: `-ffile-prefix-map`, `-fdebug-prefix-map`, or no debug info in the compared stages. | **I** |
| No timestamps, no build IDs, no random seeds, no environment-dependent output. | **I** |
| The compiler is **single-threaded**. Parallel emission is refused (§1.3) and is a determinism hazard. | O, I |
| The gate runs stage0 and stage1 in the same environment, with the same arguments and inputs. | **B** |
| The gate compares the **artifact only**; stderr is not part of it. Do not merge the streams. | **I**, **B** |

### 3.7 Testing strategy

| Layer | Method |
|---|---|
| Reader | round-trip print tests, fuzzing; casing and `!`-hygiene fixtures; **invalid-UTF-8 input** |
| Typer | negative tests: every error kind has a fixture, **including alias-aware messages**; the interpreter's typer and the compiler's must agree on the diagnostic code and primary span of every fixture |
| Type parameters | positive and negative instantiation tests; a non-showable instantiation rejected at the point of use |
| Semantics | **reference interpreter** as oracle (§5) |
| Backend | golden IR tests, one per construct |
| Whole compiler | **three-way agreement** on the entire corpus: each program's output under the interpreter equals its output when compiled by stage0 and when compiled by stage1; and stage0 and stage1 emit identical IR for it |
| **Interpreter as build host** | a compiler-scale benchmark (deep recursion, long lists, large maps, many modules) with a time budget, so a quadratic built-in or a host-stack dependency fails CI rather than a bootstrap (§3.5) |
| **Deterministic-wrong** | boundary corpora for overflow, division, remainder, shift edges, **`Map` aliasing**, and **`StringBuffer` copy-on-write**, checked against the oracle (§2.14) |
| **Derive engine** | per-type golden output for `show`, `=` and `compare`, including nested maps, recursive types and **parameterised types at several instantiations** |
| **Static pool** | a static `Str` and an equal heap `Str` are indistinguishable to `show`, `=` and `compare`; deduplication and emission order are golden-tested; a nullary constructor allocates nothing; stage0 and stage1 lay the pool out identically |
| **Representation invariants** | heap-verify asserts odd immediates, 8-byte alignment for heap **and** static objects, empty-word handling, and **that every scanned slot word is an immediate, the empty word, or an aligned object of the declared layout kind** (§2.2) |
| **`dump`** | output captured on **fd 2** and asserted on **structurally**, never byte-compared; a cyclic `Ref` graph must terminate via the depth cap; a closure's dumped environment shows captured values (§2.16) |
| **Canonical text** | one fixture per entry of the §2.13 table, byte-compared |
| **Buffers** | append after `Buf.to-str` leaves the earlier `Str` **unchanged** (copy-on-write); `Buf.take-str!` then reuse; growth across many appends; `Buf.clear!` then reuse |
| **Process spawning** | a **stub child** (§3.10) that echoes its `argv` and exits with a scripted status: the driver's `argv` construction is asserted **exactly**, the `SpawnStatus` decode is asserted, and every `SpawnError` case has a fixture (missing file, non-executable, a NUL in an argument, empty `argv`, deadline expiry). The stub is the *only* child the process-spawning suite spawns; the test runner's per-case children and the compiler toolchain are separate harness processes. |
| **Test runner** | `mn test` discovers `@test` and `@test-native` cases, isolates each case in a child process, reports `@test-native` as `skipped` in text and JSON unless `--native-only` runs only those, honours `--filter`, `--list`, and `--failed`, emits one JSON object per test, and enforces `--timeout` with `E_TEST_TIMEOUT` in both the native and host-interpreted drivers; `--seed` and `--shuffle` are deterministic, and failure output prints the seed and the failing generated value. |
| **Driver** | end-to-end: the artifact `mn build` produces is **byte-identical** to the harness's (§1.2 criterion 3), and `rename` atomicity is tested by killing a build mid-flight and checking no artifact appeared |
| Collector | stress mode: collect on *every* allocation; heap-verify mode |
| **Host seam** | golden fixtures over a **virtual filesystem**, so the corpus is hermetic; `IoError` case mapping tested per failure mode |
| Regression | every bug becomes a corpus file, permanently |

**Differential execution is the early-warning system** for *divergence*. Before
self-hosting works at all — before stage1 exists — every corpus program is run
by the interpreter and compiled by stage0, and the two outputs are compared. A
corpus program is small and exercises one thing, so a divergence points at a
specific construct, with a small failing case, long before it could surface as
an `bc0 != bc1` somewhere in the compiler. Once stage1 exists, the IR stage0 and
stage1 emit for each corpus program is compared as well, and a difference there
points at a specific pass.

**But note its blind spot**, which is the lesson of §2.14: when stage0 and stage1
agree, they are agreeing about one compiler's logic, so a mistake in that logic
is invisible to them. The interpreter-versus-compiled comparison catches a
miscompile only where the program's output depends on it. Both must be paired
with the oracle's golden outputs and with boundary-value tests, or the project
acquires a false sense of safety.

**Two test-hygiene rules that §2.15 and §2.16 create, both silent if broken:**

- A test may assert on `dump` output only by capturing fd 2 and checking
  structure, never by comparing bytes — debug text is permitted to differ between
  the interpreter and a native build, and a byte-comparison would make the suite
  flaky in a way that looks like a real bug.
- **Spawning and the virtual filesystem do not compose.** A child is a real
  process on the real filesystem; the interpreter's virtual FS does not extend
  into it. So spawning tests are a **separate, explicitly non-hermetic tier**, and
  the hermetic corpus runs with spawn **disabled** — every call returning
  `(Unsupported)` — which is what makes the hermetic claim checkable rather than
  aspirational.

### 3.8 Debugging a self-hosted compiler

The compiler always has a second way to run: stage0, the same source on the
interpreter. When a native compiler misbehaves:

1. Reduce the failing input as far as it will go.
2. Compile it with stage0 — the same compiler source, on the interpreter.
3. Diff the pass dumps (`--dump-after=typer`, `--dump-after=ir`) between stage0
   and the native compiler.
4. The first divergent pass is where native execution goes wrong. Something that
   pass does is miscompiled (or the interpreter is wrong about it); a corpus
   program that does the same thing, run by the interpreter and compiled, will
   reproduce it in miniature.

Add `dump` calls freely here (§2.16): they cannot affect the artifact, so a
debugging session cannot corrupt the fixed point, and no cleanup is required
before re-running the gate.

**If stage0 and the native compiler do not diverge, this procedure cannot help
you** — and that is the case for every bug in the compiler's own logic (§2.14).
Those are debugged against the oracle: run the *miscompiled program* on the
interpreter to learn what it should do, and read the pass dumps against that.
Because stage0 builds from source, any earlier revision of the compiler can be
run the same way, so bisecting a regression needs no archive of old binaries.

**When the bug is in the driver rather than the compiler, the divergence is in
the `argv`.** `mn --print-toolchain` and a `dump` of the constructed argument
list turn a "the build produced nothing" symptom into a diff of two lists, which
is the same technique as the pass dumps one level down.

**When the divergence is in the static pool, the diff is a list of literals.**
Deduplication and emission order are canonical (§2.2.1), so an execution that
sorted differently, or failed to deduplicate, shows up as a reordered or
duplicated block in the IR — the same two-list diff one level down.

Never debug a self-hosted compiler without a working second route. The
interpreter is that route, and it stays one only if it can run every revision of
the compiler: **the interpreter never falls behind the language the compiler is
written in.** A feature reaches the interpreter before the compiler may use it.
This is the single most important operational rule in the project.

### 3.9 Host language: TypeScript on Bun

The reference interpreter is the project's only TypeScript, and it has two jobs:
it is the semantic **oracle**, and it is the **bootstrap host** that runs the
compiler as stage0 (§3.5). It runs on Bun and is written to the portable
ECMAScript subset so Node also works. Its reader, AST and printer are shared by
its typer, its evaluator and its tests, so syntax has exactly one implementation
in the host language and one in Menard.

Seven host-language hazards, each with a rule:

1. **Model `Int` as an untagged bigint, wrapped to 63 bits.** Every Menard
   integer is a `bigint` reduced with `BigInt.asIntN(63, …)` (or an equivalent
   shifted form) — *not* 64. **Never** store a Menard `Int` in a JS `number`.
   This is the single most likely source of a fixed-point failure.
2. **Never model the tag in the host.** The tag `t(v) = (v << 1) | 1` is a
   backend representation detail. Applying `asIntN(63, …)` to a *tagged* value is
   a silent width bug; applying it to an untagged value is correct. The host
   works in untagged values only, which removes the opportunity rather than
   relying on care.
3. **JS bitwise operators are 32-bit.** `&`, `|`, `^`, `<<`, `>>` and `>>>`
   silently truncate to 32 bits, so they are banned everywhere a Menard `Int` may
   flow — not merely banned on `number`. Lint rule, enforced in CI.
4. **JS `number` is IEEE-754 double**, so `Float` semantics come free and
   bit-exact. That is the one place the host is *exactly* right by accident —
   with the caveat that the canonical text form of §2.13 is still the
   implementation's responsibility, since `Number.prototype.toString` is not
   specified to be shortest-round-trip across engines.
5. **Strings are UTF-16, Menard `Str` is bytes.** Source handling works in
   `Uint8Array`; spans are byte offsets; convert with `TextEncoder` /
   `TextDecoder` at the edges. Never index a source string by character and call
   it a byte offset. No Unicode normalisation, anywhere (§2.3). And remember a
   `Str` **need not be valid UTF-8** — the reader must handle that, and `spawn`
   must reject a NUL rather than truncate it (§2.15).
6. **Object-literal key order is a trap.** Integer-like keys sort ascending
   regardless of insertion. Use `Map` for anything whose iteration can reach
   emitted output, or order it explicitly per §2.11.O. The interpreter's
   `Map.keys` and `map-entries` must sort explicitly, in canonical order, never
   hand out a host container's iteration order — otherwise stage0 sees one
   order and stage1 another, and the compiler's output differs with no compiler
   bug behind it.
7. **TypeScript's type system is unsound** — structural, `any`, index
   signatures. Treat types as documentation, not verification. Add runtime
   assertions on AST shapes and property tests on the reader.

Pin the Bun version and record it in `--version`. The interpreter is a build
tool, not a shipped artifact, and its *reproducibility* matters absolutely. Its
performance matters too, but only up to a threshold: stage0 must compile the
compiler in minutes (§3.5), and beyond that speed buys nothing. `bigint`
arithmetic is substantially slower than 32-bit `number` arithmetic, so a 32-bit
host would run faster; that is a speed cost, not a correctness argument, and it
does not outweigh §2.2's single-width rule. Speed is recovered elsewhere — by
resolving names and special forms once, before evaluation, rather than on every
visit to a node — never by narrowing `Int`.

**Two host-specific rules for the evaluator**, both of which follow from its job
as a build host:

- **No Menard call is a JavaScript call.** The evaluator keeps its own
  continuation stack, so the depth of a Menard recursion is bounded by memory,
  not by the JS engine's stack. A JavaScript `RangeError` escaping the evaluator
  is an interpreter bug, never a program error.
- **Every built-in has the complexity the specification states.** A persistent
  `Map` is `O(log n)` per update (§2.3), not a copy of the whole table; copying
  is correct, and it makes stage0 quadratic in the size of the compiler.

**Three host-specific correctness rules for the seam.**

- **The TS `StringBuffer` must implement the same copy-on-write rule as the C
  runtime** (§2.8.2). In TS this is a trap in the opposite direction: a
  `Uint8Array` handed to a `Str` is *not* copied by default, so sharing is the
  natural thing to write — and mutating a buffer that still holds a reference
  would corrupt the string. Deterministic, and shared with the C runtime only if
  the C runtime makes the same mistake; the buffer fixtures (§3.7) are the guard.
- **The interpreter has no real heap, but must not become a second semantics for
  the empty word**: it never exposes one, never stores one in a visible position,
  and `dump` never prints one (§2.2, §2.16). A host that leaked `undefined` where
  the compiler emits the empty word would diverge from the backend in exactly the
  way §2.14 describes.
- **The interpreter's `spawn` must implement the same `argv` and status rules as
  the runtime** (§2.15) — the same no-`PATH` resolution, the same NUL rejection,
  the same `SpawnStatus` split — or the driver behaves differently under the
  oracle than under the compiled binary, which is the one thing the oracle exists
  to prevent.

A fourth rule is specific to the static pool: **the interpreter must report a
literal's static-ness as unobservable**, in the strong sense that no operation it
implements may branch on it. In practice this means the interpreter treats
literals as ordinary `Str` and `Float` values and interns nullary constructors,
which is a natural implementation — and that is the point. It must be *natural*,
not merely *possible*, or the gate would be the only thing holding the rule.

### 3.10 Repository layout

```
menard/
  docs/            this document; decisions.md
  host/            the reference interpreter: TypeScript on Bun (not shipped)
    src/reader/    reader, AST, printer, spans, casing
    src/diagnostic/  diagnostic model and formatter
    src/desugar/   special-form sugar
    src/type/      the interpreter's typer (§3.3)
    src/interp/    evaluator (the oracle, and the stage0 host) + modules
    src/builtins/  Map, StringBuffer, Str, Char — the §2.8.2 tier, in TypeScript
    src/host/      the seam: virtual FS, real FS, argv, exit, spawn
    src/cli/       menard check | run — and the entry point that runs stage0
  src/             THE compiler, written in Menard — the only one
  src/driver/      mn: emit / check / build / run  (§2.15)
  stdlib/          standard library in Menard (§2.8.3). std/basics is implicit.
                   The seam modules stdlib/sys.mnd, stdlib/io.mnd, stdlib/fs.mnd,
                   stdlib/proc.mnd, stdlib/time.mnd, stdlib/sched.mnd and
                   stdlib/net.mnd are the only modules permitted to declare an
                   extern, and they declare mn_* only; FFI modules under
                   /ffi/ (not under stdlib/) declare non-mn_* only (§2.7, §2.15).
                   std/net and std/http (OpenSSL -lssl -lcrypto) are native-only.
  runtime/         C11 runtime: alloc, GC, shadow stack, strings, maps, buffers,
                   posix_spawn, OpenSSL TLS seam
  tests/
    unit/
    golden-ir/     incl. the static pool's layout and order
    golden-show/   derive engine output, per type and instantiation
    corpus/        incl. regression and boundary cases; each run three ways (§3.7)
    negative/      diagnostic fixtures, shared by both typers
    semantic/      oracle behaviour
    bench/         interpreter-as-build-host budget (§3.5)
    gc-stress/
    heap-verify/   representation invariants, layout kinds, static objects (§2.2, §2.2.1)
    io/            hermetic, over the virtual filesystem
    proc/          NOT hermetic — the only tier that spawns (§3.7)
    stub-child/    a tiny program that echoes argv and exits scripted (§3.7)
  tools/           bootstrap script (stage0 → stage1 → stage2), determinism checker, IR differ
  Makefile         make bootstrap | make test | make check-fixed-point
```

---

## 4. The runtime

Written in **C11, 6,197 lines** in the §7 snapshot, linked by `clang`. Not self-hosted, and that is
legitimate — Rust links a runtime written in C and assembly. The runtime is a
fixed external library, so adding the collector does not invalidate the fixed
point.

### 4.1 Scope

Allocator, collector, shadow stack, symbol interning, string operations, the
persistent `Map`, `StringBuffer`, libc wrappers, process spawning, `panic`,
`main`. Static objects are **not** the runtime's business: they are emitted into
the program image by the compiler (§2.2.1), and the runtime only has to recognise
one.

### 4.2 Allocator

- **Bump-allocating nursery**, fixed-size blocks, pointer-bump allocation.
- **Mark-sweep old space** for promotion.
- Every object carries its shape pointer as its first word.
- **Allocations are 8-byte aligned or better**, satisfying invariant 2 of §2.2.
  The allocator never returns address 0 — the empty word is not an object, so it
  can never be returned as one.
- **Static objects are never allocated.** They are emitted into the image, so
  `mn_alloc` returns only heap addresses. The collector needs no address-range
  test to tell the two apart, because the descriptor's **location** says which
  is which (§2.2.1) — the answer is in the object, not in the address. This
  matters if the collector is ever changed to a copying one.
- **`mn_alloc` zeroes the object body.** This is what makes the empty word work,
  and it is a consequence of tracing rather than a hygiene measure: a freshly
  allocated object is filled field by field, and filling a field may allocate, so
  the collector can run on an object with unwritten slots. Zeroing means such a
  slot reads as the empty word, which the collector skips (§4.3). It also
  guarantees the **no-partial-publication** discipline (§2.2) is a *safety net*
  rather than the only defence: without zeroing, an unwritten slot would hold
  stack or freed-heap dirt — a stale pointer, or an even non-pointer such as a
  code pointer — and tracing it would corrupt silently in every native build.
- Recycling from a free list therefore **must** zero (or otherwise scrub) the
  body before handing it out. Bump allocation from fresh, already-zeroed pages
  needs no work; this is where the cost lands, and it is one `memset` per
  promoted object.
- **`mn_realloc` for byte payloads** (the `bytes` layout): growing a
  `StringBuffer`'s backing store may move it, so a buffer always holds the
  *current* pointer and never a pointer into the middle of a payload.
- **`posix_spawn` is the only process primitive** (§2.15 rule 7), and it is
  called with the heap in a quiescent state. Nothing here allocates between
  building the argument vector and waiting.

### 4.3 Collector

Design constraints, each of which deletes an entire category of work:

- **Single-threaded.** No atomics, no memory ordering, no barriers.
- **Stop-the-world**, collecting **at allocation**.
- **Precise — by layout kind and location, not by metadata.**

#### How precision works here

Every object's header gives its shape, and therefore its **layout kind**,
**location**, size and constructor tag. The collector decides **per slot, at
collection time**, by layout:

| Layout kind | Rule |
|---|---|
| `ordinary` | odd → immediate, skip; **empty word (0) → skip**; even non-zero → trace |
| `closure` | **slot 0 (code) skipped unconditionally**; remaining slots as `ordinary` |
| `bytes` | no slots; payload never scanned (covers `Str`, a `Float`'s f64, and buffer backing stores) |

And **location** is a second, independent decision:

| Location | Rule |
|---|---|
| heap | traced; swept when unmarked |
| **static** | **a leaf**: not traced, not marked, never swept, never written |

Note carefully what the layout rule is **not**: it is not "odd means immediate,
even means pointer". It is "odd means immediate; the empty word means nothing;
even and non-zero means pointer of some kind — and the object it points at says
whether it is the collector's business". The empty word is not a value and not a
pointer (§2.2); it is the third case. A static object is a pointer that *is* real
but is *not* the collector's business.

The empty word is a third classification, not a value of the language. It
appears in unfilled slots, in absent `Map` children, and in a root slot for the
moment between `mn_root_push` and the store of the real word (§4.4).
**Heap-verify asserts the scan rule**: every slot word reachable from a root is
an immediate, the empty word, or an aligned object whose header matches its
layout kind. Static objects are leaves and are not scanned. The allocator
zeroes bodies so a recycled slot cannot hold a stale pointer.

This is a precise collector. It reads "precise by tagging", not "precise by
metadata", and the distinction is deliberate:

- The **reason** static field maps are absent. With user type parameters (§2.3),
  no static map can exist. `Leaf` in a `(Tree Str)` holds a pointer; `Leaf` in a
  `(Tree Int)` holds an immediate. The map would depend on the instantiation,
  which the shared code does not know.
- The **reason layout kinds are needed**: the tag bit distinguishes immediates
  from *heap* pointers, but an even word in a slot need not be a heap pointer — a
  closure's code pointer (§2.6), a static object, or an f64 payload. Each is
  aligned or arbitrary-but-often-even, so each is indistinguishable from a
  pointer by the tag bit alone. The layout kind tells the collector what to do.
- The **reason location is a separate axis**: a `bytes` object may be in the heap
  (a `read-file` result, a buffer's storage) or static (a literal, an interned
  symbol name), and an `ordinary` object may be either too (a `Some x` versus a
  `None`). Layout and location are independent facts, and the collector needs
  both.
- The **alternatives**, both rejected as more expensive for this project:
  monomorphizing per instantiation (code duplication, compile-time blow-up,
  ~400 lines of backend machinery), or passing type dictionaries as hidden
  arguments (an ABI change that reaches into closures and the calling
  convention).
- The **price**: collection walks slot-by-slot instead of skipping all-immediate
  objects, so marking is marginally slower. Irrelevant at compiler scale — and
  partly repaid by the static pool, which removes the allocations (rather than
  the traces) that a compiler makes most often.
- The **cost that matters**: it converts §2.2's invariants from conventions into
  load-bearing facts. If a change introduces an unboxed field, a 1-byte
  allocation, or a new even non-heap word in a slot, the collector silently frees
  live objects or marks a code address. Hence the heap-verify assertions (which
  check *every slot word against its declared layout kind*), and hence "no
  unboxed fields", "no `Byte` type" and "no general mutable arrays" are non-goals
  (§1.3) rather than preferences.

#### Roots and tracing

- **Roots:** shadow stack, globals, the intern table. A global holding a static
  object is a root that leads only to a leaf.
- Because the shadow stack holds *slots* and the collector tests tags, a root
  slot may hold an immediate as easily as a pointer — over-rooting is safe
  provided the slot holds a valid Menard value or the empty word. The rooting
  rules of §4.4 are therefore a **liveness** discipline, not a type discipline.
- **No finalizers. No weak references.**
- Grows on demand; the shadow stack is growable and separate from the machine
  stack.

### 4.4 Shadow-stack ABI and rooting rules

```c
void  mn_root_push(void *slot);   /* *slot := empty word, then push */
void  mn_root_pop(void);
void *mn_alloc(int64_t size, void *shape);   /* may collect; zeroes the body */
void *mn_realloc(void *payload, int64_t size);
void  mn_gc_collect(void);
void  mn_gc_stats(void);
```

**`mn_root_push` writes the empty word into the slot before pushing it.** The
slot is stack memory — `alloca` output — and on entry it contains whatever the
previous frame left there. A collection between the push and the emitter's first
real store would otherwise trace stack dirt. Initialising on push costs one store
and removes the whole class. This is the one place where the empty word is
written deliberately, and it is why the second of the two legitimate occupants of
the empty word does not survive as a live case.

`mem2reg` promotes allocas to registers, and registers are invisible to a
shadow-stack collector. The resolution is not statepoints — those are the right
tool for *concurrent* collectors and are hard to emit by hand. It is this:

> **The shadow-stack copy is authoritative. Push it with a side-effecting store
> so LLVM cannot delete it.**

Concretely: root slots are written with a store LLVM must preserve (a `volatile`
store, an `llvm.sideeffect` barrier, or inline asm), and `mn_alloc` is marked
*cannot be hoisted or reordered* because it may collect. `mem2reg` may then do
whatever it likes with the register copy, because the collector never reads it.

Four rooting rules, and they are the ones to write on the wall:

1. **Root before the branch, not inside the arms.** Roots must be established in
   the dominating block. Rooting inside an `if` or `match` arm gives different
   root sets on different paths into the join — the exact shape of an
   intermittent crash. Root the scrutinee above the `switch`; unroot after the
   join.
2. **Loops: root at entry, unroot at exit.** The live set across a back edge is
   the union over the whole body.
3. **Pop before `musttail`.** The shadow stack is separate from the machine
   stack, so it survives a frame replacement — but only if it stays balanced.
   Unbalanced roots across `recur` present as a leak that looks like a collector
   bug.
4. **Skip what you can.** Use the may-collect analysis (§3.3): allocation-free
   functions need no rooting at all.

One benefit of the static pool belongs here: a static object needs **no root at
all**, because it is always live and never swept. A literal in a hot loop is
therefore not merely unallocated but unrooted — one fewer push/pop pair on the
hottest path in the compiler.

### 4.5 Limits and failure modes

- **Machine-stack depth**: recursion over a deep AST can exhaust the C stack.
  Install a depth guard and raise the limit deliberately, or grow the stack. The
  `dump` depth cap (§2.16) is a separate, smaller bound and is not a substitute.
- `panic` prints to stderr and exits; no unwinding. It is the defined outcome for
  integer division or remainder by zero, and for float operations that would
  produce NaN or infinity. The text is `file:line: panic: message`, then the
  Menard call stack (`  at file:line`, innermost caller first) so a failure
  inside a library still names the call that reached it. Any pending `dump`
  output must be **flushed before** the panic, or the last debug line before a
  crash is lost — the single most annoying way to lose an hour.
- **`panic` inside a spawned-child wait does not orphan the child.** The child is
  its own image and the parent is exiting anyway; `posix_spawn` is not `fork`, so
  there is no copied heap left in a half-state. Stated because the opposite is
  true of a `fork`-based design, and that is one more reason there isn't one
  (§2.15 rule 7).
- Out-of-memory is fatal. No recovery.

---

## 5. How the bootstrap works

The bootstrap chain has six stages. Each stage has an acceptance test, and `make bootstrap` runs the chain.

| Stage | Component | Acceptance test |
|---|---|---|
| **0** | Reader, printer, AST, spans, casing check, test harness (TypeScript) | Round-trips the corpus, including invalid UTF-8; fuzzing finds no crashes |
| **1** | Reference interpreter: full semantics, the built-ins, a virtual and a real filesystem, modules, and a build host that recurses on its own stack | Runs the library and the suite, and is the semantic oracle. The build-host benchmark stays inside its time budget |
| **2** | The compiler, in Menard, run on the interpreter: reader, desugar, typing, closure conversion, derive, LLVM bitcode, the static pool, and a C runtime | Programs with closures and parameterised types compile and run. Corpus output matches the interpreter |
| **3** | Self-hosting: stage0, stage1, stage2, and the `mn` driver | `bc0 == bc1`, `stage1 == stage2`, and the driver's artifact matches the harness |
| **4** | A precise collector: a copying nursery, a remembered set, and mark-sweep of old space only when it grows | The GC stress corpus runs, and heap-verify is clean |
| **5** | Derived `show` prints the source name, `spawn-capture` is native, and both link paths use `-O2` | Stage0 emits `src/mn.mnd` in under three minutes |

The interpreter is the oracle. The gate cannot see a bug that both executions share, because they are the same source (§2.14). It also cannot run the compiler before the compiler can run itself (§3.5). A feature reaches the interpreter before the compiler uses it (§3.8).

The compiler is written in Menard and developed by running it on the interpreter. `mn` is a Menard program: emit, link, rename into place. Comparing its artifact with the harness is an end-to-end test of strings, files, `Result`, exit codes, and `posix_spawn`.

The collector is precise. A minor collection copies nursery survivors from the shadow stack and the remembered set. A major mark-sweep runs only after old space crosses a growth threshold. Static objects are leaves.

Derived `show` and `dump` print the constructor name from the source, with the module prefix removed. The driver's clang triple probe reads `spawn-capture` instead of leaving probe files beside the binary. NaN-boxing stays out: it would unbox `Float` by giving up most of the `Int` payload (§2.2).

---

## 6. Known hazards

These are the invariants the implementation watches. Each row is a way the representation or the bootstrap can go quietly wrong, and the check that holds it.

| Hazard | Likelihood | Impact | Mitigation |
|---|---|---|---|
| **A deterministic bug passes the gate** (§2.14) — a bug in the compiler's own logic, or a miscompile the compiler's run never reaches | High | Wrong output that looks proven-correct | Reference interpreter as oracle; every corpus program run three ways (§3.7); boundary corpora; §1.2 separates agreement from correctness |
| **`show` of a composite prints `#<obj>` instead of constructor-call text** (LANG-01) | Medium | Native output for lists, tuples, maps, records, or variants containing them differs from the interpreter, and the derived-text promise of §2.13 is broken | The derive engine emits one `show` per instantiation, and the native and host printers share the same rules; `tests/corpus/show.mnd`, `tests/phase2/show-roundtrip.test.ts`, and `tests/phase2/print-values.test.ts` compare both hosts, including nullary constructors and nested containers |
| **Orderability through `List.sort` disagrees between hosts** (LANG-03, LIB-04) | Medium | `Float` and variant orders can differ from the derived `compare`, and a host-endian `memcmp` inverts negative floats; a sorted list is then not a deterministic output path | The monotonic uint64 float order key in `runtime/src/equal.c` and `host/src/interp/float-order.ts`, and the derived `compare` for aggregates; `tests/phase2/float-order.test.ts`, `tests/phase2/sort.test.ts`, and `tests/corpus/float-order.mnd` sort `-0.0`, `0.0`, `nan`, `inf`, and variant values in both hosts |
| **TLS verification gap or a stalled handshake** (CONC-03, CONC-19) | High | A client accepts an untrusted peer, omits SNI, or polls forever in the single-mutator handshake; the interpreter and native build also disagree on failure cases | `SSL_VERIFY_PEER`, the system trust store, `X509_VERIFY_PARAM_set1_host`, `SSL_set_tlsext_host_name`, a parkable handshake, and typed `TlsVerifyFailed`/`TlsHandshakeFailed`; `tests/net/net.test.ts` verifies and rejects peers, and `tests/net/tls-verify.mnd`, `tests/net/tls-reject.mnd`, `tests/net/tls-classify.mnd`, and `tests/net/tls-stall.mnd` cover the visible cases |
| **HTTP accepts an unbounded request body, or a header lookup is case-sensitive** (CONC-04, CONC-18) | High | One request exhausts memory, or a differently cased header is missed by the `Map` lookup | `Http.default-limits()` caps the request line at 8 KiB, header block at 64 KiB, 100 headers, and body at 8 MiB with typed `HeaderLimit`/`BodyLimit` errors; header names are lowercased on parse and last-wins; `tests/http/hygiene.mnd` and `tests/http/http.test.ts` exercise both limits and mixed-case headers |
| **`Mailbox.close` wakes only a fixed batch of waiters** (CONC-01) | Medium | Waiters past the batch never wake, so cancellation or shutdown hangs; a single-waiter test hides the cap | Close wakes every receiver and blocked sender with no fixed cap; `tests/actor/close-many-waiters.mnd` and `tests/actor/actor.test.ts` cover 100 waiters in the interpreter and under `MENARD_GC_STRESS=1` with `MENARD_HEAP_VERIFY=1` |
| **Cross-module `Task.spawn-in` loses GC roots and flakes under stress** (CONC-09) | Medium | A spawned task's scope list or handle is collected before registration, so native GC-stress runs fail intermittently while the interpreter stays clean | Open hazard: `tests/task/basic.mnd` keeps a local `spawn-in` copy for the native GC-stress acceptance in `tests/task/task.test.ts`, rather than hiding the gap; the emitter rooting fix is tracked as CONC-09 |
| **Naive tagged multiply** emits wrong numbers (§2.2) | High | Silent wrong arithmetic, invisible to the gate | Explicit untag/native/reduce-63/retag; overflow and boundary corpus; readable emission code |
| **A boxed `Float` is given `ordinary` layout** (§2.2.1) | Medium | f64 bit patterns are very often even non-zero (`1.0` is `0x3FF0000000000000`), so the collector traces them as pointers to objects that do not exist — a crash or silent retention, identically in every native build, and never in the interpreter, which has no heap | `Float` is a `bytes` object; heap-verify checks every slot word against its declared **layout kind**; the derive engine and arithmetic never inspect payload words |
| **An even non-heap word appears in a slot without a declared layout kind** (code pointer, static object, f64 payload, or any new case) | Medium | Collector marks a `.text` address, a `.rodata` constant, or arbitrary bits | Layout kinds plus the location bit (§2.2.1); heap-verify checks every slot word against its declared kind; new kinds require a specification change |
| **The static pool differs between stage0 and stage1** (deduplication or emission order inherited from a container order the interpreter and the runtime do not share) | Medium | The gate fails with no compiler bug behind it | Dedup by byte content, emit sorted by byte content (§2.2.1); §3.6 row; golden pool fixtures (§3.7) |
| **Static-ness becomes observable** (an address comparison, an `is-static` operation, a `dump` that reports it) | Low | A semantic difference between the interpreter and compiled code, and deduplication stops being safe | §2.2.1 states the invisibility rule; §2.11.I excludes it from output; §2.16 forbids `dump` from reporting it |
| **A `StringBuffer` adopts static storage as writable** (§2.8.2) | Low | Writing to `.rodata` — a fault, or silent corruption of a constant | The backing store is always heap-owned; copy-on-write is the only sharing; `.rodata` is never written |
| **An unwritten slot holds dirt instead of the empty word** — partial publication, an uninitialised root slot, or an allocator that stops zeroing | Medium | Collector traces stack or freed-heap garbage; silent and deterministic, so the gate will not notice | `mn_alloc` zeroes bodies and recycled objects; `mn_root_push` initialises the slot; **heap-verify asserts every scanned word is an immediate, the empty word, or an aligned object** (§2.2, §4.2, §4.4) |
| **A buffer append mutates a `Str` already handed out** (§2.8.2) | Medium | Silent corruption of an immutable value, invisible to the gate if the interpreter and the runtime share the mistake | Copy-on-write rule stated as semantics; dedicated buffer fixture (§3.7); explicit TS hazard note (§3.9) |
| **`Map` aliases instead of persisting** (§2.3) | Medium | The compiler silently corrupts its own symbol tables — and bootstraps perfectly if the interpreter's `Map` makes the same mistake | Persistence stated as a §2.3 rule, not an implementation detail; aliasing corpus (§3.7) |
| **Representation invariant violated** (odd instant or static object as a slot value, unaligned object) | Medium | Collector frees live objects; intermittent corruption | Stated as invariants, not conventions; asserted in heap-verify over the whole corpus **and the static pool**; invariants named in the definition of done |
| **`dump` output compared byte-for-byte, or `dump` called from a diagnostic path** (§2.16) | Medium | A flaky suite that looks like a determinism bug, or diagnostics that differ between the interpreter and a native build | §2.16 states the two-kinds-of-stderr rule; `dump` is captured on fd 2 and asserted structurally (§3.7) |
| **Debug text routed to fd 1**, or stderr merged into the artifact | Low | Directly breaks the fixed point — the one way §2.16's isolation fails | `dump` has no value form and no accessor (§2.16); §3.6 requires the gate to compare the artifact alone |
| **An ambient call is missed in an audit** (§2.15) | Medium | A path or environment value reaches emitted bytes with no signal to the reader | The boundary is the `extern` confinement in the named seam modules (`sys`, `io`, `fs`, `proc`, `time`, `sched`, `net`) — checkable by lint (§2.7, §3.6); `find-on-path` keeps `PATH` lookup in visible code |
| **The `!` convention is over-read** — taken for a checkable guarantee rather than a naming habit | Low | A reader trusts a marker nothing enforces | §2.15 limits the check to the six published names in `stdlib/`; it does not propagate |
| **A shell-string escape hatch appears** ("just let me run this command") (§2.15) | Medium | Unbounded ambient state in one string: quoting, globbing, `PATH`, expansion — invisible in the source and untestable | The argv form is a strict superset for every build use, and the refusal is permanent; the temptation is recorded so it is recognised |
| **`spawn` silently gets a `PATH` search**, or the toolchain is "whatever is on `PATH`" | Medium | The build depends on ambient state that no Menard source mentions; "which `clang` did I get?" | §2.15 rule 2: no implicit lookup; `find-on-path` in visible prelude code; `mn --print-toolchain` |
| **A child inherits fd 1 while fd 1 carries the artifact** | Low | Interleaved garbage in emitted IR — a fixed-point failure with no compiler bug behind it | The driver's streaming path spawns nothing; §3.6 row |
| **`fork` sneaks in** for a "simpler" spawn | Low | Copies the heap, the shadow stack and allocator state; a class of intermittent corruption in the child | §2.15 rule 7: `posix_spawn` only, stated as permanent |
| **A hung child hangs `make bootstrap`** with no diagnosis | Medium | A build that never finishes, attributed to the compiler | Rule 8: arbitrary child timeouts remain refused; `mn test --timeout` uses the narrow `spawn-capture-timeout` harness seam to kill a hung test case with `E_TEST_TIMEOUT`, while the driver prints its argv first so a build culprit is visible |
| **The non-hermetic spawn tier spreads** into corpus tests | Medium | The hermetic-corpus claim quietly stops being true | Rule 10: spawning disabled by default in the interpreter, returning `(Unsupported)`; the `proc/` tier is named and fenced |
| **`SpawnError`/status handling drifts between the interpreter and the runtime** | Medium | The driver behaves differently under the oracle than under the compiled binary — the one thing the oracle exists to prevent | Closed Menard variants, no `errno`, no messages; per-case fixtures over the stub child (§3.7); §3.9 host note |
| **An absolute path reaches the IR** via `source_filename` once a driver handles paths (§3.4) | Medium | A fixed-point failure caused by a path-normalising helper called "for tidiness" | §2.11.I names it; §3.6 row; the gate supplies identical paths to stage0 and stage1 |
| **A cyclic `Ref` graph diverges the debug printer** (§2.16) | Low | A hanging compiler, mistaken for a loop elsewhere | Fixed depth cap with `...`, not a visited set; a cyclic fixture (§3.7) |
| Root slots optimised away by LLVM (register liveness vs. shadow stack) | High | Subtle, intermittent crashes | Side-effecting root stores; GC stress mode that collects on every allocation; heap-verify mode |
| Fixed point fails on nondeterminism, not miscompiles | High | Blocks self-hosting | The obligations of §2.11 plus §2.11.B; `make check-fixed-point` runs in CI |
| **The interpreter and the runtime disagree on `Int` width, or the host models the tag** | High | Late, baffling fixed-point failure on overflow | Untagged bigint model in the host (§3.9); width specified once (§2.2); overflow corpus |
| **`IoError` mapping drifts between the interpreter and the runtime** | Medium | Divergent behaviour on I/O failure; locale-dependent text leaks into compared diagnostics | Closed Menard variant with codes, never `strerror`; per-failure-mode fixtures (§3.7); §2.11.B |
| **Address or intern-index leakage into output** (§2.11.I) | Medium | Nondeterminism at a site far from the defect | Showable predicate is a compile error (§2.12); debug printing isolated by type (§2.16) |
| **Alias name leaks into emitted output or a mangled symbol** | Medium | Fixed-point failure caused by a convenience feature | Canonical/display split (§2.3); mangling uses expanded types; determinism row in §3.6 |
| **Float or Str text drifts between the interpreter and the derive engine** (§2.11.T) | Medium | Fixed-point failure traced to a formatter | Normative text table (§2.13); C-first `mn_format_float` (Ryu) mirrored in the host; `tests/vectors/float-text.jsonl`, `tests/phase2/float-text.test.ts`, and `tests/corpus/float-text.mnd` |
| **`cmp_float` uses host-endian `memcmp` on the f64 payload** (§2.12) | Medium | `List.sort` / `Map` Float keys disagree across endianness and with numeric intent (`[2.0, 1.0]` natively vs `[1.0, 2.0]` interpreted) | Monotonic uint64 bit transform in `runtime/src/equal.c`; equality stays bit equality; NaN canonicalised at boxing; host `compareValue` mirrors the keys; `tests/corpus/float-order.mnd` |
| Non-orderable/non-showable type reaches an output path | Medium | Nondeterminism or a crash | Compile error at the point of use; checked at instantiation, so `(Tree (Ref Int))` is rejected where it is shown |
| **The dual-implemented surface is under-budgeted** (§2.8.2, §2.15) | Medium | The smallest-looking tier is the most expensive per line | Keep the tier rules strict; §7 costs it explicitly; each built-in has an interpreter fixture |
| **Derive engine larger than budgeted** (parametrised) | Medium | Schedule overrun in the compiler and self-hosting | Costed in §7; its own acceptance test; memoised per instantiation |
| **The empty word is mistaken for a language feature** — a `null` value, a sentinel in the semantics, or a `Debug` output case | Medium | Reopens the null-pointer failure mode §2.10 excludes, and makes a representation detail a source of stage divergence | §2.2 names it as allocator hygiene only; §2.10 states there is no `null` and no null check; §2.16 excludes it from `dump`; §1.3 lists `null` as a non-goal |
| **A static object with word slots appears**, without the statics-hold-only-immediates invariant | Low | Collector traces a constant's contents as pointers | §2.2.1's fence: the static pool is `bytes`-kind or header-only; adding anything else requires the invariant and its heap-verify assertion |
| Emitting output from a traversal with no derived order | Medium | Fixed-point failure that looks like a miscompile | Derived order (§2.11.O); IR differ in CI |
| **Type parameters invite scope creep** (inference, type classes, higher-kinded params) | High | The type system becomes the project | §2.3 fences and §1.3 non-goals; declared-only rule; nullary aliases |
| **The `!` marker creeps back** to cover I/O "for consistency" | Medium | One glyph for two ideas again, and the marker stops discriminating — which is what makes `Buf.to-str`/`Buf.take-str!` indistinguishable | §2.15 defines it as observable mutation only; the ambient audit does not need it, so there is nothing to gain by widening it |
| **Debug facilities invite an effect system** (eliding `dump`, marking it in types) | Medium | Reopens the feature §1.3 excludes, to save a write to fd 2 | §2.16 refuses elision and the `Debug` value form, with reasons |
| **Spawn invites a process-control library** (signals, timeouts, `kill`, `chdir!`) | Medium | The seam, not the language, becomes the project; each addition is plausible on its own | §2.15 rule 8 refuses them as a group; §1.3 lists them as non-goals; the boundary is drawn at "streaming child I/O" |
| **Comfortable built-ins invite `MutBytes` and general mutation** | Medium | Every array operation becomes an output-path hazard | §2.8.2 records the rejection and the reason; §1.3 lists mutable arrays as a non-goal |
| **Static placement invites static *mutation*** ("just make this array static and hot-patch it") | Medium | A writable constant is a shared mutable cell with no type-level trace, and `.rodata` may be genuinely read-only — a fault | §2.2.1: static objects are never written; §2.8.2 restricts buffers to heap storage; the static pool is immutable by construction |
| Scope creep in general: threads, more integer types, `Byte`, structural unions, "one more feature" | High | Project never finishes | Non-goals list; acceptance tests per stage; macros closed by policy |
| Menard `Int` in a JS `number`, or a 32-bit bitwise op | Medium | Silent truncation | `bigint` everywhere; lint ban on `number` and bitwise operators in semantic modules; boundary tests |
| UTF-16 / UTF-8 confusion, or assuming `Str` is valid UTF-8 | Medium | Wrong spans, corrupted strings | All source handling via `Uint8Array`; byte offsets; invalid-UTF-8 fixtures (§2.3) |
| Closure conversion bugs interacting with GC | Medium | Hard to reproduce | Reference interpreter oracle; differential execution (§3.7); `dump` of closure environments (§2.16) |
| LLVM version drift (`musttail`, opaque pointers, pass behaviour) | Medium | Build breaks; silent behaviour change | Pin the LLVM version; record in `--version` |
| Bun / TypeScript version drift | Medium | The interpreter's behaviour changes, and stage0 with it | Pin the Bun version; test the bootstrap in CI |
| Debugging a self-hosted compiler with no working second route | Medium | Weeks lost | stage0 builds from source at any revision; the interpreter never falls behind the language (§3.8); per-pass dumps; `dump` (§2.16); a driver bug needs an `argv` diff (§3.8); a pool bug needs a literal diff (§3.8); non-divergent bugs need the oracle instead |
| **The interpreter is too slow, or too shallow, to host the compiler** — a quadratic built-in, host-stack recursion, per-node name lookup | High | stage0 takes hours or crashes on the compiler's own source; the compiler's inner loop stalls | Build-host requirements are an acceptance test of the interpreter stage (§3.5, §5); the benchmark in §3.7 runs in CI; the evaluator keeps its own continuation stack (§3.9) |
| **The interpreter falls behind the language** — the compiler uses a construct the interpreter does not run, or runs differently | Medium | stage0 cannot run the compiler, and there is no other bootstrap route | §3.8's rule: a feature reaches the interpreter before the compiler uses it; stage0 runs in CI on every change |
| **A previous native build becomes the de facto bootstrap** | Medium | A bug in an old binary propagates without ever being run by the interpreter; the source-only property is lost | §3.5: every bootstrap and every gate run starts from stage0; no compiler binary is committed or cached |
| Machine-stack overflow on deep ASTs | Medium | Crashes on real input | Depth guard; growable shadow stack; explicit limits |
| Clock: this is months, not weekends | Certain | Abandonment | The interpreter runs Menard programs on its own; the compiler is usable once self-hosting works |

---

## 7. Sizing

Measured at the Build F capstone commit `41a500a` on 2026-10-24 (macOS arm64,
clang 23, Bun 1.4.2), from the repository root. The counts include every line
in each scope — comments and blank lines included — and exclude generated
output and build artifacts.

| Component | Scope | Lines at `41a500a` |
| --- | --- | --- |
| Menard compiler | `src/**/*.mnd`, excluding `*.test.mnd` | 22,336 |
| Menard standard library | `stdlib/**/*.mnd` | 4,113 |
| C runtime | `runtime/**/*.c` and `runtime/**/*.h` | 6,197 |
| TypeScript host | `host/src/**/*.ts` | 12,623 |
| TypeScript tests | `tests/**/*.test.ts` | 5,987 |
| Documentation | top-level `docs/*.md` | 9,222 |

The four implementation rows total 45,269 lines before tests and docs. Reproduce
the snapshot from the repository root with:

```sh
# Menard compiler (src/, excluding *.test.mnd)
find src -type f -name '*.mnd' ! -name '*.test.mnd' -print0 | xargs -0 wc -l
# Menard standard library
find stdlib -type f -name '*.mnd' -print0 | xargs -0 wc -l
# C runtime
find runtime -type f \( -name '*.c' -o -name '*.h' \) -print0 | xargs -0 wc -l
# TypeScript host
find host/src -type f -name '*.ts' -print0 | xargs -0 wc -l
# TypeScript tests
find tests -type f -name '*.test.ts' -print0 | xargs -0 wc -l
# Documentation (top-level docs)
wc -l docs/*.md
```

The snapshot is a measurement, not a budget. Re-run the commands rather than
trusting these counts as the tree changes.

**Where the cost sits.** No compiler machinery here is speculative: instantiation
is typer-only, the typer has no pointer maps, and the derive engine is one
traversal with two policies. The dominant growth is in the **runtime and the
interpreter**, because the built-in surface and the host seam are implemented
**twice**. The static pool is a small part of the *compiler* side — ~60 lines, written
once — because it is a list of literals and a sort.

**And it is paid for out of the runtime, which no line count shows.** Static
objects delete the allocations a compiler makes most often: every literal
evaluation, every `None` returned from a failed lookup, every error-constructor
constant. Those are not line savings; they are allocations per iteration in the
hot loops of the reader, the typer and the emitter. The pool is the rare change
that adds compiler code and removes machine work.

**The hidden cost is orthogonal to language size.** The largest single expense is
not any feature: it is one person keeping **two behaviourally identical
executions of the language** — the interpreter, and the backend with its runtime
— plus the harness that proves they agree, with the arithmetic rules, the
canonical text forms, the built-in surface and the OS seam each implemented
twice. That price is irreducible: an oracle that shared the backend's code could
not judge it. What the design refuses is paying it a *second* time. There is one
compiler, so the derive engine, closure conversion, the emitter and the static
pool are written once, and a new feature is implemented in the interpreter and
the compiler — not in the interpreter and two compilers.

**The interpreter carries a cost a pure oracle would not.** It must be fast and
robust enough to run the compiler (§3.5), which is engineering an oracle would
never need: an evaluator with its own continuation stack, names resolved ahead of
evaluation, built-ins with honest complexity. It is a few hundred lines, and it
is paid up front in the interpreter.

For one competent implementer: **3–6 months full-time, 7–14 months part-time.**
Closures plus a real collector approximately **double** the backend work versus a
no-frills version — but they don't multiply it, and the doubling is concentrated
in two well-understood places.

---

## 8. Definition of done

- [x] All eight success criteria (§1.2) hold, with correctness and agreement
      evidenced separately. `tests/phase2/determinism.test.ts` checks §2.11
      rows O, I, T, A, B, and S (`tests/phase2/determinism.test.ts::O: map keys are sorted, not insertion order`;
      `tests/phase2/determinism.test.ts::I: an absolute path and an alias name are absent from bitcode`;
      `tests/phase2/determinism.test.ts::T: one float spelling per bit pattern, and -0.0 stays distinct`;
      `tests/phase2/determinism.test.ts::A: overflow wraps and division by zero panics`;
      `tests/phase2/determinism.test.ts::B: extern is confined to seam modules or /ffi/ trees`;
      `tests/phase2/determinism.test.ts::S: the hash mix is a source constant`).
      Native agreement for the corpus program is
      `tests/corpus/oracle.test.ts::interpreter, stage0 bitcode, and stage1 bitcode agree`.
- [x] `make bootstrap` builds from a clean checkout, one command, from source
      alone — interpreter, then stage0, stage1, stage2 — and, once `mn` exists,
      that command runs the Menard driver.
      Proof: `tests/docs/spec-conformance.test.ts::bootstrap builds mn from source without a committed or downloaded compiler binary`;
      `tests/docs/contributing.test.ts::every command in CONTRIBUTING resolves to a live Makefile target, CLI mode or CI step`.
- [x] There is exactly one compiler, and it is written in Menard. No compiler
      binary is committed, downloaded or cached between bootstraps.
      Proof: `tests/docs/spec-conformance.test.ts::bootstrap builds mn from source without a committed or downloaded compiler binary`;
      `tests/docs/architecture.test.ts::architecture map covers every src module in src/README.md and the live tree`.
- [x] `make check-fixed-point` passes in CI: `bc0 == bc1` and `stage1 == stage2`,
      **and** the installed driver's artifact matches the staged stage1
      compiler's byte for byte.
      Proof: `Makefile::check-fixed-point`.
- [x] All determinism obligations (§2.11, including §2.11.B) hold and are checked
      in CI, not asserted in prose. `tests/phase2/determinism.test.ts` names
      each row: map keys are sorted (`tests/corpus/determinism.mnd`), an
      absolute path and an alias name are absent from bitcode, `-0.0` has one
      spelling and matches `f*`, overflow wraps the same way as `1 / 0`
      panics (`tests/phase2/oracle/div-zero.mnd`), `extern` stays in the seam
      modules (`sys`, `io`, `fs`, `proc`, `time`, `sched`, `net`) or `/ffi/`, and
      `hash-mix` is the constants `131` and `2147483647`.
      Proof: `tests/phase2/determinism.test.ts::O: map keys are sorted, not insertion order`;
      `tests/phase2/determinism.test.ts::I: an absolute path and an alias name are absent from bitcode`;
      `tests/phase2/determinism.test.ts::T: one float spelling per bit pattern, and -0.0 stays distinct`;
      `tests/phase2/determinism.test.ts::A: overflow wraps and division by zero panics`;
      `tests/phase2/determinism.test.ts::B: extern is confined to seam modules or /ffi/ trees`;
      `tests/phase2/determinism.test.ts::S: the hash mix is a source constant`.
- [x] The reference interpreter agrees with programs compiled by stage0 and by
      stage1 on the hermetic corpus (`tests/corpus/oracle.test.ts`, run from
      `make check-fixed-point` with `MENARD_STAGE1`). Stage2 is byte-identical
      to stage1, so it is the same compiler.
      Proof: `tests/corpus/oracle.test.ts::interpreter, stage0 bitcode, and stage1 bitcode agree`.
- [x] The interpreter meets its build-host requirements (§3.5).
      `tests/bench/build-host.test.ts` recurses 100k frames, walks a long loop,
      and builds large maps inside a time budget, and `make check-fixed-point`
      refuses a stage0 emit of `src/mn.mnd` that takes longer than three minutes.
      Proof: `tests/bench/build-host.test.ts::loop/recur walks 100k steps`.
- [x] The interpreter's typer and the compiler's agree on every negative fixture.
      Proof: `tests/negative/both-typers.test.ts::tests/semantic/local-poly.mnd`; `tests/negative/diagnostics.test.ts::no negative fixture throws with a live host`.
- [x] The collector is precise, and the GC stress corpus runs in bounded memory.
      `tests/gc-stress/bound.test.ts` runs `tests/gc-stress/churn.mnd` with
      `MENARD_HEAP_VERIFY` and `MENARD_GC_TRACE`. Retained bytes on each major
      collection (`size - freed`) stay under a fixed cap.
      Proof: `tests/gc-stress/bound.test.ts::major collections retain a bounded live set`.
- [x] **The §2.2 invariants hold and are asserted in the heap-verify build**,
      including that every slot word matches its declared **layout kind**, that
      every object — heap and static — is 8-byte aligned, and that **every
      scanned slot word is an immediate, the empty word, or an aligned object**.
      `tests/corpus/oracle.test.ts` runs every hermetic native binary with
      `MENARD_HEAP_VERIFY`. That walk also checks the registered runtime static
      objects: alignment, static location, and a `bytes` layout or a header-only
      `ordinary` object.
      Proof: `tests/corpus/oracle.test.ts::interpreter, stage0 bitcode, and stage1 bitcode agree`.
- [x] **`Float` is a `bytes` object**: its f64 payload is never scanned as slots,
      and no boxed float can be traced as a pointer.
      Proof: `tests/phase2/float-order.test.ts::compareValue / equalValue agree with bit equality`.
- [x] **Static objects are 8-byte aligned, deduplicated by byte content, and
      emitted sorted by byte content**, identically by stage0 and stage1.
      `tests/phase2/static-pool.test.ts` disassembles one fixture and checks
      `align 8`, one object per distinct literal, and `pool-summary` order.
      `make bootstrap` checks that stage0 and stage1 emit the same module,
      including those globals.
      Proof: `tests/phase2/static-pool.test.ts::literals are aligned, deduped, and sorted; None is the runtime singleton`; `Makefile::check-fixed-point`.
- [x] **Static-ness is unobservable for `Float`**: no operation — including
      `show`, `=`, `compare` and `dump` — distinguishes a static `Float` from a
      heap-allocated one. `tests/corpus/determinism.mnd` shows and compares a
      literal with the same bits from `f+` and `f*`, including `-0.0`.
      `tests/phase2/static-pool.test.ts` checks that `1.0`, `1.00`, and `1e0`
      are one align-8 object and that the literal is not a call to
      `mn_float_from_str`. `Str` literals and nullary constructors are covered
      by `tests/corpus/static-pool.mnd`.
      Proof: `tests/phase2/static-pool.test.ts::literals are aligned, deduped, and sorted; None is the runtime singleton`;
      `tests/phase2/determinism.test.ts::T: one float spelling per bit pattern, and -0.0 stays distinct`.
- [x] **Every nullary variant constructor is a single-word static object**,
      including `None` and every payload-free constructor of a user variant,
      shared across all instantiations. `tests/corpus/static-pool.mnd` compares
      a literal `None` with `Map.lookup` of a missing key and prints one user
      nullary from two construction sites. `tests/phase2/static-pool.test.ts`
      checks that the `None` use site is `ptrtoint` of `@mn_static_none` and
      that `Empty` is one header.
      Proof: `tests/phase2/static-pool.test.ts::literals are aligned, deduped, and sorted; None is the runtime singleton`.
- [x] **A `StringBuffer`'s backing store is heap-owned and copy-on-write**;
      no static payload is written. `tests/corpus/buffer-literal.mnd` appends
      a string literal and then more bytes; the literal stays `"hello"`.
      The runtime's `sb_expect_heap` guard rejects a store that is not in the
      nursery or old space (`runtime/src/str.c`).
      Proof: `tests/docs/spec-conformance.test.ts::StringBuffer backing stores are heap-checked and literal appends leave the literal unchanged`;
      `tests/unit/interp/eval.test.ts::copy-on-write after to-str`.
- [x] **No static object holds word slots.** Heap-verify walks every registered
      static and checks that it is aligned, static, and either a `bytes` layout
      or a header-only `ordinary` object (`runtime/src/gc.c`); the hermetic
      oracle runs every native binary with `MENARD_HEAP_VERIFY`.
      Proof: `tests/corpus/oracle.test.ts::interpreter, stage0 bitcode, and stage1 bitcode agree`.
- [x] **There is no `null`**: no operation returns one, no `deref` needs a null
      check, and the empty word appears in no Menard type, no canonical text form
      (§2.13), and no `dump` output (§2.16). `tests/phase2/determinism.test.ts`
      evaluates ordinary values and checks that none is the empty word and that
      `dump` does not spell it.
      Proof: `tests/phase2/determinism.test.ts::no evaluated value is the empty word, and dump does not spell it`.
- [x] **On the published surface (`stdlib/`), `!` appears on exactly one
      special form and five functions** — `set!`, the four `StringBuffer`
      operations that mutate, and `Buf.append-show!` — and on nothing that merely
      touches the OS or the filesystem. The compiler's local helpers are outside
      that surface.
      Proof: `tests/unit/host/extern-lint.test.ts::stdlib uses only the published ! names`.
- [x] **Every ambient operation is `extern`-backed and lives in one of the seam
      `stdlib` modules** (`sys`, `io`, `fs`, `proc`, `time`, `sched`, `net`), and
      the confinement is enforced by a lint, so §2.11.B's audit does not rest on
      a naming habit.
      Proof: `tests/unit/host/extern-lint.test.ts::extern appears only in seam modules or /ffi/ trees`.
- [x] **There is no shell**: no Menard program can construct a command string.
      All process execution goes through `spawn`/`spawn-capture` with an argv
      list, and no `PATH` lookup is implicit.
      Proof: `tests/docs/spec-conformance.test.ts::process seam executes argv only, with no shell, fork, signal control or chdir`;
      `tests/proc/spawn.test.ts::spawn stub-child exit status`.
- [x] **No `fork`, no signals, no arbitrary child timeouts, no `chdir!`.**
      `SpawnStatus` keeps normal exit and signal death apart in the primitive.
      The only deadline-bearing helper is the harness seam
      `spawn-capture-timeout`, which kills its own captured child and returns
      `SpawnError.TimedOut`.
      Proof: `tests/docs/spec-conformance.test.ts::process seam executes argv only, with no shell, fork, signal control or chdir`.
- [x] **Hermetic programs do not spawn.** A test that sets `spawnEnabled: true`
      lives under `tests/proc/`. The driver's clang triple probe may start
      `clang`; that probe is not a corpus program.
      Proof: `tests/proc/fence.test.ts::spawnEnabled: true appears only under tests/proc`.
- [x] Every parse and type error carries a source span.
      Proof: `tests/docs/spec-conformance.test.ts::every negative fixture diagnostic carries a source span`;
      `tests/unit/diagnostic/catalogue.test.ts::sample spans are not the universal placeholder 0/1`.
- [x] No macros. The special-form list in §2.5 is the whole language.
      Proof: `tests/docs/reference.test.ts::special forms are complete against spec §2.5`.
- [x] One integer type, and no `Byte`. The width and operation rules in §2.2 hold
      everywhere, and the host never models the tag. `tests/negative/bad-int64.mnd`
      rejects `Int64` as an unknown type.
      Proof: `tests/negative/diagnostics.test.ts::an unknown type annotation is reported once`.
- [x] Type parameters are declared, never inferred, and no higher-kinded
      parameters, type classes, effect systems or subtyping have crept in.
      `tests/negative/bad-untyped-param.mnd` rejects a parameter written
      without its type. `tests/negative/bad-type-unbound.mnd` rejects an
      unbound name.
      Proof: `tests/docs/spec-conformance.test.ts::declared type parameters reject an untyped parameter and an unbound type name`;
      `tests/docs/local-poly.test.ts::spec §2.3 rule and value restriction`.
- [x] No alias name appears in any emitted byte, and no absolute path does either.
      `tests/phase2/determinism.test.ts` emits one program under two alias
      names and checks the bitcode is identical and contains the expanded
      constructor, then emits `tests/corpus/determinism.mnd` from a relative
      path and checks the absolute path is absent.
      Proof: `tests/phase2/determinism.test.ts::I: an absolute path and an alias name are absent from bitcode`.
- [x] No Unicode normalisation anywhere; string equality and order are byte-based;
      `Str` values that are not valid UTF-8 are handled, not assumed away.
      `tests/corpus/determinism.mnd` compares U+00E9 with `e` plus a combining
      acute and prints `false`. The reader round-trips
      `tests/corpus/invalid-utf8.mnd`.
      Proof: `tests/unit/reader/atoms.test.ts::raw non-UTF-8 bytes`.
- [x] `Map` is persistent and its keys are orderable; nothing in the compiler or
      the prelude relies on aliasing. `tests/corpus/map-persist.mnd` binds a
      map, updates a second name with `Map.set`, and prints both lookups. The
      first map does not show the new key.
      Proof: `tests/unit/interp/eval.test.ts::persistent: set does not alias`.
- [x] Exactly two reference types — `Ref` and `StringBuffer` — both non-showable,
      both non-orderable, neither reaching an output path. The buffer's
      copy-on-write rule is implemented in the interpreter and the runtime, and
      tested.
      Proof: `tests/unit/interp/eval.test.ts::copy-on-write after to-str`; `tests/unit/type/typecheck.test.ts::show rejects Ref`.
- [x] **Debug text cannot reach the artifact**: `dump` writes only to fd 2, has no
      value form and no accessor, and no diagnostic path calls it. A forgotten
      `dump` does not change `bc0 == bc1`. (§2.16)
      `tests/phase2/determinism.test.ts` runs a program that calls `dump` and
      `println`: stdout is only the print, stderr carries the dump, the
      stdout write does not carry the dump text, and two emits are
      byte-identical.
      Proof: `tests/phase2/determinism.test.ts::dump stays on stderr and out of stdout data`.
- [x] A behavior fix lands with a corpus or negative fixture. This is a review
      rule for the change, not a commit linter (review rule, not automated).
- [x] The reference interpreter is retained and documented as the reference
      semantics, and it runs every revision of the compiler.
      Proof: `tests/corpus/oracle.test.ts::interpreter, stage0 bitcode, and stage1 bitcode agree`.
- [x] This specification states plainly what the bootstrap gate does *not* prove
      (§2.14).
      Proof: `tests/docs/spec-conformance.test.ts::spec conformance map covers every normative spec section`.
- [x] This specification is updated to match reality, or it is deleted. A spec
      that contradicts the code is worse than no spec.
      Proof: `tests/docs/spec-conformance.test.ts::spec conformance map covers every normative spec section`.

---

## 9. The one-line version

> A Lisp-shaped, statically typed, macro-free language with closures, explicit
> type parameters, a persistent map, a built-in byte buffer, static string and
> float literals, a precise tag-based collector, and a build driver written in
> the language itself — compiled by a single compiler written in Menard, which
> the reference interpreter runs until it can compile itself; proven self-hosting
> when the interpreted and native compilers emit byte-identical bitcode for their own
> source, and honest that the bootstrap proves agreement, not correctness.
