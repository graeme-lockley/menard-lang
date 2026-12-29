# An Introduction to Menard

Menard is a small, statically typed language. Values are immutable by default.
There are no exceptions: failure is a `Result`. Programs compile to LLVM
bitcode. The compiler is written in Menard.

This guide will:

- Teach you the core forms of the language.
- Show how to structure modules, handle failure, and run programs with `mn`.
- Leave you able to read the examples and write small programs of your own.

It is a tour, not the contract. The rules, with their edge cases, are in
[menard-spec.md](menard-spec.md). The syntax in full is in
[syntax.md](syntax.md). The library, function by function, is in
[stdlib.md](stdlib.md).

## A first program

`add` sums the numbers in a string. Commas and newlines separate them. A
number above 1000 is left out, and a token that is not an integer is
dropped by `List.filter-map(Int.from-str, ...)` (it returns `None`). A
negative is not summed: the error is every negative, in the order they
appeared.

```menard
import std/int as Int
import std/list as List
import std/string as String

pub let add(input: Str) -> Result Int (List Int) {
  let tokens =
    if (input == "") -> [] | String.split-using([",", "\n"], input)

  let numbers = tokens |> List.filter-map(Int.from-str) |> List.filter(fn (n) = n <= 1000)

  if (numbers |> List.any(is-negative)) ->
    Err(numbers |> List.filter(is-negative)) |
    Ok(List.sum(numbers))
}

let is-negative(n: Int) -> Bool =
  n < 0
```

A few things to notice:

- `import … as List` qualifies the exports. `List.map` is a function, not a
  method. Types and constructors are qualified too: with
  [`std/json`](stdlib.md#json) imported as `Json`, write `Json.JsonFloat(1.5)`, not
  `JsonFloat(1.5)`.
- `|>` passes the value on the left as the **last** argument of the call on
  the right. `tokens |> List.filter-map(Int.from-str)` is
  `List.filter-map(Int.from-str, tokens)`. The parentheses show the arguments
  that are already filled.
- The return type is `Result Int (List Int)`: either the sum, or the list of
  negatives. There is no throw.

The full string calculator, with custom separators, lives in
[examples/sc.mnd](../examples/sc.mnd). Run its tests with:

```bash
./mn test examples/sc.mnd
```

The rest of this guide unpacks the pieces so that program no longer looks
foreign.

## Values and functions

The smallest pieces are values: `42`, `true`, `"hello"`, `'A'`.

`Int` is one integer type. Its arithmetic is 63-bit and wraps: `/` truncates
toward zero, `%` takes the dividend's sign, and division by zero panics. The
full rules are in [§2.2](menard-spec.md#22-values-representation-and-arithmetic).
`Int.pow(base, exp)` raises to a power with the same wrapping multiplication
(`Int.pow(2, 63) == 0`), defines `Int.pow(0, 0) == 1`, and treats negative
exponents as a truncated reciprocal (`1` for base `1`, `±1` by parity for base
`-1`, otherwise `0`) without panicking; see [`std/int`](stdlib.md#int).
`Str` is a sequence of bytes, not necessarily
text. `Char` is one Unicode scalar; `show` of a `Char` is a character literal
(`'A'`, `'\n'`, `'\u{1F600}'`), not a code point. Use `String.from-char` when
you need the character’s UTF-8 bytes inside a string. `Float` is a boxed
floating-point number; its arithmetic is spelled `f+`, `f-`, `f*`, `f/`, not
infix `+`. Ordering uses `compare` and `f<` / `f<=` / `f>` / `f>=` under one
total order (`-inf < finite < +inf < nan`, with `-0.0 < 0.0`). `show` of a
`Float` is a shortest round-trip spelling shared by both hosts (`1.0`, `0.1`,
`1e+21`, `nan`, `inf`, `-inf`); `-0.0` is distinct from `0.0`, and `nan = nan`.
Parsing, canonical text, constants, the named order helpers, IEEE math, and
conversions live in [`std/float`](stdlib.md#float); `compare` remains the only
comparator, with no `Float.compare`.

Binary operators need a space on both sides. `n + 1` is addition; `n+1` is
one identifier (and an unbound-variable error unless you defined that name).
Kebab names (`is-negative`), float ops (`f+`, `f-1`), module paths
([`std/list`](stdlib.md#list)), and package specs (`github:owner/repo@v1`) stay single
identifiers and are not rewritten.

A function names its arguments and its result.

```menard-fragment
let greet(name: Str) -> Str =
  String.concat("Hello, ", name)
```

A block is a sequence of expressions. The last one is the result.

```menard-fragment
let greet(name: Str) -> Str {
  let hello = "Hello, "
  String.concat(hello, name)
}
```

`fn` is a function with no name. It is a value, and it can close over the
names around it.

```menard-fragment
let add-to(n: Int) -> (Int) -> Int =
  fn (m) = n + m
```

`add-to(40)` returns a function that adds forty. That returned function still
sees `n`.

Parameter types and the return type on a `fn` are present or absent
together: write both, or write neither. When neither is written and the
`fn` is passed as an argument, the checker uses the callee's expected
function type, so projections and patterns see those types.

```menard-fragment
let join-path = fn (dir: Str, name: Str) -> Str =
  String.concat(dir, "/", name)
```

When an unannotated `fn` is passed as an argument, the checker infers and
unifies the call's non-lambda arguments first, then checks the deferred
`fn` against the callee's expected function type. A lambda therefore sees
the types those other arguments solve, including a returned lambda's body
and projections inside an `if` or `match` body. Propagation is one call
site deep after non-lambda arguments are solved: a lambda passed through
further higher-order calls, stored where no expected `Fn` type reaches it,
or constrained only by an empty collection needs an annotation; it does
not reach through `if`/`match` branches that return unannotated lambdas.
A projection on a still-open unannotated lambda parameter reports
`E_TYPE_AMBIGUOUS_LAMBDA` at that parameter and asks you to annotate it.

```menard-fragment
import std/list as List

record User {
  name: Str
}

let names(users: List User) -> List Str =
  users |> List.map(fn (u) = u.name)
```

Parameters may use the same binders as `let` and `match`: names, `_`, and
tuple patterns.

```menard-fragment
let add-pair = fn ((x, y)) = x + y
```

A `fn` takes at most eight parameters. A call through a closure value — an
anonymous `fn`, a named local function, a local alias, or a record field —
takes at most eight arguments. More than eight parameters or arguments is
`E_TYPE_CLOSURE_ARITY`. A named top-level `defn` called directly is exempt:
it may take and receive more than eight arguments. Constructor applications
are exempt too.

Values are immutable. Updating a list or a map gives you a new one. The two
exceptions are a `Ref` cell and a `StringBuffer`; those are shared, and
changing one name is visible through the other. They come later, when a
program needs a cell.

There is no type inference at a polymorphic definition, no macros, and no
currying. What you write on a named definition is what the checker sees.

## Pipes and the last argument

The value you have in hand is the last parameter. That is why `List.map`
takes the function first and the list last, and why `String.drop` takes the
count first and the string last.

```menard-fragment
let positive(xs: List Int) -> List Int =
  xs |> List.filter(fn (n) = n > 0) |> List.map(fn (n) = n * 2)
```

Read a pipe left to right: start with `xs`, keep the positives, double each
one.

A bare name is not a pipe target. `xs |> List.map` is an error. Write
`xs |> List.map(f)`. The call on the right must already show the filled
arguments; the pipe supplies only the last.

## Making choices

### `cond` and `if`

`cond` is a list of tests. The first true arm is the result.

```menard-fragment
let sign(n: Int) -> Str =
  cond
    | n < 0 -> "negative"
    | n == 0 -> "zero"
    | else -> "positive"
```

`if` is the same choice written on one line. The test is in parentheses.

```menard-fragment
let abs(n: Int) -> Int =
  if (n < 0) -> -n | n
```

An `if` or `cond` with no else has type `Unit`. Anything else needs the else
arm.

### `match`

`match` takes a value apart. The arms cover every constructor.

```menard-fragment
let unwrap-or-zero(r: Result Int Str) -> Int =
  match (r)
    | Ok(n) -> n
    | Err(_) -> 0
```

```menard-fragment
let list-sum(xs: List Int) -> Int =
  match (xs)
    | [] -> 0
    | h :: t -> h + list-sum(t)
```

Several values can be matched together. Each arm's pattern is a parenthesized
list of the same length; no tuple is built for that form.

```menard-fragment
let same-len[a, b](xs: List a, ys: List b) -> Bool =
  match (xs, ys)
    | ([], []) -> true
    | (_ :: xt, _ :: yt) -> same-len(xt, yt)
    | (_, _) -> false
```

A value of product type is a single scrutinee: `match (p) | (x, y) -> …`.

A guard (`when`) refines an arm; it does not count as covering a constructor
on its own.

### `loop` and `recur`

`loop` names the values that change. `recur` starts the body again with new
ones.

```menard-fragment
let sum(xs: List Int) -> Int =
  loop (rest = xs, acc = 0)
    match (rest)
      | [] -> acc
      | n :: tail -> recur(tail, acc + n)
```

```menard-fragment
let sum-to(n: Int) -> Int =
  loop (i = 0, acc = 0)
    if (i > n) -> acc | recur(i + 1, acc + i)
```

`recur` is legal only in tail position of its enclosing `loop` body: the
body itself, either arm of an `if`, each arm of a `match` or `cond`, or the
last expression of a block. Using its value anywhere else — as an operand, a
call argument, or a `let` initializer — is a type error, `E_TYPE_RECUR_TAIL`.

`loop` carries the values that change as bindings and yields a value. `while`
tests a condition, yields `Unit`, and needs a `Ref` for anything it carries
across iterations:

```menard-fragment
let count-down(n: Int) -> Unit = {
  let i = ref(n)
  while (deref(i) > 0) {
    print(deref(i))
    set!(i, deref(i) - 1)
  }
}
```

`return` exits the enclosing function early, running the `defer` cleanups of
the blocks it leaves in LIFO order. These rules are normative in
[menard-spec.md §2.4](menard-spec.md#24-control-flow); the closed core-form
set is [§2.5](menard-spec.md#25-the-complete-special-form-set); the special
forms in full are in [syntax.md §5](syntax.md#5-expressions).

## Types you define

### Products and records

A flat product is written with `*`. The value is a parenthesized comma list.
Components are selected with `.1`, `.2`, ….

```menard-fragment
let p = (1, "a")
p.1

let fst-of[a, b]((x, _): a * b) -> a =
  x
```

A record is a named product. The name is the constructor, and the fields are
selected with `.`.

```menard-fragment
pub record Counts {
  passed: Int
  failed: Int
}

let c = Counts(1, 0)
c.passed
```

### Variants

A variant is a sum. Each alternative is a constructor. Use one when a value
can be one of several shapes, and you want the type to say so.

```menard-fragment
type Color =
  | Red
  | Rgb(Int, Int, Int)
```

Variant payloads are positional, unlike a `record`'s named fields. A nullary
constructor is a value of its type — write `Red`, not `Red()`. A constructor
with a payload is still a call: `Rgb(1, 2, 3)`, `Some(1)`. Matching binds the
payload positionally with the pattern `Rgb(r, g, b)`.

`Maybe`, `Result`, and `List` are variants the language already knows:

```menard-fragment
type Maybe[a] =
  | None
  | Some(a)

type Result[t, e] =
  | Ok(t)
  | Err(e)
```

`None` and `Nil` are values. `Some(1)` and `Cons(1, xs)` are calls. `[]` is
the empty list. `1 :: xs` is cons. `[1, 2, 3]` is that written out.

### Polymorphism

A polymorphic function declares its type parameters in brackets. The call
site does not. The checker fills them in from the arguments. In Menard,
top-level and explicit-parameter local functions generalize; ordinary local lets do not.
A local function written `let id[a](x: a) -> a = x` instantiates afresh at each
use, while `let f = fn (x) = x` stays monomorphic and `let r = ref([])` is
never generalized.

```menard-fragment
pub let map[a, b](f: (a) -> b, xs: List a) -> List b =
  match (xs)
    | [] -> []
    | h :: t -> f(h) :: map(f, t)
```

An alias is a name for a type, with no parameters of its own:
`alias Age = Int`. It disappears before anything is emitted; diagnostics
still show the name you wrote.

`show` prints a value as a string in constructor-call form: `None`,
`Some(1)`, `Point(1, 2)`, `[1, 2, 3]`, `{"a" => 1}`, `(1, "a", true)`.
Records and variants you define get a derived `show`, along with equality
and ordering; so do the built-in composites (`List`, `Maybe`, `Result`,
`Map`, products). Prefer `print` / `println` when the bytes should reach
stdout — they use the same text as `show` for non-`Str` arguments
(`println(Some(1))` writes `Some(1)`); wrap with `show` when you want the
quoted `Str` form.

## When things are missing or fail

There are no exceptions. Absence is a `Maybe`. Failure with a reason is a
`Result`.

### `Maybe`, `Result`, `?`, and `??`

`List.head` returns a `Maybe`: `Some` of the first element, or `None` when
the list is empty. `Result` carries either an `Ok` value or an `Err` value.

`?` propagates failure. In a function that returns `Maybe` or `Result`,
`expr ?` unwraps `Some`/`Ok` and returns `None` or the original `Err`
early from the enclosing function; the rest of the function is skipped and
any `defer` cleanups run in LIFO order. The operand's container and error
type must match the function's return type exactly (use `Result.map-error`
for a deliberate conversion). `?` in any other return type is the compile
error `E_TYPE_QUESTION_RETURN`.

```menard-fragment
let sum-with-head(xs: List Int, extra: Int) -> Maybe Int {
  let first = (xs |> List.head()) ?
  Some(first + extra)
}

let parse-and-add(a: Str, b: Str) -> Result Int Str {
  let x = Result.from-maybe("bad number", Int.from-str(a)) ?
  let y = Result.from-maybe("bad number", Int.from-str(b)) ?
  Ok(x + y)
}
```

Postfix `?` binds tighter than every infix operator, including `|>`, so
`(xs |> List.head()) ?` applies `?` to the pipe's result.

When you only need a fallback instead of propagation, use `??`:
`expr ?? default` is the binary fallback. The right-hand side runs only on
`None` or `Err`. On `Err`, the error payload is discarded; `??` only
supplies a default. It is right-associative at precedence 0, looser than
`|>`, so the pipe's result is what gets unwrapped.

```menard-fragment
let first-or-zero(xs: List Int) -> Int =
  xs |> List.head() ?? 0

let parsed = Int.from-str(text) ?? 0
```

Reach for `Maybe` when there is nothing useful to say about the missing
case. Reach for `Result` when the caller needs to know why. Prefer
`parsed ?? 0` when you only need a default; use `?` when the function should
propagate the failure; use `Result.to-maybe` only when a real `Maybe` is
needed downstream.

```menard-fragment
let from-maybe[a, e](err: e, m: Maybe a) -> Result a e =
  match (m)
    | Some(v) -> Ok(v)
    | None -> Err(err)
```

The string calculator returns `Result Int (List Int)` so a bad input can
report every negative, not only that something went wrong.

[`std/maybe`](stdlib.md#maybe) and [`std/result`](stdlib.md#result) provide `map`, `and-then`, and related helpers.
Chain with `and-then` when the next step can fail too.

## Lists, maps, strings, characters

### Lists

[`std/list`](stdlib.md#list) is the collection you reach for first. `map`, `filter`, `fold`,
`member`, `sum`, `head`, and `tail` all take the list last.

```menard-fragment
xs |> List.filter(fn (n) = n > 0) |> List.sum()
xs |> List.head() ?? 0
xs |> List.append([4, 5])
```

`List.append(extra, xs)` is `xs` followed by `extra`. The pipe reads left to
right: start with `xs`, then append these. `show([1, 2, 3])` and
`println([1, 2, 3])` both write `[1, 2, 3]`.

`List.foldr` folds right-associatively from the end, `List.map2`–`List.map5`
combine corresponding elements until the shortest list ends, `List.group-by`
groups elements in first-key-appearance order, and `List.scanl` emits every
running fold including the initial accumulator. `take-while`/`drop-while`,
`chunks`, `unique`, `count`, `find-index`, and `zip-with` complete the Elm
surface; see the [stdlib collection table](stdlib.md#collections-elm-parity-and-deliberate-divergences).

### Maps

[`std/map`](stdlib.md#map) is a persistent map. Keys are ordered, and iteration follows that
order, so two runs print the same keys. Updating a map returns a new map.

```menard-fragment
import std/map as Map

let ages = Map.empty() |> Map.set("ada", 36) |> Map.set("bea", 41)
ages |> Map.lookup("ada") ?? 0
ages |> Map.merge(Map.singleton("ada", 37))
```

`Map.merge(overlay, base)` keeps `overlay` where the keys overlap. A map
literal is the same idea written in place. Later entries win.

`Map.update(k, f, m)` applies `f` to the current `Maybe` value, setting the
key on `Some` and removing it on `None`. `m |> Map.union(other)` keeps the
primary (piped) map's value on overlap, `intersect` and `diff` take values from
the piped map, and `partition`/`foldr` preserve deterministic key order.

```menard-fragment
let ages = { "ada" => 36, "bea" => 41 }
```

`show` of a map is that same literal shape in key order:
`show({"a" => 1})` is `{"a" => 1}`.

### Sets

[`std/set`](stdlib.md#set) is a persistent set of orderable elements, backed by a
`Map a Unit`, so iteration follows the same key order. The set is the last
argument, so pipes work.

```menard
import std/set as Set

let unique(xs: List Str) -> List Str =
  xs |> Set.from-list() |> Set.to-list()
```

Use `to-list` for a plain `List a`. A set's derived `show` has one defined
spelling, `Set({"a" => (), "b" => ()})`, with entries in key order.

`Set.partition(f, s)` returns the passing and failing sets in key order, and
`Set.foldr(f, acc, s)` folds from the last key to the first.

### Strings and characters

[`std/string`](stdlib.md#string) works on bytes by default. `length`, `byte`, `slice`, and byte
indexes count bytes, not characters; the string is last.

```menard-fragment
s |> String.drop(2) |> String.trim()
s |> String.contains("ell")
String.words("a  b\nc")
```

`String.reverse` and `pad-left`/`pad-right`/`pad` are code-point-based over
UTF-8 scalars: invalid UTF-8 becomes U+FFFD through `chars-replacing`, padding
counts scalars, and `pad` puts the floor half on the left and the odd extra on
the right. `String.indexes` returns every byte offset, including overlapping
matches. `String.to-upper`/`String.to-lower` are **ASCII-only** byte mappings
and preserve non-ASCII UTF-8 bytes unchanged.

A `Str` may hold invalid UTF-8 or NUL, and it is never normalised. To work with
Unicode scalar values, use `String.chars`, which validates UTF-8 and returns
`Result (List Char) String.Utf8Error` (`InvalidByte(offset)` for the first
ill-formed byte or `Truncated(offset)` when input ends early; a present invalid
byte wins). The O(n) strict decode and scalar count share the same errors and
byte offsets: `length` remains bytes, while `char-count` counts scalars without
building a list. `chars-replacing` is the total O(n) alternative: it replaces
each ill-formed maximal subpart with U+FFFD (WHATWG policy, deterministic and
re-consuming a failing byte). `from-chars` encodes a `List Char` back to UTF-8
in O(n), matching `from-char` per scalar. None of these normalise or strip a
BOM; a BOM is an ordinary scalar, and combining marks are separate scalars.

```menard-fragment
import std/string as String

let count-chars(cs: List Char) -> Int =
  loop (rest = cs, n = 0)
    match (rest)
      | [] -> n
      | _ :: tail -> recur(tail, n + 1)

let scalar-count(s: Str) -> Int =
  match (String.chars(s))
    | Ok(cs) -> count-chars(cs)
    | Err(_) -> -1

let lossy-count(s: Str) -> Int =
  count-chars(String.chars-replacing(s))

let roundtrip(s: Str) -> Str =
  String.from-chars(String.chars-replacing(s))
```

`String.char-count(s)` returns `Ok(scalar count)` or the same strict error as
`chars`; `String.chars` is O(n) and safe on 1 MiB inputs without stack growth.

`Int.from-str` parses a string to `Maybe Int`: `Some` only when the whole
string is an optional leading `-` followed by one or more ASCII digits inside
the 63-bit range, `-4611686018427387904` through `4611686018427387903`.
`""`, `"-"`, `"12x"`, `"-12x"`, `" 12"`, a leading `+` (`"+12"`), and
overflow are `None`. Use `?? 0` where a default is intended, or
`List.filter-map(Int.from-str, xs)` to drop invalid tokens; see the
[LIB-08 migration](migration.md#lib-08). `Int.pow` raises an `Int` to a power
with wrapping multiplication, `Int.pow(0, 0) == 1`, and negative exponents use
the truncated reciprocal rule. `Int.from-str-base` parses the same numeral
grammar in base `2..16` (case-insensitive `a-f`, range-checked, `None` on
invalid base or overflow), and `String.from-int-base` spells an `Int` back in
base `2..16` with lowercase digits (`""` on an invalid base).

`Int.to-float` converts an `Int` to the nearest `Float`, rounding ties to even;
`Float.to-int` goes back and returns `None` out of range. See
[`std/float`](stdlib.md#float).

[`std/char`](stdlib.md#char) is ASCII-only predicates and case mapping, written with character
literals: `Char.is-digit('5')`, `Char.to-upper('q')`. `Char` is a Unicode
scalar; `Char.to-code(c)` returns its code point and `Char.from-code(n)` gives
`None` for negatives, surrogates (`0xD800`–`0xDFFF`), and values above
U+10FFFF. Case mapping does not consult Unicode tables:
`Char.to-upper('\u{E9}') == '\u{E9}'` (it returns `'é'`, not `'É'`) until a
Unicode module exists. See [`std/char`](stdlib.md#char).

`Maybe.map3`–`Maybe.map5` and `Result.map3`–`Result.map5` extend the existing
`map2` shape: callback first, then values in argument order, returning the first
`None` or `Err` in argument order. In both modules, `??` is the `withDefault`
form (`m ?? fallback`).

### Paths, JSON, and time

[`std/path`](stdlib.md#path) is pure POSIX-only path and URL-shaped string helpers: path
operations (`join`, `normalize`, `split`), URL parsing and building
(`parse-url`, `build-url`), and percent/query helpers (`percent-encode`,
`percent-decode`, `query-params`, `with-query`) using `Component` or `FullUrl`
policies. Windows paths are out of scope.

```menard
import std/path as Path

let main() -> Int {
  let encoded = Path.percent-encode(Path.Component, "a b/c")
  let decoded = Path.percent-decode(Path.Component, encoded)
  println(encoded)
  println(decoded)
  let url = "https://user@[::1]:8080/search?old=1#top"
  let rebuilt = Path.with-query([("q", "menard lang"), ("page", "2")], url)
  println(rebuilt)
  0
}
```

[`std/json`](stdlib.md#json) encodes and decodes a dedicated `Json` ADT. Both `Json.encode(v)`
and `Json.encode-pretty(v)` return `Result Str JsonError`: finite floats use
the canonical `Float.to-str` text, non-finite floats (`nan`, `inf`, `-inf`)
return `Err(UnsupportedFloat)` before any text is emitted, and object keys are
sorted.

```menard-fragment
import std/json as Json

let render(v: Json.Json) -> Str =
  match (Json.encode(v))
    | Ok(text) -> text
    | Err(_) -> "{\"error\":\"unencodable\"}"
```

`Json.decode` uses a strict RFC 8259 number scanner with `Int.from-str` and
`Float.from-str`; every decoder error carries a `JsonPos(offset, line, column)`
(0-based byte offset, 1-based byte line and column), and
`Json.error-message(e)` formats `line L, column C (byte O): <detail>` naming
the expected token or number grammar. See
[the LIB-05 migration](migration.md#lib-05). [`std/time`](stdlib.md#time) is wall clock,
durations, civil time, and calendar helpers with fixed UTC offsets — the OS
clock is `Time.now-ms()`; filesystem `mtime` stays on [`std/fs`](stdlib.md#fs). Offsets are
fixed: there is no IANA zone database, DST handling, or time-zone conversion.

```menard
import std/time

let main() -> Int {
  let jan31 = DateTime(2024, 1, 31, 12, 0, 0, 0, utc())
  let feb = add-months(jan31, 1)
  println(format(from-datetime(feb), feb.offset))
  println(day-of-week(feb))
  println(format(from-posix-ms(0), utc()))
  0
}
```

January 31 plus one month clamps to February 29 in leap year 2024 (February 28
otherwise); the weekday is ISO-8601 (Thursday is 4), and the formatted instant
follows the exact grammar `YYYY-MM-DDTHH:MM:SS.mmmZ` or `±HH:MM`.

The functions are listed in [stdlib.md](stdlib.md). The Runtime ABI catalogue
is [runtime-abi.md](runtime-abi.md).

## Programs that touch the world

A file named on the command line is the entry. Its `main` is the process
entry. Top-level forms in imported files still run; their `main` does not.

```menard
let main() -> Int {
  println("Hello, world!")
  0
}
```

`println` and `print` write showable values to standard output using the
same canonical text as `show` (so `println((1, 2))` writes `(1, 2)`, and
`println(Some(1))` writes `Some(1)`). `Str` arguments are written raw.
`write` sends raw bytes to a file descriptor. `exit` sets the status. A
panic prints to standard error and exits `1`.

I/O that can fail returns a `Result`:

```menard
import std/io

let main() -> Int =
  match (read-file("examples/fixtures/echo-input.txt"))
    | Ok(s) ->
      {
        write(stdout, s)
        0
      }
    | Err(_) ->
      {
        println("could not read file")
        1
      }
```

[`std/fs`](stdlib.md#fs)'s `list-dir` returns `Result (List Str) IoError` with names sorted
by byte order, excluding `.` and `..` and with no trailing separator:

```menard
import std/fs
import std/string as String

let main() -> Int =
  match (list-dir("examples/fixtures"))
    | Ok(names) ->
      {
        println(String.join(", ", names))
        0
      }
    | Err(_) ->
      {
        println("could not list directory")
        1
      }
```

Arguments after `--` are the program's. A file path in place of `run` does
the same thing, and every word after that path is an argument:

```bash
./mn run examples/echo-file.mnd -- a b
./mn examples/echo-file.mnd a b
```

A source file may open with `#!/usr/bin/env mn`, so the file itself can be
the command.

[`std/basics`](stdlib.md#basics) (`id`, `always`, `not`, `min`, `max`, `abs`, `clamp`) is already
in scope. Files, processes, and the environment sit in [`std/fs`](stdlib.md#fs), [`std/proc`](stdlib.md#proc),
and [`std/sys`](stdlib.md#sys).

### Mutation, when you need a cell

Most programs never need this. When they do, `Ref` and `StringBuffer` are
the two mutable types.

```menard
let main() -> Int {
  let c = ref(0)
  let total =
    loop (i = 0)
      cond
        | i > 10 -> deref(c)
        | else ->
          {
            set!(c, deref(c) + i)
            recur(i + 1)
          }
  println("sum is ", total)
  0
}
```

`StringBuffer` is for building a string in place. The buffer comes first,
because it is the cell you are changing, not a value you pipe.

```menard-fragment
import std/string-buffer as Buf

let sb = Buf.new()
Buf.append!(sb, "hello")
Buf.take-str!(sb)
```

Neither `Ref` nor `StringBuffer` is showable or orderable. That keeps
mutable state out of maps and out of accidental printing.

### Cleanup with defer

`defer expr` is a statement inside a block. It arranges for `expr` to run when
the block is left. The expression is typechecked, its value is discarded, and
`defer` itself yields `Unit`.

```menard
let main() -> Int {
  {
    defer println("outer")
    defer println("inner")
    println("body")
  }
  0
}
```

Cleanups run in LIFO order: this prints `body`, then `inner`, then `outer`.
Each block has its own stack, so nested blocks, `match` and `if` arms, and
each `loop` iteration scope their cleanups separately. `return` runs the
cleanups of the blocks it leaves, and `recur` runs the cleanups of the loop
body blocks it leaves before rebinding; a cleanup registered outside the loop
stays pending. Cancelling a task runs the remaining cleanups of its active
blocks.

The standard library's `Net.with-connection` and `Net.with-tls` are built on
this: each closes its socket or TLS session whether the body returns normally
or the task is cancelled.

```menard-fragment
import std/net as Net

let ping(host: Str, port: Int) -> Result Str Net.IoError =
  match (Net.connect(host, port))
    | Err(e) -> Err(e)
    | Ok(fd) ->
      Net.with-connection(
        fd,
        fn (conn) {
          match (Net.write(conn, "ping"))
            | Err(e) -> Err(e)
            | Ok(_) -> Net.read(conn, 64)
        }
      )
```

A cleanup reads its captures when it runs, not when it is registered, so a
`Ref` closed over by a `defer` sees the value it has at exit. `defer` does
not run on `panic` or `exit`: those end the process without running pending
cleanups. If a cleanup itself panics, that panic propagates and the later
cleanups do not run.

## Modules

One file is one module. `pub` publishes a name. A name without `pub` stays
in the file.

```menard-fragment
import std/list as List
import "./lexer.mnd" as Lexer
pub import std/io (IoError)
```

`List.map` and `Lexer.read` are the exports. A bare [`std/list`](stdlib.md#list) import brings
the names in directly. Two modules can both publish `map`; import one of
them qualified and they stay distinct.

`pub import` republishes names. With no list, every public name of that
module is republished, and a type brings its constructors. With a list, only
those names are republished. Names a module re-exports are part of its
exports: importing [`std/net`](stdlib.md#net) as `Net` alone gives `Net.listen`
and `Net.IoError`, because it re-exports `IoError` from
[`std/io`](stdlib.md#io). A selective import
list still requires `pub` (re-export is the selective form; there is no
private name list). A public signature may name an imported public type.
It may not name a type this file declares and leaves private.

Imports do not cycle.

## Tests

A line that starts with `; @test` is a test. The left-hand side is an
expression; the right-hand side is the expected value.

```menard-fragment
; @test add("") => Ok(0)
; @test add("1,2") => Ok(3)
; @test add("-1,2,-3") => Err([-1, -3])
```

`./mn test` discovers `*.test.mnd` files and any other `.mnd` file that
carries `@test` or `@test-native`, compiles the selected files into a cached
suite binary, and runs each selected case in its own child process so its
output, timing, and timeout are isolated.

```bash
./mn test
./mn test examples/sc.mnd
./mn test --filter add --verbose
./mn test --list
./mn test --failed
./mn test --shuffle --seed 7
./mn test --native-only
./mn test --timeout 1000 --json
./mn test examples/sc.mnd --show-output
```

A `; @test-native` annotation marks a case that only runs on the native build.
By default `mn test` reports it as `skipped` in text and JSON — never as
`passed` — and a bare `; @test-native` marker with no assertion is also skipped.
`--native-only` runs only executable native-only cases.

| Flag | Effect |
| --- | --- |
| `--filter <substr>` | Run only cases whose name or path contains `substr`. |
| `--list` | Print selected tests without compiling or running their bodies; under `--json` each listed item is `skipped` with message `listed`. |
| `--failed` | Rerun only tests that failed on the previous run. The record lives under the cache root as `failed-tests`, not in the repository; a passing selected run clears it. |
| `--json` | Write one JSON object per test on stdout with `name`, `path`, `status` (`passed`, `failed`, or `skipped`), `ms`, `message`, `seed`, and `index`. Compile failures keep the single version-1 diagnostics object described in [diagnostics.md](diagnostics.md). |
| `--timeout <ms>` | Give each case a per-case deadline in milliseconds. A case that outlives it is killed, fails with `E_TEST_TIMEOUT` (`timed out after <ms>ms`), and makes the run exit non-zero. Both the native driver and the host-interpreted driver honour it. |
| `--seed <N>` | Pass `N` to `Test.run-seed()` and derive the deterministic shuffle order. The default is `0`. |
| `--shuffle` | Run selected tests in deterministic seed-derived order and print the `order` line; the same seed gives the same order. |
| `--native-only` | Run only executable `@test-native` cases. |
| `--verbose` | Print each test name as it runs. |
| `--show-output` | Show the captured stdout and stderr of each test. |
| `--quiet` | Suppress progress output. |
| `--clean` | Rebuild the cached suite binary instead of reusing it. |

The standard library's own modules are full of these lines. Reading
[stdlib/list.mnd](../stdlib/list.mnd) is a good way to see the style.

Tests have a deterministic default run seed of `0`, printed as `seed 0` in the
run header, and each named test can derive its own seed with `Test.seed(name)`;
`Test.derive-seed(run, name)` and `Test.run-seed()` expose the same pure
derivation. `Test.for-all(seed, iterations, gen, prop)` runs a property over
generated values, stops at the first failure, and returns a `TestResult` whose
`passed`, `iterations`, `seed`, `failing`, and `message` fields report what
happened. A failing message names the iteration, the seed, and the failing
value (which must be showable); failure output also prints the run seed and the
failing generated value, and `--seed N` selects it.

```menard-fragment
import std/random as Random
import std/test

let check = for-all(
  seed("bounded"),
  100,
  fn (rng) = Random.int-between(0, 9, rng),
  fn (n) = n >= 0 && n <= 9,
)

let report =
  if (check.passed) -> "ok" |
  check.message
```

Imported as `Test`, the helpers are `Test.seed`, `Test.for-all`, and
`Test.TestResult`; [`std/random`](stdlib.md#random) imported as `Random` supplies the `Random` handle
and its draws. The PRNG is deterministic and explicit-seed only; it is **not
for cryptography**. The runner passes `--seed N` (default `0`) to the suite
binary as `arg(0)`, which `Test.run-seed()` reads; failures print the seed and
the failing generated value, and `--shuffle` derives a deterministic order from
the same seed. See [stdlib.md](stdlib.md#random) and
[stdlib.md#test](stdlib.md#test).

## Evaluating and the REPL

The native `./mn` driver can evaluate one expression in the context of a module
and open an interactive prompt over the same Menard evaluator. Both reuse the
compiler's reader, desugarer, type checker and module loader. The TypeScript
host CLI does not implement them; `mn inter` remains the reference interpreter
and test oracle.

`mn eval <file.mnd> <expr>` loads the file and its imports, then evaluates the
expression as if it appeared at the end of the file. The result is printed with
`show`. Errors report a source span and exit 1:

```bash
./mn eval examples/sc.mnd 'add("1,2")'
./mn eval examples/sc.mnd 'add("1,2)'
```

`mn repl [<file.mnd>]` opens the prompt at `mn> `. The optional file becomes the
module context, so its declarations and imports are available immediately:

```bash
./mn repl examples/sc.mnd
```

```bash
mn> add("1,2")
Ok(3)
mn> let n = 41
mn> n + 1
42
mn> :type n
Int
mn> :history
1: add("1,2")
2: let n = 41
3: n + 1
mn> :quit
```

The colon commands are:

| Command | Effect |
| --- | --- |
| `:type <expr>` | Infer or print the compiler type of an expression |
| `:load <file>` | Replace the current context with a loaded module; a failed load keeps the old context |
| `:history` | Print recorded inputs oldest first, numbered from 1 |
| `:help` | Print the colon commands and the unsupported diagnostic name |
| `:quit` | Exit with status 0 |

Declarations (`let`, `fn`, `defn`, `defrec`, variants and aliases) extend the
context without printing a value. An expression prints its `show` value. Syntax
errors and failed evaluations print a `<repl>:line:column` diagnostic and keep
the prompt open; an unclosed delimiter or string continues on a `... ` prompt,
and errors keep their spans. Only accepted non-command inputs are recorded.
History is stored at `$MENARD_HISTORY` when set, otherwise
`$XDG_STATE_HOME/menard/repl-history`, otherwise
`$HOME/.menard/repl-history`; when no path is available it stays in memory, and
a write failure prints one warning without stopping the session.

The evaluator covers the core forms (`let`, `fn`, calls, records and variants,
`match`, `if`/`cond`, `loop`/`recur`, `defer`, `Ref`, strings, maps, lists and
arithmetic) and pure library operations. Filesystem and IO, process spawning,
network and TLS, concurrency, FFI/`extern` and system/env/exit primitives are
outside the evaluator and report `E_REPL_UNSUPPORTED` at the offending form; see
[errors.md](errors.md) and [tooling.md](tooling.md).
## `mn`

Build the compiler once from a clean checkout (see the [README](../README.md)
for tools), then:

```bash
./mn run examples/loop-sum.mnd
./mn run examples/echo-file.mnd -- a b
./mn examples/sc.mnd a b
./mn build examples/loop-sum.mnd -o out
./mn test
./mn test examples/sc.mnd --show-output
./mn inter examples/sc.mnd --show-result
./mn check --json examples/loop-sum.mnd
./mn doc --port 0 --no-open
./mn doc --static site
./mn doc --check
./mn fmt examples/loop-sum.mnd
./mn fmt --check examples/loop-sum.mnd
./mn --version
./mn --print-toolchain
./mn --help
./mn check --help
```

`run` compiles, links, and executes. `build` stops at the binary. `test`
runs the `@test` lines. `inter` is the reference interpreter, useful when
you want the oracle rather than the native binary. `fmt` rewrites a file
in the canonical style ([formatting.md](formatting.md)); `fmt --check`
prints a unified diff and exits 1 when the file is not formatted.

`doc` serves the documentation on loopback: the index lists `stdlib/`, `src/`
and project modules, and module pages show each public declaration's doc
comment, canonical signature, doctests and source link with client-side
search. `mn doc --static <dir>` writes the same module pages as a
deterministic relative-link static site, `mn doc --watch` polls for changes and
reloads open pages, and `mn doc --check` validates doc comments and
`docs/stdlib.md` rows without serving or writing. Flags, UI, static deployment
and watch details are in [tooling.md § `mn doc`](tooling.md#mn-doc); the local
server boundary is in [security.md](security.md#documentation-server-mn-doc).
See [tooling.md](tooling.md).

`--version` prints the Menard semver (from the root `VERSION` file), the git
commit (and `, dirty` when the tree is dirty), the git commit date
(`built YYYY-MM-DD`), then Bun, clang, OpenSSL, LLVM (via `llvm-config` when
available), and the target triple. `--print-toolchain` prints the exact `cc` path, runtime
include/lib directories, Bun path, LLVM version, and OpenSSL include/lib paths
and version — the same discovery `build`/`run` use. `--help` lists commands;
`mn <command> --help` lists that command's flags.

`check --json` (also `build --json`, `test --json`, and the compile phase of
`run --json`) writes one versioned JSON object of diagnostics to stdout — the
same schema the language server will publish. A runtime panic under
`run --json` is a separate JSON object on stderr; the program's stdout is left
alone. See [diagnostics.md](diagnostics.md) and [errors.md](errors.md).

## The compiler

The compiler is a Menard program in `src/`. Two executions of it compile that
same source:

1. The reference interpreter runs `src/mn.mnd` and emits bitcode (`bc0`).
2. That bitcode, linked with the runtime, is a native compiler. It emits
   bitcode for the same source (`bc1`).

`bc0` and `bc1` are byte for byte the same. Linking `bc1` produces a binary
identical to the one linked from `bc0`. `make bootstrap` is that chain, from
source, with no committed compiler binary.

The identical bitcode shows that the two executions agree. It does not, by
itself, show that they are correct: a mistake in the compiler's own logic is
in both. The interpreter is a separate implementation, and the corpus
compares its results with the compiled programs. That is the correctness
check. The specification's [§2.14](menard-spec.md) says this in full.

## Deadlines

Blocking waits can take a relative millisecond budget. The runtime uses a
monotonic clock; the interpreter advances a virtual clock so tests stay
instant.

```menard-fragment
import std/task as Task
pub import std/task (JoinTimeout)

let wait-briefly(t: Task.Task Int) -> Int =
  match (Task.join-timeout(t, 50))
    | Ok(Ok(n)) -> n
    | Ok(Err(_)) -> -1
    | Err(JoinTimeout()) -> -2
```

Mailboxes expose `receive-timeout` / `send-timeout` (`ActorTimeout`). Net and
HTTP offer `*-timeout` variants that return `IoError.Timeout` and leave the
fd usable (see [stdlib.md](stdlib.md)).

## Network is native-only

[`std/net`](stdlib.md#net) (TCP, UDP, and TLS), the TLS functions, and [`std/http`](stdlib.md#http-rest) are
**native-only**: they do not run under `mn inter`. `mn build` / `mn run`
exercise the real socket and OpenSSL seams. Under `mn inter`, every
`Result`-returning `Net.*` call yields the typed `Err(Net.Unsupported)`
(`IoError.Unsupported`, tag 36); `Http.request` / `Http.serve` surface that as
`Err(NetErr(Unsupported))`. The `Unit`-returning close operations
`Net.close`, `Net.udp-close`, and `Net.tls-close` are documented no-ops under
the interpreter because there is no resource to release. There is no virtual
network in the interpreter. The hermetic oracle corpus excludes network
programs for that reason (CONC-10). See the Net section of
[stdlib.md](stdlib.md#net).

## Next steps

- Run the programs in [examples/](../examples/). Each one that defines
  `main` prints a result; `sc.mnd` is exercises for `@test`.
- Open [stdlib.md](stdlib.md) for the module you need.
- Open [syntax.md](syntax.md) when a form looks odd.
- Treat [menard-spec.md](menard-spec.md) as the law when a corner case
  matters.
