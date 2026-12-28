/*
 * Menard runtime — C11, phase 2/3.
 *
 * Every Menard value occupies one 64-bit word (spec §2.2): a tagged
 * immediate (odd) or a pointer to a heap or static object (even, 8-byte
 * aligned). `MnWord` is that word.
 *
 * Phase 4 collector: a copying nursery plus a mark-sweep old space.
 * `mn_alloc` may move heap objects. Static objects (shape location
 * `MN_LOC_STATIC`) never move. Roots live on the shadow stack
 * (`mn_root_push` / `mn_root_pop`); see spec §4.3 and §4.4.
 */
#ifndef MENARD_RUNTIME_H
#define MENARD_RUNTIME_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/* One 64-bit machine word: an immediate or a pointer, per spec §2.2. */
typedef uint64_t MnWord;

/*
 * The empty word — 0. Not a reference to anything; the only even word that
 * is not the address of an object or a function (spec §2.2, "the empty
 * word"). `mn_alloc` zeroes every body it hands out, so an unwritten slot
 * always reads as this — after the shape header is written.
 */
#define MN_EMPTY ((MnWord)0)

/*
 * Layout kinds (spec §2.2.1): how the collector would read the object.
 * Phase 3 stores these in shape descriptors; the collector itself is
 * Phase 4.
 */
#define MN_LAYOUT_ORDINARY 0
#define MN_LAYOUT_CLOSURE 1
#define MN_LAYOUT_BYTES 2

/* Location is a second axis from layout (spec §2.2.1). Omitted
 * designated-initializer fields stay 0, i.e. heap. */
#define MN_LOC_HEAP 0
#define MN_LOC_STATIC 1

/*
 * Static shape descriptor — one per constructor (spec §2.2.1). The
 * object's first word is a pointer to one of these. Static objects are
 * leaves: not marked, not swept, not moved.
 */
/* Shape descriptors travel in object headers, which the collector's
 * shape_ok/verifier require to be 8-byte aligned. Four int32 fields are
 * only 4-byte aligned by default, so force 8-byte alignment. */
typedef struct MnShape {
  _Alignas(8) int32_t tag; /* constructor tag id */
  int32_t nbytes;          /* total object size including the header word */
  int32_t layout;          /* MN_LAYOUT_ORDINARY / CLOSURE / BYTES */
  int32_t location;        /* MN_LOC_HEAP / MN_LOC_STATIC */
} MnShape;
_Static_assert(_Alignof(MnShape) == 8, "MnShape must be 8-byte aligned");

/* Header-only nullary. The runtime exports one of each builtin that
 * user code can name, so a literal and a runtime return are one word. */
typedef struct MnNullary {
  MnShape *shape;
} MnNullary;

extern MnNullary mn_static_nil;
extern MnNullary mn_static_none;
extern MnNullary mn_static_not_found;
extern MnNullary mn_static_permission;
extern MnNullary mn_static_exists;
extern MnNullary mn_static_is_a_directory;
extern MnNullary mn_static_not_a_directory;
extern MnNullary mn_static_invalid_path;
extern MnNullary mn_static_too_large;
extern MnNullary mn_static_timeout;
extern MnNullary mn_static_tls_verify_failed;
extern MnNullary mn_static_unsupported;
extern MnNullary mn_static_tls_handshake_failed;
extern MnNullary mn_static_not_executable;
extern MnNullary mn_static_invalid_argument;
extern MnNullary mn_static_too_many_arguments;

/*
 * `Int` is 63-bit signed, tagged in the low bit: t(v) = (v << 1) | 1, held
 * in an `i64` (spec §2.2, "why Int is 63 bits"). `+` and `-` are exact on
 * the tagged form directly; multiply, divide and shift must untag, operate
 * on the native width, and retag — see the spec's arithmetic rules. These
 * two functions are the tag/untag primitives only.
 */
static inline MnWord mn_int_to_word(int64_t v) {
  return (MnWord)(((uint64_t)v << 1) | (uint64_t)1);
}

static inline int64_t mn_word_to_int(MnWord w) {
  /* Arithmetic right shift on the signed reinterpretation sign-extends,
   * recovering the original 63-bit value. */
  return ((int64_t)w) >> 1;
}

/*
 * Bool / Unit immediates (spec §2.2: tagged immediates; bit patterns left
 * unspecified). Int already occupies every odd residue via t(v)=(v<<1)|1,
 * so Bool/Unit share the OCaml-style type-erased encodings:
 *   false = t(0) = 1, true = t(1) = 3, Unit = t(0) = 1.
 * The type system keeps them apart; the host never models tags.
 */
#define MN_FALSE ((MnWord)1)
#define MN_TRUE ((MnWord)3)
#define MN_UNIT ((MnWord)1)

/* Odd => immediate (spec invariant 1); even => pointer (invariant 2). */
static inline int mn_is_immediate(MnWord w) {
  return (int)(w & (MnWord)1);
}

/*
 * mn_alloc — allocate `size` bytes, 8-byte aligned, zeroed, then store
 * `shape` at offset 0.
 *
 * `size` includes the header word (8 bytes) plus the payload. The
 * returned pointer is the object itself (even, 8-byte aligned) — slot 0
 * holds the shape pointer; payload slots begin at offset 8.
 *
 * Panics (does not return NULL) if `size` is negative or smaller than
 * one header word, or if the heap cannot grow. May collect, and may
 * move every heap object reachable from the shadow stack.
 */
void *mn_alloc(int64_t size, void *shape);

/*
 * mn_realloc — replace a `bytes` payload. The payload may move; the
 * holder stores the returned pointer and never an interior one. `old`
 * is the payload pointer previously returned (or NULL).
 */
void *mn_realloc(void *old_payload, int64_t size);

/* Stop-the-world collection entry points (spec §4.4). */
void mn_gc_collect(void);
void mn_gc_stats(void);

/*
 * Write `value` into `slot` of heap object `holder`. If `holder` is in
 * old space and `value` points into the nursery, record `holder` in the
 * remembered set so a minor collection can find the pointer without
 * scanning old space.
 */
void mn_gc_store(void *holder, MnWord *slot, MnWord value);

/*
 * Shadow stack (spec §4.4). `mn_root_push` writes the empty word into
 * `slot`, then pushes the slot's address. The mutator stores the real
 * word afterwards. `mn_root_pop` pops one slot.
 *
 * `mn_root_keep` / `mn_root_get` are the lowering ABI: keep a word in a
 * fresh slot and return a tagged index; get reloads the (possibly
 * moved) word. `mn_root_save` / `mn_root_restore` bracket loops and
 * calls so `recur` can pop before it jumps.
 */
void mn_root_push(void *slot);
void mn_root_pop(void);
MnWord mn_root_push_word(MnWord slot_bits);
MnWord mn_root_keep(MnWord value);
MnWord mn_root_get(MnWord index_tagged);
MnWord mn_root_save(void);
MnWord mn_root_restore(MnWord depth_tagged);

/* Load the shape pointer stored at offset 0 of an object. */
static inline MnShape *mn_obj_shape(void *ptr) {
  return *(MnShape **)ptr;
}

/*
 * mn_panic — the runtime's terminal failure path. Writes `message` to fd 2
 * (spec §2.16: flush stderr before panic) and terminates the process.
 * Never returns.
 */
_Noreturn void mn_panic(const char *message);

/*
 * Menard call stack for panics. The compiler pushes the caller's file and
 * line before each call and pops after it returns. `mn_panic_at` prints
 * `file:line: panic: message` and then those frames, innermost caller first.
 */
void mn_trace_push(const char *file, int64_t line);
void mn_trace_pop(void);
_Noreturn void mn_panic_at(const char *file, int64_t line, const char *message);

/*
 * mn_write_stdout — write `n` raw bytes to fd 1 (`runtime/src/print.c`).
 * fd 1 carries only the compiled program's own output (spec §2.16) —
 * never a panic message, which always goes through `mn_panic` to fd 2
 * instead.
 */
void mn_write_stdout(const uint8_t *p, size_t n);

/*
 * mn_write_stderr — write `n` raw bytes to fd 2 (`runtime/src/print.c`),
 * mirroring `mn_write_stdout`'s fd-1 loop exactly.
 */
void mn_write_stderr(const uint8_t *p, size_t n);

/*
 * mn_print_i64 — write `v`'s decimal representation (no trailing
 * newline) to fd 1 via `mn_write_stdout`.
 */
void mn_print_i64(int64_t v);

/* Same stack as `mn_root_push` / `mn_root_pop`. */
void mn_shadow_push(void *slot);
void mn_shadow_pop(void);

/*
 * Builtin List / Maybe / Result constructors and match helpers
 * (`runtime/src/variants.c`, Phase 3 slice C). All values are MnWord.
 */
MnWord mn_nil(void);
MnWord mn_cons(MnWord head, MnWord tail);
MnWord mn_none(void);
MnWord mn_some(MnWord x);
MnWord mn_ok(MnWord x);
MnWord mn_err(MnWord e);
int64_t mn_tag(MnWord obj);
MnWord mn_slot(MnWord obj, int64_t i);
/* User nominals (slice H): allocate + fill ordinary heap objects. */
MnWord mn_new(int64_t tag, int64_t nslots);
MnWord mn_set_slot(MnWord obj, int64_t i, MnWord v);

/* Str / StringBuffer / Ref (`runtime/src/str.c`, Phase 3 slice D). */
MnWord mn_str_new(int64_t ptr_bits, int64_t len);
MnWord mn_str_concat(MnWord a, MnWord b);
MnWord mn_str_byte_length(MnWord s);
MnWord mn_str_byte(MnWord s, MnWord i_tagged);
MnWord mn_str_slice(MnWord s, MnWord start_t, MnWord end_t);
MnWord mn_char_to_str(MnWord c);
/* LIB-03: Char scalar code point conversion. */
MnWord mn_char_code(MnWord c);
MnWord mn_char_from_code(MnWord n);
void mn_print_str(MnWord s);
/* Write all bytes to a tagged Int descriptor; returns Result Unit IoError. */
MnWord mn_write(MnWord fd_tagged, MnWord s);
MnWord mn_ref_new(MnWord v);
MnWord mn_ref_deref(MnWord r);
MnWord mn_ref_set(MnWord r, MnWord v);
MnWord mn_sb_new(void);
MnWord mn_sb_length(MnWord sb);
MnWord mn_sb_append(MnWord sb, MnWord s);
MnWord mn_sb_append_byte(MnWord sb, MnWord b_tagged);
MnWord mn_sb_take_str(MnWord sb);
MnWord mn_sb_clear(MnWord sb);
MnWord mn_sb_to_str(MnWord sb);
/*
 * Module slots. A non-integer top-level `let` is evaluated once from the
 * module init and stored here; other functions load it by the same key.
 * The key is the bytes of an immortal string global (pointer bits + length),
 * the same shape `mn_str_new` takes. `mn_slot_get` panics if the key was
 * never stored. The value word is a GC root for the life of the process.
 */
MnWord mn_slot_get(int64_t key_ptr_bits, int64_t len);
MnWord mn_slot_set(int64_t key_ptr_bits, int64_t len, MnWord value);

/* Canonical Float text (LANG-02). Writes into buf; returns length, or -1. */
int mn_format_float(double d, char *buf, size_t n);

/* Canonical Char text (LANG-10). Writes a character literal; returns length, or -1. */
int mn_format_char(int64_t cp, char *buf, size_t n);

/* Typed Char show — character literal spelling (LANG-10). */
MnWord mn_show_char(MnWord c);

/* Loose `show` for diagnostics (Phase 3 slice H) — Int decimal or #<obj>. */
MnWord mn_show(MnWord v);
MnWord mn_float_from_str(int64_t ptr_bits, int64_t len);
MnWord mn_fadd(MnWord a, MnWord b);
MnWord mn_fsub(MnWord a, MnWord b);
MnWord mn_fmul(MnWord a, MnWord b);
MnWord mn_fdiv(MnWord a, MnWord b);

/* Float intrinsics (LIB-01): strict decimal parse, predicates, cast, math. */
MnWord mn_float_parse(MnWord s);
MnWord mn_float_is_nan(MnWord f);
MnWord mn_float_is_infinite(MnWord f);
MnWord mn_float_to_int_trunc(MnWord f);
MnWord mn_float_sqrt(MnWord f);
MnWord mn_float_floor(MnWord f);
MnWord mn_float_ceil(MnWord f);
MnWord mn_float_round(MnWord f);
MnWord mn_float_trunc(MnWord f);
/* `(dump v)` is a diagnostic builtin. The fixed-point emit never calls it;
 * a Unit no-op keeps the call lowerable without an AST printer. */
MnWord mn_dump(MnWord v);

/* Value-directed equality and ordering (`runtime/src/equal.c`). */
MnWord mn_equal(MnWord a, MnWord b);   /* → Bool */
MnWord mn_compare(MnWord a, MnWord b); /* → Int, <0 / 0 / >0 */

/* Persistent Map (`runtime/src/map.c`, Phase 3 slice F). */
MnWord mn_map_new(void);
MnWord mn_map_set(MnWord m, MnWord k, MnWord v);
MnWord mn_map_get(MnWord m, MnWord k); /* → (Maybe v) as Some/None */
MnWord mn_map_has(MnWord m, MnWord k); /* → Bool */
MnWord mn_map_size(MnWord m);          /* → Int */
MnWord mn_map_keys(MnWord m);          /* → List k, in key order */

/* Heap closures (`runtime/src/closure.c`, Phase 3 slice E). */
MnWord mn_env_0(void);
MnWord mn_env_1(MnWord a);
MnWord mn_env_new(MnWord n_tagged);
MnWord mn_env_set(MnWord env, MnWord i_tagged, MnWord v);
MnWord mn_env_get(MnWord env, MnWord i_tagged);
MnWord mn_closure_new(MnWord code_bits, MnWord env);
MnWord mn_closure_bare(MnWord code_bits); /* top-level fn as value; apply without env */
MnWord mn_ctor_closure(MnWord tag_raw, MnWord arity_raw); /* constructor as Fn value */
MnWord mn_apply_0(MnWord clo);
MnWord mn_apply_1(MnWord clo, MnWord a0);
MnWord mn_apply_2(MnWord clo, MnWord a0, MnWord a1);
MnWord mn_apply_3(MnWord clo, MnWord a0, MnWord a1, MnWord a2);
MnWord mn_apply_4(MnWord clo, MnWord a0, MnWord a1, MnWord a2, MnWord a3);
MnWord mn_apply_5(MnWord clo, MnWord a0, MnWord a1, MnWord a2, MnWord a3, MnWord a4);
MnWord mn_apply_6(MnWord clo, MnWord a0, MnWord a1, MnWord a2, MnWord a3, MnWord a4, MnWord a5);
MnWord mn_apply_7(MnWord clo, MnWord a0, MnWord a1, MnWord a2, MnWord a3, MnWord a4, MnWord a5, MnWord a6);
MnWord mn_apply_8(MnWord clo, MnWord a0, MnWord a1, MnWord a2, MnWord a3, MnWord a4, MnWord a5, MnWord a6, MnWord a7);

/*
 * Tier-0 I/O (`runtime/src/io.c`, Phase 3 slice G). Emitted `@main` is
 * `i32(i32 argc, ptr argv)` and must call `mn_init` before any of the
 * arg / file helpers. `mn_init` drops the process name, so `(arg 0)` is
 * the first user argument. `mn_read_file` / `mn_write_file` return
 * `(Result … IoError)` via `mn_ok` / `mn_err`.
 */
void mn_init(int argc, char **argv);
MnWord mn_arg_count(void);
MnWord mn_arg(MnWord i_tagged); /* → Str; panics if out of range */
MnWord mn_read_file(MnWord path_str); /* → (Result Str IoError) */
MnWord mn_read_line(MnWord fd_tagged); /* → (Result Str IoError); line keeps \n, EOF is "" */
MnWord mn_write_file(MnWord path_str, MnWord content_str); /* → (Result Unit IoError) */
_Noreturn void mn_exit(MnWord code_tagged);
/* `(spawn argv)` — posix_spawn, inherited stdio and cwd, no PATH search.
 * → (Result SpawnStatus IoError). Exited tag 30, Signalled tag 31. */
MnWord mn_spawn(MnWord argv_list);
/* `(spawn-capture argv stdin)` — same argv rules, pipes for stdin/stdout/stderr.
 * → (Result SpawnOutput SpawnError). SpawnOutput tag 32. A bare command
 * name is `./name`. */
MnWord mn_spawn_capture(MnWord argv_list, MnWord stdin_str);
/* `(spawn-capture-timeout argv stdin ms)` — like `mn_spawn_capture`, plus a
 * relative deadline in milliseconds. `ms <= 0` means no deadline. On expiry
 * the child is killed and the result is `Err(Timeout)` (IoError tag 28). */
MnWord mn_spawn_capture_timeout(MnWord argv_list, MnWord stdin_str, MnWord timeout_ms);
MnWord mn_getenv(MnWord name);                 /* → (Maybe Str) */
MnWord mn_exists(MnWord path_str);             /* → Bool */
MnWord mn_rename(MnWord from_str, MnWord to_str); /* → (Result Unit IoError) */
/* Cache and diagnostics seam. Paths are Menard strings. mtime is
 * milliseconds since the epoch, or 0 when the path is missing. */
MnWord mn_isatty(MnWord fd_tagged);            /* → Bool */
MnWord mn_mtime(MnWord path_str);              /* → Int */
MnWord mn_cwd(void);                           /* → Str */
MnWord mn_ensure_dir(MnWord path_str);         /* → Bool; mkdir -p */
MnWord mn_list_dir(MnWord path_str);           /* → Result Str IoError */
MnWord mn_realpath(MnWord path_str);           /* → Str; empty on failure */
MnWord mn_now_ms(void);                        /* → Int */
MnWord mn_mono_ms(void);                       /* → Int; CLOCK_MONOTONIC */
MnWord mn_remove(MnWord path_str);             /* → Bool */
MnWord mn_is_dir(MnWord path_str);             /* → Bool */

/*
 * Internal task runtime (Build D) — Runtime ABI, not Platform API.
 * Platform façade: stdlib/task.mnd. Harness / wait cells: stdlib/sched.mnd.
 */
MnWord mn_task_spawn(MnWord closure0);         /* → Int task id */
MnWord mn_task_self(void);                     /* → Int */
MnWord mn_task_suspend_for_test(void);         /* → Unit; synthetic park */
MnWord mn_task_resume(MnWord id_tagged);       /* → Unit; internal enqueue */
MnWord mn_task_join(MnWord id_tagged);         /* → Result a Unit (Err = cancelled) */
MnWord mn_task_join_timeout(MnWord id_tagged, MnWord ms_tagged);
/* → Result (Result a Unit) Unit; outer Err = Timeout, inner Err = cancelled */
MnWord mn_task_cancel(MnWord id_tagged);       /* → Unit */
MnWord mn_task_yield(void);                    /* → Unit; cooperative */
MnWord mn_task_wait_new(void);                 /* → Int wait-cell id */
MnWord mn_task_wait(MnWord cell_tagged);       /* → Result Unit Unit (Err = cancelled) */
MnWord mn_task_wait_until(MnWord cell_tagged, MnWord deadline_mono);
/* → Result Unit Int; Err(0)=cancel, Err(1)=timeout */
MnWord mn_task_sleep_ms(MnWord ms_tagged);     /* → Result Unit Unit (Err = cancelled) */
MnWord mn_task_notify(MnWord cell_tagged);     /* → Unit; wake ≤1 waiter; sticky */
MnWord mn_task_notify_all(MnWord cell_tagged); /* → Unit; close cell; wake every waiter */
/* Lifetime seam (CONC-15): stable status 0=runnable 1=running 2=suspended
 * 3=done 4=cancelled; count kind 0=records 1=exec resources 2=wait cells
 * 3=active timers. IDs are monotonic and never reused. */
MnWord mn_task_release(MnWord id_tagged);       /* → Unit; spend handle / retire */
MnWord mn_task_status(MnWord id_tagged);        /* → Int; -1 when unknown/retired */
MnWord mn_task_cell_release(MnWord cell_tagged);/* → Unit; owner release */
MnWord mn_task_count(MnWord kind_tagged);       /* → Int; scheduler live count */
/* Type-erased process dictionary (Build E registry); honor-system get typing. */
MnWord mn_task_dict_set(MnWord key_str, MnWord value); /* → Unit */
MnWord mn_task_dict_get(MnWord key_str);               /* → Maybe a */

/* Block-scoped defer (Build F). Push a zero-arg cleanup closure; enter/leave
 * nest with `do` blocks. leave runs LIFO for the current depth. Cancel runs
 * all remaining cleanups before the task finishes. */
MnWord mn_task_defer_enter(void);              /* → Unit */
MnWord mn_task_defer_push(MnWord clo0);        /* → Unit; clo: () -> Unit */
MnWord mn_task_defer_leave(void);              /* → Unit */

/* Parkable TCP/UDP (Build F). Interpreter unbound. */
MnWord mn_tcp_listen(MnWord port_tagged);      /* → Result Int IoError */
MnWord mn_tcp_listen_host(MnWord host_str, MnWord port_tagged); /* → Result Int IoError; exact IPv4 bind */
MnWord mn_tcp_accept(MnWord fd_tagged);        /* → Result Int IoError */
MnWord mn_tcp_accept_timeout(MnWord fd_tagged, MnWord ms_tagged);
MnWord mn_tcp_connect(MnWord host_str, MnWord port_tagged); /* → Result Int IoError */
MnWord mn_tcp_connect_timeout(MnWord host_str, MnWord port_tagged, MnWord ms_tagged);
MnWord mn_tcp_read(MnWord fd_tagged, MnWord max_tagged);    /* → Result Str IoError */
MnWord mn_tcp_read_timeout(MnWord fd_tagged, MnWord max_tagged, MnWord ms_tagged);
MnWord mn_tcp_write(MnWord fd_tagged, MnWord data);         /* → Result Unit IoError */
MnWord mn_tcp_write_timeout(MnWord fd_tagged, MnWord data, MnWord ms_tagged);
MnWord mn_tcp_close(MnWord fd_tagged);         /* → Unit */
MnWord mn_tcp_local_port(MnWord fd_tagged);    /* → Result Int IoError; getsockname */
MnWord mn_udp_bind(MnWord port_tagged);        /* → Result Int IoError */
MnWord mn_udp_send(MnWord fd_tagged, MnWord host_str, MnWord port_tagged, MnWord data);
MnWord mn_udp_recv(MnWord fd_tagged, MnWord max_tagged); /* → Result Str IoError */
MnWord mn_udp_close(MnWord fd_tagged);         /* → Unit */

/* OpenSSL TLS over an existing TCP fd (Build F / CONC-03). Handle is an Int id.
 * Verified clients take a hostname for SNI + peer checks; insecure skips verify. */
MnWord mn_tls_client(MnWord fd_tagged, MnWord host); /* → Result Int IoError */
MnWord mn_tls_client_timeout(MnWord fd_tagged, MnWord host, MnWord ms_tagged);
MnWord mn_tls_client_insecure(MnWord fd_tagged, MnWord host);
MnWord mn_tls_client_insecure_timeout(MnWord fd_tagged, MnWord host, MnWord ms_tagged);
MnWord mn_tls_server(MnWord fd_tagged, MnWord cert_path, MnWord key_path);
MnWord mn_tls_server_timeout(MnWord fd_tagged, MnWord cert_path, MnWord key_path,
                             MnWord ms_tagged);
MnWord mn_tls_read(MnWord id_tagged, MnWord max_tagged); /* → Result Str IoError */
MnWord mn_tls_read_timeout(MnWord id_tagged, MnWord max_tagged, MnWord ms_tagged);
MnWord mn_tls_write(MnWord id_tagged, MnWord data);      /* → Result Unit IoError */
MnWord mn_tls_write_timeout(MnWord id_tagged, MnWord data, MnWord ms_tagged);
MnWord mn_tls_close(MnWord id_tagged);         /* → Unit */

#ifdef __cplusplus
}
#endif

#endif /* MENARD_RUNTIME_H */
