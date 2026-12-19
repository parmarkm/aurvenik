# 008 · Learn from a forecast that actually existed

**19 December 2026 · v0.1.58**

The first successful check for each product on each India calendar day saves the forecast before any manual target. There is one local PostgreSQL row per day and stable product ID. The primary key is the identity of this scheduled operation. Repeated and concurrent checks preserve the original timestamp, algorithm version, base estimate, correction, relevant sales and supply totals, recipe revision, findings and feasible quantity. Two flags can change from false to true as evidence of availability or a shortage arrives. No checkout, recipe, inventory or production operation depends on a successful check.

The [existing advice operation](007-production-advice.md) reads the previous 28 completed dates, without writing a sample. Sales come from paid receipts. A plan belongs to its planned manufacture date, output to its actual manufacture date and approved waste to the original report date. A late decision updates the comparison. The quantities are daily totals. A batch can span two dates. The system makes no claim that a chef followed a particular suggestion.

## How a product learns

1. Exclude captures after the product's first sale, days without any shop sales, configured festivals at capture, and days with constrained or unverified supply. An empty outlet or insufficient ingredients for one serving after a sale flags that day even after a restock. If nothing sold and availability was never seen, the result is inconclusive. A sampled shortage is evidence of risk. It cannot quantify lost orders.
2. Require seven eligible observations. Reserve the latest three to check the proposed adjustment. On earlier eligible dates take the median of paid units minus the **uncorrected** forecast, truncated toward zero. This avoids repeatedly adding an earlier correction to itself.
3. Limit the change on each date to 20% of that date’s base estimate, rounded down to whole units. Compare mean absolute error on the three reserved dates with and without the change. Apply a change to today's estimate only if the test error strictly decreased. Estimates below five units and configured festivals retain the original result. Regular seasons remain eligible so a continuous season calendar cannot suspend learning for a whole year.
4. Use the adjusted figure before calculating requirements, whole bakery mixes, café servings and shared ingredient availability. A temporary full-day target still overrides it. Comparing the saved forecast and the original estimate against paid units shows their respective average absolute errors across all eligible dates. This reports historical performance. It cannot guarantee future improvement.

The original sales baseline still sees paid volumes on days with shortages. Exclusions protect the additional correction. Missing dates are never filled with retroactive predictions. Records stay local and no new fields go to the model. See the [operator checks](../10-modules/12-batches/forecast-learning.md).
