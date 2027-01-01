BEGIN;

CREATE TABLE public.project_dispute (
    id SERIAL PRIMARY KEY,

    "projectId" INTEGER NOT NULL
        REFERENCES public.project(id) ON DELETE RESTRICT,

    "legalCaseId" INTEGER NOT NULL
        REFERENCES public.legal_case(id) ON DELETE RESTRICT,

    "disputeNumber" VARCHAR(40) NOT NULL UNIQUE,

    status VARCHAR(40) NOT NULL DEFAULT 'OPEN',
    reason VARCHAR(50) NOT NULL,
    source VARCHAR(40) NOT NULL,

    "initialRemarks" TEXT NOT NULL,

    "projectValueAtOpening" NUMERIC(16,2) NOT NULL,
    "collectedAmountAtOpening" NUMERIC(16,2) NOT NULL,
    "outstandingAmountAtOpening" NUMERIC(16,2) NOT NULL,
    "initialDisputedAmount" NUMERIC(16,2) NOT NULL,
    "disputedAmount" NUMERIC(16,2) NOT NULL,

    "createdBy" INTEGER NOT NULL,
    "createdByName" VARCHAR(255) NOT NULL,
    "updatedBy" INTEGER,

    "closedBy" INTEGER,
    "closedAt" TIMESTAMPTZ,
    "closureRemarks" TEXT,

    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_project_dispute_status CHECK (
        status IN (
            'OPEN',
            'UNDER_DISCUSSION',
            'UNDER_LEGAL_REVIEW',
            'LEGAL_ACTION_INITIATED',
            'SETTLEMENT_AGREED',
            'ON_HOLD',
            'RESOLVED',
            'WITHDRAWN'
        )
    ),

    CONSTRAINT chk_project_dispute_reason CHECK (
        reason IN (
            'PAYMENT_REFUSAL',
            'PAYMENT_DELAY',
            'AMOUNT_DISAGREEMENT',
            'INSTALLATION_ISSUE',
            'QUALITY_ISSUE',
            'SUBSIDY_ISSUE',
            'LOAN_ISSUE',
            'AGREEMENT_DISAGREEMENT',
            'REFUND_DISAGREEMENT',
            'OTHER'
        )
    ),

    CONSTRAINT chk_project_dispute_source CHECK (
        source IN ('PROJECT', 'PAYMENT_COLLECTION')
    ),

    CONSTRAINT chk_project_dispute_amounts CHECK (
        "projectValueAtOpening" >= 0
        AND "collectedAmountAtOpening" >= 0
        AND "outstandingAmountAtOpening" >= 0
        AND "initialDisputedAmount" >= 0
        AND "disputedAmount" >= 0
        AND "initialDisputedAmount" <= "outstandingAmountAtOpening"
    ),

    CONSTRAINT chk_project_dispute_remarks CHECK (
        LENGTH(BTRIM("initialRemarks")) > 0
    ),

    CONSTRAINT chk_project_dispute_closure CHECK (
        (
            status IN ('RESOLVED', 'WITHDRAWN')
            AND "closedAt" IS NOT NULL
            AND "closedBy" IS NOT NULL
            AND NULLIF(BTRIM("closureRemarks"), '') IS NOT NULL
        )
        OR
        (
            status NOT IN ('RESOLVED', 'WITHDRAWN')
            AND "closedAt" IS NULL
            AND "closedBy" IS NULL
            AND "closureRemarks" IS NULL
        )
    )
);

CREATE INDEX idx_project_dispute_project_created
ON public.project_dispute ("projectId", "createdAt");

CREATE INDEX idx_project_dispute_status
ON public.project_dispute (status);

CREATE UNIQUE INDEX uq_project_dispute_active
ON public.project_dispute ("projectId")
WHERE status NOT IN ('RESOLVED', 'WITHDRAWN');

CREATE UNIQUE INDEX uq_project_dispute_legal_case
ON public.project_dispute ("legalCaseId");


CREATE TABLE public.project_dispute_history (
    id SERIAL PRIMARY KEY,

    "disputeId" INTEGER NOT NULL
        REFERENCES public.project_dispute(id) ON DELETE RESTRICT,

    action VARCHAR(50) NOT NULL,
    "previousStatus" VARCHAR(40),
    "newStatus" VARCHAR(40),

    remarks TEXT,
    metadata JSONB,

    "performedBy" INTEGER NOT NULL,
    "performedByName" VARCHAR(255) NOT NULL,

    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_project_dispute_history_action CHECK (
        action IN (
            'CREATED',
            'STATUS_CHANGED',
            'AMOUNT_UPDATED',
            'REMARK_ADDED',
            'LEGAL_CASE_CREATED',
            'EVIDENCE_UPLOADED',
            'RESOLUTION_RECOMMENDED',
            'RESOLUTION_REQUESTED',
            'RESOLUTION_APPROVED',
            'RESOLUTION_REJECTED',
            'RESOLUTION_CANCELLED',
            'RESOLVED',
            'WITHDRAWN'
        )
    )
);

CREATE INDEX idx_project_dispute_history_timeline
ON public.project_dispute_history ("disputeId", "createdAt");


COMMIT;
