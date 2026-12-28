export const financeActivity = {
  sandbox_upi_attempts: `
    PERFORM record_activity('Sandbox UPI QR created', 'Practice only', ARRAY[NEW.id, NEW.bill], NEW.attempt->>'owner');`,
  sandbox_upi_outcomes: `
    PERFORM record_activity('Sandbox UPI outcome', NEW.evidence->>'outcome',
      ARRAY[NEW.reference, NEW.evidence->>'bill'], NEW.evidence->>'actor');`,
  demand_drafts: `
    PERFORM record_activity('Demand draft', format('%s · %s', NEW.event->>'action', NEW.event->>'number'),
      ARRAY[NEW.operation_id, NEW.draft_id, NEW.invoice_id], NEW.event->>'actor');`,
  payment_settings: `
    PERFORM record_activity('Payment settings', format('Revision %s', NEW.revision),
      ARRAY[NEW.operation_id, NEW.scope], NEW.actor);`,
  preorder_advances: `
    PERFORM record_activity('Pre-order advance',
      format('B%s · ₹%s · %s', NEW.receipt->>'revision',
         ((NEW.receipt->>'amount')::numeric / 100)::numeric(20,2), NEW.receipt->>'method'),
      ARRAY[NEW.operation_id, NEW.booking_id], NEW.receipt->>'actor');`,
  preorder_refunds: `
    PERFORM record_activity(
      CASE WHEN NEW.action = 'approve' THEN 'Advance refund approved' ELSE 'Advance refund recorded' END,
      format('B%s · ₹%s · %s', NEW.event->>'revision',
        ((NEW.event->>'amount')::numeric / 100)::numeric(20,2), NEW.event->>'method'),
      ARRAY[NEW.operation_id, NEW.receipt_id, NEW.event->>'booking'], NEW.event->>'actor');`,
  company_pos_approvals: `
    PERFORM record_activity('POS billing', format('%s · revision %s',
      CASE WHEN NEW.entry->>'policy' IS NULL THEN 'Paused' ELSE 'Approved' END, NEW.revision),
      ARRAY[NEW.operation_id, NEW.entry->>'companyId'], NEW.entry->>'actor');`,
  company_billing: `
    PERFORM record_activity('Sales billing', format('%s · revision %s', NEW.entry#>>'{change,kind}', NEW.revision),
      ARRAY[NEW.operation_id, NEW.company_id, NEW.entry#>>'{change,original}', NEW.entry#>>'{document,number}'],
      NEW.entry->>'actor');`,
  company_payables: `
    PERFORM record_activity('Supplier accounting', format('%s · revision %s', NEW.entry#>>'{change,action}', NEW.revision),
      ARRAY[NEW.operation_id, NEW.company_id, NEW.entry#>>'{change,billId}', NEW.entry#>>'{change,receiptId}'],
      NEW.entry->>'actor');`,
  company_books: `
    IF NEW.proposal->>'source' IN ('payables', 'billing') THEN RETURN NULL; END IF;
    PERFORM record_activity('Company books updated',
      format('%s · entry %s', NEW.proposal->>'kind', NEW.revision),
      ARRAY[NEW.operation_id, NEW.company_id], NEW.actor);`,
}
