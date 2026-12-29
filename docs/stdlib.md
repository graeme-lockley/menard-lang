# The standard library

Import a module by name: `import std/list as List`.

**Argument order.** The pipe feeds the last parameter for the collection and
text modules (`List`, `Map`, `Set`, `Maybe`, `Result`, `String`), so
`xs |> List.map(f)` works. The exceptions are fixed and explicit: mutable cells
(`StringBuffer` and `Ref`) take the cell first (`Buf.append!(sb, s)`,
`set!(r, v)`); `std/io` writes take the descriptor first (`write(fd, data)`,
`write-line(fd, data)`); `std/path` takes the path or URL last
(`join(segment, path)`, `with-query(params, url)`), while path-centric
`std/fs` and `std/io` file calls take the path first (`list-dir(path)`,
`read-file(path)`, `write-file(path, data)`). The raw map intrinsics
`map-set`, `map-get`, and `map-keys` take the map first and are documented
separately in [Map](#map); `Map.set`, `Map.lookup`, and `Map.has` are the
pipe-last Menard wrappers.

`std/basics` is in scope in every module. Everything else is an explicit import.

`?` propagates the failure: a missing `Maybe` or a failed `Result` returns
early from a function whose return type is the same `Maybe`/`Result`
(otherwise `E_TYPE_QUESTION_RETURN`); it needs a space before `?` and a
delimiter after it. Use `??` when you need a fallback: the right-hand side runs
only on the missing/`Err` path and the `Err` payload is discarded. `to-maybe`
remains when a real `Maybe` is needed downstream. The rules are in [menard-spec.md §2.7](menard-spec.md#27-modules-exports-and-foreign-functions)
and [§2.8.3](menard-spec.md#283-the-standard-library); the module promises are
listed under the [stability tiers](#stability-tiers) and the
[native-only boundary](#native-only-boundary).

`show` of every showable value uses the canonical table in
[menard-spec.md](menard-spec.md) §2.13 (`None`, `Some(1)`, `Point(1, 2)`,
`[1, 2]`, `{"a" => 1}`, `(1, 2)`, …). `show` of a `Float` uses the
shortest-round-trip spelling from that table: `1.0`, `0.1`, `1e+21`, `nan`, `inf`,
`-inf`. Non-finite values are ordinary floats, not panics.

## Stability tiers

Every library module declares one tier in its header comment:

- **Stable:** `std/basics`, `std/maybe`, `std/result`, `std/list`, `std/map`, `std/set`, `std/tuple`, `std/string`, `std/string-buffer`, `std/char`, `std/int`, `std/float`, `std/random`, `std/io`, `std/fs`, `std/time`, `std/path`, `std/json`, `std/proc`, `std/sys`, `std/console`, `std/cli`, `std/test`.
  Its signature and behaviour are promised.
- **Experimental:** `std/task`, `std/actor`, `std/supervisor`, `std/net`, `std/http`, `std/rest`.
  Its surface may change.
- **Internal:** `std/sched`.
  No promise; not for user code, and imports of an internal module from user files are refused by `tools/stability-lint.ts`.

### Native-only boundary

`std/net` and its TLS calls, plus `std/http` and `std/rest` layered on it, are
native-only. Under `mn inter` every `Result`-returning network call returns
`Err(Unsupported)` and close operations are inert no-ops. `std/supervisor` is
experimental but not native-only.

## Complexity and determinism

- **List sorting.** `List.sort` and `List.sort-by` are stable top-down merge
  sorts, `O(n log n)`, with no caller-supplied comparator. Equal keys keep the
  earlier element first; the order is the derived language `compare` (spec
  §2.11.O).
- **List append.** `List.append` walks the piped list once, `O(n)` in the
  length of that list.
- **Map and Set.** `Map` is a persistent ordered AVL tree with structural
  sharing: `set`, `remove`, `update`, and lookup are `O(log n)`; iteration is in
  `compare` key order, so `keys`, `values`, `to-list`, and folds are
  deterministic. `Set` wraps a `Map a Unit` and inherits the same complexity and
  order.
- **Unicode text.** `String.chars`, `chars-replacing`, `char-count`, and
  `from-chars` are `O(n)` over input bytes, tail-recursive, and share the strict
  UTF-8 policy (LIB-03; spec §2.3). `String.length` and byte indices stay
  byte-oriented.
- **JSON.** `Json.decode` is `O(n)` in input bytes and strictly RFC 8259;
  `encode` and `encode-pretty` sort object keys from `Map.keys`, so output is
  deterministic and finite-only.
- **Network reads.** `std/net` `read`, `tls-read`, and `udp-recv` are
  native-only and return `Err(Unsupported)` under `mn inter`. `std/http`
  request reads are native-only and bounded by `Limits` (8 KiB request line,
  64 KiB header block, 100 headers, 8 MiB body); exceeding a limit fails before
  allocating the body. See the [native-only boundary](#native-only-boundary).

## Collections: Elm parity and deliberate divergences

Elm is the reference for the collection API: `List`, `String`, `Map` (`Dict`),
`Set`, `Maybe`, and `Result` share names and shapes where it fills a real gap.
The Build F comparison, now filled:

| Elm module | Menard before LIB-07 | Added by LIB-07 |
| --- | --- | --- |
| `List` | `map`, `filter`, `fold` (left), `filter-map`, `indexed-map`, `partition`, `intersperse`, `sort`, `sort-by`, `zip`, `unzip`, `take`, `drop`, `concat`, `flat-map`, `any`, `all`, `member`, `find`, `sum`, `product`, `minimum`, `maximum`, `range`, `repeat`, `reverse`, `append`, `nth`, `head`, `tail`, `singleton` | `foldr`, `map2`, `map3`, `map4`, `map5`, `take-while`, `drop-while`, `scanl`, `chunks`, `unique`, `group-by`, `count`, `find-index`, `zip-with` |
| `String` | `length`, `byte`, `slice`, `concat`, `from-char`, `starts-with`, `ends-with`, `contains`, `drop`, `drop-right`, `left`, `right`, `repeat`, `replace`, `trim*`, `index-of*`, `split*`, `join`, `lines`, `words`, `from-int` | `reverse`, `pad`, `pad-left`, `pad-right`, `indexes`, `to-upper`, `to-lower`; `chars`/`from-chars` are LIB-03; `to-float`/`from-float` are LIB-01 |
| `Dict` (`Map`) | `empty`, `singleton`, `set`, `lookup`, `has`, `size`, `keys`, `values`, `from-list`, `to-list`, `map`, `filter`, `fold`, `remove`, `merge` | `update`, `partition`, `union`, `intersect`, `diff`, `foldr` |
| `Set` | LIB-02: `empty`, `singleton`, `insert`, `remove`, `member`, `size`, `is-empty`, `union`, `intersection`, `difference`, `is-subset`, `to-list`, `from-list`, `filter`, `fold`, `map` | `foldr`, `partition` |
| `Maybe` | `map`, `and-then`, `map2` | `map3`, `map4`, `map5`; `??` is the `withDefault` form |
| `Result` | `map`, `and-then`, `map2`, `map-error`, `to-maybe`, `from-maybe` | `map3`, `map4`, `map5`; `??` is the `withDefault` form |
| `Basics` | `id`, `always`, `not`, `min`, `max`, `abs`, `clamp` | No addition; `Int`/`Float` own numeric functions. Recorded as a deliberate divergence. |

### Deliberate divergences

- **No `List.sortWith` — not added.** Menard has one derived order from
  `compare`; use `List.sort-by(key, xs)` with a derived key, never a
  caller-supplied comparator. This keeps ordering deterministic (§2.11.O).
- **No `Array` — not added.** A contiguous mutable array is a non-goal; lists,
  maps, sets, and `StringBuffer` cover the collection needs without a new type
  or runtime/GC surface.
- **No `Basics` additions.** `Int` and `Float` own numeric functions; `Basics`
  keeps `id`, `always`, `not`, `min`, `max`, `abs`, `clamp`.
- **`??` is the `withDefault` form.** For both `Maybe` and `Result`, `m ?? d`
  supplies the fallback (`Err` payload dropped); `?` propagates a missing
  `Maybe`/`Err` from a matching function.

Key order and text policy: `Map` and `Set` iterate in language `compare` key
order, so their `union`, `intersect`, `diff`, `partition`, and `foldr` are
deterministic. `String.reverse` and padding are code-point-based over UTF-8
scalars (invalid sequences become U+FFFD through `chars-replacing`);
`String.indexes` and all `String` indexes are byte offsets, and `to-upper`/
`to-lower` map ASCII bytes only while preserving non-ASCII UTF-8 bytes.


## Basics

In scope without an import.

| Call | Notes | Canonical signature | Doc-comment summary |
| --- | --- | --- | --- |
| `id(x)` | Returns `x`. | `id[a](x: a) -> a` | Returns its argument unchanged. |
| `always(x)` | A function that ignores its argument and returns `x`. `xs \|> List.map(always(0))`. | `always[a, b](x: a) -> (b) -> a` | The function that ignores its argument and returns x. |
| `not(b)` | Logical negation. | `not(b: Bool) -> Bool` | Logical negation. |
| `min(x, y)` | The smaller integer. | `min(x: Int, y: Int) -> Int` | The smaller of x and y. |
| `max(x, y)` | The larger integer. | `max(x: Int, y: Int) -> Int` | The larger of x and y. |
| `abs(n)` | Absolute value. | `abs(n: Int) -> Int` | Absolute value of n. |
| `clamp(lo, hi, n)` | `n` limited to `lo` through `hi`. | `clamp(lo: Int, hi: Int, n: Int) -> Int` | n limited to the inclusive range lo through hi. |

## Maybe

`import std/maybe as Maybe`

| Call | Notes | Canonical signature | Doc-comment summary |
| --- | --- | --- | --- |
| `map(f, m)` | Apply `f` to a `Some`. `m \|> Maybe.map(f)`. | `map[a, b](f: (a) -> b, m: Maybe a) -> Maybe b` | Apply f to a Some value and leave None in place. |
| `and-then(f, m)` | Replace a `Some` with the `Maybe` that `f` returns. | `and-then[a, b](f: (a) -> Maybe b, m: Maybe a) -> Maybe b` | Replace a Some value with the Maybe that f returns. |
| `map2(f, ma, mb)` | Apply `f` when both are `Some`. `mb \|> Maybe.map2(f, ma)`. | `map2[a, b, c](f: (a, b) -> c, ma: Maybe a, mb: Maybe b) -> Maybe c` | Apply f when both values are present. |
| `map3(f, ma, mb, mc)` | Apply `f` when all three are `Some`; the first `None` in argument order wins. `mc \|> Maybe.map3(f, ma, mb)`. | `map3[a, b, c, d](f: (a, b, c) -> d, ma: Maybe a, mb: Maybe b, mc: Maybe c) -> Maybe d` | Apply f when all three values are present; otherwise None. The first None in argument order wins. Arguments are the callback first, then values in argument order, so a pipe fills the last. |
| `map4(f, ma, mb, mc, md)` | Apply `f` when all four are `Some`; the first `None` in argument order wins. `md \|> Maybe.map4(f, ma, mb, mc)`. | `map4[a, b, c, d, e](f: (a, b, c, d) -> e, ma: Maybe a, mb: Maybe b, mc: Maybe c, md: Maybe d) -> Maybe e` | Apply f when all four values are present; otherwise None. The first None in argument order wins. Arguments are the callback first, then values in argument order, so a pipe fills the last. |
| `map5(f, ma, mb, mc, md, me)` | Apply `f` when all five are `Some`; the first `None` in argument order wins. `me \|> Maybe.map5(f, ma, mb, mc, md)`. | `map5[a, b, c, d, e, r](f: (a, b, c, d, e) -> r, ma: Maybe a, mb: Maybe b, mc: Maybe c, md: Maybe d, me: Maybe e) -> Maybe r` | Apply f when all five values are present; otherwise None. The first None in argument order wins. Arguments are the callback first, then values in argument order, so a pipe fills the last. |

`xs \|> List.head() ?? 0` is the fallback. The right-hand side of `??` runs only on `None`.

## Result

`import std/result as Result`

| Call | Notes | Canonical signature | Doc-comment summary |
| --- | --- | --- | --- |
| `map(f, r)` | Apply `f` to an `Ok`. | `map[a, b, e](f: (a) -> b, r: Result a e) -> Result b e` | Apply f to an Ok value and leave Err in place. |
| `and-then(f, r)` | Replace an `Ok` with the `Result` that `f` returns. | `and-then[a, b, e](f: (a) -> Result b e, r: Result a e) -> Result b e` | Replace an Ok value with the Result that f returns. |
| `map2(f, ra, rb)` | Apply `f` when both are `Ok`. The error type is shared. | `map2[a, b, c, e](f: (a, b) -> c, ra: Result a e, rb: Result b e) -> Result c e` | Apply f when both values are Ok. The error type is shared. |
| `map3(f, ra, rb, rc)` | Apply `f` when all three are `Ok`. The error type is shared; the first `Err` payload in argument order wins. | `map3[a, b, c, d, e](f: (a, b, c) -> d, ra: Result a e, rb: Result b e, rc: Result c e) -> Result d e` | Apply f when all three values are Ok. The error type is shared. The first Err in argument order wins. Arguments are the callback first, then values in argument order, so a pipe fills the last. |
| `map4(f, ra, rb, rc, rd)` | Apply `f` when all four are `Ok`. The error type is shared; the first `Err` payload in argument order wins. | `map4[a, b, c, d, r, e](f: (a, b, c, d) -> r, ra: Result a e, rb: Result b e, rc: Result c e, rd: Result d e) -> Result r e` | Apply f when all four values are Ok. The error type is shared. The first Err in argument order wins. Arguments are the callback first, then values in argument order, so a pipe fills the last. |
| `map5(f, ra, rb, rc, rd, r5)` | Apply `f` when all five are `Ok`. The error type is shared; the first `Err` payload in argument order wins. | `map5[a, b, c, d, g, r, e](f: (a, b, c, d, g) -> r, ra: Result a e, rb: Result b e, rc: Result c e, rd: Result d e, r5: Result g e) -> Result r e` | Apply f when all five values are Ok. The error type is shared. The first Err in argument order wins. Arguments are the callback first, then values in argument order, so a pipe fills the last. |
| `map-error(g, r)` | Apply `g` to an `Err`. | `map-error[a, e, f](g: (e) -> f, r: Result a e) -> Result a f` | Replace an Err value and leave Ok in place. |
| `to-maybe(r)` | The `Ok` value, or `None`. Prefer `r ?? 0` when only a default is needed. | `to-maybe[a, e](r: Result a e) -> Maybe a` | The Ok value, or None. The error is dropped. |
| `from-maybe(err, m)` | `Ok` of a `Some`, or `Err(err)`. `m \|> Result.from-maybe(err)`. | `from-maybe[a, e](err: e, m: Maybe a) -> Result a e` | Ok of the Some value, or Err(err) when m is None. |

## List

`import std/list as List`

| Call | Notes | Canonical signature | Doc-comment summary |
| --- | --- | --- | --- |
| `length(xs)` | How many elements. | `length[a](xs: List a) -> Int` | Number of elements in xs. |
| `is-empty(xs)` | Whether `xs` is `[]`. | `is-empty[a](xs: List a) -> Bool` | Whether xs has no elements. |
| `head(xs)` | The first element, or `None`. `xs \|> List.head() ?? 0`. | `head[a](xs: List a) -> Maybe a` | The first element, or None when xs is empty. |
| `tail(xs)` | `xs` without its first element, or `None`. | `tail[a](xs: List a) -> Maybe (List a)` | xs without its first element, or None when xs is empty. |
| `singleton(x)` | A list of one element. | `singleton[a](x: a) -> List a` | A list of one element. |
| `repeat(n, x)` | `n` copies of `x`. | `repeat[a](n: Int, x: a) -> List a` | n copies of x. A non-positive count is empty. |
| `range(lo, hi)` | The integers from `lo` through `hi`, inclusive. | `range(lo: Int, hi: Int) -> List Int` | The integers from lo through hi, inclusive. Empty when lo is greater than hi. |
| `nth(i, xs)` | The element at `i`, or `None`. `xs \|> List.nth(i) ?? 0`. | `nth[a](i: Int, xs: List a) -> Maybe a` | The element at i, or None when i is past the end. A non-positive index selects the first element. |
| `append(extra, xs)` | `xs` followed by `extra`. `xs \|> List.append(extra)`. | `append[a](extra: List a, xs: List a) -> List a` | The elements of xs followed by the elements of extra. |
| `reverse(xs)` | Last to first. | `reverse[a](xs: List a) -> List a` | Elements of xs from last to first. |
| `map(f, xs)` | `f` on each element. `xs \|> List.map(f)`. | `map[a, b](f: (a) -> b, xs: List a) -> List b` | f applied to each element, in order. |
| `indexed-map(f, xs)` | `f` on each index and element, from zero. | `indexed-map[a, b](f: (Int, a) -> b, xs: List a) -> List b` | f applied to each index and element, starting at zero. |
| `for-each(f, xs)` | Call `f` on each element for side effects. | `for-each[a](f: (a) -> Unit, xs: List a) -> Unit` | Call f on each element for its side effects. Returns unit. |
| `for-each-indexed(f, xs)` | Call `f` on each index and element, from zero. | `for-each-indexed[a](f: (Int, a) -> Unit, xs: List a) -> Unit` | Call f on each index and element, starting at zero. Returns unit. |
| `filter(f, xs)` | The elements for which `f` is true. | `filter[a](f: (a) -> Bool, xs: List a) -> List a` | Elements for which f returns true, in order. |
| `filter-map(f, xs)` | The `Some` values of `f`. | `filter-map[a, b](f: (a) -> Maybe b, xs: List a) -> List b` | The Some values of f, in order. |
| `partition(f, xs)` | A product of the elements that pass and the elements that do not. | `partition[a](f: (a) -> Bool, xs: List a) -> List a * List a` | Elements that pass f, then elements that do not. Order within each is kept. |
| `intersperse(sep, xs)` | `sep` between the elements. | `intersperse[a](sep: a, xs: List a) -> List a` | sep between the elements of xs. |
| `fold(f, acc, xs)` | `f` from the left, starting at `acc`. `f` is `(acc, element) -> acc`. | `fold[a, b](f: (b, a) -> b, acc: b, xs: List a) -> b` | f folded from the left, starting at acc. |
| `sum(xs)` | The sum of a `List Int`. Empty sums to `0`. | `sum(xs: List Int) -> Int` | The sum of xs. An empty list sums to 0. |
| `product(xs)` | The product of a `List Int`. Empty multiplies to `1`. | `product(xs: List Int) -> Int` | The product of xs. An empty list multiplies to 1. |
| `minimum(xs)` | The smallest `Int`, or `None`. | `minimum(xs: List Int) -> Maybe Int` | The smallest element, or None when xs is empty. |
| `maximum(xs)` | The largest `Int`, or `None`. | `maximum(xs: List Int) -> Maybe Int` | The largest element, or None when xs is empty. |
| `zip(xs, ys)` | Pairs, until either list ends. | `zip[a, b](xs: List a, ys: List b) -> List (a * b)` | Pairs of elements taken until either list ends. |
| `unzip(pairs)` | The firsts and the seconds. | `unzip[a, b](pairs: List (a * b)) -> List a * List b` | The firsts and seconds of pairs, in order. |
| `member(x, xs)` | Whether `x` occurs, compared with `==`. | `member[a](x: a, xs: List a) -> Bool` | Whether x occurs in xs, compared with =. |
| `sort(xs)` | The derived order of `compare`; stable, O(n log n). | `sort[a](xs: List a) -> List a` | xs in the derived order of compare. The sort is stable, O(n log n), and equal elements keep their earlier position. |
| `sort-by(key, xs)` | Ordered by `key`; stable, O(n log n). Equal keys keep the earlier element first. | `sort-by[a, b](key: (a) -> b, xs: List a) -> List a` | xs ordered by key. The sort is stable, O(n log n), and equal keys keep the earlier element first. |
| `find(f, xs)` | The first element for which `f` is true, or `None`. | `find[a](f: (a) -> Bool, xs: List a) -> Maybe a` | The first element for which f returns true. |
| `any(f, xs)` | Whether `f` is true for any element. | `any[a](f: (a) -> Bool, xs: List a) -> Bool` | Whether f returns true for any element. |
| `all(f, xs)` | Whether `f` is true for every element. | `all[a](f: (a) -> Bool, xs: List a) -> Bool` | Whether f returns true for every element. |
| `concat(xss)` | The elements of each list, in order. | `concat[a](xss: List (List a)) -> List a` | The elements of each list, in order. |
| `flat-map(f, xs)` | The lists returned by `f`, joined. | `flat-map[a, b](f: (a) -> List b, xs: List a) -> List b` | The lists returned by f, joined in order. |
| `take(n, xs)` | The first `n` elements. | `take[a](n: Int, xs: List a) -> List a` | The first n elements. Fewer when xs is shorter. None when n is not positive. |
| `drop(n, xs)` | `xs` without its first `n` elements. | `drop[a](n: Int, xs: List a) -> List a` | xs without its first n elements. All of xs when n is not positive. |
| `foldr(f, acc, xs)` | `f` from the right, starting at `acc`; `f` is `(element, acc) -> acc`. `foldr(f, acc, [a, b])` is `f(a, f(b, acc))`. | `foldr[a, b](f: (a, b) -> b, acc: b, xs: List a) -> b` | f folded from the right, starting at acc. f receives the element then the accumulator, so foldr(f, acc, [a, b]) is f(a, f(b, acc)). |
| `map2(f, ys, xs)` | Apply `f(x, y)` to corresponding elements until either list ends; `xs` is first callback argument. `xs \|> List.map2(f, ys)`. | `map2[a, b, c](f: (a, b) -> c, ys: List b, xs: List a) -> List c` | Apply f to corresponding elements until either list ends. xs is the first callback argument and the last parameter, so xs \|> map2(f, ys) works. |
| `map3(f, ys, zs, xs)` | Apply `f(x, y, z)` to corresponding elements until the shortest list ends. `xs \|> List.map3(f, ys, zs)`. | `map3[a, b, c, d](f: (a, b, c) -> d, ys: List b, zs: List c, xs: List a) -> List d` | Apply f to corresponding elements of three lists until the shortest ends. |
| `map4(f, ys, zs, ws, xs)` | Apply `f(x, y, z, w)` to corresponding elements until the shortest list ends. `xs \|> List.map4(f, ys, zs, ws)`. | `map4[a, b, c, d, e](f: (a, b, c, d) -> e, ys: List b, zs: List c, ws: List d, xs: List a) -> List e` | Apply f to corresponding elements of four lists until the shortest ends. |
| `map5(f, ys, zs, ws, vs, xs)` | Apply `f(x, y, z, w, v)` to corresponding elements until the shortest list ends. `xs \|> List.map5(f, ys, zs, ws, vs)`. | `map5[a, b, c, d, e, r](f: (a, b, c, d, e) -> r, ys: List b, zs: List c, ws: List d, vs: List e, xs: List a) -> List r` | Apply f to corresponding elements of five lists until the shortest ends. |
| `take-while(f, xs)` | The longest prefix for which `f` is true. | `take-while[a](f: (a) -> Bool, xs: List a) -> List a` | The initial elements for which f is true, stopping at the first false. |
| `drop-while(f, xs)` | `xs` after the longest prefix for which `f` is true. | `drop-while[a](f: (a) -> Bool, xs: List a) -> List a` | xs without the initial elements for which f is true. |
| `scanl(f, acc, xs)` | Successive left folds starting at `acc`, including `acc`. `scanl(f, 0, [1, 2]) = [0, 1, 3]`. | `scanl[a, b](f: (b, a) -> b, acc: b, xs: List a) -> List b` | Successive left folds, including the initial acc. |
| `chunks(n, xs)` | Consecutive groups of at most `n` elements; a non-positive `n` gives `[]`. | `chunks[a](n: Int, xs: List a) -> List (List a)` | Consecutive groups of at most n elements. A non-positive n gives []. |
| `unique(xs)` | Elements with duplicates removed, keeping first occurrences in order; equality is `==`. | `unique[a](xs: List a) -> List a` | The elements of xs with duplicates removed, keeping first occurrences in order. Elements are compared with ==. |
| `group-by(f, xs)` | Elements grouped by `f(x)` in first-key-appearance order, preserving element order within each group; keys compare with `==`. | `group-by[a, b](f: (a) -> b, xs: List a) -> List (b * List a)` | The elements grouped by f(x), in first-key-appearance order. Keys are compared with ==; elements keep their order within each group. |
| `count(f, xs)` | How many elements satisfy `f`. | `count[a](f: (a) -> Bool, xs: List a) -> Int` | How many elements of xs satisfy f. |
| `find-index(f, xs)` | The zero-based index of the first match, or `None`. | `find-index[a](f: (a) -> Bool, xs: List a) -> Maybe Int` | The zero-based index of the first element for which f is true, or None. |
| `zip-with(f, ys, xs)` | Combine corresponding elements with `f(x, y)` until either list ends. `xs \|> List.zip-with(f, ys)`. | `zip-with[a, b, c](f: (a, b) -> c, ys: List b, xs: List a) -> List c` | Combine corresponding elements with f(x, y) until either list ends. xs is the first callback argument and the last parameter. |

## Map

`import std/map as Map`

A map is persistent. Every orderable type is a valid key — `Int`, `Str`, `Bool`,
`Char`, `Sym`, `Float`, records, variants, tuples, lists, and nested maps whose
components are orderable. Key order is language `compare`; `keys` returns keys
in that order. A literal `{ "a" => 1, "b" => 2 }` is the same operation. A later
entry keeps the key. `Ref`, `Fn`, and `StringBuffer` are not orderable and are
rejected as keys at compile time.

`set`, `lookup`, and `has` are Menard functions. A literal still lowers to the intrinsics `map-set`, `map-get`, and `map-keys`, which take the map first.

| Call | Notes | Canonical signature | Doc-comment summary |
| --- | --- | --- | --- |
| `empty()` | A map with no entries. | `empty[k, v]() -> Map k v` | A map with no entries. |
| `singleton(k, v)` | A map of one entry. | `singleton[k, v](k2: k, v2: v) -> Map k v` | A map of one entry. |
| `set(k, v, m)` | `m` with `k` mapped to `v`. `m \|> Map.set(k, v)`. | `set[k, v](k2: k, v2: v, m: Map k v) -> Map k v` | m with k2 mapped to v2. A key already present keeps v2. |
| `lookup(k, m)` | The value at `k`, or `None`. `m \|> Map.lookup(k) ?? 0`. | `lookup[k, v](k2: k, m: Map k v) -> Maybe v` | The value stored at k2, or None when the key is absent. |
| `has(k, m)` | Whether `k` is a key. | `has[k, v](k2: k, m: Map k v) -> Bool` | Whether k2 is a key of m. |
| `size(m)` | How many keys. | `size[k, v](m: Map k v) -> Int` | How many keys m holds. |
| `is-empty(m)` | Whether `m` has no entries. | `is-empty[k, v](m: Map k v) -> Bool` | Whether m has no entries. |
| `keys(m)` | The keys, in order. | `keys[k, v](m: Map k v) -> List k` | The keys of m, in key order. |
| `values(m)` | The values, in key order. | `values[k, v](m: Map k v) -> List v` | The values of m, in key order. |
| `from-list(pairs)` | A map of the pairs. A repeated key keeps the last value. | `from-list[k, v](pairs: List (k * v)) -> Map k v` | A map holding each pair. A repeated key keeps the last value. |
| `to-list(m)` | The entries, as pairs, in key order. | `to-list[k, v](m: Map k v) -> List (k * v)` | The entries of m. Order follows keys. |
| `map(f, m)` | `f(key, value)` for each value. Keys stay. | `map[k, a, b](f: (k, a) -> b, m: Map k a) -> Map k b` | m with f applied to each value. Keys stay. |
| `filter(f, m)` | The entries for which `f(key, value)` is true. | `filter[k, v](f: (k, v) -> Bool, m: Map k v) -> Map k v` | The entries for which f returns true. |
| `fold(f, acc, m)` | `f` over the entries in key order. `f` is `(acc, key * value) -> acc`. | `fold[k, v, b](f: (b, k * v) -> b, acc: b, m: Map k v) -> b` | f folded over the entries, in key order, starting at acc. The entry is a pair; expected types make `p.2` safe on an unannotated fn. |
| `remove(k, m)` | `m` without `k`. | `remove[k, v](key: k, m: Map k v) -> Map k v` | m without key. Other entries stay. There is no map-delete builtin, so this rebuilds. |
| `merge(overlay, base)` | `base`, then `overlay`. Overlap keeps `overlay`. `base \|> Map.merge(overlay)`. | `merge[k, v](overlay: Map k v, base: Map k v) -> Map k v` | base, then overlay. A key in both keeps the value from overlay. |
| `update(k, f, m)` | Apply `f: (Maybe v) -> Maybe v` to the value at `k`; `Some` sets it and `None` removes it. `m \|> Map.update(k, f)`. | `update[k, v](k2: k, f: (Maybe v) -> Maybe v, m: Map k v) -> Map k v` | Apply f to the current Maybe value at k2. A Some result sets the key; None removes it. |
| `partition(f, m)` | Passing and failing maps, both in key order. `f` is `(key, value) -> Bool`. | `partition[k, v](f: (k, v) -> Bool, m: Map k v) -> Map k v * Map k v` | The entries that pass f and the entries that do not, both in key order. |
| `union(other, m)` | Entries of `m` and `other`; on overlap the primary (piped) `m` keeps its value. `m \|> Map.union(other)`. | `union[k, v](other: Map k v, m: Map k v) -> Map k v` | The entries of m and other. On overlap the primary map m keeps its value. Key order is compare order, so the result is deterministic. |
| `intersect(other, m)` | Entries whose keys are in both, with values from `m`. `m \|> Map.intersect(other)`. | `intersect[k, v](other: Map k v, m: Map k v) -> Map k v` | The entries whose keys are in both m and other, with values from m. Key order is compare order, so the result is deterministic. |
| `diff(other, m)` | Entries of `m` whose keys are not in `other`, with values from `m`. `m \|> Map.diff(other)`. | `diff[k, v](other: Map k v, m: Map k v) -> Map k v` | The entries of m whose keys are not in other, with values from m. Key order is compare order, so the result is deterministic. |
| `foldr(f, acc, m)` | `f` over entries from the last key to the first, starting at `acc`; `f` is `(acc, key * value) -> acc`, matching `fold`. | `foldr[k, v, b](f: (b, k * v) -> b, acc: b, m: Map k v) -> b` | f folded over entries from the right, starting at acc. Entries are visited from the last key to the first while f(acc, entry) receives the accumulator then the entry, matching fold's callback shape. |

`update`, `partition`, `union`, `intersect`, `diff`, and `foldr` keep `Map`'s `compare` key order. `Map.union(other, m)` keeps `m`'s value on overlap, while `intersect` and `diff` take values from the piped `m`.

## Set

`import std/set` brings the functions into scope; `import std/set as Set`
qualifies them under `Set` (`Set.empty`, `Set.from-list`, …).

A set is a nominal record wrapping a persistent `Map a Unit`: the `Set` record
has one field, `entries`. Keys are therefore in `Map`'s language `compare`
order, and `to-list`, `fold`, and `map` walk the elements in that order.
Updating a set returns a new set.

`show` of a set has one defined spelling: with `import std/set`,
`show(singleton("a"))` is `Set({"a" => ()})` — entries in key order with
`Unit` payloads as `()`. For a plain `List a`, use `to-list`; `show` is not the
display path for elements.

| Call | Notes | Canonical signature | Doc-comment summary |
| --- | --- | --- | --- |
| `empty()` | A set with no elements. | `empty[a]() -> Set a` | A set with no elements. |
| `singleton(x)` | A set of one element. | `singleton[a](x: a) -> Set a` | A set holding only x. |
| `insert(x, s)` | `s` with `x` added. `s \|> Set.insert(x)`. | `insert[a](x: a, s: Set a) -> Set a` | s with x added. |
| `remove(x, s)` | `s` without `x`. | `remove[a](x: a, s: Set a) -> Set a` | s without x. Removing an absent element leaves s unchanged. |
| `member(x, s)` | Whether `x` is an element. | `member[a](x: a, s: Set a) -> Bool` | Whether x is an element of s. |
| `size(s)` | How many elements. | `size[a](s: Set a) -> Int` | How many elements s holds. |
| `is-empty(s)` | Whether `s` has no elements. | `is-empty[a](s: Set a) -> Bool` | Whether s has no elements. |
| `union(other, s)` | `s` union `other`. `s \|> Set.union(other)`. | `union[a](other: Set a, s: Set a) -> Set a` | s union other. Both sides keep their elements; overlap keeps the Unit value. |
| `intersection(other, s)` | Elements in both `s` and `other`. | `intersection[a](other: Set a, s: Set a) -> Set a` | Elements present in both s and other. |
| `difference(other, s)` | `s` minus `other`. | `difference[a](other: Set a, s: Set a) -> Set a` | s minus other. |
| `is-subset(other, s)` | Whether `s` is a subset of `other`. `s \|> Set.is-subset(other)`. | `is-subset[a](other: Set a, s: Set a) -> Bool` | Whether s is a subset of other. |
| `to-list(s)` | The elements, in key order. | `to-list[a](s: Set a) -> List a` | The elements of s, in key order. |
| `from-list(xs)` | A set of the elements of `xs`. Repeated elements collapse. | `from-list[a](xs: List a) -> Set a` | A set holding each element of xs. |
| `filter(f, s)` | Elements for which `f` is true. | `filter[a](f: (a) -> Bool, s: Set a) -> Set a` | The elements of s for which f returns true, in key order. |
| `fold(f, acc, s)` | `f` over elements in key order. `f` is `(acc, element) -> acc`. | `fold[a, b](f: (b, a) -> b, acc: b, s: Set a) -> b` | f folded over the elements of s in key order, starting at acc. f receives the accumulator then the element. |
| `foldr(f, acc, s)` | `f` over elements from the last key to the first, starting at `acc`. `f` is `(acc, element) -> acc`, so it is right-associative in key order. | `foldr[a, b](f: (b, a) -> b, acc: b, s: Set a) -> b` | f folded over the elements from the right, starting at acc. Elements are visited from the last key to the first while f(acc, element) receives the accumulator then the element, matching fold's callback shape. |
| `partition(f, s)` | Passing elements and failing elements, as two sets, both in key order. | `partition[a](f: (a) -> Bool, s: Set a) -> Set a * Set a` | The elements that pass f and those that do not, both in key order. |
| `map(f, s)` | `f` on each element. Duplicate results collapse. | `map[a, b](f: (a) -> b, s: Set a) -> Set b` | f applied to each element of s in key order. Duplicate results collapse. |
| `Set` |  | `record Set[a] { entries: Map a Unit }` | A set of elements. The entries map is the ordered representation; keys are in Map's compare order, and every value is Unit. |

## Tuple

`import std/tuple`

Helpers over the product type `a * b`. Projection is `p.1` / `p.2`.

| Call | Notes | Canonical signature | Doc-comment summary |
| --- | --- | --- | --- |
| `map-fst(f, p)` | `f` on the first component. | `map-fst[a, b, c](f: (a) -> c, p: a * b) -> c * b` | f applied to the first component. The second stays. |
| `map-snd(f, p)` | `f` on the second component. | `map-snd[a, b, c](f: (b) -> c, p: a * b) -> a * c` | f applied to the second component. The first stays. |
| `map-both(f, g, p)` | `f` on the first and `g` on the second. | `map-both[a, b, c, d](f: (a) -> c, g: (b) -> d, p: a * b) -> c * d` | f on the first component and g on the second. |

## String

`import std/string as String`

`Str` is bytes. `length`, `byte`, `slice`, and all indexes are byte-oriented;
UTF-8 is a convention these functions interpret, never an invariant the type
carries. A `Str` may be invalid UTF-8 or contain NUL, and it is never normalised.
The string is last for every function below.

Unicode text is decoded as scalar values, not grapheme clusters: combining
marks are separate scalars, a BOM is an ordinary scalar, and no normalisation
runs anywhere. `chars`, `chars-replacing`, `char-count`, and `from-chars` are
linear, O(n), and tail-recursive, so large inputs do not grow the stack.

`Utf8Error` is the closed variant `InvalidByte(Int) | Truncated(Int)`.
`InvalidByte(offset)` names the byte index of the first byte of the first
ill-formed sequence (a lone continuation, invalid lead byte, bad continuation,
overlong encoding, surrogate, or code point above U+10FFFF). `Truncated(offset)`
names the lead-byte index when the input ends before the sequence is complete.
When a present byte is already invalid, `InvalidByte` wins: byte sequence
`E0 80` is `InvalidByte(0)`, while `E0` and `E2 82` are `Truncated(0)`.
`chars` and `char-count` validate identically and report the same error and offset.

`chars-replacing(s)` uses the WHATWG/Unicode maximal-subpart replacement
policy: each ill-formed maximal subpart becomes one U+FFFD and a failing
continuation byte is re-examined as the start of the next sequence. For
example, `C2 41` is `[U+FFFD, 'A']`, `E2 82 41` is `[U+FFFD, 'A']`,
`E0 80 80` and `ED A0 80` are three U+FFFD each, and truncated `E2 82` is one
U+FFFD. It always succeeds. `from-chars(cs)` encodes each scalar as UTF-8 in
order, matching `from-char` on each singleton; it does not add or strip a BOM
and does not normalise.

| Call | Notes | Canonical signature | Doc-comment summary |
| --- | --- | --- | --- |
| `length(s)` | The number of bytes. | `length(s: Str) -> Int` | Byte length of s. |
| `byte(i, s)` | The byte at `i`, or `0` when `i` is outside `s`. | `byte(i: Int, s: Str) -> Int` | The byte at index i. An index outside s reads as 0. |
| `slice(start, len, s)` | `len` bytes from `start`. Bounds outside `s` are clamped. | `slice(start: Int, len: Int, s: Str) -> Str` | len bytes of s starting at start. Bounds outside s are clamped. |
| `concat(a, b)` | `a` and `b` joined. Further arguments nest to the left. | `concat(a: Str, b: Str) -> Str` | a and b joined. Further arguments nest to the left. |
| `from-char(c)` | `c` encoded as UTF-8. Use this to embed a character in text; `show(c)` returns a character literal instead. | `from-char(c: Char) -> Str` | c encoded as UTF-8. A scalar outside 0..U+10FFFF encodes as U+FFFD. |
| `chars(s)` | Strict O(n) UTF-8 decode to `Result (List Char) Utf8Error`. `length("\u{E9}")` is 2 bytes and `Ok(chars("\u{E9}"))` has one char. | `chars(s: Str) -> Result (List Char) Utf8Error` | s decoded as UTF-8 into its Unicode scalars. The first ill-formed sequence or truncation is an error naming its starting byte offset. |
| `chars-replacing(s)` | O(n) lossy UTF-8 decode to `List Char`, replacing each ill-formed maximal subpart with U+FFFD. Deterministic and total. | `chars-replacing(s: Str) -> List Char` | s decoded as UTF-8 with each ill-formed maximal subpart replaced by U+FFFD. Failing continuation bytes are reconsumed as the start of the next sequence. |
| `char-count(s)` | Strict O(n) scalar count as `Result Int Utf8Error`; scans bytes without allocating a list and shares `chars`'s errors and offsets. `length` stays bytes. | `char-count(s: Str) -> Result Int Utf8Error` | Number of Unicode scalar characters in s, counting bytes only through validation. Shares chars's strict error and byte offset for every invalid input. |
| `from-chars(cs)` | O(n) UTF-8 encoding of `List Char` to `Str`; each scalar matches `from-char`. Empty list is `""`. | `from-chars(cs: List Char) -> Str` | cs encoded as UTF-8, in order, without normalisation or BOM mapping. |
| `from-int(n)` | The decimal spelling of `n`. | `from-int(n: Int) -> Str` | The decimal spelling of n. |
| `from-int-base(n, base)` | The lowercase spelling of `n` in base `2..16`, or `""` when `base` is outside that range. Negative numbers take a leading `"-"`, and `-4611686018427387904` never negates. | `from-int-base(n: Int, base: Int) -> Str` | The spelling of n in base 2..16 with lowercase digits, or the empty string when base is outside that range. |
| `is-digit-byte(b)` | Whether `b` is an ASCII digit byte (`48..57`). | `is-digit-byte(b: Int) -> Bool` | Whether b is an ASCII digit byte (`'0'`..`'9'` as 48..57). |
| `hex-value(b)` | `0..15` for an ASCII hex digit byte, or `None`. | `hex-value(b: Int) -> Maybe Int` | The 0..15 value of an ASCII hex digit byte, or None. |
| `is-empty(s)` | Whether `s` has no bytes. | `is-empty(s: Str) -> Bool` | Whether s has no bytes. |
| `starts-with(prefix, s)` | Whether `s` begins with `prefix`. | `starts-with(prefix: Str, s: Str) -> Bool` | Whether s begins with prefix. |
| `ends-with(suffix, s)` | Whether `s` ends with `suffix`. | `ends-with(suffix: Str, s: Str) -> Bool` | Whether s ends with suffix. |
| `contains(needle, s)` | Whether `needle` occurs. `s \|> String.contains(needle)`. | `contains(needle: Str, s: Str) -> Bool` | Whether s contains needle as a byte substring. |
| `drop(n, s)` | `s` without its first `n` bytes. | `drop(n: Int, s: Str) -> Str` | Drop the first n bytes. Non-positive counts keep s; counts past the end return "". |
| `drop-right(n, s)` | `s` without its last `n` bytes. | `drop-right(n: Int, s: Str) -> Str` | Drop the last n bytes. Non-positive counts keep s; counts past the end return "". |
| `left(n, s)` | The first `n` bytes. | `left(n: Int, s: Str) -> Str` | The first n bytes. A non-positive count is empty. A count past the end is s. |
| `right(n, s)` | The last `n` bytes. | `right(n: Int, s: Str) -> Str` | The last n bytes. A non-positive count is empty. A count past the end is s. |
| `repeat(n, s)` | `n` copies of `s`. | `repeat(n: Int, s: Str) -> Str` | n copies of s joined. A non-positive count is empty. |
| `replace(from, to, s)` | Every `from` replaced by `to`. | `replace(from: Str, to: Str, s: Str) -> Str` | Every from in s replaced by to. An empty from is not a replacement. |
| `trim(s)` | Without leading or trailing ASCII whitespace. | `trim(s: Str) -> Str` | s without leading or trailing ASCII whitespace. |
| `trim-left(s)` | Without leading ASCII whitespace. | `trim-left(s: Str) -> Str` | s without leading ASCII whitespace. |
| `trim-right(s)` | Without trailing ASCII whitespace. | `trim-right(s: Str) -> Str` | s without trailing ASCII whitespace. |
| `index-of(sep, s)` | The byte index of `sep`, or `None`. | `index-of(sep: Str, s: Str) -> Maybe Int` | Byte index of the first occurrence of sep, or None when it does not occur. |
| `index-of-from(sep, i, s)` | The same, at or after `i`. `s \|> String.index-of-from(sep, i)`. | `index-of-from(sep: Str, i: Int, s: Str) -> Maybe Int` | Byte index of sep at or after i, or None when it does not occur. Negative starts search from zero; an empty separator matches at the start. The string is last so a pipe can fill it: `s \|> index-of-from(sep, i)`. |
| `split(sep, s)` | The pieces between `sep`. | `split(sep: Str, s: Str) -> List Str` | s split on sep. An empty separator is not a split: the whole string is the one piece. |
| `split-using(seps, s)` | The pieces between any separator in `seps`. | `split-using(seps: List Str, s: Str) -> List Str` | s split on any separator. List order breaks ties; empty separators are ignored. |
| `join(sep, parts)` | `parts` joined by `sep`. | `join(sep: Str, parts: List Str) -> Str` | parts joined by sep. |
| `lines(s)` | The lines. A trailing newline does not add an empty last line. | `lines(s: Str) -> List Str` | s split into lines. A trailing newline does not add an empty last line. The empty string has no lines. |
| `words(s)` | The pieces separated by ASCII whitespace. | `words(s: Str) -> List Str` | s split on ASCII whitespace. Empty pieces are dropped. |
| `reverse(s)` | Reverse the UTF-8 scalar sequence (code-point-based, not bytes). Invalid UTF-8 maximal subparts become U+FFFD via `chars-replacing`. | `reverse(s: Str) -> Str` | Reverse the Unicode scalar sequence of s. This is code-point-based, not byte-based; invalid UTF-8 maximal subparts become U+FFFD through chars-replacing before reversing. |
| `pad-left(n, fill, s)` | Pad on the left with the character `fill` until `n` scalars. Already-longer strings are unchanged. | `pad-left(n: Int, fill: Char, s: Str) -> Str` | Pad s on the left with fill until it has n Unicode scalars. Length is counted as UTF-8 scalars; s is unchanged when it already has at least n. |
| `pad-right(n, fill, s)` | Pad on the right with `fill` until `n` scalars. Already-longer strings are unchanged. | `pad-right(n: Int, fill: Char, s: Str) -> Str` | Pad s on the right with fill until it has n Unicode scalars. Length is counted as UTF-8 scalars; s is unchanged when it already has at least n. |
| `pad(n, fill, s)` | Pad both sides to `n` scalars: floor half on the left and the odd extra on the right, matching Elm. Already-longer strings are unchanged. | `pad(n: Int, fill: Char, s: Str) -> Str` | Pad both sides of s with fill until it has n Unicode scalars. The floor half goes on the left and the odd extra on the right, matching Elm. Length is counted as UTF-8 scalars; s is unchanged when it already has at least n. |
| `indexes(needle, s)` | Every byte offset where `needle` occurs, including overlapping matches. An empty needle has no occurrences. | `indexes(needle: Str, s: Str) -> List Int` | Every byte offset at which needle occurs in s, including overlapping matches. An empty needle has no occurrences. |
| `to-upper(s)` | ASCII-only uppercase (`a`–`z`); every other byte, including non-ASCII UTF-8 bytes, is unchanged. | `to-upper(s: Str) -> Str` | Uppercase ASCII a-z bytes in s; every other byte is unchanged. |
| `to-lower(s)` | ASCII-only lowercase (`A`–`Z`); every other byte, including non-ASCII UTF-8 bytes, is unchanged. | `to-lower(s: Str) -> Str` | Lowercase ASCII A-Z bytes in s; every other byte is unchanged. |
- `Utf8Error` — `type Utf8Error = InvalidByte(Int) | Truncated(Int)` — Why s is not valid UTF-8: the first ill-formed sequence starts at InvalidByte(offset), or the sequence starting at Truncated(offset) ends before all required bytes.

Whitespace for `trim` and `words` is space, tab, newline, and carriage return.

## Char

`import std/char as Char`

A `Char` is a Unicode scalar value: a code point from `0` through `0x10FFFF`
excluding the surrogate range `0xD800`–`0xDFFF`. The predicates and case
mappings here are **ASCII-only**; they do not consult Unicode tables and do
not normalise. In particular `Char.to-upper('\u{E9}') == '\u{E9}'` and
`Char.to-lower('\u{C9}') == '\u{C9}'`: non-ASCII characters are unchanged
until a Unicode module exists. `Char.to-code` and `Char.from-code` convert
between a scalar and its code point; `from-code` returns `None` for negative
values, surrogates, and values above U+10FFFF. `show` of a `Char` is a
character literal (`'A'`, `'\n'`, …); `String.from-char` embeds the scalar as
UTF-8 in a `Str`.

| Call | Notes | Canonical signature | Doc-comment summary |
| --- | --- | --- | --- |
| `to-code(c)` | The Unicode scalar value of `c` as an `Int` (`0`–`0x10FFFF`). | `to-code(c: Char) -> Int` | The Unicode scalar code point of c. |
| `from-code(n)` | `Some` of the `Char` for a valid scalar `n`, otherwise `None` (negative, surrogate, or above U+10FFFF). | `from-code(n: Int) -> Maybe Char` | The Char for scalar n, or None when n is negative, above U+10FFFF, or a surrogate (U+D800..U+DFFF). |
| `is-digit(c)` | `'0'` through `'9'` (ASCII). | `is-digit(c: Char) -> Bool` | Whether c is an ASCII digit. |
| `is-upper(c)` | `'A'` through `'Z'` (ASCII). | `is-upper(c: Char) -> Bool` | Whether c is an ASCII uppercase letter. |
| `is-lower(c)` | `'a'` through `'z'` (ASCII). | `is-lower(c: Char) -> Bool` | Whether c is an ASCII lowercase letter. |
| `is-alpha(c)` | An ASCII letter. | `is-alpha(c: Char) -> Bool` | Whether c is an ASCII letter. |
| `is-whitespace(c)` | Space, tab, newline, or carriage return (ASCII). | `is-whitespace(c: Char) -> Bool` | Whether c is space, tab, newline, or carriage return. |
| `to-upper(c)` | An ASCII lowercase letter as uppercase. Other characters stay unchanged, so `Char.to-upper('\u{E9}')` is `'\u{E9}'`. | `to-upper(c: Char) -> Char` | c as an ASCII uppercase letter. Other characters stay. |
| `to-lower(c)` | An ASCII uppercase letter as lowercase. Other characters stay unchanged. | `to-lower(c: Char) -> Char` | c as an ASCII lowercase letter. Other characters stay. |

## Int

`import std/int as Int`

`Int.from-str` is the only integer parser in the standard library.

| Call | Notes | Canonical signature | Doc-comment summary |
| --- | --- | --- | --- |
| `from-str(s)` | `Some` of the integer when `s` is an optional leading `-` followed by one or more ASCII digits inside the 63-bit range, otherwise `None`. | `from-str(n: Str) -> Maybe Int` | The integer spelled by n: an optional leading minus followed by one or more ASCII digits. Empty, a lone minus, a leading plus, whitespace, trailing junk, and values outside the 63-bit Int range are None. |
| `to-float(n)` | The `Float` nearest to `n`, rounding ties to even. See `std/float` and `Float.to-int`. | `to-float(n: Int) -> Float` | The Float nearest to n, rounding ties to even. Exact for \|n\| <= 2^53. |
| `pow(base, exp)` | `base` raised to `exp` with wrapping multiplication modulo 2^63. `0^0` is `1`; a negative exponent yields the truncated reciprocal (`1` for base 1, parity of `-1` for base -1, otherwise `0`), never a panic. | `pow(base: Int, exp: Int) -> Int` | The value of base raised to exp, wrapping modulo 2^63 like multiplication. |
| `from-str-base(s, base)` | `Some` of the integer when `s` is an optional leading `-` followed by one or more digits valid in base `2..16` (ASCII `0-9`, `a-f`, case-insensitive) inside the 63-bit range, otherwise `None`. | `from-str-base(s: Str, base: Int) -> Maybe Int` | The integer spelled by s in base, or None when base is outside 2..16 or s is not a valid numeral. |

The full `Int` range is `-4611686018427387904` through `4611686018427387903`.
`Int.pow(base, exp)` uses binary exponentiation with ordinary wrapping `*`, so
it is O(log exp) and agrees with repeated multiplication modulo 2^63: for
example `Int.pow(2, 62)` is `-4611686018427387904` and `Int.pow(2, 63)` is `0`.
`Int.pow(0, 0)` is `1`. A negative exponent never panics and never negates
`exp`: the result is the truncated integer reciprocal, `1` when `base` is `1`,
`1` or `-1` by parity when `base` is `-1`, and `0` for every other base
(including `0` and `|base| > 1`).

`String.from-int-base(n, base)` spells `n` in base `2..16` with lowercase
digits `0123456789abcdef`, a leading `"-"` when `n` is negative, and `"0"` for
zero; any base outside `2..16` returns the empty string `""` rather than
clamping. `Int.from-str-base(s, base)` is the reverse parser: it returns `None`
when `base` is outside `2..16`, and otherwise accepts the same numeral grammar
as `Int.from-str` with digits valid in that base (ASCII `0-9` and `a-f`/`A-F`
case-insensitively). Empty strings, a lone `"-"`, a leading `"+"`, whitespace,
trailing junk, invalid digits, and values outside the 63-bit range all return
`None` without wrapping; `"4611686018427387904"` and `"-4611686018427387905"`
are `None` in bases 2, 10, and 16, while `-4611686018427387904` parses exactly.
`Int.from-str` rejects `""`, a lone minus `"-"`, a leading `+` (`"+12"`),
and whitespace (`" 12"`). Trailing junk such as `"12x"` or `"-12x"` is
`None`, and overflow outside the range (for example `"4611686018427387904"`
or `"-4611686018427387905"`) is `None` rather than wrapping. For a fallback, use
`Int.from-str(s) ?? 0` only where a default is intended; to drop invalid
tokens from a list use `List.filter-map(Int.from-str, xs)`. See the
[LIB-08 migration](migration.md#lib-08).

`Int.to-float` (implemented in `stdlib/int.mnd`) converts an `Int` to the
`Float` nearest to it, rounding ties to even: it is exact for `|n| <= 2^53` and
correctly rounded for larger 63-bit values, implemented in Menard through
`String.from-int` and `Float.from-str`. `Float.to-int` (implemented in
`stdlib/float.mnd`) is the reverse conversion and truncates toward zero,
returning `None` outside the 63-bit range. See [`std/float`](#float) for the full module
and rounding rules. `String.from-int` is the other direction for decimal text.

## Float

`import std/float as Float`

`Float.to-str(f)` is `show(f)`: the one canonical LANG-02 text implementation
([menard-spec.md](menard-spec.md) §2.13), mirrored byte for byte by the C
`mn_format_float` and the host `formatFloat`. It prints the shortest round-trip
decimal lexeme (`1.0`, `0.1`, `1e+21`), keeps `-0.0` distinct from `0.0`, and
spells non-finite values `nan`, `inf`, `-inf`; no second formatter exists.
`Float.from-str` parses that same strict grammar.

`Float` uses the language total order
([menard-spec.md](menard-spec.md) §2.12): `-inf < finite < +inf < nan` and
`-0.0 < 0.0`, with every NaN canonicalised to one quiet NaN so `nan = nan`.
`compare` is the only comparator; there is no `Float.compare`. The named helpers
`f<`, `f<=`, `f>`, and `f>=` are total and agree with `compare`.

| Call | Notes | Canonical signature | Doc-comment summary |
| --- | --- | --- | --- |
| `from-str(s)` | `Some` of the `Float` spelled by the whole string when it is a strict decimal lexeme (optional leading `-`, digits, optional fraction, optional `e`/`E` exponent with digits; at least a `.` or an exponent) or exactly `nan`, `inf`, or `-inf`, otherwise `None`. Rejects `""`, whitespace, a leading `+`, trailing junk, `.5`, `1.`, `1e`, `infinity`, and `nan(payload)`. Overflow is `None`; underflow keeps its signed zero (`-0.0` and `0.0` stay distinct). | `from-str(s: Str) -> Maybe Float` | The Float spelled by s: a strict decimal lexeme, or exactly nan, inf, -inf. Rejects empty strings, whitespace, a leading plus, trailing junk, `.5`, `1.`, `1e`, `infinity`, and `nan(payload)`. Overflow is None and underflow keeps its signed zero; -0.0 and 0.0 stay distinct. |
| `to-str(f)` | The canonical LANG-02 text of `f`, exactly `show(f)` (§2.13). | `to-str(f: Float) -> Str` | The canonical LANG-02 text of f, the same function as show(f). |
| `is-nan(f)` | Whether `f` is NaN. | `is-nan(f: Float) -> Bool` | Whether f is NaN. |
| `is-infinite(f)` | Whether `f` is positive or negative infinity. | `is-infinite(f: Float) -> Bool` | Whether f is positive or negative infinity. |
| `is-finite(f)` | Whether `f` is neither NaN nor an infinity. | `is-finite(f: Float) -> Bool` | Whether f is neither NaN nor an infinity. |
| `nan()` | The canonical quiet NaN value. | `nan() -> Float` | The canonical NaN value. |
| `infinity()` | Positive infinity. | `infinity() -> Float` | Positive infinity. |
| `epsilon()` | Machine epsilon `2^-52` (`2.220446049250313e-16`). | `epsilon() -> Float` | Machine epsilon, 2^-52. |
| `f<(a, b)` | True when `a` comes before `b` in the total order. | `f<(a: Float, b: Float) -> Bool` | True when a should come before b in the total order. |
| `f<=(a, b)` | True when `a` comes before or equals `b` in the total order. | `f<=(a: Float, b: Float) -> Bool` | True when a should come before or equal b in the total order. |
| `f>(a, b)` | True when `a` comes after `b` in the total order. | `f>(a: Float, b: Float) -> Bool` | True when a should come after b in the total order. |
| `f>=(a, b)` | True when `a` comes after or equals `b` in the total order. | `f>=(a: Float, b: Float) -> Bool` | True when a should come after or equal b in the total order. |
| `abs(f)` | The absolute value: `abs(-0.0)` is `0.0` and `abs(nan)` is `nan`. | `abs(f: Float) -> Float` | The absolute value of f; abs(-0.0) is 0.0 and abs(nan) is nan. |
| `min(...xs)` | Folds the total order to the lower value (`min(nan, 1.0)` is `1.0`, `min(-0.0, 0.0)` is `-0.0`). With no arguments returns `DBL_MIN`, the smallest positive normal double (`2.2250738585072014e-308`); one argument returns it. | `min(...xs: List Float) -> Float` | The lower value in the total order, folding left across xs; with no arguments returns DBL_MIN, the smallest positive normal double. |
| `max(...xs)` | Folds the total order to the higher value (`max(nan, 1.0)` is `nan`, `max(0.0, -0.0)` is `0.0`). With no arguments returns `DBL_MAX`, the largest finite double (`1.7976931348623157e+308`); one argument returns it. | `max(...xs: List Float) -> Float` | The higher value in the total order, folding left across xs; with no arguments returns DBL_MAX, the largest finite double. |
| `sqrt(f)` | The IEEE square root; negative values yield the canonical NaN and `sqrt(-0.0)` is `-0.0`. | `sqrt(f: Float) -> Float` | The square root of f; negative values yield the canonical NaN. |
| `floor(f)` | Greatest integer not greater than `f`, as a `Float`; preserves `-0.0`. | `floor(f: Float) -> Float` | The greatest integer not greater than f, as a Float. |
| `ceil(f)` | Least integer not less than `f`, as a `Float`; preserves `-0.0`. | `ceil(f: Float) -> Float` | The least integer not less than f, as a Float. |
| `round(f)` | Nearest integer to `f` as a `Float`, rounding half away from zero. | `round(f: Float) -> Float` | The nearest integer to f, rounding half away from zero. |
| `trunc(f)` | Integer part of `f` toward zero, as a `Float`; preserves `-0.0`. | `trunc(f: Float) -> Float` | The integer part of f, truncating toward zero. |
| `to-int(f)` | Truncates `f` toward zero to a `Maybe Int`; `None` for `nan`, `±inf`, values `< -2^62`, or values `>= 2^62`. `-2^62` itself is `Some(-4611686018427387904)` and `-0.0` is `Some(0)`. | `to-int(f: Float) -> Maybe Int` | f truncated toward zero as an Int, or None for nan, either infinity, or values outside [-2^62, 2^62). -2^62 itself is Some(-4611686018427387904); -0.0 is Some(0). |

`Int.to-float(n)` in `stdlib/int.mnd` (`std/int`) is the reverse conversion:
round to the nearest `Float`, ties to even. It is exact for `|n| <= 2^53` and
correctly rounded for larger 63-bit values (the extremes map to
`±4611686018427388000.0`); it is pure Menard with no new runtime intrinsic.
`Float.to-int` in `stdlib/float.mnd` truncates toward zero and returns `None`
outside the 63-bit range. `std/int` imports `std/float`, never the reverse. See
the [Int section](#int) for the other direction.

## Random

`import std/random as Random`

Deterministic SplitMix64 pseudorandom numbers with an explicit `Random` handle.
The module is pure Menard (no runtime, `extern`, or OS entropy) and is **not
for cryptography**. Each handle carries its own four-limb state in `Ref`
cells; every draw advances only that handle. Two handles from the same seed
produce identical draws.

`seed(n)` takes a signed 63-bit seed and sign-extends it to 64 bits. Each
`Random` is a handle over four `Ref` cells; the handle advances on every draw,
and the state is visible only through that handle (there is no global RNG).
The PRNG is **not cryptographic**. Because its fields are `Ref`s, `Random` is
neither showable nor orderable, so tests must not `show` or compare a handle.
It makes no OS-entropy calls and is **not for cryptography**.

| Call | Notes | Canonical signature | Doc-comment summary |
| --- | --- | --- | --- |
| `seed(n)` | A fresh `Random` handle seeded with `n`. | `seed(n: Int) -> Random` | A fresh handle for the signed 63-bit seed n, sign-extended to 64 bits. |
| `int(rng)` | The next signed 63-bit integer draw, bits 63..1. | `int(rng: Random) -> Int` | The next signed 63-bit integer draw, in [-2^62, 2^62 - 1]. |
| `int-between(lo, hi, rng)` | The next integer in `[lo, hi]`, inclusive, by rejection sampling over bits 63..2. Panics on `lo > hi` or when `hi - lo + 1` overflows a positive `Int`. | `int-between(lo: Int, hi: Int, rng: Random) -> Int` | The next integer in [lo, hi], inclusive, by rejection sampling. Panics on an empty range (lo > hi) or a width that overflows a positive Int. |
| `float(rng)` | The next `Float` in `[0, 1)`, from the top 53 bits: `f / 9007199254740992.0`. | `float(rng: Random) -> Float` | The next Float in [0, 1), from the top 53 bits of z. |
| `bool(rng)` | The next `Bool`, bit 63 of the 64-bit output. | `bool(rng: Random) -> Bool` | The next Bool, from bit 63 of z. |
| `choice(xs, rng)` | One element of `xs` chosen by rejection sampling. Panics on an empty list. | `choice[a](xs: List a, rng: Random) -> a` | One element chosen from a non-empty list by rejection sampling. Panics on an empty list. |
| `shuffle(xs, rng)` | A new list in descending Fisher-Yates order; `xs` is untouched. | `shuffle[a](xs: List a, rng: Random) -> List a` | A new list with the elements of xs in Fisher-Yates shuffled order. Length and multiset are preserved; xs itself is untouched. |
| `Random` |  | `record Random { l0: Ref Int, l1: Ref Int, l2: Ref Int, l3: Ref Int }` | A SplitMix64 cursor: four little-endian 16-bit unsigned limbs in Ref cells. Every draw advances the handle. Fields are Ref, so it is neither showable nor orderable. |

## StringBuffer

`import std/string-buffer as Buf`

A mutable buffer. The buffer is the first parameter. `!` marks the operations that change it.

| Call | Notes | Canonical signature | Doc-comment summary |
| --- | --- | --- | --- |
| `new()` | An empty buffer. | `new() -> StringBuffer` | A fresh empty buffer. |
| `append!(sb, s)` | Write `s` onto the end. | `append!(sb: StringBuffer, s: Str) -> Unit` | Append the bytes of s. |
| `append-byte!(sb, b)` | Write one byte, `0..255`. | `append-byte!(sb: StringBuffer, b: Int) -> Unit` | Append one byte. b is in 0..255. |
| `append-show!(sb, v)` | Write `show(v)`. `v` has to be showable. | `append-show![a](sb: StringBuffer, v: a) -> Unit` | Append the show spelling of v. |
| `length(sb)` | How many bytes are buffered. | `length(sb: StringBuffer) -> Int` | How many bytes sb holds. |
| `clear!(sb)` | Drop the contents. | `clear!(sb: StringBuffer) -> Unit` | Drop every byte. The buffer stays usable. |
| `to-str(sb)` | The bytes as a `Str`. A later append copies, so the `Str` stays put. | `to-str(sb: StringBuffer) -> Str` | A copy of the bytes in sb. The buffer is unchanged. |
| `take-str!(sb)` | The bytes as a `Str`, and the buffer is empty afterwards. | `take-str!(sb: StringBuffer) -> Str` | The bytes in sb, leaving the buffer empty. |

## Io

`import std/io`

| Call | Notes | Canonical signature | Doc-comment summary |
| --- | --- | --- | --- |
| `stdin` |  | `stdin` | Standard input, the file descriptor `write` takes as 0. |
| `stdout` |  | `stdout` | Standard output, the file descriptor `write` takes as 1. |
| `stderr` |  | `stderr` | Standard error, the file descriptor `write` takes as 2. |
| `write(fd, data)` | Write bytes. `Result Unit IoError`. | `write(fd: Int, data: Str) -> Result Unit IoError` | Write data to fd. A stream is not a value, so this carries no !. |
| `write-line(fd, data)` | Write bytes and a newline. | `write-line(fd: Int, data: Str) -> Result Unit IoError` | Write data and a newline to fd, or an IoError from either write. |
| `read-file(path)` | The contents of a file. | `read-file(path: Str) -> Result Str IoError` | The bytes of the file at path, or an IoError. |
| `read-line(fd)` | The next line from a descriptor, keeping its trailing newline; `""` at EOF. `Result Str IoError`. | `read-line(fd: Int) -> Result Str IoError` | The next line from fd, keeping its trailing newline; "" at EOF. |
| `write-file(path, data)` | Replace a file's contents. | `write-file(path: Str, data: Str) -> Result Unit IoError` | Replace the file at path with data, or an IoError. |
- `IoError` — `type IoError = NotFound | Permission | Exists | IsADirectory | NotADirectory | InvalidPath | TooLarge | Timeout | TlsVerifyFailed | Unsupported | TlsHandshakeFailed | Other(Int)` — IoError is the closed taxonomy the runtime and the interpreter both return. Tags are the C statics: 20–26 nullary, 27 (Other Int), 28 Timeout, 29 TlsVerifyFailed, 36 Unsupported (shared with SpawnError.Unsupported), 37 TlsHandshakeFailed.

`IoError` is `NotFound`, `Permission`, `Exists`, `IsADirectory`, `NotADirectory`, `InvalidPath`, `TooLarge`, `Timeout`, `TlsVerifyFailed`, `Unsupported`, `TlsHandshakeFailed`, or `Other(Int)`.

## Fs

`import std/fs`

Paths come first. These are questions and actions on the filesystem, not values to pipe.

| Call | Notes | Canonical signature | Doc-comment summary |
| --- | --- | --- | --- |
| `exists(path)` | Whether a file or directory is there. | `exists(path: Str) -> Bool` | Whether a file or directory is at path. |
| `is-dir(path)` | Whether `path` is a directory. | `is-dir(path: Str) -> Bool` | Whether path names a directory. |
| `list-dir(path)` | The names in a directory sorted by byte order, excluding `.` and `..`, with no trailing separator. `Result (List Str) IoError`. | `list-dir(path: Str) -> Result (List Str) IoError` | The names in path in byte order, excluding `.` and `..`; empty when the directory is empty. |
| `rename(from, to)` | Rename a path. `Result Unit IoError`. | `rename(from: Str, to: Str) -> Result Unit IoError` | Rename from to to, or an IoError. |
| `remove(path)` | Remove a file. | `remove(path: Str) -> Bool` | Remove path. False when it is missing or cannot be removed. |
| `ensure-dir(path)` | Create a directory, including parents. | `ensure-dir(path: Str) -> Bool` | Create path and any missing parents. False when creation fails. |
| `realpath(path)` | The canonical path. | `realpath(path: Str) -> Str` | The absolute path, or empty when it cannot be resolved. |
| `mtime(path)` | The modification time in epoch milliseconds (`0` if missing). | `mtime(path: Str) -> Int` | Modification time of path in milliseconds, or 0 when missing. |
| `cwd()` | The working directory. | `cwd() -> Str` | The process working directory. |
| `isatty(fd)` | Whether a descriptor is a terminal. | `isatty(fd: Int) -> Bool` | Whether fd is a terminal. |

## Time

`import std/time`

Wall clock, durations, civil time, and calendar helpers with fixed UTC offsets.
Offsets are fixed minutes east of UTC: there is no IANA zone database, no DST
handling, and no time-zone conversion is implied. The OS clock is the only
seam call (`now-ms`).

| Call | Notes | Canonical signature | Doc-comment summary |
| --- | --- | --- | --- |
| `now-ms()` | Wall-clock milliseconds since the Unix epoch. | `now-ms() -> Int` | Milliseconds since the Unix epoch (OS wall clock). |
| `now()` | The current `Instant`. | `now() -> Instant` | Instant from the OS wall clock. |
| `from-posix-ms(ms)` | `Instant` from epoch milliseconds. | `from-posix-ms(ms: Int) -> Instant` | Instant from Unix epoch milliseconds. |
| `to-posix-ms(t)` | Epoch milliseconds of an instant. | `to-posix-ms(t: Instant) -> Int` | Unix epoch milliseconds of an instant. |
| `of-millis(n)` | `Duration` of n milliseconds. | `of-millis(n: Int) -> Duration` | Duration of n milliseconds. |
| `of-seconds(n)` | `Duration` of n seconds. | `of-seconds(n: Int) -> Duration` | Duration of n seconds. |
| `of-minutes(n)` | `Duration` of n minutes. | `of-minutes(n: Int) -> Duration` | Duration of n minutes. |
| `of-hours(n)` | `Duration` of n hours. | `of-hours(n: Int) -> Duration` | Duration of n hours. |
| `of-days(n)` | `Duration` of n days. | `of-days(n: Int) -> Duration` | Duration of n days (86400000 ms each; no DST). |
| `duration-ms(d)` | Milliseconds in a duration. | `duration-ms(d: Duration) -> Int` | Milliseconds in a duration. |
| `add(t, d)` | Instant plus duration. | `add(t: Instant, d: Duration) -> Instant` | t plus d. |
| `sub(t, d)` | Instant minus duration. | `sub(t: Instant, d: Duration) -> Instant` | t minus d. |
| `diff(a, b)` | Duration from `b` to `a`. | `diff(a: Instant, b: Instant) -> Duration` | a minus b as a duration. |
| `compare-instant(a, b)` | Order two instants. | `compare-instant(a: Instant, b: Instant) -> Int` | Compare instants: negative, zero, or positive. |
| `compare-duration(a, b)` | Order two durations. | `compare-duration(a: Duration, b: Duration) -> Int` | Compare durations. |
| `utc()` | Zero fixed offset. | `utc() -> Offset` | UTC offset (zero minutes). |
| `fixed-offset(mins)` | Fixed offset mins east of UTC. | `fixed-offset(mins: Int) -> Offset` | Fixed offset of mins minutes east of UTC. |
| `offset-minutes(o)` | Minutes east of UTC. | `offset-minutes(o: Offset) -> Int` | Minutes east of UTC. |
| `to-datetime(t, o)` | Civil `DateTime` in offset `o`. | `to-datetime(t: Instant, o: Offset) -> DateTime` | DateTime in offset for instant t. |
| `from-datetime(dt)` | Instant from a civil `DateTime` and its offset. | `from-datetime(dt: DateTime) -> Instant` | Instant from a DateTime (interprets fields in its offset). |
| `add-days(dt, n)` | Add n civil days, preserving time fields and offset. | `add-days(dt: DateTime, n: Int) -> DateTime` | Add n civil days, preserving the time fields and fixed offset. |
| `add-hours(dt, n)` | Add n hours (may roll the date), preserving the fixed offset. | `add-hours(dt: DateTime, n: Int) -> DateTime` | Add n hours (may roll the date), preserving the fixed offset. |
| `add-months(dt, n)` | Add n calendar months, clamping the day to the target month's length (leap-aware). | `add-months(dt: DateTime, n: Int) -> DateTime` | Add n calendar months, clamping the day to the target month's length. |
| `day-of-week(dt)` | ISO-8601 weekday, `1` = Monday … `7` = Sunday. | `day-of-week(dt: DateTime) -> Int` | ISO-8601 weekday: 1 = Monday … 7 = Sunday. |
| `start-of-day(dt)` | Same date and offset with time fields zeroed. | `start-of-day(dt: DateTime) -> DateTime` | Same date and fixed offset with the time fields zeroed. |
| `format(t, o)` | Emit `YYYY-MM-DDTHH:MM:SS.mmm` followed by `Z` or `±HH:MM`. | `format(t: Instant, o: Offset) -> Str` | ISO-8601 instant in the given offset: `YYYY-MM-DDTHH:MM:SS.mmmZ` or `±HH:MM`. |
| `parse(s)` | `Result Instant TimeError`; accepts only the grammar below. | `parse(s: Str) -> Result Instant TimeError` | Parse the exact ISO-8601 subset `YYYY-MM-DDTHH:MM:SS.mmmZ` or `±HH:MM`. |
| `Instant` |  | `record Instant { ms: Int }` | An instant on the timeline, as Unix epoch milliseconds. |
| `Duration` |  | `record Duration { ms: Int }` | A signed span of milliseconds. |
| `Offset` |  | `record Offset { minutes: Int }` | Fixed offset from UTC, east-positive, in whole minutes. |
| `DateTime` |  | `record DateTime { year: Int, month: Int, day: Int, hour: Int, minute: Int, second: Int, millis: Int, offset: Offset }` | Civil date-time in a fixed offset (not an IANA zone). |
- `TimeError` — `type TimeError = InvalidFormat | InvalidDate | InvalidTime | InvalidOffset` — Why `parse` rejected a string.

Types: `Instant` (epoch milliseconds), `Duration`, `Offset` (fixed minutes),
`DateTime` (civil fields plus fixed `Offset`).

`TimeError` is closed: `InvalidFormat`, `InvalidDate`, `InvalidTime`, or
`InvalidOffset`. `InvalidFormat` covers syntax, separators, digits, and trailing
junk; `InvalidDate` covers impossible proleptic Gregorian dates (for example
`2021-02-29`, month `13`, day `32`); `InvalidTime` covers hour/minute/second
outside their ranges; `InvalidOffset` covers offset hours outside `0…23` or
minutes outside `0…59`.

The grammar is exactly `YYYY-MM-DDTHH:MM:SS.mmm` followed by `Z` or `±HH:MM`:
proleptic Gregorian dates, years `0000`–`9999`, millisecond precision, and no
other variants. `+00:00` parses to UTC but `format` emits `Z`. `format(t, o)`
emits that grammar for offsets within `±23:59`. Fixed offsets are not zones:
there is no IANA zone database or DST handling, and no time-zone conversion is
implied.

## Path

`import std/path`

POSIX-only path strings and URL-shaped strings; Windows paths are out of scope.
Pure Menard; path is last for pipes.

| Call | Notes | Canonical signature | Doc-comment summary |
| --- | --- | --- | --- |
| `is-absolute(path)` |  | `is-absolute(path: Str) -> Bool` | Whether path begins with `/`. |
| `is-relative(path)` |  | `is-relative(path: Str) -> Bool` | Whether path is not absolute. |
| `join(segment, path)` | Join; absolute `segment` replaces `path`. | `join(segment: Str, path: Str) -> Str` | Join segment onto path. An absolute segment replaces path. |
| `dirname(path)` |  | `dirname(path: Str) -> Str` | Directory portion of path. `"/a/b"` → `"/a"`; `"a"` → `"."`; `"/"` → `"/"`. |
| `basename(path)` |  | `basename(path: Str) -> Str` | Final segment of path. |
| `extname(path)` |  | `extname(path: Str) -> Str` | Extension including the dot, or `""` when there is none. Looks only in the basename. |
| `normalize` | Resolve `.` / `..` (no symlinks). | `normalize(path: Str) -> Str` | Normalize `.` / `..` (no symlink resolution). |
| `split` | Path segments as a list. | `split(path: Str) -> List Str` | Path segments without the empty pieces from leading/trailing slashes. |
| `Url` | `record Url { scheme, userinfo, host, path, query, fragment }`. | `record Url { scheme: Str, userinfo: Str, host: Str, path: Str, query: Str, fragment: Str }` | URL-shaped strings: scheme://[userinfo@]host/path?query#fragment |
| `parse-url(s)` |  | `parse-url(s: Str) -> Maybe Url` | Parse a URL-shaped string. Requires `scheme://`. The authority splits at its last `@` into userinfo and host; host keeps `[IPv6]` brackets and any `:port`. Missing path/query/fragment are `""`. |
| `build-url(u)` |  | `build-url(u: Url) -> Str` | Build a URL-shaped string from parts. Empty userinfo omits `@`; empty query/fragment omit `?` / `#`. |
| `percent-encode(policy, s)` | Byte-wise uppercase `%XX`; `%` and every byte >= 0x80 always encode. | `percent-encode(policy: PercentPolicy, s: Str) -> Str` | Percent-encode the bytes of s for policy. `Component` leaves only RFC 3986 unreserved bytes; `FullUrl` also leaves the reserved delimiters. Every other byte, including `%` and bytes >= 0x80, becomes uppercase `%XX`. |
| `percent-decode(policy, s)` | Total decode. Lowercase hex is accepted; malformed or truncated `%` stays literal. `FullUrl` decodes only escapes whose byte is not a reserved delimiter, so `%2F` stays `%2F`. | `percent-decode(policy: PercentPolicy, s: Str) -> Str` | Decode percent escapes in s for policy. `Component` decodes every valid `%XX`; `FullUrl` leaves escapes for reserved delimiters as escapes. Lowercase hex is accepted, and malformed or truncated `%` stays literal. |
| `query-params(query)` | Ordered `List (Str * Str)` pairs. An optional leading `?` is allowed; split on `&`, empty pieces are skipped, each pair splits at its first `=` (no `=` gives `""`), `+` decodes to a space, and keys and values use `Component` percent-decoding. Empty input yields `[]`. | `query-params(query: Str) -> List (Str * Str)` | Parse a query string into ordered decoded `(key, value)` pairs. A leading `?` is allowed, pieces split on `&` with empty pieces skipped, each pair splits at its first `=` (no `=` means `""`), `+` decodes to a space, and keys and values use Component percent-decoding. |
| `with-query(params, url)` | Replace the query, keeping any `#fragment`. Keys and values use `Component` encoding, pairs join with `&` and `=`; an empty list omits `?`. Scheme, authority and path are unchanged, and it is total without parsing a URL. | `with-query(params: List (Str * Str), url: Str) -> Str` | Replace the query of a URL- or path-shaped string with encoded params, keeping any `#fragment`. Keys and values use Component encoding, pairs join with `&` and `=`, and an empty list omits `?`. |
- `PercentPolicy` — `type PercentPolicy = Component | FullUrl` — Percent-encoding policy. `Component` leaves only RFC 3986 unreserved bytes; `FullUrl` also leaves the RFC 3986 reserved delimiters.

## Json

`import std/json`

| Call | Notes | Canonical signature | Doc-comment summary |
| --- | --- | --- | --- |
| `JsonPos` | `JsonPos(offset, line, column)`: 0-based byte offset, 1-based byte line and column. | `record JsonPos { offset: Int, line: Int, column: Int }` | A JSON source position: 0-based byte offset, 1-based line and column. |
| `encode(v)` | `Result Str JsonError`. Compact JSON text with object keys sorted; finite floats use `Float.to-str`, non-finite floats (`nan`, `inf`, `-inf`) return `Err(UnsupportedFloat)`. | `encode(v: Json) -> Result Str JsonError` | Encode v as compact JSON text. Finite floats use canonical Float.to-str text; non-finite floats are UnsupportedFloat. Object keys are emitted sorted. |
| `encode-pretty(v)` | `Result Str JsonError`. Same rules as `encode`, two spaces per depth level, empty arrays/objects stay `[]` and `{}`. | `encode-pretty(v: Json) -> Result Str JsonError` | Encode v as deterministic pretty JSON text: two spaces per depth level, empty arrays/objects stay [] and {}, and object keys are emitted sorted. |
| `decode(s)` | `Result Json JsonError`. Strict RFC 8259; integer tokens that fit `Int` are `JsonInt`; fractions, exponents, and overflowing integers are `JsonFloat` via `Float.from-str`; malformed tokens and overflow to infinity are `BadNumber`. | `decode(s: Str) -> Result Json JsonError` | Decode a complete JSON value. Trailing non-whitespace is TrailingJunk. |
| `error-message(e)` | `Str`. Formats `line L, column C (byte O): <detail>`, naming the expected token or number grammar; `UnsupportedFloat` names `nan`, `inf`, `-inf`. | `error-message(e: JsonError) -> Str` | Format a JSON error with line, column, byte offset and detail. |
- `Json` — `type Json = JsonNull | JsonBool(Bool) | JsonInt(Int) | JsonFloat(Float) | JsonStr(Str) | JsonArray(List Json) | JsonObject(Map Str Json)` — A decoded JSON value.
- `JsonError` — `type JsonError = UnexpectedEnd(JsonPos) | UnexpectedChar(JsonPos, Int) | BadEscape(JsonPos) | BadNumber(JsonPos) | TrailingJunk(JsonPos) | Expected(JsonPos, Str) | UnsupportedFloat` — JSON decode errors with source positions.

`JsonPos` counts bytes: `offset` is 0-based, `line` and `column` are
1-based, and `\n` resets the column to 1. Encoder object keys are always
sorted explicitly from `Map.keys(m)`, and `encode`/`encode-pretty` are
fallible so a non-finite float never produces invalid JSON. The decoder
accepts only RFC 8259 number tokens (`01`, `1.`, `1e`, and `-` are
`BadNumber`; a leading `+` is `UnexpectedChar`). See
[the LIB-05 migration](migration.md#lib-05).

## Proc

`import std/proc`

A child is an argument vector. There is no shell string.

| Call | Notes | Canonical signature | Doc-comment summary |
| --- | --- | --- | --- |
| `spawn(argv)` | Run a program. `Result SpawnStatus SpawnError`. | `spawn(argv: List Str) -> Result SpawnStatus SpawnError` | Run argv and wait. argv[0] is a path; a bare name means ./name. |
| `spawn-capture(argv, stdin)` | Run it and collect stdout and stderr. | `spawn-capture(argv: List Str, stdin: Str) -> Result SpawnOutput SpawnError` | Run argv, feed stdin, and capture both streams. |
| `spawn-capture-timeout(argv, stdin, timeout)` | Like `spawn-capture`, but kill the child and return `Err(TimedOut)` when it outlives `timeout` milliseconds. A non-positive timeout means no deadline. | `spawn-capture-timeout(argv: List Str, stdin: Str, timeout: Int) -> Result SpawnOutput SpawnError` | Like spawn-capture, but kill the child and return Err(TimedOut) when it outlives `timeout` milliseconds. A non-positive timeout means no deadline. |
| `status-exit-code(s)` | `Exited(n)` as `n`, `Signalled(n)` as `128 + n`. | `status-exit-code(s: SpawnStatus) -> Int` | A process status as an exit code, folding signal death the way a shell does. |
| `SpawnOutput` |  | `record SpawnOutput { status: SpawnStatus, stdout: Str, stderr: Str }` | The result of running a child process. |
- `SpawnStatus` — `type SpawnStatus = Exited(Int) | Signalled(Int)` — SpawnStatus tags are the C values 30 and 31. NotFound, Permission, and Unsupported are the IoError singletons; they are listed here so a SpawnError match is exhaustive, and they stay registered as IoError.
- `SpawnError` — `type SpawnError = NotFound | NotExecutable | Permission | InvalidArgument | TooManyArguments | TimedOut | Unsupported` — Errors spawning a process or waiting for it.

`SpawnStatus` is `Exited` or `Signalled`. `SpawnOutput` holds the status and the two captured strings. `SpawnError` includes `TimedOut`; `mn test --timeout` uses this per-case deadline seam.

## Sys

`import std/sys`

| Call | Notes | Canonical signature | Doc-comment summary |
| --- | --- | --- | --- |
| `exit(code)` | End the process with `code`. | `exit(code: Int) -> Unit` | Stop the process with code, truncated to 8 bits by the runtime. |
| `arg-count()` | How many arguments the program received. | `arg-count() -> Int` | How many arguments the process received. |
| `arg(i)` | Argument `i`. | `arg(i: Int) -> Str` | Argument i. The program name is not included. An index outside 0 .. arg-count() panics. |
| `getenv(name)` | An environment variable, or `None`. | `getenv(name: Str) -> Maybe Str` | The environment value named name, or None when it is unset. |

## Task

`import std/task as Task`

Cooperative single-mutator tasks. There is no public park/wake — suspension
happens inside join, yield, mailbox receive, and (later) parkable I/O.

| Call | Notes | Canonical signature | Doc-comment summary |
| --- | --- | --- | --- |
| `Scope` | `Ref (List Int)` of child ids for structured lifetimes. | `alias Scope = Ref (List Int)` | Scope is a ref to child task ids. |
| `spawn(thunk)` | Start a zero-argument thunk; returns `Task a`. | `spawn[a](thunk: () -> a) -> Task a` | Spawn a zero-argument thunk. Shared Ref captures are allowed. |
| `spawn-in(scope, thunk)` | Spawn and register the child on `scope`. | `spawn-in[a](children: Scope, thunk: () -> a) -> Task a` | Spawn into a scope so exit cancels/joins the child. |
| `join(t)` | `Result a Cancelled` — wait until done or cancelled. | `join[a](t: Task a) -> Result a Cancelled` | Wait for completion. Err(Cancelled) if the task was cancelled. |
| `join-timeout(t, ms)` | `Result (Result a Cancelled) JoinTimeout` — relative deadline; does not cancel the child. | `join-timeout[a](t: Task a, ms: Int) -> Result (Result a Cancelled) JoinTimeout` | Wait up to ms for completion. Err(JoinTimeout) leaves the child running. |
| `sleep-ms(ms)` | `Result Unit Cancelled` — real timer natively; virtual clock in the interpreter. | `sleep-ms(ms: Int) -> Result Unit Cancelled` | Sleep for ms milliseconds. Err(Cancelled) if cancelled while sleeping. |
| `yield()` | Cooperative yield (may suspend). | `yield() -> Unit` | Cooperative yield for long CPU work. |
| `cancel(t)` | Request cancellation. | `cancel[a](t: Task a) -> Unit` | Request cancellation. Parked joiners unblock with Err(Cancelled). |
| `release(t)` | Spend a task handle; retire the record once terminal and active joiners drain. A live handle is cancelled and orphaned. | `release[a](t: Task a) -> Unit` | Spend a task handle. Terminal children retire now; a live task is cancelled and retires when terminal and its active joiners drain. Stale ids are no-ops. |
| `prune(scope)` | Release and drop terminal children from `scope`; live children stay registered. Call each iteration of long-lived accept loops. | `prune(s: Scope) -> Unit` | Prune retired children from a scope. |
| `scope(body)` | Run `body(scope)`; on exit cancel and join children, then release them and clear the scope. | `scope[r](body: (Scope) -> r) -> r` | Run body with a scope. On exit, cancel unfinished children, join all, release their records, and clear the scope. |
| `id(t)` | Debug task id (`Int`); not a wake handle. | `id[a](t: Task a) -> Int` | Opaque task id for debugging (not a wake handle). |
| `self()` | Current task id. | `self() -> Int` | Current task id (debug). |
- `Cancelled` — `type Cancelled = Cancelled` — An operation or task was cancelled.
- `JoinTimeout` — `type JoinTimeout = JoinTimeout` — Outer error for join-timeout (distinct from IoError.Timeout / ActorTimeout).
- `Task` — `type Task[a] = Tid(Int)` — Phantom result type; ctor name is not `Task` so `import std/task as Task` works.

Completed task records stay joinable until `release` or `prune`; joining is
non-consuming and wakes all joiners. Retiring frees fiber stacks, shadow
stacks, closures and defers at a scheduler safe point and removes the record
from the scheduler list. Task ids are monotonic and never reused, so stale ids
stay harmless; status is `-1` once retired.

**Suspend points (v1):** `join`, `yield`, `scope` exit (via join), and
`Actor` receive/call (see below). Other Platform ops must not hide scheduling
points.

## Actor

`import std/actor as Actor`

Mailboxes and actors on the task runtime (Menard queues + wait cells). Not an
isolation boundary — shared `Ref` across tasks is allowed. See
[build-e-actors.md](design/builds/e-actors.md).

| Call | Notes | Canonical signature | Doc-comment summary |
| --- | --- | --- | --- |
| `Mailbox a` | Two-list queue; receive + space wait cells; **bounded** (default 1024). | `record Mailbox[a] { front: Ref (List a), back: Ref (List a), cell: Int, space: Int, count: Ref Int, capacity: Int, alive: Ref Bool }` | A mailbox queue with bounded capacity and space waiters. |
| `mailbox-new()` |  | `mailbox-new[a]() -> Mailbox a` | Empty live mailbox with default capacity. |
| `mailbox-new-bounded(capacity)` |  | `mailbox-new-bounded[a](capacity: Int) -> Mailbox a` | Empty live mailbox with explicit capacity (block-on-full send). |
| `send(mb, msg)` | Enqueue; **parks when full**; `Err` on cancel/death. | `send[a](mb: Mailbox a, msg: a) -> Result Unit ActorError` | Send with backpressure: park when full until space or cancel/death. |
| `send-timeout(mb, msg, ms)` | Like `send`; `Err(ActorTimeout)` if still full after `ms`; nothing enqueued. | `send-timeout[a](mb: Mailbox a, msg: a, ms: Int) -> Result Unit ActorError` | Like send, but Err(ActorTimeout) after ms waiting for space; nothing is enqueued. |
| `receive(mb)` | Dequeue or wait; `Err` on cancel/death (no lost message on cancel). | `receive[a](mb: Mailbox a) -> Result a ActorError` | Suspend until a message arrives, or ActorCancelled / ActorDead. Cancel does not dequeue; the message stays in the queue. |
| `receive-timeout(mb, ms)` | Like `receive`; `Err(ActorTimeout)` leaves the queue unchanged. | `receive-timeout[a](mb: Mailbox a, ms: Int) -> Result a ActorError` | Like receive, but Err(ActorTimeout) after ms; the queue is unchanged on timeout. |
| `close(mb)` | Mark dead; wake **every** parked receiver and blocked sender (`notify-all`). Each sees `Err(ActorDead)` once. Idempotent. | `close[a](mb: Mailbox a) -> Unit` | Mark dead and wake every parked receiver and blocked sender. Each waiter observes Err(ActorDead) once. Idempotent. |
| `Pid a` | Actor identity (mailbox + task id + nursery scope + pending reply hooks). | `record Pid[a] { mb: Mailbox a, task-id: Int, scope: Ref (List Int), pending: Ref (List (() -> Unit)) }` | task-id is the cooperative task id; scope is the nursery for escalate (or empty). pending holds reply-close hooks for in-flight Actor.call (CONC-05). |
| `spawn(body)` |  | `spawn[a](body: (Mailbox a) -> Unit) -> Pid a` | Spawn a receive-loop body. Serialisation is the body's responsibility. |
| `spawn-in(scope, body)` |  | `spawn-in[a](scope: Ref (List Int), body: (Mailbox a) -> Unit) -> Pid a` | Spawn into a scope so failure can escalate (cancel siblings). |
| `cast(pid, msg)` | Send to an actor. | `cast[a](pid: Pid a, msg: a) -> Result Unit ActorError` | Send to an actor's mailbox. |
| `call(pid, req)` | Reply mailbox + park; protocols need no reply Pid fields. See failure semantics below. | `call[req, res](pid: Pid (Ask req res), req: req) -> Result res ActorError` | Typed request/response; protocols need no reply Pid fields. On actor exit/cancel, pending hooks close the reply → Err(ActorDead). Caller cancel while waiting → Err(ActorCancelled); Ask is dropped; reply closed. |
| `serve(handle)` |  | `serve[req, res](handle: (req) -> res) -> Pid (Ask req res)` | Stateless request/response server. |
| `serve-state(init, step)` |  | `serve-state[req, res, s](init: s, step: (s, req) -> s * res) -> Pid (Ask req res)` | Stateful request/response server. |
| `cancel(pid)` |  | `cancel[a](pid: Pid a) -> Unit` | Cancel the actor task; close the mailbox and escalate the nursery. |
| `join(pid)` |  | `join[a](pid: Pid a) -> Result Unit Cancelled` | Wait for the actor task to finish. |
| `id(pid)` |  | `id[a](pid: Pid a) -> Int` | Debug task id of a Pid (not a wake handle). |
| `register(name, pid)` |  | `register[a](name: Str, pid: Pid a) -> Unit` | Bind a name to a Pid in the process dictionary (last write wins). |
| `whereis(name)` |  | `whereis[a](name: Str) -> Maybe (Pid a)` | Look up a Pid by name (honor-system typing). |
| `default-capacity()` |  | `default-capacity() -> Int` | Default bounded capacity (Build F backpressure). |
| `escalate(scope)` |  | `escalate(scope: Ref (List Int)) -> Unit` | Cancel every task id registered on a scope (nursery escalate). |
| `serve-in(scope, handle)` |  | `serve-in[req, res](scope: Ref (List Int), handle: (req) -> res) -> Pid (Ask req res)` | Stateless server registered on a Task scope nursery. |
| `serve-state-in(scope, init, step)` |  | `serve-state-in[req, res, s](scope: Ref (List Int), init: s, step: (s, req) -> s * res) -> Pid (Ask req res)` | Stateful server registered on a Task scope nursery. |
- `ActorError` — `type ActorError = ActorCancelled | ActorDead | ActorTimeout` — Errors returned by actor calls: cancelled, dead or timed out.
- `Ask` — `type Ask[req, res] = Ask(req, Mailbox (Result res ActorError))` — A typed call request carrying its reply mailbox.

**`call` failure semantics.** `Ok(res)` on a normal reply. `Err(ActorDead)` when the
target is already dead, dies (normal return) between dequeue and reply, or is
**cancelled** during the request — cancel clears `alive` and closes every pending
reply mailbox (`notify-all`), so waiters observe death, not `ActorCancelled`.
`Err(ActorCancelled)` when the **caller** is cancelled while waiting on the reply;
`call` then closes the reply, unregisters its pending hook, and drops any still-queued
`Ask` whose reply mailbox is this one. Default `call` has no deadline —
`ActorTimeout` comes only from mailbox `*-timeout` helpers. Panic inside a handler
is process-fatal — there is no cleanup obligation for pending replies (the process
is gone). Prefer `call` / `serve*`: they register reply-close hooks on the Pid so
exit and cancel cannot leave a caller parked. A custom `spawn` body that dequeues
an `Ask` and returns (or is cancelled) still closes those hooks via `finish-actor`;
a body that neither replies nor exits can leave a caller waiting.

**Suspend points:** `receive`, `call`, `send` (when full).

## Supervisor

`import std/supervisor as Supervisor`

OTP-lite helpers (Build F). See [build-f-network.md](design/builds/f-network.md).
`ChildSpec` pairs a zero-argument `start` thunk with a `Restart` policy;
`Strategy` currently has the single constructor `OneForOne`. `should-restart`
is permanent-always, transient-after-cancel, temporary-never. `supervise` is
one-for-one watcher scaffolding that does not yet surface child exit reasons;
prefer `start-children` / `stop-children` for explicit lifecycle.

| Call | Notes | Canonical signature | Doc-comment summary |
| --- | --- | --- | --- |
| `ChildSpec` |  | `record ChildSpec[a] { start: () -> Pid a, restart: Restart }` | A child to supervise: its start function and restart policy. |
| `start-children(specs)` | Start each child once; return Pids. | `start-children[a](children: List (ChildSpec a)) -> List (Pid a)` | Start each child once; return Pids. |
| `stop-children(pids)` | Cancel each Pid. | `stop-children[a](pids: List (Pid a)) -> Unit` | Cancel every child Pid (one-for-one stop). |
| `restart-child(spec)` | Start one child again. | `restart-child[a](spec: ChildSpec a) -> Pid a` | Restart a single child by calling its start again. |
| `supervise(specs)` | One-for-one watchers (scaffolding); prefer start/stop for explicit lifecycle. | `supervise[a](children: List (ChildSpec a)) -> Unit` | One-for-one: spawn a watcher per child under a scope; park until cancel. Scaffolding — prefer start-children / stop-children when you need explicit lifecycle; this loop does not yet surface child exit reasons to callers. |
| `should-restart(policy, cancelled)` | Permanent always; Transient on cancel; Temporary never. | `should-restart(policy: Restart, cancelled: Bool) -> Bool` | Permanent always; Transient only after cancel; Temporary never. |
- `Restart` — `type Restart = Permanent | Transient | Temporary` — Restart policy for a supervised child.
- `Strategy` — `type Strategy = OneForOne` — Supervision strategy when a child fails.

## Net

`import std/net as Net`

Parkable TCP/UDP and OpenSSL TLS. **Native only:** under `mn inter`, every
`Result`-returning call returns `Err(Unsupported)` (tag 36); `close` /
`udp-close` / `tls-close` are inert no-ops. There is no virtual network.

| Call | Notes | Canonical signature | Doc-comment summary |
| --- | --- | --- | --- |
| `listen(port)` |  | `listen(port: Int) -> Result Int IoError` | Bind and listen on a TCP port. Native only. |
| `listen-host(host, port)` | Exact IPv4 bind, never wildcard. | `listen-host(host: Str, port: Int) -> Result Int IoError` | Bind and listen on an exact IPv4 host address. Rejects wildcard. Native only. |
| `accept(fd)` |  | `accept(fd: Int) -> Result Int IoError` | Accept one connection. Parks until ready. Native only. |
| `connect(host, port)` |  | `connect(host: Str, port: Int) -> Result Int IoError` | Connect to host:port. Parks until connected. Native only. |
| `read(fd, max)` |  | `read(fd: Int, max: Int) -> Result Str IoError` | Read up to max bytes. Parks until data or EOF. Native only. |
| `write(fd, data)` |  | `write(fd: Int, data: Str) -> Result Unit IoError` | Write data. Parks until complete or error. Native only. |
| `close(fd)` |  | `close(fd: Int) -> Unit` | Close a TCP fd. Native only. |
| `local-port(fd)` | Bound TCP port via `getsockname` (for ephemeral listeners). | `local-port(fd: Int) -> Result Int IoError` | Local TCP port of a bound socket (for listen(0) ephemeral ports). Native only. |
| `accept-timeout(fd, ms)` |  | `accept-timeout(fd: Int, ms: Int) -> Result Int IoError` | Accept with a relative timeout. On Timeout the listener fd stays open. |
| `connect-timeout(host, port, ms)` |  | `connect-timeout(host: Str, port: Int, ms: Int) -> Result Int IoError` | Connect with a relative timeout. On Timeout no fd is returned. |
| `read-timeout(fd, max, ms)` |  | `read-timeout(fd: Int, max: Int, ms: Int) -> Result Str IoError` | Read with a relative timeout. On Timeout the fd stays open and usable. |
| `write-timeout(fd, data, ms)` |  | `write-timeout(fd: Int, data: Str, ms: Int) -> Result Unit IoError` | Write with a relative timeout. On Timeout the fd stays open; bytes already sent are not rolled back. |
| `with-connection(fd, body)` | `defer` close around `body`. | `with-connection[a](fd: Int, body: (Int) -> a) -> a` | Run body with a connected fd; always close (uses language defer). Native only. |
| `udp-bind(port)` |  | `udp-bind(port: Int) -> Result Int IoError` | Bind a UDP socket to a port. Native only. |
| `udp-send(fd, host, port, data)` |  | `udp-send(fd: Int, host: Str, port: Int, data: Str) -> Result Unit IoError` | Send a UDP datagram. Native only. |
| `udp-recv(fd, max)` |  | `udp-recv(fd: Int, max: Int) -> Result Str IoError` | Receive a UDP datagram (up to max bytes). Native only. |
| `udp-close(fd)` |  | `udp-close(fd: Int) -> Unit` | Close a UDP fd. Native only. |
| `tls-client(fd, host)` |  | `tls-client(fd: Int, host: Str) -> Result Int IoError` | Client TLS handshake over a connected TCP fd. Verifies the peer against the system trust store (and optional MENARD_TLS_CA_FILE), checks `host`, and sends SNI. Native only. |
| `tls-client-timeout(fd, host, ms)` |  | `tls-client-timeout(fd: Int, host: Str, ms: Int) -> Result Int IoError` | Client TLS handshake with a relative timeout. Native only. |
| `tls-client-insecure(fd, host)` |  | `tls-client-insecure(fd: Int, host: Str) -> Result Int IoError` | Client TLS without peer verification. Development only — never the default. Still sends SNI for `host`. Native only. |
| `tls-client-insecure-timeout(fd, host, ms)` |  | `tls-client-insecure-timeout(fd: Int, host: Str, ms: Int) -> Result Int IoError` | Insecure client handshake with a relative timeout. Development only. |
| `tls-server(fd, cert, key)` |  | `tls-server(fd: Int, cert: Str, key: Str) -> Result Int IoError` | Server TLS handshake with cert/key paths. Native only. |
| `tls-read(id, max)` |  | `tls-read(id: Int, max: Int) -> Result Str IoError` | Read from a TLS session. Native only. |
| `tls-write(id, data)` |  | `tls-write(id: Int, data: Str) -> Result Unit IoError` | Write to a TLS session. Native only. |
| `tls-close(id)` |  | `tls-close(id: Int) -> Unit` | Close a TLS session. Native only. |
| `with-tls(id, body)` | `defer` tls-close. | `with-tls[a](id: Int, body: (Int) -> a) -> a` | Run body with a TLS id; always tls-close (uses language defer). Native only. |
| `tls-server-timeout(fd, cert, key, ms)` |  | `tls-server-timeout(fd: Int, cert: Str, key: Str, ms: Int) -> Result Int IoError` | Server TLS handshake with a relative timeout. Native only. |
| `tls-read-timeout(id, max, ms)` |  | `tls-read-timeout(id: Int, max: Int, ms: Int) -> Result Str IoError` | TLS read with a relative timeout. Native only. |
| `tls-write-timeout(id, data, ms)` |  | `tls-write-timeout(id: Int, data: Str, ms: Int) -> Result Unit IoError` | TLS write with a relative timeout. Native only. |

**Doctests.** Native-only cases are **skipped** by default; each line below is
the live `@test-native` marker for its declaration:

- `listen`: `@test-native` — **skipped** (native only).
- `listen-host`: `@test-native` — **skipped** (native only).
- `accept`: `@test-native` — **skipped** (native only).
- `accept-timeout`: `@test-native` — **skipped** (native only).
- `connect`: `@test-native` — **skipped** (native only).
- `connect-timeout`: `@test-native` — **skipped** (native only).
- `read`: `@test-native` — **skipped** (native only).
- `read-timeout`: `@test-native` — **skipped** (native only).
- `write`: `@test-native` — **skipped** (native only).
- `write-timeout`: `@test-native` — **skipped** (native only).
- `close`: `@test-native` — **skipped** (native only).
- `local-port`: `@test-native` — **skipped** (native only).
- `with-connection`: `@test-native` — **skipped** (native only).
- `udp-bind`: `@test-native` — **skipped** (native only).
- `udp-send`: `@test-native` — **skipped** (native only).
- `udp-recv`: `@test-native` — **skipped** (native only).
- `udp-close`: `@test-native` — **skipped** (native only).
- `tls-client`: `@test-native` — **skipped** (native only).
- `tls-client-timeout`: `@test-native` — **skipped** (native only).
- `tls-client-insecure`: `@test-native` — **skipped** (native only).
- `tls-client-insecure-timeout`: `@test-native` — **skipped** (native only).
- `tls-server`: `@test-native` — **skipped** (native only).
- `tls-server-timeout`: `@test-native` — **skipped** (native only).
- `tls-read`: `@test-native` — **skipped** (native only).
- `tls-read-timeout`: `@test-native` — **skipped** (native only).
- `tls-write`: `@test-native` — **skipped** (native only).
- `tls-write-timeout`: `@test-native` — **skipped** (native only).
- `tls-close`: `@test-native` — **skipped** (native only).
- `with-tls`: `@test-native` — **skipped** (native only).

`IoError` includes `Timeout` (tag 28), `TlsVerifyFailed` (29), `Unsupported` (tag 36; interpreter boundary), and `TlsHandshakeFailed` (37).

**TLS outcome mapping** (native; CONC-19 refining CONC-03). Nonpositive `SSL_read` /
handshake results are classified with `SSL_get_error` before deciding EOF.
OpenSSL diagnostic text is never printed.

| Outcome | Classification | `IoError` |
| --- | --- | --- |
| Chain / hostname / missing peer | verify | `TlsVerifyFailed` |
| TLS protocol failure during handshake (`SSL_ERROR_SSL`, non-verify, not unexpected EOF) | handshake | `TlsHandshakeFailed` |
| Transport during handshake (`SSL_ERROR_SYSCALL`, `SSL_ERROR_ZERO_RETURN`, abrupt peer close / unexpected EOF) | transport | `Other(errno)` (`errno` if set, else `EIO`) |
| Clean TLS shutdown on read (`SSL_ERROR_ZERO_RETURN`) | EOF | `Ok("")` |
| Abrupt close / reset / truncated record on read (`SSL_ERROR_SYSCALL` / `SSL_ERROR_SSL`) | transport | `Other(errno)` / `Other(EIO)` — never `Ok("")` |
| Park deadline | timeout | `Timeout` |
| Park cancel | cancel | `Other(-1)` (existing `mn_park_fd`) |

## Http / Rest

`import std/http as Http` · `import std/rest as Rest`

Menard HTTP/1.1 (request line + headers + Content-Length body; no chunked encoding, no keep-alive). Native only: under `mn inter`, `request` / `serve` fail as `Err(NetErr(Unsupported))` via `Net.*`.

**Headers.** Names are lowercased on parse. `Request.headers` / `Response.headers` are `Map Str Str` with **last-wins** for duplicate names (including `Set-Cookie` — callers that need every cookie must handle that themselves). Lookups such as `content-length` and `host` use the lowercased key.

**Limits** (`Limits` / `default-limits()`): request line ≤ 8 KiB, header block ≤ 64 KiB, ≤ 100 headers, body ≤ 8 MiB. Exceeding a limit returns wire status **431** (headers/line) or **413** (body) and closes the connection before allocating the body. Protocol errors (bad request line, conflicting `Content-Length`, missing `Host` on HTTP/1.1, invalid `Content-Length`) return **400** as `BadRequest`. A short body is `Incomplete`. Extra bytes past `Content-Length` are not parsed as a second request — the one-shot handler closes the fd.

**Deadlines.** Relative milliseconds (CONC-02). `serve` / `request` / `read-request` use a 30s default; `serve-timeout` / `request-timeout` / `read-request-timeout` take an explicit budget; `serve-timeout-limits` / `request-timeout-limits` / `read-request-timeout-limits` also take `Limits`. Public request-reading paths enforce `Limits` during accumulation (header block measured through `\r\n\r\n` only). `serve-on(listener, …)` runs the accept loop on an already-bound socket (use with `listen(0)` + `local-port`).

**Admission** (`ServerConfig(conn-ms, limits, max-connections)`, CONC-16). `default-server-config()` is the 30s deadline, default `Limits`, and `default-max-connections()` = **128**. Values below one clamp to one. `serve-config(port, config, handler)` and `serve-on-config(listener, config, handler)` run the configurable accept loop; existing `serve` / `serve-timeout` / `serve-timeout-limits` / `serve-on` delegate with the default max-connections, so `Limits` and existing call sites are unchanged. At capacity the loop **applies backpressure** — it parks on a scheduler wait-cell gate and lets the kernel listen backlog (128 requested by `Net.listen`) hold excess connections — rather than rejecting with 503. Each admitted connection wrapper releases its slot through `defer` on success, malformed input, timeout, and cancellation. The default 128 sits below the runtime's 256 net-waiter slots; mixing more parked sockets than that returns typed `IoError.Other(ENOMEM)` (HTTP `NetErr(Other(ENOMEM))`), not a panic. Scheduler timers grow dynamically, so sleep/deadline users past 256 concurrent timers do not panic (see [runtime-abi.md](runtime-abi.md)).

| Call | Notes | Canonical signature | Doc-comment summary |
| --- | --- | --- | --- |
| `Request` |  | `record Request { method: Method, path: Str, headers: Map Str Str, body: Str }` | Headers: lowercase names after parse; last-wins for duplicate names. |
| `Response` |  | `record Response { status: Int, headers: Map Str Str, body: Str }` | An HTTP response: status, headers and body. |
| `Limits` |  | `record Limits { max-request-line: Int, max-header-block: Int, max-headers: Int, max-body: Int }` | Configurable size caps (CONC-04). |
| `ServerConfig` |  | `record ServerConfig { conn-ms: Int, limits: Limits, max-connections: Int }` | Server admission configuration: per-connection deadline, byte/header limits, and maximum concurrently active connections. |
| `default-limits()` | 8 KiB / 64 KiB / 100 headers / 8 MiB. | `default-limits() -> Limits` | Default limits: 8 KiB / 64 KiB / 100 headers / 8 MiB. |
| `default-max-connections()` | `128` active connections per server. | `default-max-connections() -> Int` | Active-connection admission bound for serve-* (CONC-16). Sits below the runtime's 256 net waiter slots; values below one clamp to one. |
| `default-server-config()` | 30s deadline + default `Limits` + 128 connections. | `default-server-config() -> ServerConfig` | Default server configuration: 30s deadline, default Limits, 128 connections. |
| `read-request(fd)` |  | `read-request(fd: Int) -> Result Request HttpError` | Read one HTTP request under the default deadline and limits. Native only. |
| `read-request-timeout(fd, ms)` |  | `read-request-timeout(fd: Int, ms: Int) -> Result Request HttpError` | Read one HTTP request with a relative timeout under default limits. Native only. |
| `read-request-timeout-limits(fd, ms, limits)` |  | `read-request-timeout-limits(fd: Int, ms: Int, limits: Limits) -> Result Request HttpError` | Read one HTTP request with timeout and limits. Native only. |
| `write-response` | Per-connection response write. | `write-response(fd: Int, res: Response) -> Result Unit HttpError` | Write one HTTP response to a connected fd. Native only. |
| `serve-config` / `serve-on-config` | Admission-gated accept loop under `Task.scope` (port or already-bound listener + `ServerConfig`). | `serve-config(port: Int, config: ServerConfig, handler: (Request) -> Response) -> Result Unit HttpError` | Bind, then run the admission-gated accept loop. Native only. |
| `serve-on-config(listener, config, handler)` |  | `serve-on-config(listener: Int, config: ServerConfig, handler: (Request) -> Response) -> Result Unit HttpError` | Accept loop with a wait-cell admission gate. Native only. |
| `serve(port, handler)` |  | `serve(port: Int, handler: (Request) -> Response) -> Result Unit HttpError` | Accept loop with the default server configuration. Native only. |
| `serve-timeout(port, conn-ms, handler)` |  | `serve-timeout(port: Int, conn-ms: Int, handler: (Request) -> Response) -> Result Unit HttpError` | Accept loop under Task.scope; each connection has a deadline. Native only. |
| `serve-timeout-limits(port, conn-ms, limits, handler)` |  | `serve-timeout-limits(port: Int, conn-ms: Int, limits: Limits, handler: (Request) -> Response) -> Result Unit HttpError` | Accept loop under Task.scope with explicit limits. Native only. |
| `serve-on(listener, conn-ms, limits, handler)` |  | `serve-on(listener: Int, conn-ms: Int, limits: Limits, handler: (Request) -> Response) -> Result Unit HttpError` | Accept loop on an already-listening fd (caller owns close). Native only. |
| `request(host, port, req)` |  | `request(host: Str, port: Int, req: Request) -> Result Response HttpError` | One-shot HTTP client request under the default deadline. Native only. |
| `request-timeout(host, port, req, ms)` |  | `request-timeout(host: Str, port: Int, req: Request, ms: Int) -> Result Response HttpError` | One-shot HTTP client request with a relative timeout. Native only. |
| `request-timeout-limits(host, port, req, ms, limits)` |  | `request-timeout-limits(host: Str, port: Int, req: Request, ms: Int, limits: Limits) -> Result Response HttpError` | One-shot HTTP client request with timeout and limits. Native only. |
| `ok-json(body)` |  | `ok-json(body: Str) -> Response` | 200 JSON response. |
| `not-found()` |  | `not-found() -> Response` | 404 plain-text response. |
| `path-segments(path)` |  | `path-segments(path: Str) -> List Str` | Split "/a/b/c" into ["a", "b", "c"] (leading slash dropped). |
| `json-body(req)` |  | `json-body(req: Request) -> Result Json Str` | Decode JSON body or BadRequest. |
| `RequestHead` |  | `record RequestHead { method: Method, path: Str, headers: Map Str Str, content-length: Int, after-headers: Str }` | Parsed request line + headers + declared body length + bytes after headers. Body bytes may still need to be read from the socket. |
| `format-response(res)` |  | `format-response(res: Response) -> Str` | Serialize a Response to HTTP/1.1 bytes (always sets Content-Length). |
| `format-request(host, req)` |  | `format-request(host: Str, req: Request) -> Str` | Serialize a Request to HTTP/1.1 bytes (sets Host and Content-Length). |
| `created-json(body)` |  | `created-json(body: Str) -> Response` | 201 JSON response. |
| `bad-request(msg)` |  | `bad-request(msg: Str) -> Response` | 400 plain-text response with message body. |
| `method-not-allowed()` |  | `method-not-allowed() -> Response` | 405 plain-text response. |
**Doctests.** Native-only cases are **skipped** by default; each line below is
the live `@test-native` marker for its declaration:

- `read-request-timeout-limits`: `@test-native` — **skipped** (native only).
- `read-request-timeout`: `@test-native` — **skipped** (native only).
- `read-request`: `@test-native` — **skipped** (native only).
- `write-response`: `@test-native` — **skipped** (native only).
- `serve-on-config`: `@test-native` — **skipped** (native only).
- `serve-on`: `@test-native` — **skipped** (native only).
- `serve-config`: `@test-native` — **skipped** (native only).
- `serve-timeout-limits`: `@test-native` — **skipped** (native only).
- `serve-timeout`: `@test-native` — **skipped** (native only).
- `serve`: `@test-native` — **skipped** (native only).
- `request-timeout-limits`: `@test-native` — **skipped** (native only).
- `request-timeout`: `@test-native` — **skipped** (native only).
- `request`: `@test-native` — **skipped** (native only).

- `Method` — `type Method = GET | POST | PUT | DELETE | HEAD | OPTIONS | OtherMethod(Str)` — HTTP request method; unknown methods keep their spelling.
- `HttpError` — `type HttpError = NetErr(IoError) | BadRequest(Str) | HeaderLimit(Str) | BodyLimit(Str) | Incomplete | Closed` — HTTP parse, transport and limit errors.

## Console

`import std/console`

| Call | Notes | Canonical signature | Doc-comment summary |
| --- | --- | --- | --- |
| `tty-color(fd)` | Whether color should be used on `fd`. | `tty-color(fd: Int) -> Bool` | True when fd is a terminal and NO_COLOR is unset. |
| `paint(on, code, s)` | Wrap `s` in an ANSI code when `on` is true. | `paint(on: Bool, code: Str, s: Str) -> Str` | s wrapped in an ANSI sequence when on is true, otherwise s unchanged. |

## Cli

`import std/cli`

Parsing an argument list that the program already holds.

| Call | Notes | Canonical signature | Doc-comment summary |
| --- | --- | --- | --- |
| `Flag(name, takes-value)` | A flag, and whether the next word is its value. | `record Flag { name: Str, valued: Bool }` | One known flag. valued is true when the next word is its value. |
| `has-flag(args, name)` | Whether `name` occurs. | `has-flag(args: List Str, name: Str) -> Bool` | Whether name occurs as its own word before `--`. |
| `flag-value(args, name)` | The word after `name`, or `""`. | `flag-value(args: List Str, name: Str) -> Str` | The word after name, or "" when name is absent or has no following word. |
| `positionals(args, flags)` | The words that are not flags. | `positionals(args: List Str, flags: List Flag) -> List Str` | Words that are not flags in the table and not a valued flag's argument. |
| `positional(args, flags, index)` | One of those words. | `positional(args: List Str, flags: List Flag, index: Int) -> Str` | The positional at index, or "" when there are fewer. |
| `args-after(args)` | The words after the first `--`. | `args-after(args: List Str) -> List Str` | The words after the first `--`. |

## Test

`import std/test`

Used by `./mn test`. A `*.test.mnd` file is a test file, and so is any other `.mnd` file whose source contains `@test` or `@test-native`. The command-line flags (`--filter`, `--list`, `--failed`, `--json`, `--timeout`, `--seed`, `--shuffle`, `--native-only`, `--verbose`, `--show-output`, `--quiet`, and `--clean`) are documented in [guide.md Tests](guide.md#tests). A `@test-native` case is reported as `skipped` in text and JSON by default and runs only under `--native-only`; a bare `@test-native` marker is skipped too.

| Call | Notes | Canonical signature | Doc-comment summary |
| --- | --- | --- | --- |
| `Counts(passed, failed)` | How many lines passed and failed. | `record Counts { passed: Int, failed: Int }` | How many pass and fail lines a test process printed. |
| `discover(path)` | The test files under `path`. | `discover(path: Str) -> List Str` | Test files under path, or a one-element list when path itself is a test file. |
| `count-lines(lines)` | Pass and fail totals from a test process's stdout. | `count-lines(lines: List Str) -> Counts` | Pass and fail totals from a test process's stdout lines. |
| `summary-text(c, ms)` | The summary sentence. | `summary-text(c: Counts, ms: Int) -> Str` | The summary sentence, without color. |
| `summary(c, ms, on)` | Write that sentence. Failures are red and passes green when `on` is true. | `summary(c: Counts, ms: Int, on: Bool) -> Unit` | Write the summary line. Failures are red and passes green when on is true. |

### Generative tests

`std/test` also provides seeded generative tests and deterministic seed helpers.
A run has a fixed default seed of `0`, passed by the runner as the suite binary's
`arg(0)`. Each named test gets a derived seed from the run seed and its name, so
two tests never share hidden RNG state and the same name reproduces the same
sequence.

```menard
pub record TestResult {
  passed: Bool
  iterations: Int
  seed: Int
  failing: Maybe Str
  message: Str
}
```

| Call | Notes | Canonical signature | Doc-comment summary |
| --- | --- | --- | --- |
| `TestResult(passed, iterations, seed, failing, message)` | Result of a generative run: whether it passed, the iterations attempted, the seed used, the failing value as `Some(show(value))` or `None`, and a human-readable message. | `record TestResult { passed: Bool, iterations: Int, seed: Int, failing: Maybe Str, message: Str }` | The outcome of a generative `for-all` run. |
| `for-all(seed, iterations, gen, prop)` | Run `prop` over values from `gen` using a fresh `Random.seed(seed)` for `iterations` draws, stopping at the first failure. Returns `TestResult`. Zero iterations passes; negative iterations panics with `"Test.for-all: negative iterations"`. A failure message is `"for-all failed at iteration i/N (seed S): V"`. The value type must be showable because the failure is recorded with `show`. | `for-all[a](base: Int, iterations: Int, gen: (Random) -> a, prop: (a) -> Bool) -> TestResult` | Run the generator and property for 1..iterations; stop at the first failure. The generator draws from a handle created from seed; prop sees each value. Negative iterations panics; zero iterations passes. The value type must be showable because a failure records `show(value)`. |
| `default-seed()` | The fixed default run seed, `0`. | `default-seed() -> Int` | The fixed default run seed. |
| `run-seed()` | The runner's seed: `arg(0)` parsed with `Int.from-str`, or `default-seed()` when absent or invalid. | `run-seed() -> Int` | The run seed: arg(0) parsed as an integer when present and valid, else default-seed. A future --seed flag supplies arg(0) through this slot. |
| `derive-seed(run, name)` | Pure per-test seed derivation: fold the bytes of `name` with `h = (h * 131 + byte) % 1000000007`, then take the first `Rng.int` draw from `Rng.seed(run + h)`. | `derive-seed(run: Int, name: Str) -> Int` | Derive a per-test seed from the run seed and name: fold the name bytes, then take the first Rng.int draw from a fresh Rng.seed(run + hash). |
| `seed(name)` | `derive-seed(run-seed(), name)`: the deterministic seed for a named test. | `seed(name: Str) -> Int` | The seed for a named test under the current run seed. |

The runner supplies the run seed through `arg(0)`: `--seed N` selects it, the
default is `0`, and the run header prints the seed. The same seed derives the
deterministic `--shuffle` order, and failure output names the seed and the
failing generated value. See [guide.md Tests](guide.md#tests) for the full flag
list. The module imports `std/random` for the pure-Menard PRNG; see the
[Random section](#random). Generative tests use that PRNG and are **not for
cryptography**.

## Test-generative

`Test.for-all` runs a seeded property over values from a generator and returns a
`TestResult`. The call form is `for-all(seed, iterations, gen, prop)`; see
[Generative tests](#generative-tests) under [Test](#test) for the seed helpers,
failure message, and non-cryptographic PRNG note.

| Call | Notes | Canonical signature | Doc-comment summary |
| --- | --- | --- | --- |
| `for-all(base, iterations, gen, prop)` | Run `prop` over values from `gen` using a fresh `Random.seed(seed)` for `iterations` draws, stopping at the first failure. Returns `TestResult`. | `for-all[a](base: Int, iterations: Int, gen: (Random) -> a, prop: (a) -> Bool) -> TestResult` | Run the generator and property for 1..iterations; stop at the first failure. The generator draws from a handle created from seed; prop sees each value. Negative iterations panics; zero iterations passes. The value type must be showable because a failure records `show(value)`. |

## Sched

`import std/sched` is `@internal`: there is no stability promise, and user code
may not import it. Use [`std/task`](#task) for scheduling. The compiler, stdlib
and tests may import it; `make stability-lint` refuses imports from every other
file.

| Call | Notes | Canonical signature | Doc-comment summary |
| --- | --- | --- | --- |
| `spawn(thunk)` |  | `spawn[a](thunk: () -> a) -> Int` | Spawn a zero-argument thunk as a cooperative task. Returns an opaque id. |
| `self()` |  | `self() -> Int` | The id of the task currently running Menard code. |
| `suspend-for-test()` |  | `suspend-for-test() -> Unit` | Park the current task. Another task or join may resume it. |
| `park-then()` |  | `park-then() -> Int` | Return 7 after one synthetic park (used by suspend-for-test's @test). |
| `resume(id)` |  | `resume(id: Int) -> Unit` | Enqueue a suspended task so the scheduler can run it again. |
| `join(id)` |  | `join[a](id: Int) -> Result a Unit` | Wait until the task finishes; Ok(result) or Err(()) if cancelled. |
| `cancel(id)` |  | `cancel(id: Int) -> Unit` | Mark a task cancelled. |
| `yield()` |  | `yield() -> Unit` | Cooperative yield — re-enqueue the current task and run others. |
| `wait-new()` |  | `wait-new() -> Int` | Allocate a wait cell (internal atomic-wait protocol for Build E). The caller owns it and must call `release-cell` after its last wait/notify. |
| `wait(cell)` |  | `wait(cell: Int) -> Result Unit Unit` | Park until notified (Ok) or cancelled while waiting (Err). Multi-waiter FIFO; notify wakes at most one. Sticky if no waiter yet. |
| `wait-until(cell, deadline)` |  | `wait-until(cell: Int, deadline: Int) -> Result Unit WaitError` | Park until notified, cancelled, or the monotonic deadline. |
| `is-timeout(e)` |  | `is-timeout(e: WaitError) -> Bool` | True when wait-until failed because the deadline passed. |
| `mono-ms()` |  | `mono-ms() -> Int` | Monotonic clock in milliseconds. |
| `sleep-ms(ms)` |  | `sleep-ms(ms: Int) -> Result Unit Unit` | Sleep for ms milliseconds. Err(()) if cancelled while sleeping. |
| `join-timeout(id, ms)` |  | `join-timeout[a](id: Int, ms: Int) -> Result (Result a Unit) Unit` | Join with a relative timeout. Outer Err = timed out (task still running). |
| `notify(cell)` |  | `notify(cell: Int) -> Unit` | Notify a wait cell; wakes at most one waiter. Sticky if no waiter yet. |
| `notify-all(cell)` |  | `notify-all(cell: Int) -> Unit` | Close a wait cell and wake every waiter. Idempotent. Used by Mailbox.close. |
| `release(id)` |  | `release(id: Int) -> Unit` | Spend a task handle. Terminal tasks retire once active joiners drain; a live task is cancelled and orphan-retired on terminal. |
| `status(id)` |  | `status(id: Int) -> Int` | Stable status code: 0 runnable, 1 running, 2 suspended, 3 done, 4 cancelled. |
| `is-terminal(id)` |  | `is-terminal(id: Int) -> Bool` | True for done (3) or cancelled (4); false for live or unknown ids. |
| `release-cell(cell)` |  | `release-cell(cell: Int) -> Unit` | Release an owned wait cell after its last wait/notify operation. Late waits on a released id fail as a bad cell; unreleased sticky cells stay valid. |
| `count-live-tasks()` |  | `count-live-tasks() -> Int` | Live scheduler records (main plus retained tasks); used by lifetime tests. |
| `count-exec()` |  | `count-exec() -> Int` | Live execution resources (fiber/Cont state for non-main tasks). |
| `count-cells()` |  | `count-cells() -> Int` | Live wait cells, including cells pending release until references clear. |
| `count-timers()` |  | `count-timers() -> Int` | Active timer entries. |
| `dict-set(key, value)` |  | `dict-set[a](key: Str, value: a) -> Unit` | Process dictionary set (last write wins). Used by std/actor registry. |
| `dict-get(key)` |  | `dict-get[a](key: Str) -> Maybe a` | Process dictionary get. Caller chooses the type parameter (honor system). |
| `defer-enter()` |  | `defer-enter() -> Unit` | Enter a defer scope (paired with defer-leave). Language `do` blocks do this. |
| `defer-push(thunk)` |  | `defer-push(thunk: () -> Unit) -> Unit` | Register a cleanup thunk for the current defer scope (LIFO). |
| `defer-leave()` |  | `defer-leave() -> Unit` | Run LIFO cleanups for the current scope and pop it. |

- `WaitError` — `type WaitError = WaitCancelled | WaitTimeout` — Errors waiting on a scheduler cell: cancellation or timeout.
