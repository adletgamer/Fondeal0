-- `solo` separation is a single-operator convenience for synthetic data only.
-- A decision on a real (non-sandbox) submission is always maker-checker
-- `enforced`, whatever the caller sends. Existing rows are untouched.
CREATE FUNCTION "fdo_kyb_solo_requires_sandbox"() RETURNS trigger AS $$
DECLARE submission_provider TEXT;
BEGIN
  IF NEW."separationMode" = 'solo' THEN
    SELECT "provider" INTO submission_provider FROM "KybSubmission" WHERE id = NEW."kybSubmissionId";
    IF submission_provider IS DISTINCT FROM 'sandbox' THEN
      RAISE EXCEPTION 'kyb_solo_requires_sandbox';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "KybDecision_solo_requires_sandbox"
BEFORE INSERT ON "KybDecision" FOR EACH ROW
EXECUTE FUNCTION "fdo_kyb_solo_requires_sandbox"();
