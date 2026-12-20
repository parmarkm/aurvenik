import { batchActivity } from './batches'
import { orderActivity } from './orders'
import { staffActivity } from './staff'

export const install = [
  `CREATE TABLE IF NOT EXISTS operator_activity (
    number serial PRIMARY KEY, at text NOT NULL, outlet text NOT NULL, actor text NOT NULL,
    action text NOT NULL, details text NOT NULL, links text[] NOT NULL, transaction_id text NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS activity_links ON operator_activity USING gin (links)`,
  `CREATE INDEX IF NOT EXISTS activity_transaction ON operator_activity (transaction_id)`,
  `CREATE INDEX IF NOT EXISTS activity_actor ON operator_activity (actor, number DESC)`,
  `CREATE OR REPLACE FUNCTION record_activity(title text, description text, refs text[], author text DEFAULT NULL)
   RETURNS void AS $$
   DECLARE
     context jsonb := current_setting('aurvenik.activity')::jsonb;
   BEGIN
     INSERT INTO operator_activity (at, outlet, actor, action, details, links, transaction_id)
     VALUES (context->>'at', 'local', coalesce(context->>'username', author, 'local-demo'), title, description,
             array_remove(refs, NULL), context->>'transactionId');
   END;
   $$ LANGUAGE plpgsql`,
  // Replenishments and waste reports preserve their positions on append or amendment.
  `CREATE OR REPLACE FUNCTION changed_entry(prior jsonb, items jsonb) RETURNS jsonb AS $$
     SELECT entry FROM jsonb_array_elements(items) WITH ORDINALITY AS list(entry, position)
     WHERE entry IS DISTINCT FROM prior->(position::int - 1) LIMIT 1
   $$ LANGUAGE sql IMMUTABLE`,
]

const closing = `
  PERFORM record_activity(CASE WHEN NEW.record ? 'signature' THEN 'Close signed'
    WHEN TG_OP = 'INSERT' THEN 'Close submitted' ELSE 'Recount submitted' END,
    format('%s · %s %s · ₹%s counted · ₹%s expected', NEW.day, NEW.record#>>'{preview,orders}',
      CASE WHEN NEW.record#>>'{preview,orders}' = '1' THEN 'order' ELSE 'orders' END,
      ((NEW.record#>>'{input,cash}')::numeric / 100)::numeric(20,2),
      ((NEW.record#>>'{preview,cash}')::numeric / 100)::numeric(20,2)),
    ARRAY[NEW.record#>>'{input,id}', NEW.record#>>'{input,replaces}'] ||
      ARRAY(SELECT 'Batch #' || key FROM jsonb_object_keys(NEW.record#>'{input,counts}') AS key),
    coalesce(NEW.record#>>'{signature,by}', NEW.record->>'submittedBy'));`

const materials = `
  IF NEW.effect ? 'review' THEN
    PERFORM record_activity('Material ' || (NEW.effect#>>'{review,action}') || ' · ' || (NEW.effect#>>'{review,status}'),
      concat_ws(' · ', NEW.effect#>>'{review,name}', NEW.effect#>>'{review,quantity}'),
      ARRAY[NEW.id, NEW.effect#>>'{review,operationId}'], NEW.actor);
  ELSIF NEW.effect#>>'{movements,0,issueId}' IS NOT NULL THEN
    PERFORM record_activity('Stock issued',
      concat_ws(' · ', NEW.effect#>>'{movements,0,name}', NEW.effect#>>'{movements,0,quantity}', NEW.effect#>>'{movements,0,reason}'),
      ARRAY[NEW.id, NEW.effect#>>'{movements,0,issueId}'], NEW.actor);
  ELSIF NEW.effect#>>'{movements,0,type}' <> 'return' THEN
    PERFORM record_activity('Materials used',
      (SELECT string_agg(format('%s × %s', -(movement->>'quantity')::numeric, movement->>'name'), ', ')
         FROM jsonb_array_elements(NEW.effect->'movements') movement),
      ARRAY[NEW.id, 'Batch #' || (NEW.effect#>>'{movements,0,batch}'),
        'Receipt #' || (NEW.effect#>>'{movements,0,sale,receipt}')], NEW.actor);
  END IF;`

export const projections = {
  ...orderActivity,
  site_registrations: `
    PERFORM record_activity('Site registration recorded',
      concat_ws(' · ', NEW.result->>'status', NEW.result->>'from', NEW.result->>'through'),
      ARRAY[NEW.operation_id, NEW.result->>'siteId', NEW.result->>'id'], NEW.result->>'actor');`,
  company_sites: `
    PERFORM record_activity('Operating site added',
      concat_ws(' · ', NEW.code, NEW.result->>'location', NEW.result->>'stateCode'),
      ARRAY[NEW.operation_id, NEW.result->>'companyId', NEW.result->>'id'], NEW.actor);`,
  company_brands: `
    PERFORM record_activity('Trading brand linked', NEW.result->>'nameAtLink',
      ARRAY[NEW.operation_id, NEW.result->>'companyId'], NEW.actor);`,
  company_workforce_history: `
    PERFORM record_activity(CASE WHEN NEW.entry#>>'{change,kind}' = 'mapping' THEN 'Work sites confirmed' ELSE 'Employee updated' END,
      format('Revision %s', NEW.revision), ARRAY[NEW.operation_id, NEW.company_id, NEW.entry#>>'{change,employee,code}',
        NEW.entry#>>'{change,employee,username}'], NEW.entry->>'actor');`,
  company_tax_history: `
    PERFORM record_activity('Practice GST ' || CASE WHEN NEW.entry ? 'rule' THEN 'rule approved' ELSE 'check saved' END,
      format('Revision %s', NEW.revision), ARRAY[NEW.operation_id, NEW.company_id], NEW.entry->>'actor');`,
  company_books: `
    PERFORM record_activity('Company books updated',
      format('%s · entry %s', NEW.proposal->>'kind', NEW.revision),
      ARRAY[NEW.operation_id, NEW.company_id], NEW.actor);`,
  company_profile_history: `
    PERFORM record_activity('Company profile updated',
      format('%s · revision %s', NEW.section, NEW.revision),
      ARRAY[NEW.operation_id, NEW.company_id, NEW.record_id], NEW.actor);`,
  legal_company: `
    PERFORM record_activity('Legal company created',
      concat_ws(' · ', NEW.result->>'legalName', NEW.result->>'companyType'),
      ARRAY[NEW.operation_id, NEW.result->>'id'], NEW.actor);`,
  counter_batch_plans: batchActivity,
  night_closes: closing,
  production_inventory_entries: materials,
  finished_shortages: `
    PERFORM record_activity('Shortage · ' || NEW.status,
      format('Batch #%s · %s · %s units', NEW.batch, NEW.location, coalesce(NEW.resolution->>'foundQuantity', NEW.quantity::text)),
      ARRAY['Batch #' || NEW.batch, 'Shortage #' || NEW.number, NEW.evidence->>'submissionId', NEW.decision_id],
      coalesce(NEW.resolution->>'decidedBy', NEW.evidence->>'reportedBy'));`,
  material_planning_calendar: `
    IF NEW.changed THEN
      PERFORM record_activity('Planning calendar updated',
        format('Revision %s · %s %s', NEW.revision, jsonb_array_length(NEW.input->'periods'),
          CASE WHEN jsonb_array_length(NEW.input->'periods') = 1 THEN 'period' ELSE 'periods' END),
        ARRAY[NEW.operation_id], NEW.actor);
    END IF;`,
  production_material_profiles: `
    IF NEW.changed THEN
      PERFORM record_activity('Material settings updated', format('%s · %s · v%s', NEW.code, NEW.item->>'name', NEW.version),
      ARRAY[NEW.operation_id, NEW.code], NEW.actor);
    END IF;`,
  production_material_catalog: `
    PERFORM record_activity('Material added', format('%s · %s · %s', NEW.code, NEW.item->>'name', NEW.item->>'category'),
      ARRAY[NEW.operation_id, NEW.code], NEW.actor);`,
  procurement_events: `
    PERFORM record_activity(
      CASE NEW.input->>'action'
        WHEN 'supplier' THEN CASE WHEN (NEW.input->>'active')::boolean THEN 'Supplier saved' ELSE 'Supplier deactivated' END
        WHEN 'order' THEN 'Purchase order issued'
        WHEN 'indent' THEN 'Indent raised'
        WHEN 'quote' THEN 'Quotation recorded'
        ELSE 'Purchase record closed' END,
      concat_ws(' · ', (CASE NEW.input->>'action' WHEN 'order' THEN 'PO-' WHEN 'indent' THEN 'IND-'
        WHEN 'quote' THEN 'Q-' ELSE '#' END) || NEW.number, NEW.input->>'supplier',
        NEW.input->>'reference', NEW.input->>'reason'),
      ARRAY[NEW.operation_id, NEW.input->>'indentId', NEW.input->>'quoteId', NEW.input->>'previousId',
        NEW.input->>'targetId'] || ARRAY(SELECT item->>'code' FROM jsonb_array_elements(NEW.input->'lines') item), NEW.actor);`,
  production_material_bills: `
    PERFORM record_activity('Purchase bill posted',
      format('%s · %s · ₹%s', NEW.bill->>'supplier', NEW.bill->>'invoiceNumber', ((NEW.bill->>'total')::numeric / 100)::numeric(20,2))
        || CASE WHEN NEW.bill ? 'varianceAccepted' THEN ' · PO variance acknowledged' ELSE '' END,
      ARRAY[NEW.id, NEW.bill->>'orderId'] || ARRAY(SELECT item->>'code' FROM jsonb_array_elements(NEW.bill->'lines') item), NEW.bill->>'receivedBy');`,
  production_material_settlements: `
    PERFORM record_activity('Supplier ' || (NEW.settlement->>'action'),
      format('%s · %s · %s · ₹%s', NEW.settlement->>'supplier', NEW.settlement->>'invoiceNumber',
        NEW.settlement->>'reference', ((NEW.settlement->>'amount')::numeric / 100)::numeric(20,2)),
      ARRAY[NEW.id, NEW.bill_id, NEW.settlement->>'receiptId'], NEW.settlement->>'actor');`,
  production_material_receipts: `
    PERFORM record_activity('Materials received', format('%s · %s %s', NEW.receipt->>'name', NEW.receipt->>'quantity',
      CASE WHEN NEW.receipt->>'kind' = 'ingredient' THEN 'g' ELSE 'units' END),
      ARRAY[NEW.id, NEW.receipt->>'billId'], NEW.receipt->>'receivedBy');`,
  counter_menu_history: `
    PERFORM record_activity('Menu saved', format('%s · ₹%s · %s · v%s', NEW.product->>'name',
      ((NEW.product->>'price')::numeric / 100)::numeric(20,2),
      CASE WHEN NEW.product->>'active' = 'true' THEN 'active' ELSE 'archived' END, NEW.revision),
      ARRAY[NEW.operation_id, NEW.product->>'id']);`,
  counter_recipe_history: `
    PERFORM record_activity('Recipe saved', format('%s · v%s · %s ingredients · %s', NEW.product_id, NEW.revision,
      jsonb_array_length(NEW.ingredients), coalesce('Yield ' || NEW.yield_units, 'Yield unset')), ARRAY[NEW.operation_id, NEW.product_id]);`,
  closing_settings: `
    PERFORM record_activity('Close settings saved', concat_ws(' · ', 'Cutoff ' || (NEW.value->>'cutoff') || ' IST',
      'signer ' || coalesce(nullif(NEW.value->>'secondSigner',''), 'unassigned')), ARRAY[]::text[]);`,
  staff_directory_events: staffActivity,
  counter_settings: `PERFORM record_activity('Settings saved', NEW.section, ARRAY[]::text[]);`,
  counter_logos: `PERFORM record_activity('Logo added', 'Brand asset', ARRAY[NEW.id]);`,
}
