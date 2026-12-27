# Menard reference

One page for the syntax you reach for most. The full rules are in
[menard-spec.md](menard-spec.md); the guided tour is [guide.md](guide.md);
the surface grammar is [syntax.md](syntax.md).

## Lexical rules

- Comments start with `;` and run to the end of the line. A shebang line is
  ignored the same way.
- Binary operators need whitespace on both sides: write `1 + 2`, not `1+2`
  (glued arithmetic becomes one identifier). `x ?` needs a space before `?`
  and whitespace, end, or a delimiter after it; `??` needs whitespace on both
  sides.
- Identifiers start with an ASCII letter and may continue with letters,
  digits, and `- + * / : @`; `!` may appear only as the final character.
  Types and constructors start uppercase; values, fields, and modules start
  lowercase.
- Literals: decimal `Int` (optional leading `-` or `+`); `Float` with `.`
  or an exponent plus `nan`, `inf`, `-inf`; `true` / `false`; `"..."` with
  `\\ \" \n \r \t \u{...}` escapes; `'A'` for `Char`; `()` for `Unit`;
  `[1, 2]` for lists; `{"a" => 1}` for maps.
- Keywords: `alias cond else extern fn if import let loop match panic pub
  record recur ref deref return defer set! type while when`.

## Special forms

The closed set of core heads after lowering (spec §2.5), including `defer`:

```menard-fragment
defn  defrec  variant  alias  import  pub  extern
let   do      if       and     or
loop  recur   while    match   return  defer  panic
ref   deref   set!     quote   fn
?     ??
```

Surface sugar lowers to these: `|>` appends the left value as the last call
argument; `[e1, e2]` and `[]` become `Cons`/`Nil`; `h :: t` is cons; map
literals become map operations; `while (cond) body` yields `Unit`; `cond`
and inline `if` become nested `if`; `&&` / `||` become `and` / `or`.

## Type syntax

Primitives are `Int`, `Float`, `Bool`, `Char`, `Str`, and `Unit`. Type
constructors apply by juxtaposition: `List a`, `Maybe a`, `Result a e`,
`Map k v`, `Tree a`. A product is `a * b`; a tuple value is `(a, b)` and
components are projected with `.1`, `.2`, …. An arrow is `(a, b) -> c` or
`a -> b`, and a function used as an argument is parenthesized:
`List ((Int) -> Bool)`.

```menard-fragment
alias Age = Int

record Point[a] {
  x: a
  y: a
}

type Tree[a] =
  | Leaf
  | Node(Tree a, a, Tree a)

pub let map[a, b](f: (a) -> b, xs: List a) -> List b = []
extern puts(s: Str) -> Int
```

Type parameters are declared in brackets on a definition: `map[a, b]`; the
call site writes none. `alias` takes no parameters. `pub` exports a name;
`extern` declares a foreign function in the allowed seam modules. Variants
have positional payloads; records have named fields.

## Pattern syntax

Patterns cover literals, `_`, lowercase variables, bare nullary constructors
(`| None ->`, `| Red ->`), positional constructor payloads
(`| Rgb(r, g, b) ->`, `| Some(v) ->`), records (`Point(x, y)` or
`Point { x }`), list patterns (`[]`, `[a, b]`, `h :: t`), tuples `(x, y)`,
and or-patterns `Red | Blue` with optional `when` guards. `match` is
exhaustive; a guard does not count as coverage. The scrutinee is
parenthesized, and several scrutinees are matched in one parenthesized list.

```menard-fragment
let describe(color: Color) -> Int =
  match (color)
    | Red -> 0
    | Rgb(r, g, b) -> r + g + b
```

## Conventions

- `|>` fills the last argument: `xs |> List.map(f)` is `List.map(f, xs)`.
  The right side must be a call with the other arguments written.
- `?` is postfix propagation: in a function returning `Maybe`/`Result`, it
  unwraps `Some`/`Ok` and early-returns `None`/`Err`; otherwise the typer
  raises `E_TYPE_QUESTION_RETURN`. It binds tighter than every infix
  operator.
- `??` is the binary fallback: it unwraps `Some`/`Ok`, runs the default only
  on `None`/`Err`, and discards the `Err` payload. It is right-associative at
  precedence 0, looser than `|>`.
- A trailing `!` is a naming convention for mutation, not a special form
  (spec §2.15).
- `defer expr` is LIFO block-scoped cleanup; it runs on normal exit,
  `return`, `recur`, and cancellation, and does not run on `panic` or `exit`.

```menard-fragment
let first-or-zero(xs: List Int) -> Int =
  xs |> List.head() ?? 0

let parse-or-fail(s: Str) -> Result Int Str =
  let n = Int.from-str(s) |> Result.from-maybe("bad number") ?
  Ok(n + 1)
```

## Top 40 stdlib functions

| Function | Signature | Meaning |
| --- | --- | --- |
| `List.map` | `map[a, b](f: (a) -> b, xs: List a) -> List b` | Apply `f` to each element |
| `List.filter` | `filter[a](f: (a) -> Bool, xs: List a) -> List a` | Keep elements satisfying `f` |
| `List.filter-map` | `filter-map[a, b](f: (a) -> Maybe b, xs: List a) -> List b` | Map and drop `None` |
| `List.fold` | `fold[a, b](f: (b, a) -> b, acc: b, xs: List a) -> b` | Fold left over a list |
| `List.head` | `head[a](xs: List a) -> Maybe a` | First element, or `None` |
| `List.tail` | `tail[a](xs: List a) -> Maybe (List a)` | List without its first element |
| `List.length` | `length[a](xs: List a) -> Int` | Number of elements |
| `List.reverse` | `reverse[a](xs: List a) -> List a` | Elements in reverse order |
| `List.append` | `append[a](extra: List a, xs: List a) -> List a` | `xs` followed by `extra` |
| `List.range` | `range(lo: Int, hi: Int) -> List Int` | Inclusive integers `lo`..`hi` |
| `List.sum` | `sum(xs: List Int) -> Int` | Sum of a list |
| `List.any` | `any[a](f: (a) -> Bool, xs: List a) -> Bool` | Whether any element passes |
| `List.all` | `all[a](f: (a) -> Bool, xs: List a) -> Bool` | Whether every element passes |
| `List.find` | `find[a](f: (a) -> Bool, xs: List a) -> Maybe a` | First element passing `f` |
| `List.sort` | `sort[a](xs: List a) -> List a` | Sort under the total order |
| `List.sort-by` | `sort-by[a, b](key: (a) -> b, xs: List a) -> List a` | Sort by a key function |
| `List.flat-map` | `flat-map[a, b](f: (a) -> List b, xs: List a) -> List b` | Map then concatenate |
| `List.zip` | `zip[a, b](xs: List a, ys: List b) -> List (a * b)` | Pair elements by index |
| `List.unzip` | `unzip[a, b](pairs: List (a * b)) -> List a * List b` | Split pairs into two lists |
| `List.take` | `take[a](n: Int, xs: List a) -> List a` | First `n` elements |
| `List.drop` | `drop[a](n: Int, xs: List a) -> List a` | Elements after the first `n` |
| `String.split` | `split(sep: Str, s: Str) -> List Str` | Split on one separator |
| `String.split-using` | `split-using(seps: List Str, s: Str) -> List Str` | Split on any separator |
| `String.join` | `join(sep: Str, parts: List Str) -> Str` | Join strings with `sep` |
| `String.trim` | `trim(s: Str) -> Str` | Strip surrounding whitespace |
| `String.contains` | `contains(needle: Str, s: Str) -> Bool` | Whether `s` contains `needle` |
| `String.starts-with` | `starts-with(prefix: Str, s: Str) -> Bool` | Prefix test |
| `String.ends-with` | `ends-with(suffix: Str, s: Str) -> Bool` | Suffix test |
| `String.replace` | `replace(from: Str, to: Str, s: Str) -> Str` | Replace every occurrence |
| `String.index-of` | `index-of(sep: Str, s: Str) -> Maybe Int` | Byte index of `sep`, or `None` |
| `String.from-int` | `from-int(n: Int) -> Str` | Decimal spelling of an integer |
| `Int.from-str` | `from-str(n: Str) -> Maybe Int` | Parse exact 63-bit decimal, or `None` |
| `Maybe.map` | `map[a, b](f: (a) -> b, m: Maybe a) -> Maybe b` | Transform a present value |
| `Maybe.and-then` | `and-then[a, b](f: (a) -> Maybe b, m: Maybe a) -> Maybe b` | Chain a `Maybe` step |
| `Result.map` | `map[a, b, e](f: (a) -> b, r: Result a e) -> Result b e` | Transform an `Ok` value |
| `Result.and-then` | `and-then[a, b, e](f: (a) -> Result b e, r: Result a e) -> Result b e` | Chain a `Result` step |
| `Result.map-error` | `map-error[a, e, f](g: (e) -> f, r: Result a e) -> Result a f` | Convert an `Err` value |
| `Map.lookup` | `lookup[k, v](k2: k, m: Map k v) -> Maybe v` | Value at a key, or `None` |
| `Map.set` | `set[k, v](k2: k, v2: v, m: Map k v) -> Map k v` | Return a map with a key set |
| `Map.from-list` | `from-list[k, v](pairs: List (k * v)) -> Map k v` | Build a map from pairs |

A complete program:

```menard
import std/int as Int
import std/list as List

let main() -> Int {
  println(Int.from-str("42") ?? 0)
  println([1, 2, 3] |> List.map(fn (n) = n * 2))
  0
}
```

It prints `42` then `[2, 4, 6]`.

## Error codes

Diagnostic codes carry a prefix: `E_` is an error and `W_` is a warning. The
catalogue is [errors.md](errors.md); the JSON and text model is
[diagnostics.md](diagnostics.md).

## Full documentation

[guide.md](guide.md) · [syntax.md](syntax.md) · [menard-spec.md](menard-spec.md)
· [stdlib.md](stdlib.md) · [errors.md](errors.md) ·
[diagnostics.md](diagnostics.md) · [formatting.md](formatting.md) ·
[tooling.md](tooling.md) · [decisions.md](decisions.md)
