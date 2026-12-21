export const customerActivity = {
  otp_settings_events: `
    PERFORM record_activity('Customer OTP settings', format('%s · revision %s',
      CASE WHEN NEW.enabled THEN 'enabled' ELSE 'disabled' END, NEW.revision), ARRAY[NEW.operation_id], NEW.actor);`,
  customer_events: `
    IF TG_OP = 'UPDATE' AND NEW.result->>'erased' = 'true' THEN RETURN NULL; END IF;
    PERFORM record_activity('Customer record', format('%s · revision %s', NEW.action, NEW.revision),
      ARRAY[NEW.operation_id], NEW.actor);`,
  customer_erasures: `
    PERFORM record_activity('Customer erasure', 'Profile removed across all revisions',
      ARRAY[NEW.operation_id], NEW.actor);`,
  customer_sales: `
    PERFORM record_activity('Customer order', 'Linked at checkout', ARRAY[NEW.sale_id], NEW.actor);`,
}
