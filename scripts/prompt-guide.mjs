import { readFileSync, writeFileSync } from 'node:fs'
import { actionCatalogue, actionPacks } from '../shared/actions/index.ts'
import { permits } from '../shared/operations.ts'
import { actionLabels } from '../shared/preorders/index.ts'
import { allowsTask } from '../modules/operations/index.ts'
import { staffRoles, staffRoleLabels } from '../modules/staff/index.ts'
import { insightTopics } from '../shared/insights.ts'
import { groups } from '../tests/coverage/routes.ts'

const destination = new URL('../docs/07-ai/action-guide.md', import.meta.url)
// Pin example dates. The app computes them against the current local day.
const examples = actionCatalogue(Date.UTC(2026, 11, 20))
const lines = [
  '# Ask AI · Examples and permissions',
  '',
  'Use **Ask AI → Browse prompts by workspace**. Select an example and adapt the product, dates and quantities. This reference uses 20 December 2026 for relative dates. A sample can require an existing record or an enabled model.',
  '',
  'A read shows an answer or opens the matching records. A review prepares a change for checking. A manual entry opens the relevant controls. File selection, evidence, payments, signatures and final approval stay with the operator. The server rechecks permissions and the current data.',
  '',
  'The access column identifies roles that can start this request. The selected record can impose further restrictions. [Operating notes](operation-coverage.md) · [Verification](../18-progress/p02a-evidence.md)',
  '',
  '## Reports',
  '',
  'Try “Show details” after a summary. Ask “Next page”, “Previous page” or “Refresh” to recheck current figures. Only the dashboard offers optional model ranking when multiple issues are present.',
  '',
  '| Ask | Access |',
  '| --- | --- |',
]

function roles(test) {
  const allowed = staffRoles.filter(test)
  if (allowed.length === staffRoles.length) return 'All signed-in staff'
  return allowed.map(role => staffRoleLabels[role]).join(', ')
}

for (const { prompt, task } of Object.values(insightTopics)) {
  lines.push('| ' + prompt + ' | ' + roles(role => allowsTask(role, task)) + ' |')
}

for (const { owner, workspace } of actionPacks) {
  lines.push('', '## ' + workspace + ' · ' + owner, '',
    '| Example | Source | Result | Access | Operation |', '| --- | --- | --- | --- | --- |')
  for (const row of examples.filter(entry => entry.owner === owner)) {
    const access = ['pickups.pickup', 'pickups.handover'].includes(row.id)
      ? actionLabels.pickup + ' at the assigned outlet'
      : roles(role => permits(role, row))
    lines.push('| ' + [row.text, row.source, row.policy, access, '`' + row.id + '`'].join(' | ') + ' |')
  }
}

lines.push('', '## Service coverage', '',
  'The workflow check compares these entries with the methods and paths registered on a complete installation. Several actions can use one endpoint. Some endpoints support authentication or transport only.', '',
  '| Method and path | Operations | Operator or system boundary |', '| --- | --- | --- |')
for (const group of groups) {
  for (const [path, { examples, control, insights, topic }] of Object.entries(group)) {
    const actions = [...new Set(examples.map(item => item.id))]
    if (insights) actions.push('All reports')
    if (topic) actions.push(insightTopics[topic].prompt)
    lines.push('| `' + path + '` | ' + (actions.join(', ') || '—') + ' | ' + (control ?? '—') + ' |')
  }
}

lines.push('', 'Generated from the installed action catalogue and route coverage. Use `pnpm docs:actions` after reviewing changes.', '')
const content = lines.join('\n')
if (process.argv.includes('--write')) writeFileSync(destination, content)
else if (readFileSync(destination, 'utf8') !== content) {
  console.error('Prompt guide is stale. Review permissions and examples, then run pnpm docs:actions.')
  process.exitCode = 1
}
