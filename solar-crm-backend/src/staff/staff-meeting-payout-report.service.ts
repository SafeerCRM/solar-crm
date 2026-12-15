import {
  Injectable,
  BadRequestException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { StaffMember } from './staff-member.entity';
import { StaffPayroll } from './staff-payroll.entity';

import {
  StaffMeetingPayoutCalculationService,
} from './staff-meeting-payout-calculation.service';

import {
  StaffMeetingPayoutPolicyService,
} from './staff-meeting-payout-policy.service';

@Injectable()
export class StaffMeetingPayoutReportService {
  constructor(
    @InjectRepository(StaffMember)
    private readonly staffRepository:
      Repository<StaffMember>,

    @InjectRepository(StaffPayroll)
    private readonly payrollRepository:
      Repository<StaffPayroll>,

    private readonly calculationService:
      StaffMeetingPayoutCalculationService,

    private readonly policyService:
      StaffMeetingPayoutPolicyService,
  ) {}

  async getReport(query: any) {
    const month = String(
      query?.month || '',
    ).trim();

    const period =
      this.calculationService.getMonthRange(month);

    const policy =
      await this.policyService.getEffectivePolicy(month);

    const staffId = query?.staffId
      ? Number(query.staffId)
      : null;

    if (
      staffId !== null &&
      (
        !Number.isSafeInteger(staffId) ||
        staffId <= 0
      )
    ) {
      throw new BadRequestException(
        'Invalid staff selection',
      );
    }

    const branch = String(
      query?.branch || '',
    ).trim().toLowerCase();

    const categoryId = String(
      query?.categoryId || '',
    ).trim();

    const payrollStatus = String(
      query?.payrollStatus || 'ALL',
    ).trim().toUpperCase();

    const search = String(
      query?.search || '',
    ).trim().toLowerCase();

    const staffMembers =
      await this.staffRepository.find({
        where: {
          staffRole: 'MEETING_MANAGER',
          isSupportingStaff: false,
        },
        order: {
          fullName: 'ASC',
        },
      });

    const payrolls =
      await this.payrollRepository.find({
        where: {
          payrollMonth: month,
          staffRole: 'MEETING_MANAGER',
          isHidden: false,
        },
        order: {
          id: 'DESC',
        },
      });

    const staffMap = new Map(
      staffMembers.map((staff) => [
        staff.id,
        staff,
      ]),
    );

    const payrollMap =
      new Map<number, StaffPayroll>();

    for (const payroll of payrolls) {
      if (payrollMap.has(payroll.staffId)) {
        throw new BadRequestException(
          `Multiple active payrolls found for staff ${payroll.staffId}`,
        );
      }

      payrollMap.set(
        payroll.staffId,
        payroll,
      );
    }

    const employeeIds = new Set<number>();

    for (const staff of staffMembers) {
      if (staff.isActive && !staff.isHidden) {
        employeeIds.add(staff.id);
      }
    }

    for (const payroll of payrolls) {
      employeeIds.add(payroll.staffId);
    }

    const employees = Array.from(employeeIds)
      .map((id) => {
        const staff = staffMap.get(id);
        const payroll = payrollMap.get(id);

        return {
          staffId: id,

          linkedUserId:
            payroll?.linkedUserId ??
            staff?.linkedUserId ??
            null,

          staffName:
            payroll?.staffName ||
            staff?.fullName ||
            `Staff ${id}`,

          employeeCode:
            payroll?.employeeCode ||
            staff?.employeeCode ||
            '',

          branchName:
            payroll?.branchName ||
            staff?.branchName ||
            '',

          isActive:
            !!staff?.isActive &&
            !staff?.isHidden,

          payrollId:
            payroll?.id || null,

          payrollStatus:
            payroll?.status ||
            'NOT_GENERATED',
        };
      })
      .sort((a, b) =>
        a.staffName.localeCompare(b.staffName),
      );

    const branches = Array.from(
      new Set(
        employees
          .map((item) => item.branchName)
          .filter(Boolean),
      ),
    ).sort();

    const selectedEmployees =
      employees.filter((item) => {
        if (
          staffId !== null &&
          item.staffId !== staffId
        ) {
          return false;
        }

        if (
          branch &&
          branch !== 'all' &&
          item.branchName.toLowerCase() !== branch
        ) {
          return false;
        }

        if (
          payrollStatus !== 'ALL' &&
          item.payrollStatus !== payrollStatus
        ) {
          return false;
        }

        if (
          search &&
          ![
            item.staffName,
            item.employeeCode,
            item.branchName,
          ].some((value) =>
            value.toLowerCase().includes(search),
          )
        ) {
          return false;
        }

        return true;
      });

    const rows: any[] = [];

    // Sequential calculation avoids excessive
    // concurrent database queries.

    for (const employee of selectedEmployees) {
      const payroll =
        payrollMap.get(employee.staffId);

      let payout: any = null;
      let calculationSource = '';
      let calculationMessage = '';

      if (payroll) {
        payout =
          payroll.calculationSnapshot
            ?.meetingManagerPayout || null;

        if (payout) {
          calculationSource =
            'PAYROLL_SNAPSHOT';
        } else {
          calculationSource =
            'LEGACY_PAYROLL';

          calculationMessage =
            'Payroll was generated without the new Meeting Manager payout policy.';
        }
      } else if (!policy?.isEnabled) {
        calculationSource =
          'POLICY_NOT_ENABLED';

        calculationMessage =
          'New payout policy is not enabled for this month.';
      } else if (!employee.linkedUserId) {
        calculationSource =
          'USER_NOT_LINKED';

        calculationMessage =
          'Employee must be linked to a CRM user.';
      } else {
        payout =
          await this.calculationService.calculate(
            month,
            employee.linkedUserId,
          );

        calculationSource = payout
          ? 'LIVE_PREVIEW'
          : 'POLICY_NOT_ENABLED';
      }

      if (
        categoryId &&
        categoryId !== 'ALL'
      ) {
        if (
          categoryId === 'NOT_ELIGIBLE'
            ? !payout || payout.eligibilityMet
            : payout?.category?.id !== categoryId
        ) {
          continue;
        }
      }

      rows.push({
        ...employee,

        calculationSource,
        calculationMessage,

        payout,

        payrollAmounts: payroll
          ? {
              basicSalary:
                Number(payroll.basicSalary || 0),

              incentiveAmount:
                Number(payroll.incentiveAmount || 0),

              grossSalary:
                Number(payroll.grossSalary || 0),

              netSalary:
                Number(payroll.netSalary || 0),

              siteInspectionIncentive:
                Number(
                  payroll.siteInspectionIncentiveAmount || 0,
                ),

              solarMitraIncentive:
                Number(
                  payroll.solarMitraCreatorIncentiveAmount || 0,
                ) +
                Number(
                  payroll.solarMitraProjectIncentiveAmount || 0,
                ) +
                Number(
                  payroll.solarMitraNetworkIncentiveAmount || 0,
                ),

              penaltyAmount:
                Number(payroll.penaltyAmount || 0),

              otherAllowance:
                Number(payroll.otherAllowance || 0),

              otherDeduction:
                Number(payroll.otherDeduction || 0),

              ownerOverrideApplied:
                payroll.ownerOverrideApplied,

              paidAt:
                payroll.paidAt || null,
            }
          : null,
      });
    }

    const calculatedRows =
      rows.filter((row) => row.payout);

    const sum = (field: string) =>
      calculatedRows.reduce(
        (total, row) =>
          total + Number(
            row.payout?.[field] || 0,
          ),
        0,
      );

    const money = (value: number) =>
      Math.round(value * 100) / 100;

    return {
      month,

      periodStart:
        period.periodStart.toISOString(),

      periodEnd:
        period.periodEnd.toISOString(),

      policy: policy || null,

      isPolicyEnabled:
        !!policy?.isEnabled,

      isMonthClosed:
        period.periodEnd.getTime() <= Date.now(),

      filters: {
        employees,
        branches,
        categories:
          policy?.categories || [],
      },

      summary: {
        totalEmployees:
          rows.length,

        calculatedEmployees:
          calculatedRows.length,

        eligibleEmployees:
          calculatedRows.filter(
            (row) => row.payout.eligibilityMet,
          ).length,

        totalVerifiedMeetings:
          sum('totalVerifiedMeetings'),

        totalEligibleMeetings:
          sum('eligibleMeetings'),

        totalPayableMeetings:
          sum('payableMeetings'),

        totalQualifyingProjects:
          sum('qualifyingProjects'),

        totalPayableProjects:
          sum('payableProjects'),

        totalMeetingPayout:
          money(sum('meetingPayout')),

        totalProjectIncentive:
          money(sum('projectIncentive')),

        totalPayout:
          money(sum('totalPayout')),

        totalPaidPayout:
          money(
            calculatedRows
              .filter(
                (row) =>
                  row.payrollStatus === 'PAID',
              )
              .reduce(
                (total, row) =>
                  total +
                  Number(row.payout.totalPayout || 0),
                0,
              ),
          ),

        notGenerated:
          rows.filter(
            (row) =>
              row.payrollStatus === 'NOT_GENERATED',
          ).length,

        generated:
          rows.filter(
            (row) =>
              row.payrollStatus === 'GENERATED',
          ).length,

        approved:
          rows.filter(
            (row) =>
              row.payrollStatus === 'APPROVED',
          ).length,

        paid:
          rows.filter(
            (row) =>
              row.payrollStatus === 'PAID',
          ).length,
      },

      data: rows,

      calculatedAt:
        new Date().toISOString(),
    };
  }
}
