// Snapshots contain the entire batch history. Project just the new movement or
// decision. The photograph and operator-entered notes stay in their owning store.
const create = `
  IF TG_OP = 'INSERT' THEN
    IF data ? 'purchase' THEN
      PERFORM record_activity('Purchase received', format('%s · %s units · expires %s', item, data->>'quantity', data#>>'{output,expiry}'),
        refs, data#>>'{purchase,receivedBy}');
    ELSE
      PERFORM record_activity('Batch planned', format('%s · %s units · recipe v%s', item, data->>'quantity', data->>'recipeRevision'), refs);
    END IF;
    RETURN NULL;
  END IF;`

const stages = `
  IF data->'output' IS DISTINCT FROM prior->'output' THEN
    change := data->'output';
    PERFORM record_activity('Output confirmed', format('%s · %s units · made %s · expires %s',
      item, change->>'quantity', change->>'manufactured', change->>'expiry'), refs, data#>>'{materialUse,actor}');
  ELSIF data->'production' IS DISTINCT FROM prior->'production' THEN
    change := data->'production';
    PERFORM record_activity(CASE WHEN prior ? 'production' THEN 'Production updated' ELSE 'Production started' END,
      concat_ws(' · ', item, change->>'stage', concat(coalesce(change->>'startQuantity', data->>'quantity'), ' units'),
        'ready ' || to_char((change->>'expectedReadyAt')::timestamptz AT TIME ZONE 'Asia/Kolkata', 'DD Mon HH24:MI') || ' IST'),
      refs, data#>>'{materialUse,actor}');`

const movements = `
  ELSIF data->'dispatches' IS DISTINCT FROM prior->'dispatches'
     OR data->'receipts' IS DISTINCT FROM prior->'receipts' THEN
    outgoing := data->'dispatches' IS DISTINCT FROM prior->'dispatches';
    change := CASE WHEN outgoing THEN data->'dispatches'->-1 ELSE data->'receipts'->-1 END;
    PERFORM record_activity(CASE WHEN outgoing THEN 'Dispatched from bakery' ELSE 'Received at outlet' END,
      concat_ws(' · ', item, (change->>'quantity') || ' units', 'pieces ' || (change->>'pieces')),
      refs || ARRAY[change->>'operationId', change->>'dispatchId'], coalesce(change->>'dispatchedBy', change->>'receivedBy'));
  ELSIF data->'replenishments' IS DISTINCT FROM prior->'replenishments' THEN
    SELECT * INTO change FROM changed_entry(prior->'replenishments', data->'replenishments');
    PERFORM record_activity(CASE WHEN change ? 'cancelled' THEN 'Request cancelled' ELSE 'Replenishment requested' END,
      format('%s · %s units', item, (change->>'quantity')::int - (change->>'sent')::int), refs || (change->>'operationId'));`

const waste = `
  ELSIF data->'waste' IS DISTINCT FROM prior->'waste' THEN
    SELECT * INTO change FROM changed_entry(prior->'waste', data->'waste');
    PERFORM record_activity(CASE change->>'status'
      WHEN 'approved' THEN 'Disposal approved' WHEN 'rejected' THEN 'Disposal rejected'
      ELSE CASE WHEN change ? 'expiredTransfer' THEN 'Expired transfer recorded' ELSE 'Waste reported' END END,
      format('%s · %s units · %s', item, change->>'quantity', change->>'location'),
      refs || (change->>'operationId') || ARRAY(SELECT link->>'dispatchId' FROM jsonb_array_elements(change->'dispatchLinks') link),
      coalesce(change->>'decidedBy', change->>'reportedBy'));
  ELSIF data->'labelJob' IS DISTINCT FROM prior->'labelJob' THEN
    change := data#>'{labelJob,attempts,-1}';
    PERFORM record_activity('Label print requested', item || ' · unconfirmed',
      refs || (change->>'operationId'), change->>'requestedBy');
  ELSE
    PERFORM record_activity('Batch updated', item, refs);
  END IF;`

export const batchActivity = `
  DECLARE
    data jsonb := NEW.snapshot;
    prior jsonb := OLD.snapshot;
    item text := format('Batch #%s · %s', NEW.number, data->>'name');
    refs text[] := ARRAY['Batch #' || NEW.number, NEW.operation_id, data->>'productId', data#>>'{labelJob,id}'];
    change jsonb;
    outgoing boolean;
  BEGIN
    ${create}
    ${stages}
    ${movements}
    ${waste}
  END;`
