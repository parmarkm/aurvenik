import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { baker, owner, setupTrialStock, studioClock, studioInput } from '../../../tests/studioFixture'
import { openStore } from '../index'

async function practice() {
  const store = await openStore(undefined, studioClock)
  onTestFinished(() => store.close())
  const setup = await setupTrialStock(store)
  const { siteId, runId, prior, supply } = setup
  const issue = (revision: number) => supply.save({
    siteId, revision, operationId: randomUUID(), change: {
      action: 'issue', runId, receiptId: prior.receiptId, quantity: 500, trial: 'Control', reason: 'Test stock',
    },
  }, baker)
  const close = (issueId: string, revision: number) => supply.save({
    siteId, revision, operationId: randomUUID(), change: {
      action: 'reconcile', issueId, returned: 100, discarded: 50, safe: true, reason: 'Checked', cancelled: false,
    },
  }, baker)
  const { operationId: issueId } = await issue(3)
  return { ...setup, issue, close, issueId }
}

const safety = { lots: true, diet: true, allergens: true, separation: true, time: '09:15', temperature: '3 °C' }

test('RCP-08 safety pins reconciled P05 issues and blocks new issues and historical links', async () => {
  const { prior, studio, siteId, runId, link, issue, close, issueId } = await practice()
  const earlier = prior.first.operationId
  await studio.save(link(earlier), owner)
  const input = studioInput(siteId, 4, {
    action: 'recordObservation', runId, revision: 1, observation: { section: 'lots', result: 'Pass', safety, actual: 'Checked' },
  })
  await expect(studio.save(input, owner)).rejects.toThrow(/Reconcile/)
  const first = await close(earlier, 4)
  await expect(studio.save(input, owner)).rejects.toThrow(/Reconcile/)
  const second = await close(issueId, 5)
  await studio.save(input, owner)
  await expect(issue(6)).rejects.toMatchObject({ statusCode: 409 })
  await expect(studio.save(link(prior.second.operationId, 5), owner)).rejects.toMatchObject({ statusCode: 409 })
  const { trials } = await studio.read(siteId, owner)
  const lot = { returned: 100, discarded: 50, issued: 500, unit: 'mg', safe: true, receiptId: prior.receiptId, lot: 'L-1' }
  expect(trials.runs[0].observations[0].issues).toMatchObject([
    { ...lot, issueId: earlier, reconciliationId: first.operationId, operator: owner.username },
    { ...lot, issueId, reconciliationId: second.operationId, operator: baker.username },
  ])
})

test('RCP-08 a critical failure stops new issues immediately while preserving safe returns', async () => {
  const { studio, siteId, runId, issue, close, issueId, prior, link } = await practice()
  await studio.save(studioInput(siteId, 3, {
    action: 'recordObservation', runId, revision: 1, observation: {
      section: 'process', stepId: 'mix', result: 'Fail', actual: 'Warm', correction: 'Isolate the batch',
    },
  }), baker)
  await expect(issue(4)).rejects.toMatchObject({ statusCode: 409 })
  await expect(studio.save(link(prior.first.operationId, 4), owner)).rejects.toMatchObject({ statusCode: 409 })
  expect((await close(issueId, 4)).change).toMatchObject({ issueId, returned: 100 })
})
