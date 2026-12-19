# ADV-002 · Review forecast accuracy

**Outcome** — A production operator can compare a saved forecast with the next day's evidence and see when a correction changes today's recommendation.

1. Run `pnpm dev:demo`. Sign in as Owner, Executive Chef or Bakery. In **Workspaces → Batches → Production advice**, choose a product and expand **Forecast accuracy**. With AI enabled, try “Show forecast accuracy for Cappuccino” in Ask AI or Batch AI. Both paths read the same product history, even during a model outage.
2. Check today's original forecast and capture time. Try a different sales target. Only the preview changes. On a new counter there are no completed forecasts to score.
3. After an India calendar day ends, expand a saved day. Compare the original and adjusted estimates with paid quantities. For a bakery product check the suggested extra quantity, chef's plan, actual output and approved waste. Days with unreliable evidence remain visible with an exclusion reason. A missed day has no entry.
4. Compare average errors in units per scored day. For example, a forecast of 12 and 14 paid sales give an absolute error of 2. Lower is better. The [learning rule](../../17-decisions/008-forecast-learning.md) requires seven comparable days and improvement on three dates kept apart for validation. The correction is capped at one fifth of the original estimate. It cannot approve a batch.

Only automatic local checks record daily evidence. The [background service](background-intelligence.md) checks on startup and every minute after a check finishes. See the [example with seven scored days](../../05-ux-design/counter/forecast-learning.png). No staff action or model call is needed. A manual target, refreshing the screen and reopening the section never create a record.

## Reproduce without waiting a week

Run `pnpm exec vitest run shared/advice/learning.test.ts server/store/advice` and after building run `pnpm exec playwright test tests/forecast-learning.spec.ts`. Isolated clocks exercise a week of rising café sales, a target override, midnight, a restart, concurrent checks, an outlet stockout followed by replenishment and a late waste approval. No historical data is inserted into the operator's counter.
