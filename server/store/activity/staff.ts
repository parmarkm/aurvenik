// Only the public account snapshots participate. Verifiers, salts and fingerprints stay in the directory.
export const staffActivity = `
  DECLARE
    before_access text;
    after_access text;
    action_label text;
  BEGIN
    IF NEW.action = 'import-staff-file' THEN
      SELECT string_agg(format('%s (%s)', item->>'username', item->>'role'), ', ')
        INTO after_access FROM jsonb_array_elements(NEW.result->'accounts') item;
      action_label := 'Accounts imported';
    ELSE
      SELECT (item->>'role') || CASE WHEN (item->>'active')::boolean THEN ' active' ELSE ' disabled' END
        INTO before_access FROM staff_directory_events prior, jsonb_array_elements(prior.result->'accounts') item
        WHERE prior.revision = NEW.revision - 1 AND item->>'username' = NEW.subject;
      SELECT (item->>'role') || CASE WHEN (item->>'active')::boolean THEN ' active' ELSE ' disabled' END
        INTO after_access FROM jsonb_array_elements(NEW.result->'accounts') item WHERE item->>'username' = NEW.subject;
      action_label := CASE NEW.action WHEN 'create' THEN 'Account created'
        WHEN 'update-with-password' THEN 'Password reset' ELSE 'Access updated' END;
    END IF;
    PERFORM record_activity('Staff access changed',
      concat_ws(' · ', NEW.subject, action_label, concat_ws(' → ', before_access, after_access)),
      ARRAY[NEW.operation_id, NEW.subject], NEW.actor);
  END;`
