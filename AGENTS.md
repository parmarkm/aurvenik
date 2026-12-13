# Working on Aurvenik

Use the [working agreement](docs/00-index/working-agreement.md) for documentation, development and rollout. See the [product plan](docs/PLAN.md) for scope and examples. Each coding task should be understandable from its brief, the relevant interfaces and its tests, even in a fresh AI session.

## One behavior per task

- State the observable outcome in one sentence. Identify the owning feature, inputs, outputs, allowed edits and exclusions. If two outcomes can ship independently, split them.
- For every new business action, pair screen steps with a sample AI prompt and one shared operation. Test matching outcomes, switching between input methods, and manual use during an AI outage. Follow the [working agreement](docs/00-index/working-agreement.md) for confirmations.
- Check the current implementation and tests first. If the behavior already works, verify it and leave the files unchanged.
- Keep the change local. Include its tests. Avoid unrelated refactoring, formatting, new dependencies or speculative features.
- If the work reveals a missing prerequisite, describe it as a separate task. Keep the original acceptance criteria intact.

## One responsibility at every level

| Unit | Responsibility |
| --- | --- |
| Module | Own one business capability and its data. Expose a small public interface. |
| Feature | Deliver one outcome through that interface. |
| Function, method, hook or component | Make one decision, perform one calculation, present one interaction or perform one effect. |
| Workflow | Coordinate named steps. Keep each rule in its owning unit. |

Apply this to subsections too. If a block needs its own behavior test, give it a name and an explicit contract. Keep simple expressions inline. Pass dependencies such as time, storage, models and printers explicitly so each unit can run in isolation.

When the workspace is set up, use ESLint to warn above 25 lines per function or 150 lines per handwritten source file, excluding blank lines and comments. Treat these as review prompts. A short function that mixes concerns still needs splitting. Never compress code to meet a count.

## Prove safe repetition

- Test pure calculations with fixed inputs and expect identical results on every run. Reads leave business state unchanged.
- For a state setter, verify that applying the same target twice leaves the same state.
- For commands, carry one operation ID through every retry. Check the [transaction and delivery rules](docs/TECHNOLOGY-ARCHITECTURE.md). Verify one durable effect after duplicate and concurrent submissions. Two distinct intentional commands must remain possible.
- Keep physical delivery separate from business writes. A print retry must never replay a sale or batch. When a workflow resumes, reuse the saved results of completed steps, including any approved AI proposal.

## Task brief

Use the following fields for a task that can be handed to another session. See the [worked example](docs/tasks/REC-001.md).

| Field | Include |
| --- | --- |
| ID and outcome | One stable identifier and the single behavior |
| Contract | Inputs, result, errors, dependencies and allowed effects |
| Scope | Files or interfaces in scope, explicit exclusions and prerequisites |
| Repetition | What a second call or retry does |
| Evidence | Concrete examples, relevant failure cases and a verification command |
| Stop | The observation that completes the task |

Test the behavior and inspect the diff against the brief. Report what changed, which checks passed or failed and what remains unverified. Finish at the stated outcome.

## Visual consistency

Use the existing Aurvenik styles for new pages and tabs. Start with `web/styles.css` and `web/workspace.css` for theme tokens, typography, page spacing, cards, controls and feedback. Use the shared button, navigation and dialog patterns. Keep feature styles for layout or interactions specific to that workflow. Check desktop and mobile layouts, including keyboard access, pending actions, empty states and recovery from errors.
