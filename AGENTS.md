# Working on Aurvenik

Keep Aurvenik runnable as a local-first business application for restaurants, bakeries and cafés. Design the screen and AI workflow together from the start. Follow the [working agreement](docs/00-index/working-agreement.md) and [product plan](docs/PLAN.md). A fresh session must be able to resume from the repository, the approved brief and its evidence.

## Start and finish against the same brief

1. Read [current status](docs/18-progress/current-status.md) first. Check the branch, local edits, recent commits and latest GitHub revision. Follow the active task through the [roadmap](docs/15-roadmap/development.md), [Owner decisions](docs/17-decisions/), [architecture](docs/TECHNOLOGY-ARCHITECTURE.md), workflow and acceptance IDs. Historical “next” entries, worked examples and chat memory do not authorize new scope.
2. Compare the brief with the implementation, tests and release evidence. Record discrepancies. Resolve conflicting requirements before changing the affected behaviour. Keep the original decision and link its replacement.
3. Update the existing brief, decisions, dependencies, contracts and acceptance examples **before coding**. Preserve phase numbering, task IDs and release history. Avoid parallel plans. Commit the brief and verify its GitHub revision before implementing the approved change.

## Complete one task before starting another

Keep one active Aurvenik brief. Respect Owner holds and stop at the approved outcome. Independent Nu’Ark website work may proceed under its own brief. Authorization for one repository never grants permission to change or deploy the other.

## Keep Aurvenik and Nu’Ark independent

- **Start joint work with a read-only review.** Compare both repositories’ instructions, revisions, pending changes, handoffs, contracts, implementations and tests. Report the current state, documentation discrepancies, architecture and AI gaps, integration conflicts, membership format differences and a proposed sequence. Identify any evidence you could not inspect. Implement findings only after the Owner approves their scope.
- **Membership requires explicit Owner authorization.** A hold remains in force until the Owner lifts it for a named task. Check [Decision 017](docs/17-decisions/017-aur-counter.md#current-authorization) and the [ordering and billing plan](docs/15-roadmap/ordering-and-billing.md) against the current instruction. If they conflict, pause the affected work. Reconcile formats and business rules in the approved brief before coding. Local practice approval does not authorize website changes, synchronization, settlement or live use.
- Keep separate databases, runtimes and deployments. Identify one authoritative writer for each shared record and one owner for each decision. Use [versioned exchanges](docs/11-integrations/aur-sync-v1.md) through adapters. Never query the other application’s tables or import its private code. Verify compatibility on both sides before changing a shared contract.
- Keep local checkout available through website, internet and model outages. Test duplicate delivery, lost replies, retries, reconnection, reconciliation and recovery. Record both revisions for [joint checks](docs/11-integrations/aur-launch.md). Keep simulated, connected and live evidence separate.

## One behavior per task

- State the observable outcome in one sentence. Identify the owning feature, inputs, outputs, allowed edits and exclusions. If two outcomes can ship independently, split them.
- Check the current implementation and tests first. If the behavior already works, verify it and leave the files unchanged.
- Keep the change local. Include its tests. Avoid unrelated refactoring, formatting, unnecessary frameworks, new dependencies or speculative features.
- If the work reveals a missing prerequisite, describe it as a separate task. Keep the original acceptance criteria intact.

## One responsibility at every level

| Unit | Responsibility |
| --- | --- |
| Module | Own one business capability and its data. Expose a small public interface. |
| Feature | Deliver one outcome through that interface. |
| Function, method, hook or component | Make one decision, perform one calculation, present one interaction or perform one effect. |
| Workflow | Coordinate named steps. Keep each rule in its owning unit. |

Apply this to subsections too. If a block needs its own behavior test, give it a name and an explicit contract. Keep simple expressions inline. Pass dependencies such as time, storage, models and printers explicitly so each unit can run in isolation.

Follow [Decision 013](docs/17-decisions/013-module-boundaries.md) and the [module change procedure](docs/13-testing/module-checks.md). Keep modules independently replaceable within the local application. Use stable typed operations. No cycles, imports of private implementation details, access to another module’s tables or duplicated business rules. Review new dependencies and public names explicitly. Prove internal changes with unchanged consumers. An incompatible change needs a reviewed migration and a compatible adapter during transition.

When the workspace is set up, use ESLint to warn above 25 lines per function or 150 lines per handwritten source file, excluding blank lines and comments. Treat these as review prompts. A short function that mixes concerns still needs splitting. Never compress code to meet a count.

## Give each business action a screen and an AI path

- Pair screen steps with a sample prompt and one shared operation. Register its access, review policy and destination in the [action catalogue](shared/actions/index.ts). Update the [prompt guide](docs/07-ai/action-guide.md) with `pnpm docs:actions` when actions change.
- Use context to prepare a command or ask for missing details. Preview the proposed change and bind human confirmation to the exact records, versions and values reviewed. A follow-up prompt cannot grant authority.
- Treat model output as an untrusted proposal. Validate typed arguments, resolve ambiguity and calculate results in the owning module. Use authorized reads for queries, explanations, recommendations and forecasts. Document the source, trigger and review path for background intelligence. Never execute model-generated SQL or give a model direct database or payment access.
- Use the configured default model through provider-independent APIs for LAN models and optional external providers. Send only permitted fields to an authorized provider. Never silently forward private requests on failure. Test matching outcomes, switching between screen and prompt in both directions, denial, cancellation, stale approval and manual operation during an AI outage.

## Enforce access and privacy at the operation

- Authenticate staff and enforce server-side role-based access control (RBAC) for every request, including follow-ups. Recheck the actor, outlet and record version at confirmation. Apply identical validation, permissions, audit and retry rules to both paths. Keep consent, OTP entry, evidence, signatures, final confirmation and physical delivery in human hands.
- Minimize data collection and redact audit details. Keep secrets and confidential customer, employee and financial records out of model inputs, logs and fixtures. Use fictional practice data. Follow the [privacy procedure](docs/10-modules/26-customers/privacy.md) and document applicable Indian DPDPA, GST, accounting and statutory requirements with the evidence and reviewer required for live use.

## Prove safe repetition

- Test pure calculations with fixed inputs and expect identical results on every run. Reads leave business state unchanged.
- For a state setter, verify that applying the same target twice leaves the same state.
- For commands, carry one operation ID through every retry. Check the [transaction and delivery rules](docs/TECHNOLOGY-ARCHITECTURE.md#what-happens-when-a-request-repeats). Prove idempotency under duplicate and concurrent submissions, lost replies and restart. Reject changed inputs under the same ID. Verify rollback leaves no partial effects. Two distinct intentional commands must remain possible.
- Keep physical delivery separate from business writes. A print retry must never replay a sale or batch. When a workflow resumes, reuse the saved results of completed steps, including any approved AI proposal.

## Task brief

Use the following fields for a task that can be handed to another session. See the [company task](docs/16-tasks/foundation/ORG-001.md) and the [recipe example](docs/tasks/REC-001.md).

| Field | Include |
| --- | --- |
| ID and outcome | One stable identifier and the single behavior |
| Contract | Owning module, data, inputs, result, errors, dependencies and allowed effects |
| Access | Screen steps, sample prompt, shared operation, roles, confirmation and audit |
| Scope | Files or interfaces in scope, explicit exclusions and prerequisites |
| Repetition | What a second call or retry does |
| Evidence | Concrete examples, relevant failure cases and a verification command |
| Stop | The observation that completes the task |

Test the behavior and inspect the diff against the brief. Report what changed, which checks passed or failed and what remains unverified. Finish at the stated outcome.

## Visual consistency

Keep POS first. Preserve branding and keep secondary workflows out of routine checkout. Avoid extra clicks or approvals beyond the agreed controls. Use the existing Aurvenik styles for new pages and tabs. Start with `web/styles.css` and `web/workspace.css` for theme tokens, typography, page spacing, cards, controls and feedback. Use the shared button, navigation and dialog patterns. Keep feature styles for layout or interactions specific to that workflow. Check desktop, tablet and mobile layouts across platforms, including keyboard access, pending actions, empty states and recovery from errors.

## Verify, publish and hand off

1. Apply the [release checklist](docs/13-testing/release-checklist.md). Before every code release, run `pnpm check:drift` locally with full history and the relevant base revision. It checks architecture, AI coverage and contract compatibility. Run lint, build, unit, integration, regression and applicable browser checks. Repeat the original counter demonstration. Never weaken checks to obtain a pass.
2. For [documentation-only changes](docs/13-testing/release-checklist.md#documentation-only-changes), verify the baseline, scope, links, anchors and staged diff. Record the review and untested areas. Preserve the app version.
3. Trace every acceptance ID to an observed result. Update the evidence and handoff with the runnable revision, commands, results, limitations, recovery steps and one next action. Distinguish planned, implemented, verified in practice, verified in the shop and approved for live use.
4. Recheck local edits and the remote branch before committing. Preserve concurrent work, stage only the intended files, inspect the staged diff and run `git diff --cached --check`. Commit each version separately, push to the authorized GitHub branch and verify the remote revision and [GitHub Actions](.github/workflows/architecture.yml) result. Record failed, blocked or pending checks and keep unresolved work open.
