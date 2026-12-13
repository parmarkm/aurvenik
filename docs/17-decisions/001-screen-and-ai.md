# 001 · Equivalent screen and AI workflows

**13 December 2026 · Owner requirement**

The owner confirmed AI is working and wants every new business action available both on screen and by prompt. Staff need to switch between the two during the same transaction.

Each feature owns one operation and one source of business state. The screen supplies validated inputs. The assistant proposes structured inputs that the application checks against the same rules. Approval, payment and other sensitive steps keep their existing controls. Manual operation stays available during an AI outage.

Apply this decision to feature briefs, implementation and acceptance tests using the [working agreement](../00-index/working-agreement.md). The first proposed application is [order taking](../10-modules/18-pos/ai-order-draft.md).
