/*
 * wasm-jit-profile.c - where the time goes with the WebAssembly backend of
 * 86Box's dynamic recompiler. Only built with -DWJIT_PROFILE (a measuring
 * build: the counters cost a little on every interpreted instruction).
 *
 * Counted, per CPU mode (real, V86, 16 bit protected, 32 bit protected):
 *   - guest instructions by the path that ran them: compiled code (block->ins
 *     plus its call-outs per run, an estimate: a block left early counts in
 *     full, an unrolled loop once), or the interpreter, and then why: the
 *     block is never to be compiled, not hot yet, too many modules alive,
 *     recorded for a compile, marked as a new block, code in device memory;
 *   - blocks not compiled, by reason: the first instruction the block left
 *     to the interpreter (opcode and table), too short, a uop the backend
 *     refuses, a failed emit; weighted by the instructions they then ran;
 *   - the block cache's churn: blocks created, invalidated by writes,
 *     deleted, evicted, full resets, recompiles after a write, kept versions
 *     put back;
 *   - the hottest uncompiled blocks, with their address and reason.
 *
 * Module._wjit_profile() returns it as JSON; Module._wjit_profile_reset()
 * zeroes the counters, so that a measuring window starts clean.
 *
 * Licensed under GPLv2 or later, as 86Box itself.
 */
#if defined(__EMSCRIPTEN__) && defined(WJIT_PROFILE)

#    include <stdarg.h>
#    include <stdio.h>
#    include <stdint.h>
#    include <stdlib.h>
#    include <string.h>
#    include <emscripten.h>
#    include <86box/86box.h>
#    include "cpu.h"
#    include <86box/mem.h>

#    include "x86.h"
#    include "codegen.h"
#    include "codegen_backend.h"

uint64_t wjit_prof_ins;
uint32_t wjit_prof_first_callout;

static uint64_t prof_ins[4][WPROF_PATHS];
static uint64_t prof_runs[4][WPROF_PATHS];
static uint64_t prof_events[WPROF_EVENTS];

/* Compiled block run right after another compiled block: the transitions
   block linking would take, how many go back to the same block, and how many
   go to the block that followed it last time (a one-entry link would hit). */
static uint64_t     prof_jj, prof_jj_self, prof_jj_same;
static codeblock_t *prof_prev;

extern uint64_t wjit_prof_mmu[8];

/* reasons: open addressing on the reason code */
#    define RSN_SIZE 2048
typedef struct {
    uint32_t code; /* 0 = free */
    uint32_t blocks;   /* blocks rejected for it, during the window */
    uint64_t ins;      /* instructions those blocks then ran interpreted */
    uint64_t runs;
} rsn_t;
static rsn_t rsn[RSN_SIZE];

/* every call-out emitted, by code (not weighted): what compiled code with
   call-outs would still hand to the interpreter */
static rsn_t callouts[RSN_SIZE];

/* call-outs run by compiled code, by the first call-out of their block */
static rsn_t    dyn_callouts[RSN_SIZE];
static uint64_t prof_callout_ins[4];

/* instructions run interpreted per uncompiled block, for the hottest list */
static uint64_t blk_ins[BLOCK_SIZE];

static const char *const path_names[WPROF_PATHS] = { "jit", "nojit", "warm", "full", "recomp", "mark", "device", "other" };
static const char *const mode_names[4]           = { "real", "v86", "pm16", "pm32" };
static const char *const ev_names[WPROF_EVENTS]  = { "block_init", "invalidate", "delete", "evict", "reset",
                                                     "dirty_hit", "top_recomp", "version_back", "recompiled", "nojit_after" };

static rsn_t *
rsn_get(rsn_t *t, uint32_t code)
{
    uint32_t h = (code * 2654435761u) >> 21;

    for (int n = 0; n < RSN_SIZE; n++, h++) {
        rsn_t *r = &t[h & (RSN_SIZE - 1)];

        if (r->code == code)
            return r;
        if (!r->code) {
            r->code = code;
            return r;
        }
    }
    return NULL;
}

void
wjit_prof_callout(uint32_t code)
{
    rsn_t *r;

    if (!wjit_prof_first_callout)
        wjit_prof_first_callout = code;
    r = rsn_get(callouts, code);
    if (r)
        r->blocks++;
}

void
wjit_prof_event(int ev)
{
    prof_events[ev]++;
}

/* A block was just given its reason (codegen_backend_wasm.c) */
void
wjit_prof_rejected(codeblock_t *block)
{
    rsn_t *r = rsn_get(rsn, block->wasm_reason);

    if (r)
        r->blocks++;
    blk_ins[get_block_nr(block)] = 0;
}

void
wjit_prof_account(int path, int mode, uint64_t ins_before, codeblock_t *block, uint32_t jit_ins, uint32_t jit_callouts,
                  uint32_t jit_reason)
{
    uint64_t n;

    if (path == WPROF_JIT) {
        n = jit_ins;
        if (jit_callouts) {
            rsn_t *r = rsn_get(dyn_callouts, jit_reason ? jit_reason : 0xffffffff);

            prof_callout_ins[mode] += jit_callouts;
            if (r) {
                r->ins += jit_callouts;
                r->runs++;
            }
        }
    } else
        n = wjit_prof_ins - ins_before;
    prof_ins[mode][path] += n;
    prof_runs[mode][path]++;
    if (path == WPROF_JIT) {
        if (prof_prev) {
            prof_jj++;
            if (prof_prev == block)
                prof_jj_self++;
            if (prof_prev->wasm_prof_next == get_block_nr(block))
                prof_jj_same++;
            prof_prev->wasm_prof_next = get_block_nr(block);
        }
        prof_prev = block;
    } else
        prof_prev = NULL;
    if ((path == WPROF_NOJIT) && block) {
        rsn_t *r = rsn_get(rsn, block->wasm_reason ? block->wasm_reason : 0xffffffff);

        if (r) {
            r->ins += n;
            r->runs++;
        }
        blk_ins[get_block_nr(block)] += n;
    }
}

EMSCRIPTEN_KEEPALIVE void
wjit_profile_reset(void)
{
    memset(prof_ins, 0, sizeof(prof_ins));
    memset(prof_runs, 0, sizeof(prof_runs));
    memset(prof_events, 0, sizeof(prof_events));
    memset(rsn, 0, sizeof(rsn));
    memset(callouts, 0, sizeof(callouts));
    memset(dyn_callouts, 0, sizeof(dyn_callouts));
    memset(prof_callout_ins, 0, sizeof(prof_callout_ins));
    memset(blk_ins, 0, sizeof(blk_ins));
    memset(wjit_prof_mmu, 0, sizeof(wjit_prof_mmu));
    prof_jj = prof_jj_self = prof_jj_same = 0;
    prof_prev = NULL;
}

static int
cmp_rsn_ins(const void *a, const void *b)
{
    const rsn_t *x = a;
    const rsn_t *y = b;

    if (x->ins != y->ins)
        return (x->ins < y->ins) ? 1 : -1;
    return (x->blocks < y->blocks) ? 1 : (x->blocks > y->blocks) ? -1 : 0;
}

static int
cmp_rsn_blocks(const void *a, const void *b)
{
    const rsn_t *x = a;
    const rsn_t *y = b;

    return (x->blocks < y->blocks) ? 1 : (x->blocks > y->blocks) ? -1 : 0;
}

static int
put(char *buf, int o, int cap, const char *fmt, ...)
{
    va_list ap;
    int     n;

    if (o >= cap)
        return o;
    va_start(ap, fmt);
    n = vsnprintf(buf + o, cap - o, fmt, ap);
    va_end(ap);
    return (n < 0) ? o : ((o + n) > cap ? cap : o + n);
}

static int
put_code(char *buf, int o, int cap, uint32_t code)
{
    static const char *const tables[] = { "op", "0f", "x87", "rep", "3dnow", "?", "?", "?" };

    if (code == 0xffffffff)
        return put(buf, o, cap, "\"?\"");
    if (code == WPROF_R_SHORT)
        return put(buf, o, cap, "\"short\"");
    if (code == WPROF_R_UOP)
        return put(buf, o, cap, "\"uop\"");
    if (code == WPROF_R_FAILED)
        return put(buf, o, cap, "\"failed\"");
    if (((code >> 12) & 7) == 2)
        return put(buf, o, cap, "\"x87 %x/%02x%s\"", 0xd8 | ((code >> 8) & 7), code & 0xff, (code & 0x800) ? " h" : "");
    return put(buf, o, cap, "\"%s %02x%s%s%s\"", tables[(code >> 12) & 7], code & 0xff, (code & 0x100) ? " o32" : "",
               (code & 0x200) ? " a32" : "", (code & 0x800) ? " h" : "");
}

EMSCRIPTEN_KEEPALIVE const char *
wjit_profile(void)
{
    static char  buf[16384];
    static rsn_t sorted[RSN_SIZE];
    static uint8_t taken[BLOCK_SIZE];
    const int    cap = sizeof(buf) - 8;
    int          o   = 0;
    int          n;

    o = put(buf, o, cap, "{\"ins\":{");
    for (int m = 0; m < 4; m++) {
        o = put(buf, o, cap, "%s\"%s\":{", m ? "," : "", mode_names[m]);
        for (int p = 0; p < WPROF_PATHS; p++)
            o = put(buf, o, cap, "%s\"%s\":%.0f", p ? "," : "", path_names[p], (double) prof_ins[m][p]);
        o = put(buf, o, cap, "}");
    }
    o = put(buf, o, cap, "},\"callout_ins\":{");
    for (int m = 0; m < 4; m++)
        o = put(buf, o, cap, "%s\"%s\":%.0f", m ? "," : "", mode_names[m], (double) prof_callout_ins[m]);
    o = put(buf, o, cap, "},\"runs\":{");
    for (int m = 0; m < 4; m++) {
        o = put(buf, o, cap, "%s\"%s\":{", m ? "," : "", mode_names[m]);
        for (int p = 0; p < WPROF_PATHS; p++)
            o = put(buf, o, cap, "%s\"%s\":%.0f", p ? "," : "", path_names[p], (double) prof_runs[m][p]);
        o = put(buf, o, cap, "}");
    }
    o = put(buf, o, cap, "},\"links\":{\"jit_jit\":%.0f,\"self\":%.0f,\"same_next\":%.0f}", (double) prof_jj, (double) prof_jj_self, (double) prof_jj_same);
    o = put(buf, o, cap, ",\"mmu\":{\"flush\":%.0f,\"flush_nopc\":%.0f,\"flush_write\":%.0f,\"read_fill\":%.0f,\"read_evict\":%.0f,\"write_fill\":%.0f,\"write_evict\":%.0f,\"flush_ring3\":%.0f}",
                (double) wjit_prof_mmu[0], (double) wjit_prof_mmu[1], (double) wjit_prof_mmu[2], (double) wjit_prof_mmu[3],
                (double) wjit_prof_mmu[4], (double) wjit_prof_mmu[5], (double) wjit_prof_mmu[6], (double) wjit_prof_mmu[7]);
    o = put(buf, o, cap, ",\"events\":{");
    for (int e = 0; e < WPROF_EVENTS; e++)
        o = put(buf, o, cap, "%s\"%s\":%.0f", e ? "," : "", ev_names[e], (double) prof_events[e]);

    /* reasons, by the instructions their blocks ran */
    n = 0;
    for (int c = 0; c < RSN_SIZE; c++) {
        if (rsn[c].code)
            sorted[n++] = rsn[c];
    }
    qsort(sorted, n, sizeof(rsn_t), cmp_rsn_ins);
    o = put(buf, o, cap, "},\"reasons\":[");
    for (int c = 0; (c < n) && (c < 40); c++) {
        o = put(buf, o, cap, "%s[", c ? "," : "");
        o = put_code(buf, o, cap, sorted[c].code);
        o = put(buf, o, cap, ",%u,%.0f,%.0f]", sorted[c].blocks, (double) sorted[c].ins, (double) sorted[c].runs);
    }

    /* every call-out emitted (blocks with it, whether compiled or not) */
    n = 0;
    for (int c = 0; c < RSN_SIZE; c++) {
        if (callouts[c].code)
            sorted[n++] = callouts[c];
    }
    qsort(sorted, n, sizeof(rsn_t), cmp_rsn_blocks);
    o = put(buf, o, cap, "],\"callouts\":[");
    for (int c = 0; (c < n) && (c < 40); c++) {
        o = put(buf, o, cap, "%s[", c ? "," : "");
        o = put_code(buf, o, cap, sorted[c].code);
        o = put(buf, o, cap, ",%u]", sorted[c].blocks);
    }

    /* call-outs run by compiled code, by the first call-out of their block */
    n = 0;
    for (int c = 0; c < RSN_SIZE; c++) {
        if (dyn_callouts[c].code)
            sorted[n++] = dyn_callouts[c];
    }
    qsort(sorted, n, sizeof(rsn_t), cmp_rsn_ins);
    o = put(buf, o, cap, "],\"callouts_run\":[");
    for (int c = 0; (c < n) && (c < 30); c++) {
        o = put(buf, o, cap, "%s[", c ? "," : "");
        o = put_code(buf, o, cap, sorted[c].code);
        o = put(buf, o, cap, ",%.0f,%.0f]", (double) sorted[c].ins, (double) sorted[c].runs);
    }

    /* hottest uncompiled blocks */
    o = put(buf, o, cap, "],\"hot\":[");
    memset(taken, 0, sizeof(taken));
    for (int k = 0; k < 16; k++) {
        int      best = -1;
        uint64_t bi   = 0;

        for (int c = 1; c < BLOCK_SIZE; c++) {
            if (!taken[c] && (blk_ins[c] > bi)) {
                bi   = blk_ins[c];
                best = c;
            }
        }
        if (best < 0)
            break;
        {
            codeblock_t *b = &codeblock[best];

            o = put(buf, o, cap, "%s{\"pc\":\"%08x\",\"cs\":\"%08x\",\"phys\":\"%08x\",\"ins\":%.0f,\"len\":%d,\"callouts\":%u,\"status\":\"%04x\",\"why\":",
                    k ? "," : "", b->pc, b->_cs, b->phys, (double) bi, b->ins, b->wasm_callouts, b->status);
            o = put_code(buf, o, cap, b->wasm_reason ? b->wasm_reason : 0xffffffff);
            o = put(buf, o, cap, "}");
        }
        taken[best] = 1; /* the next round finds the next one */
    }
    o = put(buf, o, cap, "]}");
    buf[o] = 0;
    return buf;
}

#endif /* __EMSCRIPTEN__ && WJIT_PROFILE */
