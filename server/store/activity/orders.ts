import { activityAllocations } from '../stockRows'

const sale = `
  PERFORM record_activity(CASE WHEN NEW.receipt->>'billing' = 'credit' THEN 'Credit sale'
    WHEN (NEW.receipt#>>'{tender,cash}')::numeric > 0 AND (
      (NEW.receipt#>>'{tender,upi}')::numeric > 0 OR (NEW.receipt#>>'{tender,card}')::numeric > 0
    ) OR (NEW.receipt#>>'{tender,upi}')::numeric > 0 AND (NEW.receipt#>>'{tender,card}')::numeric > 0 THEN 'Split sale'
    WHEN (NEW.receipt#>>'{tender,upi}')::numeric > 0 THEN 'UPI sale'
    WHEN (NEW.receipt#>>'{tender,card}')::numeric > 0 THEN 'Card sale'
    ELSE 'Cash sale' END,
    format('Receipt #%s · ₹%s · %s', NEW.number, ((NEW.receipt->>'total')::numeric / 100)::numeric(20,2),
      (SELECT string_agg(format('%s × %s', line->>'quantity', line->>'name'), ', ')
         FROM jsonb_array_elements(NEW.receipt->'lines') line)),
    ARRAY['Receipt #' || NEW.number, NEW.operation_id] ||
       ARRAY(SELECT 'Batch #' || (line->>'batch') FROM jsonb_array_elements(NEW.receipt->'batches') line));`

const hold = `
  IF NEW.state = 'discarded' AND NEW.cancellation IS NOT NULL THEN
    PERFORM record_site_activity('Held order discarded',
      format('Cancel KOT %s · Revision %s · %s', NEW.sequence, NEW.cancellation->>'revision', NEW.cancellation->>'outlet'),
      ARRAY[NEW.operation_id, NEW.cancellation->>'operationId', NEW.outlet] ||
        ARRAY(SELECT 'Batch #' || (line->>'batch') FROM ${activityAllocations} orders,
          jsonb_array_elements(orders.allocation) line WHERE orders.order_id = NEW.operation_id),
      NEW.cancelled_by, NEW.cancellation->>'outlet');
  ELSIF NEW.state <> 'completed' THEN
    PERFORM record_activity(CASE WHEN TG_OP = 'INSERT' THEN 'Order held'
      WHEN NEW.state = 'discarded' THEN 'Held order discarded'
      WHEN NEW.held->>'revision' IS DISTINCT FROM OLD.held->>'revision' THEN 'Kitchen amendment'
      WHEN NEW.claim_id IS NULL THEN 'Payment claim released' ELSE 'Payment claimed' END,
      'Held order #' || NEW.sequence || coalesce(' · Revision ' || (NEW.held->>'revision'), ''), ARRAY[NEW.operation_id] ||
        ARRAY(SELECT 'Batch #' || (line->>'batch') FROM ${activityAllocations} orders,
          jsonb_array_elements(orders.allocation) line WHERE orders.order_id = NEW.operation_id));
  END IF;`

const cart = `
  PERFORM record_activity(CASE WHEN NEW.reason IS NULL THEN 'Cart recovered' ELSE 'Cart released' END,
    concat_ws(' · ', 'Order ' || left(NEW.order_id, 8),
      CASE WHEN NEW.reason ~* '(password|passcode|pin |bearer |token|api[ _-]?key|secret)'
        THEN 'Sensitive reason withheld' ELSE NEW.reason END),
    ARRAY[NEW.order_id, NEW.command, NEW.previous] ||
      ARRAY(SELECT 'Batch #' || (line->>'batch') FROM jsonb_array_elements(NEW.result->'allocation') line), NEW.actor);`

const reservation = `
  IF NEW.state = 'open' AND NEW.order_id NOT LIKE 'billing/%' AND NOT EXISTS (
    SELECT FROM operator_activity WHERE transaction_id = current_setting('aurvenik.activity')::jsonb->>'transactionId'
      AND action = 'Cart recovered'
  ) THEN
    PERFORM record_activity(CASE WHEN jsonb_array_length(NEW.change->'items') = 0 THEN 'Cart cleared'
      WHEN TG_OP = 'INSERT' THEN 'Cart opened'
      WHEN NEW.change->>'command' = OLD.change->>'command' AND NEW.change#>>'{payment,claimUntil}' <> '0' THEN 'Payment claimed'
      WHEN NEW.change->>'command' = OLD.change->>'command' THEN 'Payment claim released'
      ELSE 'Cart updated' END,
      concat_ws(' · ', 'Order ' || left(NEW.order_id, 8),
        (SELECT string_agg(format('%s × %s', line->>'quantity', line->>'productId'), ', ')
           FROM jsonb_array_elements(NEW.change->'items') line)),
      ARRAY[NEW.order_id, NEW.change->>'command'] ||
        ARRAY(SELECT DISTINCT 'Batch #' || (line->>'batch')
          FROM jsonb_array_elements(NEW.allocation || coalesce(OLD.allocation, '[]'::jsonb)) line),
      NEW.change->>'owner');
  END IF;`

export const orderActivity = {
  counter_sales: sale,
  counter_holds: hold,
  counter_stock_orders: reservation,
  counter_cart_actions: cart,
}
