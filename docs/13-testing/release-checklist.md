# Evidence required before advancing

**Applies to every change, including work resumed in a new session.** The [working agreement](../00-index/working-agreement.md) defines the rollout stages. [Current status](../18-progress/current-status.md) identifies the one active task, the runnable version and open trials. Use this checklist to decide what may be claimed at each stage.

## 1. Establish scope

- [ ] Read current status, the [plan](../PLAN.md), [architecture](../TECHNOLOGY-ARCHITECTURE.md), linked decisions, owning workflow and active brief. Compare them with the actual implementation, tests and starting revision. Record contradictions explicitly.
- [ ] Map the business requirement to a phase, task, shared operation and numbered acceptance examples. List allowed edits, excluded behaviour and prerequisites. Identify responsible roles and any external evidence required.
- [ ] Resolve a change in scope before implementing it. Record who requested it, why, date, affected decisions, dependencies, examples and replacement rule. Preserve superseded history. Split independent outcomes. A missing prerequisite gets a separate brief and a recorded reason for changing the active task.
- [ ] Keep unrelated work out of the change. If a requirement is unclear, isolate the affected decision. A guess about permissions, money, compliance or customer data cannot become an implicit default.

## 2. Verify a behaviour change

- [ ] Follow [the module change procedure](module-checks.md). Identify the owner, consumers, permissions and review boundary. Demonstrate the change with the original callers. Run `pnpm check:drift` from full history. Include any extra base revision in `AURVENIK_BASE_SHA`. Review requested dependencies and public exports before changing either list.

- [ ] Show screen and prompt from equal starting data, the same operation and outcome, switching methods, permission denial, invalid input, cancellation, stale approval and manual fallback during an outage. For a background calculation, verify its authorized review and the owning operation. Never give a model a direct database or payment write.
- [ ] Prove the effect once on normal use, duplicate and concurrent retry, missing response, restart and rollback. Preserve a separate intentional second action when allowed. Test audit details and actor changes. Confirm print and delivery retries cannot repeat business writes.
- [ ] Run focused tests and the project checks. Record commands, results, warnings and test environment. Check mobile, desktop, keyboard, shared styles, error recovery and an unobstructed POS for visible changes. Inspect each changed file against the task scope.
- [ ] Repeat the [₹180 → retry → restart → ₹360 counter demonstration](../00-index/working-agreement.md) on clean practice data. For stock changes include the [10 → 7 → 5 shift](../00-index/nuark-practice-shift.md). Compare pre-upgrade records and totals on an isolated copy for storage changes. Rehearse recovery without overwriting new activity.
- [ ] For financial changes trace source, tax rule, stock, journal, settlement and report where affected. Test balanced amounts, reversals, rounding, period locks and reconciliation. For live use record applicability, authoritative evidence and reviewer for each regulatory decision. Keep identifying customer data, credentials and actual payroll out of the repository.

## 3. Record the evidence in the same change

Use one row per acceptance ID in the release entry. Reference the actual test or demonstration and observable result. This is the template for future work.

| Requirement → phase → task and acceptance ID | Operation and role | Changed implementation | Test or demonstration and observed result | Status and remaining evidence |
| --- | --- | --- | --- | --- |
| Replace with one traceable chain | Screen and prompt entry or trigger | Link to affected source | Link test and record command or operator check, inputs and actual result | Pending, passed, failed or blocked |

- [ ] **Require 100% coverage of the task’s acceptance IDs.** Count distinct required IDs passed against the complete list in the brief. A blank row, omitted ID, untested claim, failed check, unexplained extra change or unresolved contradiction in scope blocks completion. Do not shrink the denominator to pass. Mark a general checklist item inapplicable only with a reason.
- [ ] Update the workflow, prompt coverage, decision if changed, test evidence, known limitations, version, launch steps and [current handoff](../18-progress/current-status.md) together. Record the last verified release, the new version or revision, any recovery procedure and a single next action. Retain prior release entries. Review the diff and local links before publishing.
- [ ] Separate **planned**, **implemented with checks pending**, **verified in practice**, **verified in the shop** and **approved for live use**. An unavailable real model or device stays explicitly unverified. The v0.2 LAN requirement, practice shift and Owner’s live decision remain independent gates. Never present simulated input, a draft tax rule or a build as live approval.

## Documentation-only changes

Verify the documented baseline against source and release evidence, check that all new requirements lead to a phase and that the active brief has an unambiguous stop. Validate relative links and anchors, review the diff for unrelated files and run `git diff --cached --check`. Record what was checked and what was left untested. Preserve the application version. Steps that exercise changed software do not apply to a documentation-only change.

The [automated workflow](../../.github/workflows/architecture.yml) checks module boundaries, typed compatibility, prompt coverage and selected regressions. The reviewer still verifies business semantics, rollout evidence and applicable legal requirements.
