export const supplyActivity = {
  site_supply_events: `
    PERFORM record_activity('Site inventory', format('Recorded %s', NEW.entry#>>'{change,action}'),
      ARRAY[NEW.operation_id, NEW.entry->>'siteId', NEW.entry#>>'{change,receiptId}', NEW.entry#>>'{change,issueId}'],
      NEW.entry->>'actor');`,
  production_material_bills: `
    IF NEW.bill ? 'matched' THEN RETURN NULL; END IF;
    PERFORM record_activity('Purchase bill posted',
      format('%s · %s · ₹%s', NEW.bill->>'supplier', NEW.bill->>'invoiceNumber', ((NEW.bill->>'total')::numeric / 100)::numeric(20,2))
        || CASE WHEN NEW.bill ? 'varianceAccepted' THEN ' · PO variance acknowledged' ELSE '' END,
      ARRAY[NEW.id, NEW.bill->>'orderId'] || ARRAY(SELECT item->>'code' FROM jsonb_array_elements(NEW.bill->'lines') item), NEW.bill->>'receivedBy');`,
  production_material_settlements: `
    IF NEW.settlement ? 'payable' THEN RETURN NULL; END IF;
    PERFORM record_activity('Supplier ' || (NEW.settlement->>'action'),
      format('%s · %s · %s · ₹%s', NEW.settlement->>'supplier', NEW.settlement->>'invoiceNumber',
        NEW.settlement->>'reference', ((NEW.settlement->>'amount')::numeric / 100)::numeric(20,2)),
      ARRAY[NEW.id, NEW.bill_id, NEW.settlement->>'receiptId'], NEW.settlement->>'actor');`,
  production_material_receipts: `
    PERFORM record_activity('Materials received', format('%s · %s %s', NEW.receipt->>'name', NEW.receipt->>'quantity',
      CASE WHEN NEW.receipt->>'kind' = 'ingredient' THEN 'g' ELSE 'units' END),
      ARRAY[NEW.id, NEW.receipt->>'billId'], NEW.receipt->>'receivedBy');`,
}
