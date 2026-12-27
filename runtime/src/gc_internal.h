/*
 * Shared by alloc.c, gc.c, and shadow.c. Not part of the Menard ABI.
 */
#ifndef MENARD_GC_INTERNAL_H
#define MENARD_GC_INTERNAL_H

#include "menard.h"

#include <stddef.h>
#include <stdint.h>

#define MN_NURSERY_BYTES ((size_t)256 * 1024)
#define MN_OLD_CHUNK_BYTES ((size_t)1024 * 1024)

/* Prefix word, immediately before the user object.
   REMEMBERED dedups the minor remembered set so a minor pause scans
   each dirty old object once, not once per store. */
#define MN_PREF_MARK ((uintptr_t)1 << 63)
#define MN_PREF_FREE ((uintptr_t)1 << 62)
#define MN_PREF_REMEMBERED ((uintptr_t)1 << 61)
#define MN_PREF_FLAGS (MN_PREF_MARK | MN_PREF_FREE | MN_PREF_REMEMBERED)

static inline uintptr_t *mn_prefix(void *obj) { return ((uintptr_t *)obj) - 1; }

static inline size_t mn_prefix_size(void *obj) {
  return (size_t)(*mn_prefix(obj) & ~MN_PREF_FLAGS);
}

void mn_heap_init(void);
int mn_ptr_in_nursery(const void *p);
int mn_ptr_in_old(const void *p);
size_t mn_nursery_cap(void);
size_t mn_nursery_used(void);
size_t mn_old_used(void);
int mn_nursery_fits(size_t user_size);
void *mn_nursery_bump(size_t user_size);
void mn_nursery_reset(void);
void *mn_old_alloc(size_t user_size);
void mn_old_clear_marks(void);
/* occupied: old-space objects not already free, including the prefix.
 * reclaimed: the unmarked subset of those, returned to the freelist. */
void mn_old_sweep(size_t *occupied, size_t *reclaimed);
void mn_old_mark(void *obj);
int mn_old_is_marked(void *obj);
int mn_old_is_free(void *obj);

/* Called by mn_alloc before the bump. May collect. */
void mn_gc_before_alloc(size_t user_size);

void mn_gc_minor(void);
void mn_gc_major(void);

/* Relocate one slot. Used by the shadow-stack walk. */
void mn_gc_relocate_slot(MnWord *slot);

typedef void (*mn_root_visit_fn)(MnWord *slot, void *ctx);
void mn_shadow_visit(mn_root_visit_fn fn, void *ctx);
void mn_slots_visit(mn_root_visit_fn fn, void *ctx);

/* Per-task shadow stacks (Build C). Opaque to most of the runtime. */
typedef struct MnShadow MnShadow;
MnShadow *mn_shadow_active(void);
void mn_shadow_set_active(MnShadow *s);
MnShadow *mn_shadow_new(void);
void mn_shadow_free(MnShadow *s);
void mn_shadow_register(MnShadow *s);
void mn_shadow_unregister(MnShadow *s);

/* Task GC roots: closure, result, and any park payload. */
void mn_task_visit_roots(mn_root_visit_fn fn, void *ctx);

/* Drive parkable socket completions (Build F). Returns # notified. */
int mn_net_poll(int timeout_ms);
/* True when at least one parkable socket waiter is registered. */
int mn_net_has_waiters(void);
/* Wake a wait cell from the net poller without nested pump (Build F). */
void mn_task_wake_io_cell(int cell_id);
void mn_task_cell_io_ref(int cell_id);
void mn_task_cell_io_unref(int cell_id);
/* Monotonic clock (ms) and timer helpers used by the task pump. */
int64_t mn_mono_now_ms(void);
void mn_timers_fire_due(void);
/* Milliseconds until the next armed timer, or -1 if none. */
int mn_timers_delay_ms(void);
/* Park until fd is ready. deadline_mono < 0 = forever.
 * Returns MN_EMPTY to retry, or Err(IoError) on cancel/timeout/fail. */
MnWord mn_park_fd(int fd, short events, int64_t deadline_mono);

int mn_gc_stress(void);
int mn_gc_verify(void);
void mn_gc_note_exit(void);

/* Record a static singleton so heap-verify can check it. */
void mn_register_static(void *obj);
void mn_register_variant_statics(void);
void mn_register_io_statics(void);
void mn_register_closure_statics(void);

#endif
