# Migrations

Breaking surface changes and how to rewrite existing code. Edition selection
(OTH-10) can lag; each entry below is enough to migrate by hand or with
`mn fix`.

## LANG-01 — Constructor-call `show` text

**Was.** Canonical `show` used Lisp-shaped spellings: `(Some 1)`,
`(Point 1 2)`, `(Rgb 1 2 3)`, and nullaries were sometimes `(None)`. Native
`show` of built-in composites often printed `#<obj>`.

**Is.** Constructor-call text that matches source:

| Kind | Text |
| --- | --- |
| nullary | `None`, `Red`, `Empty` |
| payload / record | `Some(1)`, `Point(1, 2)`, `Rgb(1, 2, 3)` |
| list / map / tuple | `[1, 2, 3]`, `{"a" => 1}`, `(1, "a", true)` |

`print` / `println` use the same bytes. Every spelling re-parses to a value
equal to the original.

**Codemod.** TOOL-12 `mn fix --rule show-text` is deferred to Phase 4. Until
it lands, rewrite test and doc expectations by hand (search for `(Some `,
`(Ok `, `(Point `, `(Rgb `, `(Box `, `(Node `).

**Edition.** Tied to OTH-10 when editions land; until then this is a flag-day
change for anyone comparing against the old Lisp text.

---

## LANG-06 — `?` propagates, `??` supplies the default

**Was.** Binary `?` defaulted: `m ? d` unwrapped a `Maybe` or `Result`
and returned `d` on `None`/`Err`, discarding the `Err` payload. `??` was
reserved.

**Is.** `expr ?` is postfix propagation. In a function returning a
`Maybe` or `Result`, it unwraps `Some`/`Ok` and returns `None` or the
original `Err` early from the enclosing function, skipping the rest and
running `defer` cleanups in LIFO order. The operand's container and error
type must match the return type exactly; use `Result.map-error` for a
deliberate conversion, and `?` in a non-matching function is
`E_TYPE_QUESTION_RETURN`. `expr ?? default` is the binary fallback at
precedence 0 (looser than `|>`): its right-hand side runs only on
`None`/`Err`, and the error payload is discarded. The fallback behaviour
belongs only to `??`.

**Codemod.** Rewrite every old defaulting use with the one-line substitution
`? 0` → `?? 0` (and `? fallback` → `?? fallback`): for example
`xs |> List.head() ? 0` becomes `xs |> List.head() ?? 0`, and
`Int.from-str(s) ? 0` becomes `Int.from-str(s) ?? 0`. Code that should keep
propagating a failure should use `?` in a matching `Maybe`/`Result`-returning
function, or an explicit `match`; `Result.map-error` performs an explicit
error-type conversion. `mn fix` rules (TOOL-12) are deferred.

**Edition.** First compatibility edition `2027` (OTH-10); release line
`0.6.0`. Until editions land this is a flag-day change for code that still
uses `?` as a default.

---

## LANG-07 — Nullary constructors are values

**Was.** A nullary constructor was a zero-argument function. Programs wrote
`None()`, `Red()`, `JsonNull()`, `GET()`, `Permanent()`, and so on.

**Is.** A nullary constructor is a value of its nominal type. Write the bare
name: `None`, `Red`, `JsonNull`, `GET`, `Permanent`. The call form is
`E_TYPE_NULLARY_CALL` with help to remove the parentheses.

**Unchanged.** Payload constructors stay calls (`Some(1)`, `Rgb(1, 2, 3)`).
Zero-argument functions stay calls (`Map.empty()`). Patterns were already
bare (`| None ->`) and stay that way; any `| Name() ->` should become
`| Name ->`.

**Codemod.**

```
menard fix --rule nullary-ctor path/to/file.mnd
menard fix --dry-run --rule nullary-ctor path/to/file.mnd
```

The rule is idempotent. It rewrites expression-position nullary calls only;
it does not strip `()` from payload constructors or zero-argument functions,
and it does not rewrite match patterns (fix those by hand if they still use
`Name()`).

Rewrites are **byte-accurate**: edits use the reader's UTF-8 byte spans
(`host/src/reader/span.ts`) via the shared applicator
`host/src/fix/apply-rewrites.ts` (`applyByteRewrites`). Unrelated bytes —
including non-ASCII comments/strings and `\n` / `\r\n` line endings — are
copied unchanged. TOOL-12 rules must reuse this contract and must not slice
JavaScript strings with parser byte offsets.

**Edition.** Tied to OTH-10 when editions land; until then this is a flag-day
change for anyone on the old call form.

---

<a id="lib-08" name="lib-08"></a>

## LIB-08 — `Int.from-str` replaces `Int.parse`

**Was.** `Int.parse(s)` read the leading decimal digits and returned `0`
when there were none. `Int.parse("abc")` and `Int.parse("")` were `0`,
`Int.parse("12x")` was `12`, and values outside the 63-bit range wrapped.

**Is.** `Int.from-str(s)` is the only integer parser and returns `Maybe Int`.
It accepts only an optional leading `-` followed by one or more ASCII digits
inside `[-4611686018427387904, 4611686018427387903]`; `""`, `"-"`, `"12x"`,
`"-12x"`, `" 12"`, a leading `+`, trailing junk, and overflow are `None`.
A string that used to parse as `0` for garbage now returns `None`, not `0`.

**Codemod.** `mn fix --rule int-from-str` (TOOL-12) is deferred to Phase 4.
Until it lands, migrate by hand: use `Int.from-str(s) ?? 0` only where a
missing or invalid integer should genuinely default to `0`, and use
`List.filter-map(Int.from-str, xs)` (or a `match`) to drop or report invalid
tokens instead of turning them into zeros. `List.filter-map(Int.from-str,
...)` produces `List Int` and discards every `None`.

**Edition.** First compatibility edition `2027` (OTH-10); release line
`0.6.0`. Until editions land this is a flag-day change for code calling the
removed `Int.parse`. TOOL-12 and the edition switch remain out of scope for
this change.

---

<a id="lib-09" name="lib-09"></a>

## LIB-09 — `list-dir` returns a sorted `List Str`

**Was.** `Fs.list-dir(path)` returned `Str`: directory names joined by `\n` in
whatever order the OS or host filesystem supplied, with `""` for both an
empty directory and a failed open. Callers had to split the string and sort
it themselves, so direct callers could observe OS order and could not tell an
empty directory from a failure.

**Is.** `Fs.list-dir(path)` returns `Result (List Str) IoError` with names
only (no `.` or `..`), sorted in the canonical byte order (§2.11.O), and with
no trailing separator. An empty directory is `Ok([])`; a missing path is
`Err(NotFound)`, a regular file is `Err(NotADirectory)`, and an unreadable
directory is `Err(Permission)`. Callers match the result and receive a
ready-to-use sorted list.

**Codemod.** No automated codemod exists yet; TOOL-12 `mn fix` is deferred to
Phase 4 and out of scope for LIB-09. Until then, migrate by hand: replace a
`list-dir(dir)` call passed to a split helper with `match (list-dir(dir))`
whose `Ok(names)` arm passes `names` directly to the existing walker or loop
(the list is already sorted and excludes `.`/`..`), and whose `Err(_)` arm
preserves the old empty/skip result. Delete helpers that only split the newline blob (such
as `lines-of`, `split-acc`, or `split-names`); see `src/tools/docs.mnd`,
`src/test/doctest.mnd`, and `stdlib/test.mnd` for the updated call shape.
Where a single string is still wanted, join explicitly.

**Edition.** First compatibility edition `2027` (OTH-10); release line
`0.6.0`. Until editions land this is a flag-day change for code that treats
the result as a `Str`. TOOL-12 and the edition switch remain out of scope for
this change.

---

<a id="lib-05" name="lib-05"></a>

## LIB-05 — JSON encoding returns Result and rejects non-finite floats

**Was.** `Json.encode(v)` returned `Str` directly and encoded a `JsonFloat`
with `show`, so `nan`, `inf`, and `-inf` produced invalid JSON. `Json.decode`
errors carried no byte offset or line/column, `JsonError` had no
`error-message`, the hand-rolled decimal parser could drift by an ulp from
canonical text and capped `JsonInt` at `1e18`, and there was no pretty
encoder.

**Is.** `Json.encode(v)` and `Json.encode-pretty(v)` both return
`Result Str JsonError`. Finite floats use canonical `Float.to-str` text;
non-finite floats return `Err(Json.UnsupportedFloat)`. Object keys are sorted
and `encode-pretty` uses a fixed two-space layout. Decoder numbers use a
strict RFC 8259 scanner with `Int.from-str` and `Float.from-str` (so `01`,
`1.`, `1e`, `1e+`, and `-` are `Err(BadNumber(pos))`, overflow to infinity
is `BadNumber`, and a leading `+` is `UnexpectedChar(pos, 43)`), and every decoder error carries
`JsonPos(offset, line, column)` plus an `error-message(e)` that names the
expected token or grammar.

**Codemod.** `mn fix --rule json-encode` (TOOL-12) is deferred to Phase 4.
Until it lands, rewrite each `encode(...)` to `match encode(...)` on the
result by hand (`match (Json.encode(v))`), turning `f(Json.encode(v))` into:

```menard
match (Json.encode(v))
  | Ok(text) -> ...
  | Err(Json.UnsupportedFloat) -> ...
```

**Edition.** First compatibility edition `2027` (OTH-10); release line
`0.6.0`. Until editions land this is a flag-day change for callers matching
on `Json.encode`.
