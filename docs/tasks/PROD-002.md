# PROD-002 · Scale requirements using recipe yield

The chef records the finished units a recipe makes so a batch plan can display its ingredient requirements.

| Field | Contract |
| --- | --- |
| Input | Existing recipe and 1–999 finished units per recipe. Prompt example “Set recipe yield for Sourdough Loaf to 8 units”. |
| Result | The next recipe revision stores the yield and keeps the existing ingredients. Planning multiplies each ingredient by planned units divided by yield, then rounds up to whole grams. |
| Scope | A saved plan retains its recipe revision and yield. Plans without a verified yield show the base recipe. This calculation supports planning and leaves stock balances intact. |
| Repetition | Retrying one confirmed edit returns its saved revision. A stale edit with a different operation ID is rejected. |
| Stop | Manual and prompt approval use the same operation. Older rows remain readable and new batch plans use the reviewed yield. |
