/*
 * Float runtime intrinsics (LIB-01).
 *
 * Float values are `bytes`-layout objects: shape | f64 payload. Every
 * construction path canonicalises NaN to the LANG-03 quiet payload, so
 * equality and `compare` see one bit pattern. Str parsing accepts the
 * lexeme already validated by `stdlib/float.mnd`'s pure Menard grammar.
 */
#include "menard.h"

#include <math.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

#define HDR ((int64_t)sizeof(void *))
#define TAG_STR 10
#define TAG_FLOAT 13

/* Bytes: the f64 payload is not a Menard pointer. */
static MnShape shape_float = {.tag = TAG_FLOAT, .nbytes = 16, .layout = MN_LAYOUT_BYTES};

/* Quiet NaN canonical bits (LANG-03). */
#define MN_CANON_NAN_BITS UINT64_C(0x7FF8000000000000)

static double canonical_float(double d) {
  uint64_t bits = 0;
  memcpy(&bits, &d, sizeof(bits));
  if ((bits & UINT64_C(0x7FF0000000000000)) == UINT64_C(0x7FF0000000000000) &&
      (bits & UINT64_C(0x000FFFFFFFFFFFFF)) != 0) {
    bits = MN_CANON_NAN_BITS;
    memcpy(&d, &bits, sizeof(d));
  }
  return d;
}

static MnWord box_float(double d) {
  d = canonical_float(d);
  MnWord *obj = (MnWord *)mn_alloc(16, &shape_float);
  memcpy(&obj[1], &d, sizeof(d));
  return (MnWord)obj;
}

static double unbox_float(MnWord w) {
  double d = 0;
  if (!mn_is_immediate(w)) {
    memcpy(&d, &((MnWord *)(uintptr_t)w)[1], sizeof(d));
  }
  return d;
}

static int64_t str_len(MnWord s) {
  return (int64_t)((MnWord *)(uintptr_t)s)[1];
}

static const uint8_t *str_bytes(MnWord s) {
  return (const uint8_t *)(((MnWord *)(uintptr_t)s) + 2);
}

/* Strict decimal conversion is validated in Menard; this performs the
 * correctly-rounded parse. `nan`, `inf`, and `-inf` are passed through. */
MnWord mn_float_parse(MnWord s) {
  int64_t len = str_len(s);
  if (len < 0) {
    mn_panic("mn_float_parse: negative length");
  }
  char *tmp = (char *)malloc((size_t)len + 1);
  if (tmp == NULL) {
    mn_panic("mn_float_parse: out of memory");
  }
  if (len > 0) {
    memcpy(tmp, str_bytes(s), (size_t)len);
  }
  tmp[len] = 0;
  double d;
  if (len == 3 && memcmp(tmp, "nan", 3) == 0) {
    d = NAN;
  } else if (len == 3 && memcmp(tmp, "inf", 3) == 0) {
    d = INFINITY;
  } else if (len == 4 && memcmp(tmp, "-inf", 4) == 0) {
    d = -INFINITY;
  } else {
    char *end = NULL;
    d = strtod(tmp, &end);
  }
  free(tmp);
  return box_float(d);
}

MnWord mn_float_is_nan(MnWord f) {
  return isnan(unbox_float(f)) ? MN_TRUE : MN_FALSE;
}

MnWord mn_float_is_infinite(MnWord f) {
  return isinf(unbox_float(f)) ? MN_TRUE : MN_FALSE;
}

MnWord mn_float_to_int_trunc(MnWord f) {
  double d = unbox_float(f);
  if (!(d >= -4611686018427387904.0 && d < 4611686018427387904.0)) {
    mn_panic("mn_float_to_int_trunc: out of range");
  }
  return mn_int_to_word((int64_t)d);
}

MnWord mn_float_sqrt(MnWord f) { return box_float(sqrt(unbox_float(f))); }

MnWord mn_float_floor(MnWord f) { return box_float(floor(unbox_float(f))); }

MnWord mn_float_ceil(MnWord f) { return box_float(ceil(unbox_float(f))); }

MnWord mn_float_round(MnWord f) { return box_float(round(unbox_float(f))); }

MnWord mn_float_trunc(MnWord f) { return box_float(trunc(unbox_float(f))); }
