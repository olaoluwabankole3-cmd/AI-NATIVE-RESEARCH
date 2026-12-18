# Two-group binary outcomes

In the Evidence Centre, save a Source or Evidence item with one row per group. Use this exact CSV header and the group keys A and B. The example is synthetic.

```csv
group,enrolled,baseline_passed,tested,unique_passed,failed,missing
A,120,78,90,72,18,30
B,100,60,90,63,27,10
```

Baseline must cover the enrolled group. Count unique participants once. Use integers, one row per group, no thousands separators. Include the study design and reason for missing outcomes if known in another source. Ask a specialist for the observed gap and missing outcome bounds or generate a synthesis. The calculation also recognises reconciled A/B prose with explicit enrollment, tested, unique passes, failures and unknown counts, plus a matching baseline record. It cannot deduplicate participant-level data. For other formats use the CSV above.

Calculations use A minus B. Rates among tested people use tested denominators. Enrolled bounds treat each missing outcome as either a failure or a success. The lowest gap pairs A's minimum with B's maximum. The highest gap does the reverse. Subtract the baseline gap from each endpoint to get the range of differences in changes. This comparison is descriptive. Differences in who returned, baseline imbalance and selection can prevent a causal interpretation.

For complete follow-up with independent random samples only, a separate source containing exactly `Design: independent random samples.` enables an approximate unpooled 95% interval and a two-sided pooled z test of equal follow-up proportions, provided each group has at least ten successes and ten failures. Only add that declaration if the design supports it. No paired or change-score inference is performed. See [Penn State STAT 200, Lesson 9](https://online.stat.psu.edu/stat200/Lesson09).

Only records included in the specialist's context can be used. Keep both rows together, link the data and study design to the question, and check the cited denominators. Unrecognised free-form records still use ordinary model interpretation. Missing-outcome bounds are not confidence intervals.
