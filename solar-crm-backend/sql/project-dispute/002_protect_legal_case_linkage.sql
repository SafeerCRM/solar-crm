BEGIN;

CREATE OR REPLACE FUNCTION
public.protect_dispute_legal_case()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN

    IF NEW."projectId" IS DISTINCT FROM OLD."projectId"
       AND EXISTS (
           SELECT 1
           FROM public.project_dispute d
           WHERE d."legalCaseId" = OLD.id
       )
    THEN
        RAISE EXCEPTION
            'Cannot change project linked to a dispute legal case'
            USING ERRCODE = '23514';
    END IF;

    IF NEW."isArchived" = TRUE
       AND EXISTS (
           SELECT 1
           FROM public.project_dispute d
           WHERE d."legalCaseId" = OLD.id
             AND d.status NOT IN ('RESOLVED', 'WITHDRAWN')
       )
    THEN
        RAISE EXCEPTION
            'Cannot archive legal case while project dispute is active'
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;

END;
$$;

CREATE TRIGGER trg_protect_dispute_legal_case
BEFORE UPDATE OF "projectId", "isArchived"
ON public.legal_case
FOR EACH ROW
EXECUTE FUNCTION public.protect_dispute_legal_case();


CREATE OR REPLACE FUNCTION
public.validate_project_dispute_legal_link()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    linked_project_id INTEGER;
    linked_case_archived BOOLEAN;
BEGIN

    IF TG_OP = 'UPDATE' THEN
        IF NEW."projectId" IS DISTINCT FROM OLD."projectId"
           OR NEW."legalCaseId" IS DISTINCT FROM OLD."legalCaseId"
        THEN
            RAISE EXCEPTION
                'Dispute project and legal case linkage is immutable'
                USING ERRCODE = '23514';
        END IF;
    END IF;

    SELECT
        c."projectId",
        c."isArchived"
    INTO
        linked_project_id,
        linked_case_archived
    FROM public.legal_case c
    WHERE c.id = NEW."legalCaseId"
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Linked legal case does not exist'
            USING ERRCODE = '23503';
    END IF;

    IF linked_project_id IS DISTINCT FROM NEW."projectId" THEN
        RAISE EXCEPTION
            'Dispute and legal case must reference the same project'
            USING ERRCODE = '23514';
    END IF;

    IF linked_case_archived = TRUE
       AND NEW.status NOT IN ('RESOLVED', 'WITHDRAWN')
    THEN
        RAISE EXCEPTION
            'Active dispute cannot reference an archived legal case'
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;

END;
$$;

CREATE TRIGGER trg_validate_project_dispute_legal_link
BEFORE INSERT OR UPDATE OF "projectId", "legalCaseId", status
ON public.project_dispute
FOR EACH ROW
EXECUTE FUNCTION public.validate_project_dispute_legal_link();

COMMIT;
