import { defineDurableState, type DurableStateContext } from "void/durable";

import { slide } from "../src/server/rate-limit/window";

// One object per `<limiter>:<key>`; points and window come from the caller's limiter table.
type State = { hits: number[] };
type Context = DurableStateContext<State, Record<string, unknown>>;

async function spend(context: Context, points: number, windowMs: number) {
  const now = Date.now();
  const res = slide(context.state.hits, now, points, windowMs);
  context.state.hits = res.hits;
  // Empty the log once every hit has aged out, so idle keys hold no state.
  await context.setAlarm(res.hits[res.hits.length - 1] + windowMs);
  return { ok: res.ok, retryAfterMs: res.retryAfterMs };
}

export const RateLimit = defineDurableState({
  name: "rate-limit",
  initialState: (): State => ({ hits: [] }),
  methods: {
    /** Spends one request; refused requests are not counted. */
    hit: spend,
    /** Reads whether one more request would be allowed, without spending it. */
    peek(context: Context, points: number, windowMs: number) {
      const { ok, retryAfterMs } = slide(context.state.hits, Date.now(), points, windowMs);
      return { ok, retryAfterMs };
    },
    /** Records one failure; going past the limit is not an error here. */
    async fail(context: Context, points: number, windowMs: number) {
      await spend(context, points, windowMs);
    },
    /** Forgets every recorded hit, once the caller gets the password or key right. */
    async clear(context: Context) {
      context.state.hits = [];
      await context.deleteAlarm();
    },
  },
  alarm(context) {
    context.state.hits = [];
  },
});

export default RateLimit;
