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

A missing `Maybe` or a failed `Result` uses `??` for a fallback: the right-hand
side runs only on the missing/`Err` path and the `Err` payload is discarded. `?`
propagates the missing `Maybe` or `Err` early from a function returning the same
`Maybe`/`Result` (otherwise `E_TYPE_QUESTION_RETURN`); it needs a space before
`?` and a delimiter after it. `to-maybe` remains when a real `Maybe` is needed
downstream. The rules are in [menard-spec.md §2.7](menard-spec.md#27-modules-exports-and-foreign-functions)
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

| Function | |
| --- | --- |
| `id(x)` | Returns `x`. |
| `always(x)` | A function that ignores its argument and returns `x`. `xs \|> List.map(always(0))`. |
| `not(b)` | Logical negation. |
| `min(x, y)` | The smaller integer. |
| `max(x, y)` | The larger integer. |
| `abs(n)` | Absolute value. |
| `clamp(lo, hi, n)` | `n` limited to `lo` through `hi`. |

## Maybe

`import std/maybe as Maybe`

| Function | |
| --- | --- |
| `map(f, m)` | Apply `f` to a `Some`. `m \|> Maybe.map(f)`. |
| `and-then(f, m)` | Replace a `Some` with the `Maybe` that `f` returns. |
| `map2(f, ma, mb)` | Apply `f` when both are `Some`. `mb \|> Maybe.map2(f, ma)`. |
| `map3(f, ma, mb, mc)` | Apply `f` when all three are `Some`; the first `None` in argument order wins. `mc \|> Maybe.map3(f, ma, mb)`. |
| `map4(f, ma, mb, mc, md)` | Apply `f` when all four are `Some`; the first `None` in argument order wins. `md \|> Maybe.map4(f, ma, mb, mc)`. |
| `map5(f, ma, mb, mc, md, me)` | Apply `f` when all five are `Some`; the first `None` in argument order wins. `me \|> Maybe.map5(f, ma, mb, mc, md)`. |

`xs \|> List.head() ?? 0` is the fallback. The right-hand side of `??` runs only on `None`.

## Result

`import std/result as Result`

| Function | |
| --- | --- |
| `map(f, r)` | Apply `f` to an `Ok`. |
| `and-then(f, r)` | Replace an `Ok` with the `Result` that `f` returns. |
| `map2(f, ra, rb)` | Apply `f` when both are `Ok`. The error type is shared. |
| `map3(f, ra, rb, rc)` | Apply `f` when all three are `Ok`. The error type is shared; the first `Err` payload in argument order wins. |
| `map4(f, ra, rb, rc, rd)` | Apply `f` when all four are `Ok`. The error type is shared; the first `Err` payload in argument order wins. |
| `map5(f, ra, rb, rc, rd, r5)` | Apply `f` when all five are `Ok`. The error type is shared; the first `Err` payload in argument order wins. |
| `map-error(g, r)` | Apply `g` to an `Err`. |
| `to-maybe(r)` | The `Ok` value, or `None`. Prefer `r ?? 0` when only a default is needed. |
| `from-maybe(err, m)` | `Ok` of a `Some`, or `Err(err)`. `m \|> Result.from-maybe(err)`. |

## List

`import std/list as List`

| Function | |
| --- | --- |
| `length(xs)` | How many elements. |
| `is-empty(xs)` | Whether `xs` is `[]`. |
| `head(xs)` | The first element, or `None`. `xs \|> List.head() ?? 0`. |
| `tail(xs)` | `xs` without its first element, or `None`. |
| `singleton(x)` | A list of one element. |
| `repeat(n, x)` | `n` copies of `x`. |
| `range(lo, hi)` | The integers from `lo` through `hi`, inclusive. |
| `nth(i, xs)` | The element at `i`, or `None`. `xs \|> List.nth(i) ?? 0`. |
| `append(extra, xs)` | `xs` followed by `extra`. `xs \|> List.append(extra)`. |
| `reverse(xs)` | Last to first. |
| `map(f, xs)` | `f` on each element. `xs \|> List.map(f)`. |
| `indexed-map(f, xs)` | `f` on each index and element, from zero. |
| `for-each(f, xs)` | Call `f` on each element for side effects. |
| `for-each-indexed(f, xs)` | Call `f` on each index and element, from zero. |
| `filter(f, xs)` | The elements for which `f` is true. |
| `filter-map(f, xs)` | The `Some` values of `f`. |
| `partition(f, xs)` | A product of the elements that pass and the elements that do not. |
| `intersperse(sep, xs)` | `sep` between the elements. |
| `fold(f, acc, xs)` | `f` from the left, starting at `acc`. `f` is `(acc, element) -> acc`. |
| `sum(xs)` | The sum of a `List Int`. Empty sums to `0`. |
| `product(xs)` | The product of a `List Int`. Empty multiplies to `1`. |
| `minimum(xs)` | The smallest `Int`, or `None`. |
| `maximum(xs)` | The largest `Int`, or `None`. |
| `zip(xs, ys)` | Pairs, until either list ends. |
| `unzip(pairs)` | The firsts and the seconds. |
| `member(x, xs)` | Whether `x` occurs, compared with `==`. |
| `sort(xs)` | The derived order of `compare`; stable, O(n log n). |
| `sort-by(key, xs)` | Ordered by `key`; stable, O(n log n). Equal keys keep the earlier element first. |
| `find(f, xs)` | The first element for which `f` is true, or `None`. |
| `any(f, xs)` | Whether `f` is true for any element. |
| `all(f, xs)` | Whether `f` is true for every element. |
| `concat(xss)` | The elements of each list, in order. |
| `flat-map(f, xs)` | The lists returned by `f`, joined. |
| `take(n, xs)` | The first `n` elements. |
| `drop(n, xs)` | `xs` without its first `n` elements. |
| `foldr(f, acc, xs)` | `f` from the right, starting at `acc`; `f` is `(element, acc) -> acc`. `foldr(f, acc, [a, b])` is `f(a, f(b, acc))`. |
| `map2(f, ys, xs)` | Apply `f(x, y)` to corresponding elements until either list ends; `xs` is first callback argument. `xs \|> List.map2(f, ys)`. |
| `map3(f, ys, zs, xs)` | Apply `f(x, y, z)` to corresponding elements until the shortest list ends. `xs \|> List.map3(f, ys, zs)`. |
| `map4(f, ys, zs, ws, xs)` | Apply `f(x, y, z, w)` to corresponding elements until the shortest list ends. `xs \|> List.map4(f, ys, zs, ws)`. |
| `map5(f, ys, zs, ws, vs, xs)` | Apply `f(x, y, z, w, v)` to corresponding elements until the shortest list ends. `xs \|> List.map5(f, ys, zs, ws, vs)`. |
| `take-while(f, xs)` | The longest prefix for which `f` is true. |
| `drop-while(f, xs)` | `xs` after the longest prefix for which `f` is true. |
| `scanl(f, acc, xs)` | Successive left folds starting at `acc`, including `acc`. `scanl(f, 0, [1, 2]) = [0, 1, 3]`. |
| `chunks(n, xs)` | Consecutive groups of at most `n` elements; a non-positive `n` gives `[]`. |
| `unique(xs)` | Elements with duplicates removed, keeping first occurrences in order; equality is `==`. |
| `group-by(f, xs)` | Elements grouped by `f(x)` in first-key-appearance order, preserving element order within each group; keys compare with `==`. |
| `count(f, xs)` | How many elements satisfy `f`. |
| `find-index(f, xs)` | The zero-based index of the first match, or `None`. |
| `zip-with(f, ys, xs)` | Combine corresponding elements with `f(x, y)` until either list ends. `xs \|> List.zip-with(f, ys)`. |

## Map

`import std/map as Map`

A map is persistent. Every orderable type is a valid key — `Int`, `Str`, `Bool`,
`Char`, `Sym`, `Float`, records, variants, tuples, lists, and nested maps whose
components are orderable. Key order is language `compare`; `keys` returns keys
in that order. A literal `{ "a" => 1, "b" => 2 }` is the same operation. A later
entry keeps the key. `Ref`, `Fn`, and `StringBuffer` are not orderable and are
rejected as keys at compile time.

`set`, `lookup`, and `has` are Menard functions. A literal still lowers to the intrinsics `map-set`, `map-get`, and `map-keys`, which take the map first.

| Function | |
| --- | --- |
| `empty()` | A map with no entries. |
| `singleton(k, v)` | A map of one entry. |
| `set(k, v, m)` | `m` with `k` mapped to `v`. `m \|> Map.set(k, v)`. |
| `lookup(k, m)` | The value at `k`, or `None`. `m \|> Map.lookup(k) ?? 0`. |
| `has(k, m)` | Whether `k` is a key. |
| `size(m)` | How many keys. |
| `is-empty(m)` | Whether `m` has no entries. |
| `keys(m)` | The keys, in order. |
| `values(m)` | The values, in key order. |
| `from-list(pairs)` | A map of the pairs. A repeated key keeps the last value. |
| `to-list(m)` | The entries, as pairs, in key order. |
| `map(f, m)` | `f(key, value)` for each value. Keys stay. |
| `filter(f, m)` | The entries for which `f(key, value)` is true. |
| `fold(f, acc, m)` | `f` over the entries in key order. `f` is `(acc, key * value) -> acc`. |
| `remove(k, m)` | `m` without `k`. |
| `merge(overlay, base)` | `base`, then `overlay`. Overlap keeps `overlay`. `base \|> Map.merge(overlay)`. |
| `update(k, f, m)` | Apply `f: (Maybe v) -> Maybe v` to the value at `k`; `Some` sets it and `None` removes it. `m \|> Map.update(k, f)`. |
| `partition(f, m)` | Passing and failing maps, both in key order. `f` is `(key, value) -> Bool`. |
| `union(other, m)` | Entries of `m` and `other`; on overlap the primary (piped) `m` keeps its value. `m \|> Map.union(other)`. |
| `intersect(other, m)` | Entries whose keys are in both, with values from `m`. `m \|> Map.intersect(other)`. |
| `diff(other, m)` | Entries of `m` whose keys are not in `other`, with values from `m`. `m \|> Map.diff(other)`. |
| `foldr(f, acc, m)` | `f` over entries from the last key to the first, starting at `acc`; `f` is `(acc, key * value) -> acc`, matching `fold`. |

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

| Function | |
| --- | --- |
| `empty()` | A set with no elements. |
| `singleton(x)` | A set of one element. |
| `insert(x, s)` | `s` with `x` added. `s \|> Set.insert(x)`. |
| `remove(x, s)` | `s` without `x`. |
| `member(x, s)` | Whether `x` is an element. |
| `size(s)` | How many elements. |
| `is-empty(s)` | Whether `s` has no elements. |
| `union(other, s)` | `s` union `other`. `s \|> Set.union(other)`. |
| `intersection(other, s)` | Elements in both `s` and `other`. |
| `difference(other, s)` | `s` minus `other`. |
| `is-subset(other, s)` | Whether `s` is a subset of `other`. `s \|> Set.is-subset(other)`. |
| `to-list(s)` | The elements, in key order. |
| `from-list(xs)` | A set of the elements of `xs`. Repeated elements collapse. |
| `filter(f, s)` | Elements for which `f` is true. |
| `fold(f, acc, s)` | `f` over elements in key order. `f` is `(acc, element) -> acc`. |
| `foldr(f, acc, s)` | `f` over elements from the last key to the first, starting at `acc`. `f` is `(acc, element) -> acc`, so it is right-associative in key order. |
| `partition(f, s)` | Passing elements and failing elements, as two sets, both in key order. |
| `map(f, s)` | `f` on each element. Duplicate results collapse. |

## Tuple

`import std/tuple`

Helpers over the product type `a * b`. Projection is `p.1` / `p.2`.

| Function | |
| --- | --- |
| `map-fst(f, p)` | `f` on the first component. |
| `map-snd(f, p)` | `f` on the second component. |
| `map-both(f, g, p)` | `f` on the first and `g` on the second. |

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

| Function | |
| --- | --- |
| `length(s)` | The number of bytes. |
| `byte(i, s)` | The byte at `i`, or `0` when `i` is outside `s`. |
| `slice(start, len, s)` | `len` bytes from `start`. Bounds outside `s` are clamped. |
| `concat(a, b)` | `a` and `b` joined. Further arguments nest to the left. |
| `from-char(c)` | `c` encoded as UTF-8. Use this to embed a character in text; `show(c)` returns a character literal instead. |
| `chars(s)` | Strict O(n) UTF-8 decode to `Result (List Char) Utf8Error`. `length("\u{E9}")` is 2 bytes and `Ok(chars("\u{E9}"))` has one char. |
| `chars-replacing(s)` | O(n) lossy UTF-8 decode to `List Char`, replacing each ill-formed maximal subpart with U+FFFD. Deterministic and total. |
| `char-count(s)` | Strict O(n) scalar count as `Result Int Utf8Error`; scans bytes without allocating a list and shares `chars`'s errors and offsets. `length` stays bytes. |
| `from-chars(cs)` | O(n) UTF-8 encoding of `List Char` to `Str`; each scalar matches `from-char`. Empty list is `""`. |
| `from-int(n)` | The decimal spelling of `n`. |
| `is-digit-byte(b)` | Whether `b` is an ASCII digit byte (`48..57`). |
| `hex-value(b)` | `0..15` for an ASCII hex digit byte, or `None`. |
| `is-empty(s)` | Whether `s` has no bytes. |
| `starts-with(prefix, s)` | Whether `s` begins with `prefix`. |
| `ends-with(suffix, s)` | Whether `s` ends with `suffix`. |
| `contains(needle, s)` | Whether `needle` occurs. `s \|> String.contains(needle)`. |
| `drop(n, s)` | `s` without its first `n` bytes. |
| `drop-right(n, s)` | `s` without its last `n` bytes. |
| `left(n, s)` | The first `n` bytes. |
| `right(n, s)` | The last `n` bytes. |
| `repeat(n, s)` | `n` copies of `s`. |
| `replace(from, to, s)` | Every `from` replaced by `to`. |
| `trim(s)` | Without leading or trailing ASCII whitespace. |
| `trim-left(s)` | Without leading ASCII whitespace. |
| `trim-right(s)` | Without trailing ASCII whitespace. |
| `index-of(sep, s)` | The byte index of `sep`, or `None`. |
| `index-of-from(sep, i, s)` | The same, at or after `i`. `s \|> String.index-of-from(sep, i)`. |
| `split(sep, s)` | The pieces between `sep`. |
| `split-using(seps, s)` | The pieces between any separator in `seps`. |
| `join(sep, parts)` | `parts` joined by `sep`. |
| `lines(s)` | The lines. A trailing newline does not add an empty last line. |
| `words(s)` | The pieces separated by ASCII whitespace. |
| `reverse(s)` | Reverse the UTF-8 scalar sequence (code-point-based, not bytes). Invalid UTF-8 maximal subparts become U+FFFD via `chars-replacing`. |
| `pad-left(n, fill, s)` | Pad on the left with the character `fill` until `n` scalars. Already-longer strings are unchanged. |
| `pad-right(n, fill, s)` | Pad on the right with `fill` until `n` scalars. Already-longer strings are unchanged. |
| `pad(n, fill, s)` | Pad both sides to `n` scalars: floor half on the left and the odd extra on the right, matching Elm. Already-longer strings are unchanged. |
| `indexes(needle, s)` | Every byte offset where `needle` occurs, including overlapping matches. An empty needle has no occurrences. |
| `to-upper(s)` | ASCII-only uppercase (`a`–`z`); every other byte, including non-ASCII UTF-8 bytes, is unchanged. |
| `to-lower(s)` | ASCII-only lowercase (`A`–`Z`); every other byte, including non-ASCII UTF-8 bytes, is unchanged. |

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

| Function | |
| --- | --- |
| `to-code(c)` | The Unicode scalar value of `c` as an `Int` (`0`–`0x10FFFF`). |
| `from-code(n)` | `Some` of the `Char` for a valid scalar `n`, otherwise `None` (negative, surrogate, or above U+10FFFF). |
| `is-digit(c)` | `'0'` through `'9'` (ASCII). |
| `is-upper(c)` | `'A'` through `'Z'` (ASCII). |
| `is-lower(c)` | `'a'` through `'z'` (ASCII). |
| `is-alpha(c)` | An ASCII letter. |
| `is-whitespace(c)` | Space, tab, newline, or carriage return (ASCII). |
| `to-upper(c)` | An ASCII lowercase letter as uppercase. Other characters stay unchanged, so `Char.to-upper('\u{E9}')` is `'\u{E9}'`. |
| `to-lower(c)` | An ASCII uppercase letter as lowercase. Other characters stay unchanged. |

## Int

`import std/int as Int`

| Function | |
| --- | --- |
| `from-str(s)` | `Some` of the integer when `s` is an optional leading `-` followed by one or more ASCII digits inside the 63-bit range, otherwise `None`. |
| `to-float(n)` | The `Float` nearest to `n`, rounding ties to even. See `std/float` and `Float.to-int`. |

The full `Int` range is `-4611686018427387904` through `4611686018427387903`.
`Int.from-str` rejects `""`, a lone minus `"-"`, a leading `+` (`"+12"`),
and whitespace (`" 12"`). Trailing junk such as `"12x"` or `"-12x"` is
`None`, and overflow outside the range (for example `"4611686018427387904"`
or `"-4611686018427387905"`) is `None` rather than wrapping. For a fallback, use
`Int.from-str(s) ?? 0` only where a default is intended; to drop invalid
tokens from a list use `List.filter-map(Int.from-str, xs)`. See the
[LIB-08 migration](migration.md#lib-08).

`Int.to-float` converts an `Int` to the `Float` nearest to it, rounding ties to
even: it is exact for `|n| <= 2^53` and correctly rounded for larger 63-bit
values, implemented in Menard through `String.from-int` and `Float.from-str`.
`Float.to-int` is the reverse conversion and truncates toward zero, returning
`None` outside the 63-bit range. See [`std/float`](#float) for the full module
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

| Function | |
| --- | --- |
| `from-str(s)` | `Some` of the `Float` spelled by the whole string when it is a strict decimal lexeme (optional leading `-`, digits, optional fraction, optional `e`/`E` exponent with digits; at least a `.` or an exponent) or exactly `nan`, `inf`, or `-inf`, otherwise `None`. Rejects `""`, whitespace, a leading `+`, trailing junk, `.5`, `1.`, `1e`, `infinity`, and `nan(payload)`. Overflow is `None`; underflow keeps its signed zero (`-0.0` and `0.0` stay distinct). |
| `to-str(f)` | The canonical LANG-02 text of `f`, exactly `show(f)` (§2.13). |
| `is-nan(f)` | Whether `f` is NaN. |
| `is-infinite(f)` | Whether `f` is positive or negative infinity. |
| `is-finite(f)` | Whether `f` is neither NaN nor an infinity. |
| `nan()` | The canonical quiet NaN value. |
| `infinity()` | Positive infinity. |
| `epsilon()` | Machine epsilon `2^-52` (`2.220446049250313e-16`). |
| `f<(a, b)` | True when `a` comes before `b` in the total order. |
| `f<=(a, b)` | True when `a` comes before or equals `b` in the total order. |
| `f>(a, b)` | True when `a` comes after `b` in the total order. |
| `f>=(a, b)` | True when `a` comes after or equals `b` in the total order. |
| `abs(f)` | The absolute value: `abs(-0.0)` is `0.0` and `abs(nan)` is `nan`. |
| `min(...xs)` | Folds the total order to the lower value (`min(nan, 1.0)` is `1.0`, `min(-0.0, 0.0)` is `-0.0`). With no arguments returns `DBL_MIN`, the smallest positive normal double (`2.2250738585072014e-308`); one argument returns it. |
| `max(...xs)` | Folds the total order to the higher value (`max(nan, 1.0)` is `nan`, `max(0.0, -0.0)` is `0.0`). With no arguments returns `DBL_MAX`, the largest finite double (`1.7976931348623157e+308`); one argument returns it. |
| `sqrt(f)` | The IEEE square root; negative values yield the canonical NaN and `sqrt(-0.0)` is `-0.0`. |
| `floor(f)` | Greatest integer not greater than `f`, as a `Float`; preserves `-0.0`. |
| `ceil(f)` | Least integer not less than `f`, as a `Float`; preserves `-0.0`. |
| `round(f)` | Nearest integer to `f` as a `Float`, rounding half away from zero. |
| `trunc(f)` | Integer part of `f` toward zero, as a `Float`; preserves `-0.0`. |
| `to-int(f)` | Truncates `f` toward zero to a `Maybe Int`; `None` for `nan`, `±inf`, values `< -2^62`, or values `>= 2^62`. `-2^62` itself is `Some(-4611686018427387904)` and `-0.0` is `Some(0)`. |

`Int.to-float(n)` in `std/int` is the reverse conversion: round to the nearest
`Float`, ties to even. It is exact for `|n| <= 2^53` and correctly rounded for
larger 63-bit values (the extremes map to `±4611686018427388000.0`); it is pure
Menard with no new runtime intrinsic. `Float.to-int` truncates toward zero and
returns `None` outside the 63-bit range. `std/int` imports `std/float`, never
the reverse. See the [Int section](#int) for the other direction.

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
Because its fields are `Ref`s, `Random` is neither showable nor orderable, so
tests must not `show` or compare a handle. It makes no OS-entropy calls and is
**not for cryptography**.

| Function | |
| --- | --- |
| `seed(n)` | A fresh `Random` handle seeded with `n`. |
| `int(rng)` | The next signed 63-bit integer draw, bits 63..1. |
| `int-between(lo, hi, rng)` | The next integer in `[lo, hi]`, inclusive, by rejection sampling over bits 63..2. Panics on `lo > hi` or when `hi - lo + 1` overflows a positive `Int`. |
| `float(rng)` | The next `Float` in `[0, 1)`, from the top 53 bits: `f / 9007199254740992.0`. |
| `bool(rng)` | The next `Bool`, bit 63 of the 64-bit output. |
| `choice(xs, rng)` | One element of `xs` chosen by rejection sampling. Panics on an empty list. |
| `shuffle(xs, rng)` | A new list in descending Fisher-Yates order; `xs` is untouched. |

## StringBuffer

`import std/string-buffer as Buf`

A mutable buffer. The buffer is the first parameter. `!` marks the operations that change it.

| Function | |
| --- | --- |
| `new()` | An empty buffer. |
| `append!(sb, s)` | Write `s` onto the end. |
| `append-byte!(sb, b)` | Write one byte, `0..255`. |
| `append-show!(sb, v)` | Write `show(v)`. `v` has to be showable. |
| `length(sb)` | How many bytes are buffered. |
| `clear!(sb)` | Drop the contents. |
| `to-str(sb)` | The bytes as a `Str`. A later append copies, so the `Str` stays put. |
| `take-str!(sb)` | The bytes as a `Str`, and the buffer is empty afterwards. |

## Io

`import std/io`

| Name | |
| --- | --- |
| `stdin`, `stdout`, `stderr` | The file descriptors `0`, `1`, and `2`. |
| `write(fd, data)` | Write bytes. `Result Unit IoError`. |
| `write-line(fd, data)` | Write bytes and a newline. |
| `read-file(path)` | The contents of a file. |
| `read-line(fd)` | The next line from a descriptor, keeping its trailing newline; `""` at EOF. `Result Str IoError`. |
| `write-file(path, data)` | Replace a file's contents. |

`IoError` is `NotFound`, `Permission`, `Exists`, `IsADirectory`, `NotADirectory`, `InvalidPath`, `TooLarge`, `Timeout`, `TlsVerifyFailed`, `Unsupported`, `TlsHandshakeFailed`, or `Other(Int)`.

## Fs

`import std/fs`

Paths come first. These are questions and actions on the filesystem, not values to pipe.

| Function | |
| --- | --- |
| `exists(path)` | Whether a file or directory is there. |
| `is-dir(path)` | Whether `path` is a directory. |
| `list-dir(path)` | The names in a directory sorted by byte order, excluding `.` and `..`, with no trailing separator. `Result (List Str) IoError`. |
| `rename(from, to)` | Rename a path. `Result Unit IoError`. |
| `remove(path)` | Remove a file. |
| `ensure-dir(path)` | Create a directory, including parents. |
| `realpath(path)` | The canonical path. |
| `mtime(path)` | The modification time in epoch milliseconds (`0` if missing). |
| `cwd()` | The working directory. |
| `isatty(fd)` | Whether a descriptor is a terminal. |

## Time

`import std/time`

Wall clock, durations, civil time, and calendar helpers with fixed UTC offsets.
Offsets are fixed minutes east of UTC: there is no IANA zone database, no DST
handling, and no time-zone conversion is implied. The OS clock is the only
seam call (`now-ms`).

| Function | |
| --- | --- |
| `now-ms()` | Wall-clock milliseconds since the Unix epoch. |
| `now()` | The current `Instant`. |
| `from-posix-ms(ms)` | `Instant` from epoch milliseconds. |
| `to-posix-ms(t)` | Epoch milliseconds of an instant. |
| `of-millis(n)` | `Duration` of n milliseconds. |
| `of-seconds(n)` | `Duration` of n seconds. |
| `of-minutes(n)` | `Duration` of n minutes. |
| `of-hours(n)` | `Duration` of n hours. |
| `of-days(n)` | `Duration` of n days. |
| `duration-ms(d)` | Milliseconds in a duration. |
| `add(t, d)` | Instant plus duration. |
| `sub(t, d)` | Instant minus duration. |
| `diff(a, b)` | Duration from `b` to `a`. |
| `compare-instant(a, b)` | Order two instants. |
| `compare-duration(a, b)` | Order two durations. |
| `utc()` | Zero fixed offset. |
| `fixed-offset(mins)` | Fixed offset mins east of UTC. |
| `offset-minutes(o)` | Minutes east of UTC. |
| `to-datetime(t, o)` | Civil `DateTime` in offset `o`. |
| `from-datetime(dt)` | Instant from a civil `DateTime` and its offset. |
| `add-days(dt, n)` | Add n civil days, preserving time fields and offset. |
| `add-hours(dt, n)` | Add n hours (may roll the date), preserving the fixed offset. |
| `add-months(dt, n)` | Add n calendar months, clamping the day to the target month's length (leap-aware). |
| `day-of-week(dt)` | ISO-8601 weekday, `1` = Monday … `7` = Sunday. |
| `start-of-day(dt)` | Same date and offset with time fields zeroed. |
| `format(t, o)` | Emit `YYYY-MM-DDTHH:MM:SS.mmm` followed by `Z` or `±HH:MM`. |
| `parse(s)` | `Result Instant TimeError`; accepts only the grammar below. |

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

| Name | |
| --- | --- |
| `is-absolute` / `is-relative` | Leading `/` or not. |
| `join(segment, path)` | Join; absolute `segment` replaces `path`. |
| `dirname` / `basename` / `extname` | Split components. |
| `normalize` | Resolve `.` / `..` (no symlinks). |
| `split` | Path segments as a list. |
| `Url` | `record Url { scheme, userinfo, host, path, query, fragment }`. |
| `parse-url` / `build-url` | `scheme://[userinfo@]host/path?query#fragment`. The authority splits at its last `@`; host keeps `[IPv6]` brackets and any `:port`. Missing parts are `""`; `build-url` omits empty userinfo, query and fragment markers. |
| `PercentPolicy` | `Component` leaves only RFC 3986 unreserved bytes (`A-Za-z0-9-._~`); `FullUrl` also leaves the reserved delimiters `:/?#[]@!$&'()*+,;=`. |
| `percent-encode(policy, s)` | Byte-wise uppercase `%XX`; `%` and every byte >= 0x80 always encode. |
| `percent-decode(policy, s)` | Total decode. Lowercase hex is accepted; malformed or truncated `%` stays literal. `FullUrl` decodes only escapes whose byte is not a reserved delimiter, so `%2F` stays `%2F`. |
| `query-params(query)` | Ordered `List (Str * Str)` pairs. An optional leading `?` is allowed; split on `&`, empty pieces are skipped, each pair splits at its first `=` (no `=` gives `""`), `+` decodes to a space, and keys and values use `Component` percent-decoding. Empty input yields `[]`. |
| `with-query(params, url)` | Replace the query, keeping any `#fragment`. Keys and values use `Component` encoding, pairs join with `&` and `=`; an empty list omits `?`. Scheme, authority and path are unchanged, and it is total without parsing a URL. |

## Json

`import std/json`

| Name | |
| --- | --- |
| `Json` | `JsonNull`, `JsonBool`, `JsonInt`, `JsonFloat`, `JsonStr`, `JsonArray`, `JsonObject`. |
| `JsonPos` | `JsonPos(offset, line, column)`: 0-based byte offset, 1-based byte line and column. |
| `JsonError` | `UnexpectedEnd`, `UnexpectedChar`, `BadEscape`, `BadNumber`, `TrailingJunk`, `Expected`, `UnsupportedFloat`; decoder errors carry `JsonPos`. |
| `encode(v)` | `Result Str JsonError`. Compact JSON text with object keys sorted; finite floats use `Float.to-str`, non-finite floats (`nan`, `inf`, `-inf`) return `Err(UnsupportedFloat)`. |
| `encode-pretty(v)` | `Result Str JsonError`. Same rules as `encode`, two spaces per depth level, empty arrays/objects stay `[]` and `{}`. |
| `decode(s)` | `Result Json JsonError`. Strict RFC 8259; integer tokens that fit `Int` are `JsonInt`; fractions, exponents, and overflowing integers are `JsonFloat` via `Float.from-str`; malformed tokens and overflow to infinity are `BadNumber`. |
| `error-message(e)` | `Str`. Formats `line L, column C (byte O): <detail>`, naming the expected token or number grammar; `UnsupportedFloat` names `nan`, `inf`, `-inf`. |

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

| Function | |
| --- | --- |
| `spawn(argv)` | Run a program. `Result SpawnStatus SpawnError`. |
| `spawn-capture(argv, stdin)` | Run it and collect stdout and stderr. |
| `spawn-capture-timeout(argv, stdin, timeout)` | Like `spawn-capture`, but kill the child and return `Err(TimedOut)` when it outlives `timeout` milliseconds. A non-positive timeout means no deadline. |
| `status-exit-code(s)` | `Exited(n)` as `n`, `Signalled(n)` as `128 + n`. |

`SpawnStatus` is `Exited` or `Signalled`. `SpawnOutput` holds the status and the two captured strings. `SpawnError` includes `TimedOut`; `mn test --timeout` uses this per-case deadline seam.

## Sys

`import std/sys`

| Function | |
| --- | --- |
| `exit(code)` | End the process with `code`. |
| `arg-count()` | How many arguments the program received. |
| `arg(i)` | Argument `i`. |
| `getenv(name)` | An environment variable, or `None`. |

## Task

`import std/task as Task`

Cooperative single-mutator tasks. There is no public park/wake — suspension
happens inside join, yield, mailbox receive, and (later) parkable I/O.

| Name | |
| --- | --- |
| `Cancelled` | Unit error from a cancelled join. |
| `JoinTimeout` | Outer error from `join-timeout` (child keeps running). |
| `Task a` | Opaque handle (`Tid` constructor); phantom result type `a`. |
| `Scope` | `Ref (List Int)` of child ids for structured lifetimes. |
| `spawn(thunk)` | Start a zero-argument thunk; returns `Task a`. |
| `spawn-in(scope, thunk)` | Spawn and register the child on `scope`. |
| `join(t)` | `Result a Cancelled` — wait until done or cancelled. |
| `join-timeout(t, ms)` | `Result (Result a Cancelled) JoinTimeout` — relative deadline; does not cancel the child. |
| `sleep-ms(ms)` | `Result Unit Cancelled` — real timer natively; virtual clock in the interpreter. |
| `yield()` | Cooperative yield (may suspend). |
| `cancel(t)` | Request cancellation. |
| `release(t)` | Spend a task handle; retire the record once terminal and active joiners drain. A live handle is cancelled and orphaned. |
| `prune(scope)` | Release and drop terminal children from `scope`; live children stay registered. Call each iteration of long-lived accept loops. |
| `scope(body)` | Run `body(scope)`; on exit cancel and join children, then release them and clear the scope. |
| `id(t)` | Debug task id (`Int`); not a wake handle. |
| `self()` | Current task id. |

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

| Name | |
| --- | --- |
| `ActorError` | `ActorCancelled` \| `ActorDead` \| `ActorTimeout`. |
| `Mailbox a` | Two-list queue; receive + space wait cells; **bounded** (default 1024). |
| `mailbox-new()` / `mailbox-new-bounded(n)` | Empty live mailbox. |
| `send(mb, msg)` | Enqueue; **parks when full**; `Err` on cancel/death. |
| `send-timeout(mb, msg, ms)` | Like `send`; `Err(ActorTimeout)` if still full after `ms`; nothing enqueued. |
| `receive(mb)` | Dequeue or wait; `Err` on cancel/death (no lost message on cancel). |
| `receive-timeout(mb, ms)` | Like `receive`; `Err(ActorTimeout)` leaves the queue unchanged. |
| `close(mb)` | Mark dead; wake **every** parked receiver and blocked sender (`notify-all`). Each sees `Err(ActorDead)` once. Idempotent. |
| `Pid a` | Actor identity (mailbox + task id + nursery scope + pending reply hooks). |
| `spawn` / `spawn-in` | Task + mailbox; body runs the receive loop. |
| `cast(pid, msg)` | Send to an actor. |
| `Ask[req, res]` | Envelope for typed request/response. |
| `call(pid, req)` | Reply mailbox + park; protocols need no reply Pid fields. See failure semantics below. |
| `serve` / `serve-state` | Request/response server helpers (and `*-in` for scopes). |
| `cancel` / `join` / `id` | Lifecycle; cancel closes pending replies then escalates the nursery. |
| `register` / `whereis` | Process-local name → Pid (honor-system typing). |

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

| Name | |
| --- | --- |
| `ChildSpec` / `Restart` / `Strategy` | Permanent / transient / temporary; one-for-one. |
| `start-children(specs)` | Start each child once; return Pids. |
| `stop-children(pids)` | Cancel each Pid. |
| `restart-child(spec)` | Start one child again. |
| `supervise(specs)` | One-for-one watchers (scaffolding); prefer start/stop for explicit lifecycle. |
| `should-restart(policy, cancelled)` | Permanent always; Transient on cancel; Temporary never. |

## Net

`import std/net as Net`

Parkable TCP/UDP and OpenSSL TLS. **Native only:** under `mn inter`, every
`Result`-returning call returns `Err(Unsupported)` (tag 36); `close` /
`udp-close` / `tls-close` are inert no-ops. There is no virtual network.

| Name | |
| --- | --- |
| `listen` / `accept` / `connect` / `read` / `write` / `close` | TCP (unbounded park). `listen(0)` binds an ephemeral port. |
| `local-port(fd)` | Bound TCP port via `getsockname` (for ephemeral listeners). |
| `accept-timeout` / `connect-timeout` / `read-timeout` / `write-timeout` | Relative ms; `Err(Timeout)`; on timeout the fd stays open and usable (connect closes the half-open socket). |
| `with-connection(fd, body)` | `defer` close around `body`. |
| `udp-bind` / `udp-send` / `udp-recv` / `udp-close` | UDP. |
| `tls-client(fd, host)` / `tls-client-timeout` | Verified client: system trust store (+ optional `MENARD_TLS_CA_FILE`), hostname check, SNI. |
| `tls-client-insecure` / `tls-client-insecure-timeout` | **Development only** — skips peer verification; still sends SNI. |
| `tls-server` / `tls-read` / `tls-write` / `tls-close` | TLS over a TCP fd (cooperative park). Bad cert/key path → `NotFound` / `InvalidPath`. |
| `tls-*-timeout` | Relative-ms TLS handshake / I/O. |
| `with-tls(id, body)` | `defer` tls-close. |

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

| Name | |
| --- | --- |
| `Request` / `Response` / `Method` / `HttpError` / `Limits` / `ServerConfig` | Core types. `HttpError` includes `BadRequest`, `HeaderLimit`, `BodyLimit`, `Incomplete`, `Closed`, `NetErr`. `ServerConfig` carries `conn-ms`, `limits`, `max-connections`. |
| `default-limits()` | 8 KiB / 64 KiB / 100 headers / 8 MiB. |
| `default-max-connections()` | `128` active connections per server. |
| `default-server-config()` | 30s deadline + default `Limits` + 128 connections. |
| `read-request` / `read-request-timeout` / `read-request-timeout-limits` | Per-connection request read (default or explicit relative-ms deadline + `Limits`). |
| `write-response` | Per-connection response write. |
| `serve-config` / `serve-on-config` | Admission-gated accept loop under `Task.scope` (port or already-bound listener + `ServerConfig`). |
| `serve` / `serve-timeout` / `serve-timeout-limits` / `serve-on` | Accept loop under `Task.scope`; delegate with `default-server-config()` / default max-connections. |
| `request` / `request-timeout` / `request-timeout-limits` | One-shot client (default or explicit deadline). |
| `Rest.ok-json` / `not-found` / `path-segments` / `json-body` | REST helpers. |

## Console

`import std/console`

| Function | |
| --- | --- |
| `tty-color(fd)` | Whether color should be used on `fd`. |
| `paint(on, code, s)` | Wrap `s` in an ANSI code when `on` is true. |

## Cli

`import std/cli`

Parsing an argument list that the program already holds.

| Name | |
| --- | --- |
| `Flag(name, takes-value)` | A flag, and whether the next word is its value. |
| `has-flag(args, name)` | Whether `name` occurs. |
| `flag-value(args, name)` | The word after `name`, or `""`. |
| `positionals(args, flags)` | The words that are not flags. |
| `positional(args, flags, index)` | One of those words. |
| `args-after(args)` | The words after the first `--`. |

## Test

`import std/test`

Used by `./mn test`. A `*.test.mnd` file is a test file, and so is any other `.mnd` file whose source contains `@test` or `@test-native`. The command-line flags (`--filter`, `--list`, `--failed`, `--json`, `--timeout`, `--seed`, `--shuffle`, `--native-only`, `--verbose`, `--show-output`, `--quiet`, and `--clean`) are documented in [guide.md Tests](guide.md#tests). A `@test-native` case is reported as `skipped` in text and JSON by default and runs only under `--native-only`; a bare `@test-native` marker is skipped too.

| Name | |
| --- | --- |
| `Counts(passed, failed)` | How many lines passed and failed. |
| `discover(path)` | The test files under `path`. |
| `count-lines(lines)` | Pass and fail totals from a test process's stdout. |
| `summary-text(c, ms)` | The summary sentence. |
| `summary(c, ms, on)` | Write that sentence. Failures are red and passes green when `on` is true. |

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

| Name | |
| --- | --- |
| `TestResult(passed, iterations, seed, failing, message)` | Result of a generative run: whether it passed, the iterations attempted, the seed used, the failing value as `Some(show(value))` or `None`, and a human-readable message. |
| `for-all(seed, iterations, gen, prop)` | Run `prop` over values from `gen` using a fresh `Random.seed(seed)` for `iterations` draws, stopping at the first failure. Returns `TestResult`. Zero iterations passes; negative iterations panics with `"Test.for-all: negative iterations"`. A failure message is `"for-all failed at iteration i/N (seed S): V"`. The value type must be showable because the failure is recorded with `show`. |
| `default-seed()` | The fixed default run seed, `0`. |
| `run-seed()` | The runner's seed: `arg(0)` parsed with `Int.from-str`, or `default-seed()` when absent or invalid. |
| `derive-seed(run, name)` | Pure per-test seed derivation: fold the bytes of `name` with `h = (h * 131 + byte) % 1000000007`, then take the first `Rng.int` draw from `Rng.seed(run + h)`. |
| `seed(name)` | `derive-seed(run-seed(), name)`: the deterministic seed for a named test. |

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

| Function | |
| --- | --- |
| `for-all[a](base: Int, iterations: Int, gen: (Random) -> a, prop: (a) -> Bool) -> TestResult` | Run `prop` over values from `gen` using a fresh `Random.seed(seed)` for `iterations` draws, stopping at the first failure. Returns `TestResult`. |

## Sched

`import std/sched` is `@internal`: there is no stability promise, and user code
may not import it. Use [`std/task`](#task) for scheduling. The compiler, stdlib
and tests may import it; `make stability-lint` refuses imports from every other
file.
