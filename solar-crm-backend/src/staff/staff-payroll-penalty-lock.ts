import { EntityManager } from 'typeorm';

export async function lockStaffPayrollPenaltyOperations(
  manager: EntityManager,
  staffId: number,
  payrollMonth: string,
): Promise<void> {
  if (
    !Number.isSafeInteger(staffId) ||
    staffId <= 0 ||
    staffId > 2147483647
  ) {
    throw new Error(
      'Invalid Staff ID for payroll lock',
    );
  }

  if (
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(
      payrollMonth,
    )
  ) {
    throw new Error(
      'Invalid payroll month for payroll lock',
    );
  }

  if (!manager.queryRunner?.isTransactionActive) {
    throw new Error(
      'Payroll penalty lock requires an active transaction',
    );
  }

  const lockKey =
    `STAFF_PAYROLL_PENALTY:${staffId}:${payrollMonth}`;

  await manager.query(
    `
      SELECT pg_advisory_xact_lock(
        hashtextextended($1::text, 0)
      )
    `,
    [lockKey],
  );
}