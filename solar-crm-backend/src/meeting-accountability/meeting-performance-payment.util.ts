/**
 * Project amount calculation follows the
 * existing payroll qualification logic.
 *
 * The project query must use "project"
 * as its SQL alias.
 */
export const MEETING_PERFORMANCE_PROJECT_AMOUNT_SQL = `
  COALESCE(
    NULLIF(project."finalCost", 0),
    NULLIF(project."netAmount", 0),
    NULLIF(project."projectCost", 0),
    0
  )
`;

/**
 * Returns the first date on which cumulative
 * qualifying project receipts reached the
 * configured payment threshold.
 *
 * Required query parameter:
 * minimumProjectPaymentFraction
 *
 * Example:
 * 20% = 0.20
 */
export const MEETING_PERFORMANCE_PAYMENT_DATE_SQL = `
(
  SELECT
    MIN(threshold_row."eligibilityDate")

  FROM (
    SELECT
      approved_receipt."eligibilityDate",

      SUM(
        approved_receipt."receivedAmount"
      ) OVER (
        ORDER BY
          approved_receipt."eligibilityDate" ASC,
          approved_receipt."receiptId" ASC

        ROWS BETWEEN
          UNBOUNDED PRECEDING
          AND CURRENT ROW
      ) AS "runningTotal"

    FROM (
      SELECT
        receipt.id AS "receiptId",

        COALESCE(
          receipt."receivedAmount",
          0
        ) AS "receivedAmount",

        COALESCE(
          receipt."approvedAt",
          installment."approvedAt",
          receipt."paymentDate",
          receipt."createdAt"
        ) AS "eligibilityDate"

      FROM project_payment_receipts receipt

      INNER JOIN project_payment_installments installment
        ON installment.id =
          receipt."installmentId"

      WHERE
        receipt."projectId" = project.id

        AND COALESCE(
          receipt."isHidden",
          false
        ) = false

        AND COALESCE(
          installment."isHidden",
          false
        ) = false

        AND COALESCE(
          receipt."receivedAmount",
          0
        ) > 0

        AND (
          receipt."approvalStatus" =
            'APPROVED'

          OR (
            receipt."approvalStatus" =
              'PENDING'

            AND installment."approvalStatus" =
              'APPROVED'
          )
        )
    ) approved_receipt
  ) threshold_row

  WHERE
    ${MEETING_PERFORMANCE_PROJECT_AMOUNT_SQL} > 0

    AND threshold_row."runningTotal" >= (
      ${MEETING_PERFORMANCE_PROJECT_AMOUNT_SQL}
      *
      :minimumProjectPaymentFraction
    )
)
`;