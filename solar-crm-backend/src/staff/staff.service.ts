import { StaffMeetingPayoutCalculationService } from './staff-meeting-payout-calculation.service';
import { Project as InspectionReportProject } from '../project/project.entity';
import { ProjectInspection as InspectionReportProjectInspection } from '../project/project-inspection.entity';
import { StaffInspectionIncentivePolicy } from './staff-inspection-incentive-policy.entity';
import { EntityManager as InspectionPayrollEntityManager } from 'typeorm';
import { StaffInspectionIncentive } from './staff-inspection-incentive.entity';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import PDFDocument = require('pdfkit');
import type { Response } from 'express';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, ILike } from 'typeorm';
import { EntityManager } from 'typeorm';
import { StaffMember } from './staff-member.entity';
import { StaffDocument } from './staff-document.entity';
import { StaffAsset } from './staff-asset.entity';
import { StaffAttendance } from './staff-attendance.entity';
import { StaffLeave } from './staff-leave.entity';
import { EmployeePolicy } from './employee-policy.entity';
import { HrPolicy, HrPolicyType } from './hr-policy.entity';
import {
  StaffPayroll,
  StaffPayrollStatus,
} from './staff-payroll.entity';
import {
  StaffPayrollConditionFailureAction,
  StaffPayrollConditionOperator,
  StaffPayrollIncentiveCalculationType,
  StaffPayrollMetricType,
  StaffPayrollRule,
  StaffPayrollRuleScope,
  StaffPayrollSalaryMode,
  StaffPayrollTargetCalculationMode,
} from './staff-payroll-rule.entity';
import { IncentiveRule } from './incentive-rule.entity';
import {
  RecruitmentCandidate,
  RecruitmentStage,
} from './recruitment-candidate.entity';
import { RecruitmentCandidateDocument } from './recruitment-candidate-document.entity';

import {
  StaffPerformance,
  StaffPerformanceStatus,
} from './staff-performance.entity';

import {
  StaffPayrollMetricResolverService,
} from './staff-payroll-metric-resolver.service';

import {
  StaffPerformanceMetric,
} from './staff-performance-metric.entity';

import { PerformanceTemplate } from './performance-template.entity';

import { PerformanceTemplateMetric } from './performance-template-metric.entity';

import {
  PenaltyRule,
  PenaltyCalculationType,
} from './penalty-rule.entity';
import {
  StaffPenalty,
  StaffPenaltyStatus,
} from './staff-penalty.entity';
import { AttendanceLocation } from './attendance-location.entity';
import {
  StaffAttendanceLocationRule,
  StaffAttendancePolicy,
} from './staff-attendance-policy.entity';
import { StaffAttendanceOverride } from './staff-attendance-override.entity';
import {
  StaffAttendanceException,
  StaffAttendanceExceptionPunchType,
  StaffAttendanceExceptionStatus,
} from './staff-attendance-exception.entity';
import {
  StaffPayrollCalculatorService,
} from './staff-payroll-calculator.service';
import {
  SolarMitraNetworkService,
} from '../solar-mitra/solar-mitra-network.service';
import {
  lockStaffPayrollPenaltyOperations,
} from './staff-payroll-penalty-lock';
import {
  MeetingAccountabilityPenalty,
  MeetingAccountabilityPenaltyStatus,
} from '../meeting-accountability/meeting-accountability-penalty.entity';

@Injectable()
export class StaffService {
  constructor(
    @InjectRepository(StaffMember)
    private readonly staffRepo: Repository<StaffMember>,

    @InjectRepository(StaffDocument)
    private readonly documentRepo: Repository<StaffDocument>,

    @InjectRepository(StaffAsset)
    private readonly assetRepo: Repository<StaffAsset>,

    @InjectRepository(StaffAttendance)
private readonly attendanceRepo: Repository<StaffAttendance>,

@InjectRepository(StaffLeave)
private readonly leaveRepo: Repository<StaffLeave>,

@InjectRepository(EmployeePolicy)
private readonly employeePolicyRepo: Repository<EmployeePolicy>,

@InjectRepository(HrPolicy)
private readonly hrPolicyRepo: Repository<HrPolicy>,

@InjectRepository(StaffPayroll)
private readonly payrollRepo: Repository<StaffPayroll>,

@InjectRepository(StaffPayrollRule)
private readonly staffPayrollRuleRepo:
  Repository<StaffPayrollRule>,

@InjectRepository(IncentiveRule)
private readonly incentiveRuleRepo: Repository<IncentiveRule>,

@InjectRepository(RecruitmentCandidate)
private readonly recruitmentRepo: Repository<RecruitmentCandidate>,

@InjectRepository(RecruitmentCandidateDocument)
private readonly recruitmentDocumentRepo:
  Repository<RecruitmentCandidateDocument>,

@InjectRepository(StaffPerformance)
private readonly staffPerformanceRepo:
  Repository<StaffPerformance>,

@InjectRepository(StaffPerformanceMetric)
private readonly staffPerformanceMetricRepo:
  Repository<StaffPerformanceMetric>,

@InjectRepository(PerformanceTemplate)
private readonly performanceTemplateRepo:
  Repository<PerformanceTemplate>,

@InjectRepository(PerformanceTemplateMetric)
private readonly performanceTemplateMetricRepo:
  Repository<PerformanceTemplateMetric>,

@InjectRepository(PenaltyRule)
private readonly penaltyRuleRepository:
  Repository<PenaltyRule>,

@InjectRepository(StaffPenalty)
private readonly staffPenaltyRepository:
  Repository<StaffPenalty>,

@InjectRepository(AttendanceLocation)
private readonly attendanceLocationRepo:
  Repository<AttendanceLocation>,

@InjectRepository(StaffAttendancePolicy)
private readonly attendancePolicyRepo: Repository<StaffAttendancePolicy>,

@InjectRepository(StaffAttendanceOverride)
private readonly attendanceOverrideRepo: Repository<StaffAttendanceOverride>,

@InjectRepository(StaffAttendanceException)
private readonly attendanceExceptionRepo:
  Repository<StaffAttendanceException>,

private readonly payrollCalculator:
  StaffPayrollCalculatorService,
    private readonly meetingPayoutCalculationService:
      StaffMeetingPayoutCalculationService,


private readonly payrollMetricResolverService:
  StaffPayrollMetricResolverService,

private readonly solarMitraNetworkService:
  SolarMitraNetworkService,
) {}

private normalizeBloodGroup(value: unknown): string | null {
  const bloodGroup = String(value ?? '')
    .trim()
    .toUpperCase()
    .replace(/−/g, '-');

  if (!bloodGroup) {
    return null;
  }

  const allowedBloodGroups = [
    'A+',
    'A-',
    'B+',
    'B-',
    'AB+',
    'AB-',
    'O+',
    'O-',
  ];

  if (!allowedBloodGroups.includes(bloodGroup)) {
    throw new BadRequestException(
      'Please select a valid blood group',
    );
  }

  return bloodGroup;
}

async getFilterOptions() {
  const [branches, departments] = await Promise.all([
    this.staffRepo
      .createQueryBuilder('staff')
      .select('DISTINCT staff.branchName', 'value')
      .where('staff.branchName IS NOT NULL')
      .andWhere("TRIM(staff.branchName) <> ''")
      .orderBy('staff.branchName', 'ASC')
      .getRawMany<{ value: string }>(),

    this.staffRepo
      .createQueryBuilder('staff')
      .select('DISTINCT staff.department', 'value')
      .where('staff.department IS NOT NULL')
      .andWhere("TRIM(staff.department) <> ''")
      .orderBy('staff.department', 'ASC')
      .getRawMany<{ value: string }>(),
  ]);

  return {
    branches: branches.map((item) => item.value),
    departments: departments.map((item) => item.value),
    bloodGroups: [
      'A+',
      'A-',
      'B+',
      'B-',
      'AB+',
      'AB-',
      'O+',
      'O-',
    ],
  };
}

  async findAll(query: any) {
    const page = Math.max(Number(query.page || 1), 1);
    const limit = Math.min(Math.max(Number(query.limit || 20), 1), 100);
    const showHidden = query.showHidden === 'true';

    const search =
  String(query.search || '').trim();

const baseWhere: any = {
  isHidden: showHidden,
};

if (query.branchName) {
  baseWhere.branchName =
    query.branchName;
}

if (query.department) {
  baseWhere.department =
    query.department;
}

if (query.designation) {
  baseWhere.designation =
    query.designation;
}

if (query.bloodGroup) {
  const bloodGroup = this.normalizeBloodGroup(
    query.bloodGroup,
  );

  if (bloodGroup) {
    baseWhere.bloodGroup = bloodGroup;
  }
}

const where = search
  ? [
      {
        ...baseWhere,
        fullName:
          ILike(`%${search}%`),
      },
      {
        ...baseWhere,
        employeeCode:
          ILike(`%${search}%`),
      },
      {
        ...baseWhere,
        mobile:
          ILike(`%${search}%`),
      },
    ]
  : baseWhere;

const [data, total] = await this.staffRepo
  .createQueryBuilder('staff')
  .addSelect('staff.bloodGroup')
  .where(where)
  .orderBy('staff.createdAt', 'DESC')
  .addOrderBy('staff.id', 'DESC')
  .skip((page - 1) * limit)
  .take(limit)
  .getManyAndCount();

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  async create(body: any, user: any) {
  if (!String(body.fullName || '').trim()) {
    throw new BadRequestException('Staff full name is required');
  }

  const monthlyBasicSalary = Number(
    body.monthlyBasicSalary || 0,
  );

  if (
    !Number.isFinite(monthlyBasicSalary) ||
    monthlyBasicSalary < 0
  ) {
    throw new BadRequestException(
      'Monthly basic salary must be a valid non-negative amount',
    );
  }

  const reportingManagerId =
    body.reportingManagerId === undefined ||
    body.reportingManagerId === null ||
    body.reportingManagerId === ''
      ? null
      : Number(body.reportingManagerId);

  if (
    reportingManagerId !== null &&
    (!Number.isInteger(reportingManagerId) ||
      reportingManagerId <= 0)
  ) {
    throw new BadRequestException(
      'Reporting manager is invalid',
    );
  }

  const staff = this.staffRepo.create({
  ...body,

  bloodGroup: this.normalizeBloodGroup(
    body.bloodGroup,
  ),

  fullName: String(body.fullName).trim(),

    linkedUserId:
      body.linkedUserId === undefined ||
      body.linkedUserId === null ||
      body.linkedUserId === ''
        ? null
        : Number(body.linkedUserId),

    monthlyBasicSalary,
    isSupportingStaff:
      body.isSupportingStaff === true,

    reportingManagerId,
    reportingManagerName: String(
      body.reportingManagerName || '',
    ).trim(),

    isActive: body.isActive !== false,
    isHidden: false,
  });

  return this.staffRepo.save(staff);
}

  async update(id: number, body: any) {
  const staff = await this.staffRepo.findOne({
    where: { id },
  });

  if (!staff) {
    throw new NotFoundException('Staff not found');
  }

  if (body.fullName !== undefined) {
    const fullName = String(
      body.fullName || '',
    ).trim();

    if (!fullName) {
      throw new BadRequestException(
        'Staff full name is required',
      );
    }

    staff.fullName = fullName;
  }

  if (body.monthlyBasicSalary !== undefined) {
    const monthlyBasicSalary = Number(
      body.monthlyBasicSalary || 0,
    );

    if (
      !Number.isFinite(monthlyBasicSalary) ||
      monthlyBasicSalary < 0
    ) {
      throw new BadRequestException(
        'Monthly basic salary must be a valid non-negative amount',
      );
    }

    staff.monthlyBasicSalary =
      monthlyBasicSalary;
  }

  if (body.isSupportingStaff !== undefined) {
    staff.isSupportingStaff =
      body.isSupportingStaff === true;
  }

  if (body.reportingManagerId !== undefined) {
    if (
      body.reportingManagerId === null ||
      body.reportingManagerId === ''
    ) {
      staff.reportingManagerId = null;
      staff.reportingManagerName = '';
    } else {
      const reportingManagerId = Number(
        body.reportingManagerId,
      );

      if (
        !Number.isInteger(reportingManagerId) ||
        reportingManagerId <= 0
      ) {
        throw new BadRequestException(
          'Reporting manager is invalid',
        );
      }

      if (reportingManagerId === staff.id) {
        throw new BadRequestException(
          'A staff member cannot report to themselves',
        );
      }

      staff.reportingManagerId =
        reportingManagerId;
    }
  }

  if (body.reportingManagerName !== undefined) {
    staff.reportingManagerName = String(
      body.reportingManagerName || '',
    ).trim();
  }

  if (body.linkedUserId !== undefined) {
    staff.linkedUserId =
      body.linkedUserId === null ||
      body.linkedUserId === ''
        ? null
        : Number(body.linkedUserId);
  }

  if (body.bloodGroup !== undefined) {
  staff.bloodGroup = this.normalizeBloodGroup(
    body.bloodGroup,
  );
}

  const protectedFields = new Set([
  'id',
  'monthlyBasicSalary',
  'isSupportingStaff',
  'reportingManagerId',
  'reportingManagerName',
  'linkedUserId',
  'fullName',
  'bloodGroup',
  'createdAt',
]);

  Object.entries(body).forEach(([key, value]) => {
    if (!protectedFields.has(key)) {
      (staff as any)[key] = value;
    }
  });

  return this.staffRepo.save(staff);
}

  async hide(id: number, body: any, user: any) {
    const staff = await this.staffRepo.findOne({ where: { id } });

    if (!staff) {
      throw new NotFoundException('Staff not found');
    }

    staff.isHidden = true;
    staff.isActive = false;
    staff.hiddenAt = new Date();
    staff.hiddenBy = user?.id || null;
    staff.hiddenByName = user?.name || '';
    staff.hiddenReason = body?.reason || '';

    return this.staffRepo.save(staff);
  }

  async restore(id: number, body: any, user: any) {
    const staff = await this.staffRepo.findOne({ where: { id } });

    if (!staff) {
      throw new NotFoundException('Staff not found');
    }

    staff.isHidden = false;
    staff.isActive = true;
    staff.restoredAt = new Date();
    staff.restoredBy = user?.id || null;
    staff.restoredByName = user?.name || '';
    staff.restoreReason = body?.reason || '';

    return this.staffRepo.save(staff);
  }

  async updatePhoto(id: number, body: any) {
    const staff = await this.staffRepo.findOne({ where: { id } });

    if (!staff) {
      throw new NotFoundException('Staff not found');
    }

    staff.photoUrl = body.photoUrl || '';

    return this.staffRepo.save(staff);
  }

  async addDocument(body: any, user: any) {
    if (!body.staffId || !body.fileUrl) {
      throw new BadRequestException('Staff and file URL are required');
    }

    const document = this.documentRepo.create({
      staffId: Number(body.staffId),
      documentType: body.documentType || 'OTHER',
      fileName: body.fileName || '',
      fileUrl: body.fileUrl,
      uploadedBy: user?.id || null,
      uploadedByName: user?.name || '',
      remarks: body.remarks || '',
      isHidden: false,
    });

    return this.documentRepo.save(document);
  }

  async getDocuments(staffId: number) {
    return this.documentRepo.find({
      where: {
        staffId,
        isHidden: false,
      },
      order: { createdAt: 'DESC' },
    });
  }

  async hideDocument(id: number) {
    const document = await this.documentRepo.findOne({ where: { id } });

    if (!document) {
      throw new NotFoundException('Document not found');
    }

    document.isHidden = true;

    return this.documentRepo.save(document);
  }

  async addAsset(body: any) {
    if (!body.staffId || !body.assetName) {
      throw new BadRequestException('Staff and asset name are required');
    }

    const asset = this.assetRepo.create({
      staffId: Number(body.staffId),
      assetType: body.assetType || 'OTHER',
      assetName: body.assetName,
      assetNumber: body.assetNumber || '',
      assignedDate: body.assignedDate || null,
      returnedDate: body.returnedDate || null,
      isActive: body.isActive !== false,
      remarks: body.remarks || '',
      isHidden: false,
    });

    return this.assetRepo.save(asset);
  }

  async getAssets(staffId: number) {
    return this.assetRepo.find({
      where: {
        staffId,
        isHidden: false,
      },
      order: { createdAt: 'DESC' },
    });
  }

  async hideAsset(id: number) {
    const asset = await this.assetRepo.findOne({ where: { id } });

    if (!asset) {
      throw new NotFoundException('Asset not found');
    }

    asset.isHidden = true;
    asset.isActive = false;

    return this.assetRepo.save(asset);
  }

  private async uploadFileToSupabase(
  file: any,
  folder: string,
  allowedTypes: string[],
  maxSizeMb = 20,
) {
  if (!file) {
    throw new BadRequestException('File is required');
  }

  const mimeType = String(file.mimetype || '');

  const isAllowed = allowedTypes.some((type) =>
    type.endsWith('/')
      ? mimeType.startsWith(type)
      : mimeType === type,
  );

  if (!isAllowed) {
    throw new BadRequestException('File type is not allowed');
  }

  const maxSize = maxSizeMb * 1024 * 1024;

  if (file.size > maxSize) {
    throw new BadRequestException(`File must be less than ${maxSizeMb} MB`);
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bucket = 'project-documents';

  if (!supabaseUrl || !serviceKey) {
    throw new BadRequestException('Supabase storage is not configured');
  }

  const { createClient } = await import('@supabase/supabase-js');
  const supabase = createClient(supabaseUrl, serviceKey);

  const extension =
    String(file.originalname || '').split('.').pop() || 'file';

  const filePath = `${folder}/${Date.now()}-${Math.round(
    Math.random() * 1e9,
  )}.${extension}`;

  const uploadResult = await supabase.storage
    .from(bucket)
    .upload(filePath, file.buffer, {
      contentType: mimeType,
    });

  if (uploadResult.error) {
    throw new BadRequestException(uploadResult.error.message);
  }

  const publicUrl = supabase.storage
    .from(bucket)
    .getPublicUrl(filePath).data.publicUrl;

  return {
    fileUrl: publicUrl,
  };
}

async uploadAttendancePhoto(file: any) {
  return this.uploadFileToSupabase(
    file,
    'staff-attendance',
    ['image/'],
    10,
  );
}

private getTodayDate() {
  return new Date().toISOString().split('T')[0];
}

private calculateWorkingHours(punchIn?: Date, punchOut?: Date) {
  if (!punchIn || !punchOut) return 0;

  const diffMs = new Date(punchOut).getTime() - new Date(punchIn).getTime();

  if (diffMs <= 0) return 0;

  return Number((diffMs / (1000 * 60 * 60)).toFixed(2));
}

async punchIn(body: any, user: any) {
  let staffId = body.staffId;

  if (!staffId) {
    const linkedStaff =
      await this.getMyStaffProfile(user);

    staffId = linkedStaff.id;
  }

  const staff = await this.staffRepo.findOne({
    where: {
      id: Number(staffId),
      isHidden: false,
    },
  });

  if (!staff) {
    throw new NotFoundException(
      'Staff not found',
    );
  }

  const attendanceDate =
    body.attendanceDate ||
    this.getTodayDate();

  const existing =
    await this.attendanceRepo.findOne({
      where: {
        staffId: staff.id,
        attendanceDate,
      },
    });

  if (existing?.punchInTime) {
    throw new BadRequestException(
      'Staff already punched in today',
    );
  }

  const attemptedAt = new Date();

  const locationEvaluation =
    await this.evaluateAttendanceLocation(
      staff.id,
      attendanceDate,
      'PUNCH_IN',
      body.latitude,
      body.longitude,
    );

  if (!locationEvaluation.allowed) {
    throw new BadRequestException({
      message:
        `Punch in is allowed only within ${locationEvaluation.allowedRadiusMeters} metres of ${locationEvaluation.location?.name || 'the approved attendance location'}`,
      code:
        'ATTENDANCE_LOCATION_OUTSIDE_RADIUS',
      canRequestException: true,
      punchType: 'PUNCH_IN',
      staffId: staff.id,
      staffName: staff.fullName || '',
      employeeCode:
        staff.employeeCode || '',
      attendanceDate,
      attemptedAt:
        attemptedAt.toISOString(),
      latitude:
        locationEvaluation.latitude,
      longitude:
        locationEvaluation.longitude,
      gpsAddress:
        String(body.gpsAddress || ''),
      photoUrl:
        String(body.photoUrl || ''),
      attendanceLocationId:
        locationEvaluation.location?.id ||
        null,
      attendanceLocationName:
        locationEvaluation.location?.name ||
        '',
      distanceMeters:
        locationEvaluation.distanceMeters,
      allowedRadiusMeters:
        locationEvaluation.allowedRadiusMeters,
      ruleSource:
        locationEvaluation.ruleSource,
      overrideReason:
        locationEvaluation.overrideReason ||
        '',
    });
  }

  const attendance =
    existing ||
    this.attendanceRepo.create({
      staffId: staff.id,
      staffName: staff.fullName,
      employeeCode:
        staff.employeeCode || '',
      attendanceDate,
    });

  attendance.punchInTime = attemptedAt;

  attendance.punchInLatitude = String(
    locationEvaluation.latitude,
  );

  attendance.punchInLongitude = String(
    locationEvaluation.longitude,
  );

  attendance.punchInGpsAddress =
    body.gpsAddress || '';

  attendance.punchInPhotoUrl =
    body.photoUrl || '';

  attendance.status =
    body.status || 'PRESENT';

  attendance.remarks =
    body.remarks ||
    attendance.remarks ||
    '';

  attendance.createdBy =
    user?.id || null;

  attendance.createdByName =
    user?.name || '';

  return this.attendanceRepo.save(
    attendance,
  );
}

async punchOut(body: any, user: any) {
  let staffId = body.staffId;

  if (!staffId) {
    const linkedStaff =
      await this.getMyStaffProfile(user);

    staffId = linkedStaff.id;
  }

  const attendanceDate =
    body.attendanceDate ||
    this.getTodayDate();

  const attendance =
    await this.attendanceRepo.findOne({
      where: {
        staffId: Number(staffId),
        attendanceDate,
      },
    });

  if (
    !attendance ||
    !attendance.punchInTime
  ) {
    throw new BadRequestException(
      'Punch in is required before punch out',
    );
  }

  if (attendance.punchOutTime) {
    throw new BadRequestException(
      'Staff already punched out today',
    );
  }

  const attemptedAt = new Date();

  const locationEvaluation =
    await this.evaluateAttendanceLocation(
      attendance.staffId,
      attendanceDate,
      'PUNCH_OUT',
      body.latitude,
      body.longitude,
    );

  if (!locationEvaluation.allowed) {
    throw new BadRequestException({
      message:
        `Punch out is allowed only within ${locationEvaluation.allowedRadiusMeters} metres of ${locationEvaluation.location?.name || 'the approved attendance location'}`,
      code:
        'ATTENDANCE_LOCATION_OUTSIDE_RADIUS',
      canRequestException: true,
      punchType: 'PUNCH_OUT',
      staffId: attendance.staffId,
      staffName:
        attendance.staffName || '',
      employeeCode:
        attendance.employeeCode || '',
      attendanceDate,
      attemptedAt:
        attemptedAt.toISOString(),
      latitude:
        locationEvaluation.latitude,
      longitude:
        locationEvaluation.longitude,
      gpsAddress:
        String(body.gpsAddress || ''),
      photoUrl:
        String(body.photoUrl || ''),
      attendanceLocationId:
        locationEvaluation.location?.id ||
        null,
      attendanceLocationName:
        locationEvaluation.location?.name ||
        '',
      distanceMeters:
        locationEvaluation.distanceMeters,
      allowedRadiusMeters:
        locationEvaluation.allowedRadiusMeters,
      ruleSource:
        locationEvaluation.ruleSource,
      overrideReason:
        locationEvaluation.overrideReason ||
        '',
    });
  }

  attendance.punchOutTime = attemptedAt;

  attendance.punchOutLatitude = String(
    locationEvaluation.latitude,
  );

  attendance.punchOutLongitude = String(
    locationEvaluation.longitude,
  );

  attendance.punchOutGpsAddress =
    body.gpsAddress || '';

  attendance.punchOutPhotoUrl =
    body.photoUrl || '';

  attendance.workingHours =
    this.calculateWorkingHours(
      attendance.punchInTime,
      attendance.punchOutTime,
    );

  attendance.remarks =
    body.remarks ||
    attendance.remarks ||
    '';

  if (
    attendance.workingHours > 0 &&
    attendance.workingHours < 4
  ) {
    attendance.status =
      'HALF_DAY' as any;
  }

  return this.attendanceRepo.save(
    attendance,
  );
}

async getAttendance(query: any) {
  const page = Math.max(
    Number(query.page || 1),
    1,
  );

  const limit = Math.min(
    Math.max(
      Number(query.limit || 20),
      1,
    ),
    100,
  );

  const queryBuilder =
    this.attendanceRepo
      .createQueryBuilder(
        'attendance',
      );

  if (query.staffId) {
    queryBuilder.andWhere(
      'attendance.staffId = :staffId',
      {
        staffId:
          Number(query.staffId),
      },
    );
  }

  if (query.date) {
    queryBuilder.andWhere(
      'attendance.attendanceDate = :date',
      {
        date: query.date,
      },
    );
  } else {
    if (query.fromDate) {
      queryBuilder.andWhere(
        'attendance.attendanceDate >= :fromDate',
        {
          fromDate:
            query.fromDate,
        },
      );
    }

    if (query.toDate) {
      queryBuilder.andWhere(
        'attendance.attendanceDate <= :toDate',
        {
          toDate:
            query.toDate,
        },
      );
    }
  }

  queryBuilder
    .orderBy(
      'attendance.attendanceDate',
      'DESC',
    )
    .addOrderBy(
      'attendance.createdAt',
      'DESC',
    )
    .skip(
      (page - 1) *
        limit,
    )
    .take(limit);

  const [data, total] =
    await queryBuilder
      .getManyAndCount();

  let approvedLeaves: any[] = [];

  if (
    query.staffId &&
    query.fromDate &&
    query.toDate &&
    !query.date
  ) {
    approvedLeaves =
      await this.leaveRepo
        .createQueryBuilder(
          'leave',
        )
        .where(
          'leave.staffId = :staffId',
          {
            staffId:
              Number(
                query.staffId,
              ),
          },
        )
        .andWhere(
          'leave.status = :status',
          {
            status:
              'APPROVED',
          },
        )
        .andWhere(
          `
          COALESCE(
            leave.isHidden,
            false
          ) = false
          `,
        )
        .andWhere(
          'leave.fromDate <= :toDate',
          {
            toDate:
              query.toDate,
          },
        )
        .andWhere(
          'leave.toDate >= :fromDate',
          {
            fromDate:
              query.fromDate,
          },
        )
        .orderBy(
          'leave.fromDate',
          'ASC',
        )
        .getMany();
  }

  return {
    data,
    approvedLeaves,
    total,
    page,
    limit,

    totalPages:
      Math.ceil(
        total / limit,
      ) || 1,
  };
}

async getMyStaffProfile(user: any) {
  const staff = await this.staffRepo.findOne({
    where: {
      linkedUserId: user?.id,
      isHidden: false,
    },
  });

  if (!staff) {
    throw new NotFoundException(
      'No staff profile linked with your login. Please contact HR.',
    );
  }

  return staff;
}

async getMyAttendance(
  query: any,
  user: any,
) {
  const staff =
    await this.getMyStaffProfile(
      user,
    );

  const page = Math.max(
    Number(query.page || 1),
    1,
  );

  const limit = Math.min(
    Math.max(
      Number(query.limit || 20),
      1,
    ),
    100,
  );

  const queryBuilder =
    this.attendanceRepo
      .createQueryBuilder(
        'attendance',
      )
      .where(
        'attendance.staffId = :staffId',
        {
          staffId:
            staff.id,
        },
      );

  if (query.date) {
    queryBuilder.andWhere(
      'attendance.attendanceDate = :date',
      {
        date:
          query.date,
      },
    );
  } else {
    if (query.fromDate) {
      queryBuilder.andWhere(
        'attendance.attendanceDate >= :fromDate',
        {
          fromDate:
            query.fromDate,
        },
      );
    }

    if (query.toDate) {
      queryBuilder.andWhere(
        'attendance.attendanceDate <= :toDate',
        {
          toDate:
            query.toDate,
        },
      );
    }
  }

  queryBuilder
    .orderBy(
      'attendance.attendanceDate',
      'DESC',
    )
    .addOrderBy(
      'attendance.createdAt',
      'DESC',
    )
    .skip(
      (page - 1) *
        limit,
    )
    .take(limit);

  const [data, total] =
    await queryBuilder
      .getManyAndCount();

  let approvedLeaves: any[] = [];

  if (
    query.fromDate &&
    query.toDate &&
    !query.date
  ) {
    approvedLeaves =
      await this.leaveRepo
        .createQueryBuilder(
          'leave',
        )
        .where(
          'leave.staffId = :staffId',
          {
            staffId:
              staff.id,
          },
        )
        .andWhere(
          'leave.status = :status',
          {
            status:
              'APPROVED',
          },
        )
        .andWhere(
          `
          COALESCE(
            leave.isHidden,
            false
          ) = false
          `,
        )
        .andWhere(
          'leave.fromDate <= :toDate',
          {
            toDate:
              query.toDate,
          },
        )
        .andWhere(
          'leave.toDate >= :fromDate',
          {
            fromDate:
              query.fromDate,
          },
        )
        .orderBy(
          'leave.fromDate',
          'ASC',
        )
        .getMany();
  }

  return {
    staff,
    data,
    approvedLeaves,
    total,
    page,
    limit,

    totalPages:
      Math.ceil(
        total / limit,
      ) || 1,
  };
}

private getLeaveMonthRange(
  payrollMonth?: string,
) {
  const normalizedMonth = String(
    payrollMonth || '',
  ).trim();

  if (
    !normalizedMonth ||
    !/^\d{4}-\d{2}$/.test(
      normalizedMonth,
    )
  ) {
    return {
      payrollMonth: null,
      monthStart: null,
      nextMonthStart: null,
    };
  }

  const [year, month] =
    normalizedMonth
      .split('-')
      .map(Number);

  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12
  ) {
    throw new BadRequestException(
      'Payroll month must be in YYYY-MM format',
    );
  }

  const monthStart =
    `${year}-${String(
      month,
    ).padStart(2, '0')}-01`;

  const nextMonthDate =
    new Date(
      Date.UTC(
        year,
        month,
        1,
      ),
    );

  const nextMonthStart =
    nextMonthDate
      .toISOString()
      .slice(0, 10);

  return {
    payrollMonth:
      normalizedMonth,
    monthStart,
    nextMonthStart,
  };
}

private async getLeaveSummary(
  staffId?: number,
  payrollMonth?: string,
) {
  const {
    payrollMonth:
      normalizedMonth,
    monthStart,
    nextMonthStart,
  } = this.getLeaveMonthRange(
    payrollMonth,
  );

  const qb =
    this.leaveRepo
      .createQueryBuilder('leave')
      .select(
        'COUNT(*)',
        'totalRequests',
      )
      .addSelect(
        `
        COUNT(*) FILTER (
          WHERE leave.status = 'APPROVED'
        )
        `,
        'approvedRequests',
      )
      .addSelect(
        `
        COALESCE(
          SUM(
            CASE
              WHEN leave.status = 'APPROVED'
              THEN leave."totalDays"
              ELSE 0
            END
          ),
          0
        )
        `,
        'approvedDays',
      )
      .addSelect(
        `
        COUNT(*) FILTER (
          WHERE leave.status = 'PENDING'
        )
        `,
        'pendingRequests',
      )
      .addSelect(
        `
        COUNT(*) FILTER (
          WHERE leave.status = 'REJECTED'
        )
        `,
        'rejectedRequests',
      )
      .addSelect(
        `
        COUNT(*) FILTER (
          WHERE leave.status = 'CANCELLED'
        )
        `,
        'cancelledRequests',
      )
      .where(
        `
        COALESCE(
          leave.isHidden,
          false
        ) = false
        `,
      );

  if (staffId) {
    qb.andWhere(
      'leave.staffId = :staffId',
      {
        staffId:
          Number(staffId),
      },
    );
  }

  if (
    monthStart &&
    nextMonthStart
  ) {
    qb
      .andWhere(
        `
        leave.fromDate <
        :nextMonthStart
        `,
        {
          nextMonthStart,
        },
      )
      .andWhere(
        `
        leave.toDate >=
        :monthStart
        `,
        {
          monthStart,
        },
      );
  }

  const raw =
    await qb.getRawOne();

  return {
    payrollMonth:
      normalizedMonth,

    totalRequests:
      Number(
        raw?.totalRequests || 0,
      ),

    approvedDays:
      Number(
        raw?.approvedDays || 0,
      ),

    approvedRequests:
      Number(
        raw?.approvedRequests || 0,
      ),

    pendingRequests:
      Number(
        raw?.pendingRequests || 0,
      ),

    rejectedRequests:
      Number(
        raw?.rejectedRequests || 0,
      ),

    cancelledRequests:
      Number(
        raw?.cancelledRequests || 0,
      ),
  };
}

private async getEmployeeWiseLeaveSummary(
  payrollMonth?: string,
) {
  const {
    payrollMonth:
      normalizedMonth,
    monthStart,
    nextMonthStart,
  } = this.getLeaveMonthRange(
    payrollMonth,
  );

  const qb =
    this.leaveRepo
      .createQueryBuilder('leave')
      .select(
        'leave.staffId',
        'staffId',
      )
      .addSelect(
        `
        MAX(
          leave."staffName"
        )
        `,
        'staffName',
      )
      .addSelect(
        `
        MAX(
          leave."employeeCode"
        )
        `,
        'employeeCode',
      )
      .addSelect(
        'COUNT(*)',
        'totalRequests',
      )
      .addSelect(
        `
        COUNT(*) FILTER (
          WHERE leave.status = 'APPROVED'
        )
        `,
        'approvedRequests',
      )
      .addSelect(
        `
        COUNT(*) FILTER (
          WHERE leave.status = 'PENDING'
        )
        `,
        'pendingRequests',
      )
      .addSelect(
        `
        COUNT(*) FILTER (
          WHERE leave.status = 'REJECTED'
        )
        `,
        'rejectedRequests',
      )
      .addSelect(
        `
        COUNT(*) FILTER (
          WHERE leave.status = 'CANCELLED'
        )
        `,
        'cancelledRequests',
      )
      .addSelect(
        `
        COALESCE(
          SUM(
            CASE
              WHEN leave.status = 'APPROVED'
              THEN leave."totalDays"
              ELSE 0
            END
          ),
          0
        )
        `,
        'approvedDays',
      )
      .where(
        `
        COALESCE(
          leave.isHidden,
          false
        ) = false
        `,
      );

  if (
    monthStart &&
    nextMonthStart
  ) {
    qb
      .andWhere(
        `
        leave.fromDate <
        :nextMonthStart
        `,
        {
          nextMonthStart,
        },
      )
      .andWhere(
        `
        leave.toDate >=
        :monthStart
        `,
        {
          monthStart,
        },
      );
  }

  const rows =
    await qb
      .groupBy(
        'leave.staffId',
      )
      .orderBy(
        `
        MAX(
          leave."staffName"
        )
        `,
        'ASC',
      )
      .getRawMany();

  return rows.map(
    (row) => ({
      payrollMonth:
        normalizedMonth,

      staffId:
        Number(
          row.staffId || 0,
        ),

      staffName:
        String(
          row.staffName || '',
        ),

      employeeCode:
        String(
          row.employeeCode || '',
        ),

      totalRequests:
        Number(
          row.totalRequests || 0,
        ),

      approvedRequests:
        Number(
          row.approvedRequests ||
            0,
        ),

      pendingRequests:
        Number(
          row.pendingRequests ||
            0,
        ),

      rejectedRequests:
        Number(
          row.rejectedRequests ||
            0,
        ),

      cancelledRequests:
        Number(
          row.cancelledRequests ||
            0,
        ),

      approvedDays:
        Number(
          row.approvedDays || 0,
        ),
    }),
  );
}

private async getLeaveRequestNumberMap(
  payrollMonth?: string,
  staffId?: number,
) {
  const {
    monthStart,
    nextMonthStart,
  } = this.getLeaveMonthRange(
    payrollMonth,
  );

  if (
    !monthStart ||
    !nextMonthStart
  ) {
    return new Map<
      number,
      number
    >();
  }

  const qb =
    this.leaveRepo
      .createQueryBuilder('leave')
      .select(
        'leave.id',
        'id',
      )
      .addSelect(
        'leave.staffId',
        'staffId',
      )
      .where(
        `
        COALESCE(
          leave.isHidden,
          false
        ) = false
        `,
      )
      .andWhere(
        `
        leave.fromDate <
        :nextMonthStart
        `,
        {
          nextMonthStart,
        },
      )
      .andWhere(
        `
        leave.toDate >=
        :monthStart
        `,
        {
          monthStart,
        },
      );

  if (staffId) {
    qb.andWhere(
      'leave.staffId = :staffId',
      {
        staffId:
          Number(staffId),
      },
    );
  }

  const rows =
    await qb
      .orderBy(
        'leave.staffId',
        'ASC',
      )
      .addOrderBy(
        'leave.createdAt',
        'ASC',
      )
      .addOrderBy(
        'leave.id',
        'ASC',
      )
      .getRawMany();

  const numberMap =
    new Map<
      number,
      number
    >();

  const counters =
    new Map<
      number,
      number
    >();

  for (const row of rows) {
    const rowStaffId =
      Number(
        row.staffId || 0,
      );

    const nextNumber =
      Number(
        counters.get(
          rowStaffId,
        ) || 0,
      ) + 1;

    counters.set(
      rowStaffId,
      nextNumber,
    );

    numberMap.set(
      Number(row.id),
      nextNumber,
    );
  }

  return numberMap;
}

private calculateLeaveDays(fromDate: string, toDate: string) {
  const start = new Date(fromDate);
  const end = new Date(toDate);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return 1;
  }

  const diffMs = end.getTime() - start.getTime();
  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24)) + 1;

  return Math.max(days, 1);
}

async createLeave(body: any, user: any) {
  if (!body.staffId) {
    throw new BadRequestException('Staff is required');
  }

  if (!body.fromDate || !body.toDate) {
    throw new BadRequestException('Leave from date and to date are required');
  }

  if (!String(body.reason || '').trim()) {
    throw new BadRequestException('Leave reason is required');
  }

  const staff = await this.staffRepo.findOne({
    where: {
      id: Number(body.staffId),
      isHidden: false,
    },
  });

  if (!staff) {
    throw new NotFoundException('Staff not found');
  }

  const leave = this.leaveRepo.create({
    staffId: staff.id,
    staffName: staff.fullName,
    employeeCode: staff.employeeCode || '',
    leaveType: body.leaveType || 'CASUAL',
    fromDate: body.fromDate,
    toDate: body.toDate,
    totalDays: this.calculateLeaveDays(body.fromDate, body.toDate),
    reason: body.reason,
    proofUrl: body.proofUrl || '',
    status: 'PENDING' as any,
    requestedBy: user?.id || null,
    requestedByName: user?.name || '',
    isHidden: false,
  });

  const savedLeave =
  await this.leaveRepo.save(
    leave,
  );

const leaveMonth =
  String(
    savedLeave.fromDate,
  ).slice(0, 7);

const requestNumberMap =
  await this.getLeaveRequestNumberMap(
    leaveMonth,
    savedLeave.staffId,
  );

return {
  ...savedLeave,

  monthRequestNumber:
    requestNumberMap.get(
      Number(
        savedLeave.id,
      ),
    ) || null,
};
}

async listLeaves(query: any) {
  const page = Math.max(
    Number(
      query.page || 1,
    ),
    1,
  );

  const limit = Math.min(
    Math.max(
      Number(
        query.limit || 20,
      ),
      1,
    ),
    100,
  );

  const showHidden =
    String(
      query.showHidden,
    ) === 'true';

  const {
    monthStart,
    nextMonthStart,
  } = this.getLeaveMonthRange(
    query.payrollMonth
      ? String(
          query.payrollMonth,
        )
      : undefined,
  );

  const qb =
    this.leaveRepo
      .createQueryBuilder('leave')
      .where(
        'leave.isHidden = :showHidden',
        {
          showHidden,
        },
      );

  if (query.staffId) {
    qb.andWhere(
      'leave.staffId = :staffId',
      {
        staffId:
          Number(
            query.staffId,
          ),
      },
    );
  }

  if (query.status) {
    qb.andWhere(
      'leave.status = :status',
      {
        status:
          query.status,
      },
    );
  }

  if (query.leaveType) {
    qb.andWhere(
      `
      leave.leaveType =
      :leaveType
      `,
      {
        leaveType:
          query.leaveType,
      },
    );
  }

  if (
    monthStart &&
    nextMonthStart
  ) {
    qb
      .andWhere(
        `
        leave.fromDate <
        :nextMonthStart
        `,
        {
          nextMonthStart,
        },
      )
      .andWhere(
        `
        leave.toDate >=
        :monthStart
        `,
        {
          monthStart,
        },
      );
  }

  const [
    leaves,
    total,
  ] =
    await qb
      .orderBy(
        'leave.createdAt',
        'DESC',
      )
      .skip(
        (page - 1) *
          limit,
      )
      .take(limit)
      .getManyAndCount();

  const summary =
    await this.getLeaveSummary(
      query.staffId
        ? Number(
            query.staffId,
          )
        : undefined,

      query.payrollMonth
        ? String(
            query.payrollMonth,
          )
        : undefined,
    );

  const employeeWiseSummary =
    await this.getEmployeeWiseLeaveSummary(
      query.payrollMonth
        ? String(
            query.payrollMonth,
          )
        : undefined,
    );

  const requestNumberMap =
    await this.getLeaveRequestNumberMap(
      query.payrollMonth
        ? String(
            query.payrollMonth,
          )
        : undefined,

      query.staffId
        ? Number(
            query.staffId,
          )
        : undefined,
    );

  const data =
    leaves.map(
      (leave) => ({
        ...leave,

        monthRequestNumber:
          requestNumberMap.get(
            Number(
              leave.id,
            ),
          ) || null,
      }),
    );

  return {
    data,
    total,
    page,
    limit,

    totalPages:
      Math.ceil(
        total / limit,
      ) || 1,

    summary,

    employeeWiseSummary,
  };
}

async updateLeave(id: number, body: any) {
  const leave = await this.leaveRepo.findOne({ where: { id } });

  if (!leave) {
    throw new NotFoundException('Leave not found');
  }

  if (leave.status !== 'PENDING') {
    throw new BadRequestException('Only pending leave can be edited');
  }

  Object.assign(leave, {
    leaveType: body.leaveType || leave.leaveType,
    fromDate: body.fromDate || leave.fromDate,
    toDate: body.toDate || leave.toDate,
    reason: body.reason || leave.reason,
    proofUrl: body.proofUrl || leave.proofUrl,
  });

  leave.totalDays = this.calculateLeaveDays(leave.fromDate, leave.toDate);

  return this.leaveRepo.save(leave);
}

async approveLeave(id: number, body: any, user: any) {
  const leave = await this.leaveRepo.findOne({ where: { id } });

  if (!leave) {
    throw new NotFoundException('Leave not found');
  }

  leave.status = 'APPROVED' as any;
  leave.approvedBy = user?.id || null;
  leave.approvedByName = user?.name || '';
  leave.approvedAt = new Date();
  leave.approvalRemarks = body?.approvalRemarks || '';

  return this.leaveRepo.save(leave);
}

async rejectLeave(id: number, body: any, user: any) {
  const leave = await this.leaveRepo.findOne({ where: { id } });

  if (!leave) {
    throw new NotFoundException('Leave not found');
  }

  leave.status = 'REJECTED' as any;
  leave.approvedBy = user?.id || null;
  leave.approvedByName = user?.name || '';
  leave.approvedAt = new Date();
  leave.approvalRemarks = body?.approvalRemarks || '';

  return this.leaveRepo.save(leave);
}

async hideLeave(id: number, body: any, user: any) {
  const leave = await this.leaveRepo.findOne({ where: { id } });

  if (!leave) {
    throw new NotFoundException('Leave not found');
  }

  leave.isHidden = true;
  leave.hiddenAt = new Date();
  leave.hiddenBy = user?.id || null;
  leave.hiddenReason = body?.reason || '';

  return this.leaveRepo.save(leave);
}

async restoreLeave(id: number) {
  const leave = await this.leaveRepo.findOne({ where: { id } });

  if (!leave) {
    throw new NotFoundException('Leave not found');
  }

  leave.isHidden = false;

  return this.leaveRepo.save(leave);
}

async uploadLeaveProof(file: any) {
  return this.uploadFileToSupabase(
    file,
    'staff-leave-proofs',
    ['image/', 'application/pdf'],
    10,
  );
}

async createMyLeave(body: any, user: any) {
  const staff = await this.getMyStaffProfile(user);

  return this.createLeave(
    {
      ...body,
      staffId: staff.id,
    },
    user,
  );
}

async listMyLeaves(
  query: any,
  user: any,
) {
  const staff =
    await this.getMyStaffProfile(
      user,
    );

  const page = Math.max(
    Number(
      query.page || 1,
    ),
    1,
  );

  const limit = Math.min(
    Math.max(
      Number(
        query.limit || 20,
      ),
      1,
    ),
    100,
  );

  const {
    monthStart,
    nextMonthStart,
  } = this.getLeaveMonthRange(
    query.payrollMonth
      ? String(
          query.payrollMonth,
        )
      : undefined,
  );

  const qb =
    this.leaveRepo
      .createQueryBuilder('leave')
      .where(
        `
        leave.staffId =
        :staffId
        `,
        {
          staffId:
            staff.id,
        },
      )
      .andWhere(
        `
        COALESCE(
          leave.isHidden,
          false
        ) = false
        `,
      );

  if (query.status) {
    qb.andWhere(
      'leave.status = :status',
      {
        status:
          query.status,
      },
    );
  }

  if (
    monthStart &&
    nextMonthStart
  ) {
    qb
      .andWhere(
        `
        leave.fromDate <
        :nextMonthStart
        `,
        {
          nextMonthStart,
        },
      )
      .andWhere(
        `
        leave.toDate >=
        :monthStart
        `,
        {
          monthStart,
        },
      );
  }

  const [
    leaves,
    total,
  ] =
    await qb
      .orderBy(
        'leave.createdAt',
        'DESC',
      )
      .skip(
        (page - 1) *
          limit,
      )
      .take(limit)
      .getManyAndCount();

  const summary =
    await this.getLeaveSummary(
      staff.id,

      query.payrollMonth
        ? String(
            query.payrollMonth,
          )
        : undefined,
    );

  const requestNumberMap =
    await this.getLeaveRequestNumberMap(
      query.payrollMonth
        ? String(
            query.payrollMonth,
          )
        : undefined,

      staff.id,
    );

  const data =
    leaves.map(
      (leave) => ({
        ...leave,

        monthRequestNumber:
          requestNumberMap.get(
            Number(
              leave.id,
            ),
          ) || null,
      }),
    );

  return {
    staff,

    data,

    total,
    page,
    limit,

    totalPages:
      Math.ceil(
        total / limit,
      ) || 1,

    summary,
  };
}

async uploadEmployeePolicyFile(file: any) {
  return this.uploadFileToSupabase(
    file,
    'employee-policies',
    ['image/', 'application/pdf'],
    20,
  );
}

async createEmployeePolicy(body: any, user: any) {
  if (!String(body.title || '').trim()) {
    throw new BadRequestException('Policy title is required');
  }

  const item = this.employeePolicyRepo.create({
    category: body.category || 'GENERAL',
    title: String(body.title).trim(),
    description: body.description || '',
    fileUrl: body.fileUrl || '',
    fileName: body.fileName || '',
    visibleToEmployee: body.visibleToEmployee !== false,
    visibleToSolarFranchise:
  body.visibleToSolarFranchise === true,
    isActive: body.isActive !== false,
    isHidden: false,
    createdBy: user?.id || null,
    createdByName: user?.name || '',
  });

  return this.employeePolicyRepo.save(item);
}

async listEmployeePolicies(query: any) {
  const page = Math.max(Number(query.page || 1), 1);
  const limit = Math.min(Math.max(Number(query.limit || 20), 1), 100);
  const showHidden = query.showHidden === 'true';

  const qb = this.employeePolicyRepo
    .createQueryBuilder('policy')
    .where('policy.isHidden = :showHidden', { showHidden });

  if (query.category) {
    qb.andWhere('policy.category = :category', { category: query.category });
  }

  if (query.search) {
    qb.andWhere(
      '(policy.title ILIKE :search OR policy.description ILIKE :search)',
      { search: `%${query.search}%` },
    );
  }

  const [data, total] = await qb
    .orderBy('policy.createdAt', 'DESC')
    .skip((page - 1) * limit)
    .take(limit)
    .getManyAndCount();

  return {
    data,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit) || 1,
  };
}

async listVisibleEmployeePolicies(query: any) {
  const page = Math.max(Number(query.page || 1), 1);
  const limit = Math.min(Math.max(Number(query.limit || 20), 1), 100);

  const qb = this.employeePolicyRepo
    .createQueryBuilder('policy')
    .where('policy.isHidden = false')
    .andWhere('policy.isActive = true')
    .andWhere('policy.visibleToEmployee = true');

  if (query.category) {
    qb.andWhere('policy.category = :category', { category: query.category });
  }

  const [data, total] = await qb
    .orderBy('policy.createdAt', 'DESC')
    .skip((page - 1) * limit)
    .take(limit)
    .getManyAndCount();

  return {
    data,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit) || 1,
  };
}

async listVisibleSolarFranchisePolicies(query: any) {
  const page = Math.max(Number(query.page || 1), 1);
  const limit = Math.min(Math.max(Number(query.limit || 20), 1), 100);

  const qb = this.employeePolicyRepo
    .createQueryBuilder('policy')
    .where('policy.isHidden = false')
    .andWhere('policy.isActive = true')
    .andWhere('policy.visibleToSolarFranchise = true');

  if (query.category) {
    qb.andWhere('policy.category = :category', {
      category: query.category,
    });
  }

  if (query.search) {
    qb.andWhere(
      '(policy.title ILIKE :search OR policy.description ILIKE :search)',
      { search: `%${query.search}%` },
    );
  }

  const [data, total] = await qb
    .orderBy('policy.createdAt', 'DESC')
    .skip((page - 1) * limit)
    .take(limit)
    .getManyAndCount();

  return {
    data,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit) || 1,
  };
}

async updateEmployeePolicy(id: number, body: any, user: any) {
  const item = await this.employeePolicyRepo.findOne({ where: { id } });

  if (!item) {
    throw new NotFoundException('Policy not found');
  }

  Object.assign(item, {
    category: body.category || item.category,
    title: body.title ?? item.title,
    description: body.description ?? item.description,
    fileUrl: body.fileUrl ?? item.fileUrl,
    fileName: body.fileName ?? item.fileName,
    visibleToEmployee:
      body.visibleToEmployee === undefined
        ? item.visibleToEmployee
        : body.visibleToEmployee,
        visibleToSolarFranchise:
  body.visibleToSolarFranchise === undefined
    ? (item as any).visibleToSolarFranchise
    : body.visibleToSolarFranchise,
    isActive: body.isActive === undefined ? item.isActive : body.isActive,
    updatedBy: user?.id || null,
    updatedByName: user?.name || '',
  });

  return this.employeePolicyRepo.save(item);
}

async hideEmployeePolicy(id: number, body: any, user: any) {
  const item = await this.employeePolicyRepo.findOne({ where: { id } });

  if (!item) {
    throw new NotFoundException('Policy not found');
  }

  item.isHidden = true;
  item.isActive = false;
  item.hiddenAt = new Date();
  item.hiddenBy = user?.id || null;
  item.hiddenByName = user?.name || '';
  item.hiddenReason = body?.reason || '';

  return this.employeePolicyRepo.save(item);
}

async restoreEmployeePolicy(id: number, body: any, user: any) {
  const item = await this.employeePolicyRepo.findOne({ where: { id } });

  if (!item) {
    throw new NotFoundException('Policy not found');
  }

  item.isHidden = false;
  item.isActive = true;
  item.restoredAt = new Date();
  item.restoredBy = user?.id || null;
  item.restoredByName = user?.name || '';
  item.restoreReason = body?.reason || '';

  return this.employeePolicyRepo.save(item);
}

async listHrSettings(query: any) {
  const page = Math.max(Number(query.page || 1), 1);
  const limit = Math.min(Math.max(Number(query.limit || 20), 1), 100);
  const showHidden = query.showHidden === 'true';

  const qb = this.hrPolicyRepo
    .createQueryBuilder('policy')
    .where('policy.isHidden = :showHidden', { showHidden });

  if (query.policyType) {
    qb.andWhere('policy.policyType = :policyType', {
      policyType: query.policyType,
    });
  }

  if (query.search) {
    qb.andWhere(
      '(policy.policyKey ILIKE :search OR policy.description ILIKE :search)',
      { search: `%${query.search}%` },
    );
  }

  const [data, total] = await qb
    .orderBy('policy.createdAt', 'DESC')
    .skip((page - 1) * limit)
    .take(limit)
    .getManyAndCount();

  return {
    data,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit) || 1,
  };
}

async getHrSettingByType(policyType: string) {
  let policy = await this.hrPolicyRepo.findOne({
    where: {
      policyType: policyType as any,
      policyKey: 'DEFAULT',
      isHidden: false,
    },
  });

  if (!policy) {
    policy = this.hrPolicyRepo.create({
      policyType: policyType as any,
      policyKey: 'DEFAULT',
      policyData: {},
      description: '',
      version: 1,
      isActive: true,
      isHidden: false,
    });

    policy = await this.hrPolicyRepo.save(policy);
  }

  return policy;
}

async saveHrSetting(policyType: string, body: any, user: any) {
  let policy = await this.hrPolicyRepo.findOne({
    where: {
      policyType: policyType as any,
      policyKey: body.policyKey || 'DEFAULT',
      isHidden: false,
    },
  });

  if (!policy) {
    policy = this.hrPolicyRepo.create({
      policyType: policyType as any,
      policyKey: body.policyKey || 'DEFAULT',
      policyData: body.policyData || {},
      description: body.description || '',
      version: 1,
      changeRemarks: body.changeRemarks || '',
      isActive: body.isActive !== false,
      isHidden: false,
      createdBy: user?.id || null,
      updatedBy: user?.id || null,
    });

    return this.hrPolicyRepo.save(policy);
  }

  policy.policyData = body.policyData || policy.policyData || {};
  policy.description = body.description ?? policy.description;
  policy.changeRemarks = body.changeRemarks || '';
  policy.isActive =
    body.isActive === undefined ? policy.isActive : body.isActive;
  policy.updatedBy = user?.id || null;
  policy.version = Number(policy.version || 1) + 1;

  return this.hrPolicyRepo.save(policy);
}

async hideHrSetting(id: number, body: any, user: any) {
  const policy = await this.hrPolicyRepo.findOne({ where: { id } });

  if (!policy) {
    throw new NotFoundException('HR policy setting not found');
  }

  policy.isHidden = true;
  policy.isActive = false;
  policy.hiddenAt = new Date();
  policy.hiddenBy = user?.id || null;
  policy.hiddenByName = user?.name || '';
  policy.hiddenReason = body?.reason || '';

  return this.hrPolicyRepo.save(policy);
}

async restoreHrSetting(id: number, body: any, user: any) {
  const policy = await this.hrPolicyRepo.findOne({ where: { id } });

  if (!policy) {
    throw new NotFoundException('HR policy setting not found');
  }

  policy.isHidden = false;
  policy.isActive = true;
  policy.restoredAt = new Date();
  policy.restoredBy = user?.id || null;
  policy.restoredByName = user?.name || '';
  policy.restoreReason = body?.reason || '';

  return this.hrPolicyRepo.save(policy);
}

private validateStaffPayrollRulePayload(
  body: any,
) {
  const ruleName = String(
    body.ruleName || '',
  ).trim();

  if (!ruleName) {
    throw new BadRequestException(
      'Payroll rule name is required',
    );
  }

  const scope =
    body.scope ||
    StaffPayrollRuleScope.ROLE;

  if (
    !Object.values(
      StaffPayrollRuleScope,
    ).includes(scope)
  ) {
    throw new BadRequestException(
      'Invalid payroll rule scope',
    );
  }

  const applicableRole = String(
    body.applicableRole || '',
  )
    .trim()
    .toUpperCase();

  const staffId =
    body.staffId === null ||
    body.staffId === undefined ||
    body.staffId === ''
      ? null
      : Number(body.staffId);

  if (
    scope ===
      StaffPayrollRuleScope.ROLE &&
    !applicableRole
  ) {
    throw new BadRequestException(
      'Applicable role is required for a role-based payroll rule',
    );
  }

  if (
    scope ===
      StaffPayrollRuleScope.STAFF &&
    (
      !Number.isInteger(staffId) ||
      Number(staffId) <= 0
    )
  ) {
    throw new BadRequestException(
      'Valid staff is required for a staff-specific payroll rule',
    );
  }

  const salaryMode =
    body.salaryMode ||
    StaffPayrollSalaryMode.MANUAL;

  if (
    !Object.values(
      StaffPayrollSalaryMode,
    ).includes(salaryMode)
  ) {
    throw new BadRequestException(
      'Invalid payroll salary mode',
    );
  }

  const targetCalculationMode =
    body.targetCalculationMode ||
    StaffPayrollTargetCalculationMode
      .FIXED;

  if (
    !Object.values(
      StaffPayrollTargetCalculationMode,
    ).includes(
      targetCalculationMode,
    )
  ) {
    throw new BadRequestException(
      'Invalid target calculation mode',
    );
  }

  const maximumSalaryPercentage =
    Number(
      body.maximumSalaryPercentage ??
        100,
    );

  if (
    !Number.isFinite(
      maximumSalaryPercentage,
    ) ||
    maximumSalaryPercentage < 0 ||
    maximumSalaryPercentage > 100
  ) {
    throw new BadRequestException(
      'Maximum salary percentage must be between 0 and 100',
    );
  }

  const nonNegativeFields = [
    {
      key: 'salaryTargetValue',
      label: 'Salary target',
    },
    {
      key: 'teamMemberTargetValue',
      label: 'Team member target',
    },
    {
  key: 'minimumProjectPaymentPercentage',
  label: 'Minimum project payment percentage',
},
    {
      key: 'attendanceTargetHours',
      label: 'Attendance target hours',
    },
    {
      key: 'attendanceTargetDays',
      label: 'Attendance target days',
    },
    {
      key: 'attendanceTargetPercentage',
      label:
        'Attendance target percentage',
    },
    {
      key: 'maximumSalaryAmount',
      label: 'Maximum salary amount',
      nullable: true,
    },
    {
      key: 'maximumIncentiveAmount',
      label: 'Maximum incentive amount',
      nullable: true,
    },
  ];

  for (
    const field of
      nonNegativeFields
  ) {
    const rawValue =
      body[field.key];

    if (
      field.nullable === true &&
      (
        rawValue === null ||
        rawValue === undefined ||
        rawValue === ''
      )
    ) {
      continue;
    }

    const value = Number(
      rawValue || 0,
    );

    if (
      !Number.isFinite(value) ||
      value < 0
    ) {
      throw new BadRequestException(
        `${field.label} must be a valid non-negative number`,
      );
    }
  }

  const minimumProjectPaymentPercentage =
  Number(
    body.minimumProjectPaymentPercentage ??
      0,
  );

if (
  !Number.isFinite(
    minimumProjectPaymentPercentage,
  ) ||
  minimumProjectPaymentPercentage < 0 ||
  minimumProjectPaymentPercentage > 100
) {
  throw new BadRequestException(
    'Minimum project payment percentage must be between 0 and 100',
  );
}

/*
 * Project payment qualification is universal.
 *
 * 0% = disabled
 * >0 = applies to every project-based payroll
 * metric: eligibility, salary and incentive.
 *
 * The old target column is retained only for
 * backward database compatibility.
 */
const applyProjectPaymentQualificationTo =
  minimumProjectPaymentPercentage > 0
    ? 'BOTH'
    : 'NONE';

  if (
    salaryMode ===
      StaffPayrollSalaryMode
        .PROPORTIONAL_TO_TARGET &&
    !body.salaryMetricType
  ) {
    throw new BadRequestException(
      'Salary metric is required for proportional salary calculation',
    );
  }

  if (
    targetCalculationMode ===
      StaffPayrollTargetCalculationMode
        .TEAM_SIZE_MULTIPLIER
  ) {
    if (
      !body.targetMultiplierMetricType
    ) {
      throw new BadRequestException(
        'Target multiplier metric is required for team-size calculation',
      );
    }

    const teamMemberTargetValue =
      Number(
        body.teamMemberTargetValue ||
          0,
      );

    if (
      !Number.isFinite(
        teamMemberTargetValue,
      ) ||
      teamMemberTargetValue <= 0
    ) {
      throw new BadRequestException(
        'Target per team member must be greater than zero',
      );
    }
  }

  const eligibilityConditions =
    Array.isArray(
      body.eligibilityConditions,
    )
      ? body.eligibilityConditions
      : [];

  for (
    let index = 0;
    index <
    eligibilityConditions.length;
    index += 1
  ) {
    const condition =
      eligibilityConditions[index];

    if (
      condition?.isEnabled !== true
    ) {
      continue;
    }

    const conditionLabel =
      String(
        condition.label ||
          `Condition ${index + 1}`,
      ).trim();

    if (
      !condition.metricType ||
      !Object.values(
        StaffPayrollMetricType,
      ).includes(
        condition.metricType,
      )
    ) {
      throw new BadRequestException(
        `${conditionLabel}: invalid metric type`,
      );
    }

    if (
      !condition.operator ||
      !Object.values(
        StaffPayrollConditionOperator,
      ).includes(
        condition.operator,
      )
    ) {
      throw new BadRequestException(
        `${conditionLabel}: invalid comparison operator`,
      );
    }

    if (
      !condition.failureAction ||
      !Object.values(
        StaffPayrollConditionFailureAction,
      ).includes(
        condition.failureAction,
      )
    ) {
      throw new BadRequestException(
        `${conditionLabel}: invalid failure action`,
      );
    }

    const targetValue =
      Number(
        condition.targetValue ||
          0,
      );

    if (
      !Number.isFinite(
        targetValue,
      ) ||
      targetValue < 0
    ) {
      throw new BadRequestException(
        `${conditionLabel}: target value must be a valid non-negative number`,
      );
    }

    const conditionTargetCalculationMode =
  condition.targetCalculationMode ||
  StaffPayrollTargetCalculationMode
    .FIXED;

if (
  !Object.values(
    StaffPayrollTargetCalculationMode,
  ).includes(
    conditionTargetCalculationMode,
  )
) {
  throw new BadRequestException(
    `${conditionLabel}: invalid target calculation mode`,
  );
}

if (
  conditionTargetCalculationMode ===
    StaffPayrollTargetCalculationMode
      .TEAM_SIZE_MULTIPLIER
) {
  if (
    !condition.targetMultiplierMetricType ||
    !Object.values(
      StaffPayrollMetricType,
    ).includes(
      condition.targetMultiplierMetricType,
    )
  ) {
    throw new BadRequestException(
      `${conditionLabel}: valid target multiplier metric is required for team-size calculation`,
    );
  }

  if (
    condition.targetMultiplierMetricType ===
      StaffPayrollMetricType
        .MANUAL_NUMBER
  ) {
    throw new BadRequestException(
      `${conditionLabel}: manual number cannot be used as a team-size multiplier metric`,
    );
  }

  const conditionTeamMemberTargetValue =
    Number(
      condition.teamMemberTargetValue ||
        0,
    );

  if (
    !Number.isFinite(
      conditionTeamMemberTargetValue,
    ) ||
    conditionTeamMemberTargetValue <= 0
  ) {
    throw new BadRequestException(
      `${conditionLabel}: target per team member must be greater than zero`,
    );
  }
}
  }

  const incentiveComponents =
    Array.isArray(
      body.incentiveComponents,
    )
      ? body.incentiveComponents
      : [];

  for (
    let componentIndex = 0;
    componentIndex <
    incentiveComponents.length;
    componentIndex += 1
  ) {
    const component =
      incentiveComponents[
        componentIndex
      ];

    if (
      component?.isEnabled !== true
    ) {
      continue;
    }

    const componentLabel =
      String(
        component.label ||
          `Incentive ${
            componentIndex + 1
          }`,
      ).trim();

    if (
      !component.metricType ||
      !Object.values(
        StaffPayrollMetricType,
      ).includes(
        component.metricType,
      )
    ) {
      throw new BadRequestException(
        `${componentLabel}: invalid metric type`,
      );
    }

    if (
      !component.calculationType ||
      !Object.values(
        StaffPayrollIncentiveCalculationType,
      ).includes(
        component.calculationType,
      )
    ) {
      throw new BadRequestException(
        `${componentLabel}: invalid calculation type`,
      );
    }

    const numericComponentFields = [
      'rateAmount',
      'percentageRate',
      'baselineTarget',
      'poolAmountPerCompanyUnit',
      'fixedPoolDivisor',
      'minimumPersonalMetricValue',
      'maximumAmount',
    ];

    for (
      const key of
        numericComponentFields
    ) {
      const rawValue =
        component[key];

      if (
        rawValue === null ||
        rawValue === undefined ||
        rawValue === ''
      ) {
        continue;
      }

      const value =
        Number(rawValue);

      if (
        !Number.isFinite(value) ||
        value < 0
      ) {
        throw new BadRequestException(
          `${componentLabel}: ${key} must be a valid non-negative number`,
        );
      }
    }

    if (
      component.calculationType ===
        StaffPayrollIncentiveCalculationType
          .PERCENTAGE
    ) {
      const percentageRate =
        Number(
          component.percentageRate ||
            0,
        );

      if (
        percentageRate < 0 ||
        percentageRate > 100
      ) {
        throw new BadRequestException(
          `${componentLabel}: percentage rate must be between 0 and 100`,
        );
      }
    }

    if (
      component.calculationType ===
        StaffPayrollIncentiveCalculationType
          .SLAB
    ) {
      const slabRules =
        Array.isArray(
          component.slabRules,
        )
          ? component.slabRules
          : [];

      if (!slabRules.length) {
        throw new BadRequestException(
          `${componentLabel}: at least one slab is required`,
        );
      }

      const normalizedSlabs =
        slabRules
          .map(
            (
              slab: any,
              slabIndex: number,
            ) => {
              const minimumValue =
                Number(
                  slab.minimumValue,
                );

              const maximumValue =
                slab.maximumValue ===
                  null ||
                slab.maximumValue ===
                  undefined ||
                slab.maximumValue ===
                  ''
                  ? null
                  : Number(
                      slab.maximumValue,
                    );

              if (
                !Number.isFinite(
                  minimumValue,
                ) ||
                minimumValue < 0
              ) {
                throw new BadRequestException(
                  `${componentLabel}: slab ${
                    slabIndex + 1
                  } minimum value is invalid`,
                );
              }

              if (
                maximumValue !==
                  null &&
                (
                  !Number.isFinite(
                    maximumValue,
                  ) ||
                  maximumValue <
                    minimumValue
                )
              ) {
                throw new BadRequestException(
                  `${componentLabel}: slab ${
                    slabIndex + 1
                  } maximum value must be greater than or equal to its minimum value`,
                );
              }

              const percentageRate =
                slab.percentageRate ===
                  null ||
                slab.percentageRate ===
                  undefined ||
                slab.percentageRate ===
                  ''
                  ? 0
                  : Number(
                      slab.percentageRate,
                    );

              if (
                !Number.isFinite(
                  percentageRate,
                ) ||
                percentageRate < 0 ||
                percentageRate > 100
              ) {
                throw new BadRequestException(
                  `${componentLabel}: slab ${
                    slabIndex + 1
                  } percentage must be between 0 and 100`,
                );
              }

              const rateAmount =
                Number(
                  slab.rateAmount ||
                    0,
                );

              const flatAmount =
                Number(
                  slab.flatAmount ||
                    0,
                );

              if (
                !Number.isFinite(
                  rateAmount,
                ) ||
                rateAmount < 0 ||
                !Number.isFinite(
                  flatAmount,
                ) ||
                flatAmount < 0
              ) {
                throw new BadRequestException(
                  `${componentLabel}: slab ${
                    slabIndex + 1
                  } contains an invalid amount`,
                );
              }

              if (
                percentageRate <= 0 &&
                rateAmount <= 0 &&
                flatAmount <= 0
              ) {
                throw new BadRequestException(
                  `${componentLabel}: slab ${
                    slabIndex + 1
                  } must contain a percentage, rate, or flat amount`,
                );
              }

              return {
                minimumValue,
                maximumValue,
              };
            },
          )
          .sort(
            (first, second) =>
              first.minimumValue -
              second.minimumValue,
          );

      for (
        let slabIndex = 1;
        slabIndex <
        normalizedSlabs.length;
        slabIndex += 1
      ) {
        const previous =
          normalizedSlabs[
            slabIndex - 1
          ];

        const current =
          normalizedSlabs[
            slabIndex
          ];

        if (
          previous.maximumValue ===
          null
        ) {
          throw new BadRequestException(
            `${componentLabel}: an open-ended slab must be the final slab`,
          );
        }

        if (
          current.minimumValue <=
          previous.maximumValue
        ) {
          throw new BadRequestException(
            `${componentLabel}: slab ranges cannot overlap`,
          );
        }
      }

      if (
        component
          .slabCalculationMode ===
          'SEQUENTIAL_PROJECT_MARGIN'
      ) {
        if (
          !component
            .slabSelectorMetricType
        ) {
          throw new BadRequestException(
            `${componentLabel}: slab selector metric is required for sequential project-margin calculation`,
          );
        }
      }
    }

    if (
      component.calculationType ===
        StaffPayrollIncentiveCalculationType
          .POOL_SHARE
    ) {
      if (
        !component
          .poolCompanyMetricType
      ) {
        throw new BadRequestException(
          `${componentLabel}: company pool metric is required`,
        );
      }

      if (
        !component
          .poolDivisorMode
      ) {
        throw new BadRequestException(
          `${componentLabel}: pool divisor mode is required`,
        );
      }

      if (
        component.poolDivisorMode ===
          'FIXED_DIVISOR' &&
        Number(
          component.fixedPoolDivisor ||
            0,
        ) <= 0
      ) {
        throw new BadRequestException(
          `${componentLabel}: fixed pool divisor must be greater than zero`,
        );
      }
    }
  }

  const effectiveFrom =
    body.effectiveFrom
      ? String(
          body.effectiveFrom,
        )
      : null;

  const effectiveTo =
    body.effectiveTo
      ? String(body.effectiveTo)
      : null;

  if (
    effectiveFrom &&
    effectiveTo &&
    effectiveTo < effectiveFrom
  ) {
    throw new BadRequestException(
      'Effective-to date cannot be earlier than effective-from date',
    );
  }

  return {
    ruleName,
    scope,
    applicableRole:
      applicableRole || null,
    staffId,
    salaryMode,
    targetCalculationMode,
    maximumSalaryPercentage,
    minimumProjectPaymentPercentage,

applyProjectPaymentQualificationTo,
    eligibilityConditions,
    incentiveComponents,
    effectiveFrom,
    effectiveTo,
  };
}


async getInspectionIncentiveReport(query: any) {
  const manager = this.payrollRepo.manager;

  if (manager.queryRunner?.isTransactionActive) {
    return this.getInspectionIncentiveReportSnapshot(
      query,
      manager,
    );
  }

  return manager.transaction(
    'REPEATABLE READ',
    async (transactionManager) => {
      await transactionManager.query(
        'SET TRANSACTION READ ONLY',
      );

      return this.getInspectionIncentiveReportSnapshot(
        query,
        transactionManager,
      );
    },
  );
}

private async getInspectionIncentiveReportSnapshot(
  query: any,
  manager: InspectionPayrollEntityManager,
) {
  const parsePositiveInteger = (
    value: any,
    label: string,
    fallback?: number,
  ) => {
    if (value === undefined || value === null || value === '') {
      return fallback;
    }

    const number = Number(value);

    if (!Number.isSafeInteger(number) || number <= 0) {
      throw new BadRequestException(`Invalid ${label}`);
    }

    return number;
  };

  const page = parsePositiveInteger(query?.page, 'page', 1)!;

  const limit = Math.min(
    parsePositiveInteger(query?.limit, 'limit', 25)!,
    100,
  );

  const staffId = parsePositiveInteger(
    query?.staffId,
    'staff ID',
  );

  const projectId = parsePositiveInteger(
    query?.projectId,
    'project ID',
  );

  const settlementStatus = String(
    query?.settlementStatus || '',
  ).trim().toUpperCase();

  const inspectorRole = String(
    query?.inspectorRole || '',
  ).trim().toUpperCase();

  const search = String(query?.search || '').trim();

  const month = String(query?.month || '').trim();

  const fromDate = String(query?.fromDate || '').trim();

  const toDate = String(query?.toDate || '').trim();

  if (
    settlementStatus &&
    !['EARNED', 'RESERVED', 'PAID'].includes(settlementStatus)
  ) {
    throw new BadRequestException('Invalid settlement status');
  }

  if (
    inspectorRole &&
    !['INSPECTION_MANAGER', 'PROJECT_OWNER'].includes(inspectorRole)
  ) {
    throw new BadRequestException('Invalid inspector role');
  }

  if (search.length > 150) {
    throw new BadRequestException('Search cannot exceed 150 characters');
  }

  if (month && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    throw new BadRequestException('Invalid earning month');
  }

  const parseDate = (value: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw new BadRequestException('Invalid date format');
    }

    const date = new Date(`${value}T00:00:00.000Z`);

    if (
      Number.isNaN(date.getTime()) ||
      date.toISOString().slice(0, 10) !== value
    ) {
      throw new BadRequestException('Invalid calendar date');
    }

    return date;
  };

  if (month && (fromDate || toDate)) {
    throw new BadRequestException(
      'Use either earning month or custom date range',
    );
  }

  if (fromDate && toDate && fromDate > toDate) {
    throw new BadRequestException(
      'From date cannot be after to date',
    );
  }

  const istOffsetMs = 330 * 60 * 1000;

  const qb = manager
    .getRepository(StaffInspectionIncentive)
    .createQueryBuilder('incentive')
    .leftJoin(
      StaffMember,
      'staff',
      'staff.id = incentive."staffId"',
    )
    .leftJoin(
      InspectionReportProject,
      'project',
      'project.id = incentive."projectId"',
    )
    .leftJoin(
      InspectionReportProjectInspection,
      'inspection',
      'inspection.id = incentive."inspectionId"',
    )
    .leftJoin(
      StaffPayroll,
      'payroll',
      'payroll.id = incentive."payrollId"',
    );

  if (staffId) {
    qb.andWhere(
      'incentive."staffId" = :staffId',
      { staffId },
    );
  }

  if (projectId) {
    qb.andWhere(
      'incentive."projectId" = :projectId',
      { projectId },
    );
  }

  if (settlementStatus) {
    qb.andWhere(
      'incentive."settlementStatus" = :settlementStatus',
      { settlementStatus },
    );
  }

  if (inspectorRole === 'INSPECTION_MANAGER') {
    qb.andWhere(
      'incentive."qualifiedAsInspectionManager" = TRUE',
    );
  }

  if (inspectorRole === 'PROJECT_OWNER') {
    qb.andWhere(
      'incentive."qualifiedAsProjectOwner" = TRUE',
    );
  }

  if (search) {
    qb.andWhere(
      `(
        COALESCE(staff."fullName", '') ILIKE :search
        OR COALESCE(staff."employeeCode", '') ILIKE :search
        OR COALESCE(project."customerName", '') ILIKE :search
        OR COALESCE(project."electricityKNumber", '') ILIKE :search
        OR CAST(incentive."projectId" AS TEXT) = :exactSearch
      )`,
      {
        search: `%${search}%`,
        exactSearch: search,
      },
    );
  }

  if (month) {
    const [year, monthNumber] = month.split('-').map(Number);

    const monthStart = new Date(
      Date.UTC(year, monthNumber - 1, 1) - istOffsetMs,
    );

    const monthEnd = new Date(
      Date.UTC(year, monthNumber, 1) - istOffsetMs,
    );

    qb.andWhere(
      'incentive."earnedAt" >= :monthStart',
      { monthStart },
    );

    qb.andWhere(
      'incentive."earnedAt" < :monthEnd',
      { monthEnd },
    );
  }

  if (fromDate) {
    const start = new Date(
      parseDate(fromDate).getTime() - istOffsetMs,
    );

    qb.andWhere(
      'incentive."earnedAt" >= :start',
      { start },
    );
  }

  if (toDate) {
    const end = new Date(
      parseDate(toDate).getTime() +
      24 * 60 * 60 * 1000 -
      istOffsetMs,
    );

    qb.andWhere(
      'incentive."earnedAt" < :end',
      { end },
    );
  }

  const summaryRaw = await qb.clone()
    .select('COUNT(*)', 'totalInspections')
    .addSelect(
      'COALESCE(SUM(incentive.amount), 0)',
      'totalAmount',
    )
    .addSelect(
      `COUNT(*) FILTER (
        WHERE incentive."settlementStatus" = 'EARNED'
      )`,
      'earnedCount',
    )
    .addSelect(
      `COALESCE(SUM(incentive.amount) FILTER (
        WHERE incentive."settlementStatus" = 'EARNED'
      ), 0)`,
      'earnedAmount',
    )
    .addSelect(
      `COUNT(*) FILTER (
        WHERE incentive."settlementStatus" = 'RESERVED'
      )`,
      'reservedCount',
    )
    .addSelect(
      `COALESCE(SUM(incentive.amount) FILTER (
        WHERE incentive."settlementStatus" = 'RESERVED'
      ), 0)`,
      'reservedAmount',
    )
    .addSelect(
      `COUNT(*) FILTER (
        WHERE incentive."settlementStatus" = 'PAID'
      )`,
      'paidCount',
    )
    .addSelect(
      `COALESCE(SUM(incentive.amount) FILTER (
        WHERE incentive."settlementStatus" = 'PAID'
      ), 0)`,
      'paidAmount',
    )
    .getRawOne();

  const summary = {
    totalInspections: Number(summaryRaw?.totalInspections || 0),
    totalAmount: Number(summaryRaw?.totalAmount || 0),
    earnedCount: Number(summaryRaw?.earnedCount || 0),
    earnedAmount: Number(summaryRaw?.earnedAmount || 0),
    reservedCount: Number(summaryRaw?.reservedCount || 0),
    reservedAmount: Number(summaryRaw?.reservedAmount || 0),
    paidCount: Number(summaryRaw?.paidCount || 0),
    paidAmount: Number(summaryRaw?.paidAmount || 0),
  };

  const employeeRows = await qb.clone()
    .select('incentive."staffId"', 'staffId')
    .addSelect('staff."fullName"', 'staffName')
    .addSelect('staff."employeeCode"', 'employeeCode')
    .addSelect('staff."staffRole"', 'staffRole')
    .addSelect('COUNT(*)', 'inspectionCount')
    .addSelect(
      'COALESCE(SUM(incentive.amount), 0)',
      'totalAmount',
    )
    .addSelect(
      `COALESCE(SUM(incentive.amount) FILTER (
        WHERE incentive."settlementStatus" = 'EARNED'
      ), 0)`,
      'earnedAmount',
    )
    .addSelect(
      `COALESCE(SUM(incentive.amount) FILTER (
        WHERE incentive."settlementStatus" = 'RESERVED'
      ), 0)`,
      'reservedAmount',
    )
    .addSelect(
      `COALESCE(SUM(incentive.amount) FILTER (
        WHERE incentive."settlementStatus" = 'PAID'
      ), 0)`,
      'paidAmount',
    )
    .groupBy('incentive."staffId"')
    .addGroupBy('staff."fullName"')
    .addGroupBy('staff."employeeCode"')
    .addGroupBy('staff."staffRole"')
    .orderBy('SUM(incentive.amount)', 'DESC')
    .addOrderBy('incentive."staffId"', 'ASC')
    .getRawMany();

  const employeeSummary = employeeRows.map((row) => ({
    ...row,
    staffId: Number(row.staffId),
    inspectionCount: Number(row.inspectionCount || 0),
    totalAmount: Number(row.totalAmount || 0),
    earnedAmount: Number(row.earnedAmount || 0),
    reservedAmount: Number(row.reservedAmount || 0),
    paidAmount: Number(row.paidAmount || 0),
  }));

  const rows = await qb.clone()
    .select('incentive.id', 'id')
    .addSelect('incentive."projectId"', 'projectId')
    .addSelect('incentive."inspectionId"', 'inspectionId')
    .addSelect('incentive."staffId"', 'staffId')
    .addSelect('incentive."userId"', 'userId')
    .addSelect('incentive."policyId"', 'policyId')
    .addSelect(
      'incentive."qualifiedAsInspectionManager"',
      'qualifiedAsInspectionManager',
    )
    .addSelect(
      'incentive."qualifiedAsProjectOwner"',
      'qualifiedAsProjectOwner',
    )
    .addSelect('incentive.amount', 'amount')
    .addSelect('incentive."earnedAt"', 'earnedAt')
    .addSelect('incentive."settlementStatus"', 'settlementStatus')
    .addSelect('incentive."payrollId"', 'payrollId')
    .addSelect('incentive."reservedAt"', 'reservedAt')
    .addSelect('incentive."paidAt"', 'paidAt')
    .addSelect('staff."fullName"', 'staffName')
    .addSelect('staff."employeeCode"', 'employeeCode')
    .addSelect('staff."staffRole"', 'staffRole')
    .addSelect('staff."branchName"', 'staffBranch')
    .addSelect('project."customerName"', 'customerName')
    .addSelect('project.city', 'projectCity')
    .addSelect('project."branchName"', 'projectBranch')
    .addSelect('project."electricityKNumber"', 'kNumber')
    .addSelect('project."projectOwnerName"', 'projectOwnerName')
    .addSelect('inspection."inspectionManagerName"', 'inspectorName')
    .addSelect('inspection."inspectionManagerRole"', 'inspectorRole')
    .addSelect('inspection."completedAt"', 'inspectionCompletedAt')
    .addSelect('payroll."payrollMonth"', 'payrollMonth')
    .addSelect('payroll.status', 'payrollStatus')
    .orderBy('incentive."earnedAt"', 'DESC')
    .addOrderBy('incentive.id', 'DESC')
    .offset((page - 1) * limit)
    .limit(limit)
    .getRawMany();

  return {
    data: rows.map((row) => ({
      ...row,
      amount: Number(row.amount || 0),
    })),
    summary,
    employeeSummary,
    total: summary.totalInspections,
    page,
    limit,
    totalPages: Math.max(
      1,
      Math.ceil(summary.totalInspections / limit),
    ),
    timezone: 'Asia/Kolkata',
  };
}

async getInspectionIncentivePolicy() {
  const policy = await this.payrollRepo.manager
    .getRepository(StaffInspectionIncentivePolicy)
    .createQueryBuilder('policy')
    .where(
      'policy."effectiveFrom" <= CURRENT_TIMESTAMP',
    )
    .orderBy('policy.effectiveFrom', 'DESC')
    .addOrderBy('policy.id', 'DESC')
    .getOne();

  return {
    id: policy?.id ?? null,
    isEnabled: policy?.isEnabled ?? false,
    amountPerInspection: Number(
      policy?.amountPerInspection ?? 125,
    ),
    effectiveFrom: policy?.effectiveFrom ?? null,
    createdBy: policy?.createdBy ?? null,
    createdByName: policy?.createdByName ?? null,
    remarks: policy?.remarks ?? null,
    createdAt: policy?.createdAt ?? null,
  };
}

async getInspectionIncentivePolicyHistory() {
  const policies = await this.payrollRepo.manager
    .getRepository(StaffInspectionIncentivePolicy)
    .find({
      order: {
        effectiveFrom: 'DESC',
        id: 'DESC',
      },
    });

  return policies.map((policy) => ({
    ...policy,
    amountPerInspection: Number(
      policy.amountPerInspection,
    ),
  }));
}

async updateInspectionIncentivePolicy(
  body: any,
  user: any,
) {
  if (typeof body?.isEnabled !== 'boolean') {
    throw new BadRequestException(
      'isEnabled must be true or false',
    );
  }

  const rawAmount = body?.amountPerInspection;

  if (
    (
      typeof rawAmount !== 'number' &&
      typeof rawAmount !== 'string'
    ) ||
    !/^\d+(\.\d{1,2})?$/.test(
      String(rawAmount).trim(),
    )
  ) {
    throw new BadRequestException(
      'Enter a valid inspection incentive amount with up to two decimal places',
    );
  }

  const amount = Number(rawAmount);

  if (
    !Number.isFinite(amount) ||
    amount <= 0 ||
    amount > 9999999999.99
  ) {
    throw new BadRequestException(
      'Inspection incentive amount must be positive and within the supported range',
    );
  }

  const remarks =
    typeof body?.remarks === 'string'
      ? body.remarks.trim()
      : '';

  if (remarks.length > 1000) {
    throw new BadRequestException(
      'Remarks cannot exceed 1000 characters',
    );
  }

  const createdBy = Number(
    user?.id ||
    user?.userId ||
    user?.sub ||
    0,
  );

  if (
    !Number.isInteger(createdBy) ||
    createdBy <= 0
  ) {
    throw new BadRequestException(
      'Valid policy modification user is required',
    );
  }

  return this.payrollRepo.manager.transaction(
    async (manager) => {
      await manager.query(
        'SELECT pg_advisory_xact_lock(731602, 1)',
      );

      const repository = manager.getRepository(
        StaffInspectionIncentivePolicy,
      );

      const latestPolicy = await repository.findOne({
        where: {},
        order: {
          effectiveFrom: 'DESC',
          id: 'DESC',
        },
      });

      const clockRows = await manager.query(
        'SELECT clock_timestamp() AS now',
      );

      const effectiveFrom = new Date(
        clockRows[0].now,
      );

      if (
        latestPolicy &&
        new Date(latestPolicy.effectiveFrom).getTime() >=
          effectiveFrom.getTime()
      ) {
        throw new BadRequestException(
          'Policy effective date conflict. Please retry.',
        );
      }

      if (
        latestPolicy &&
        latestPolicy.isEnabled === body.isEnabled &&
        Number(latestPolicy.amountPerInspection) === amount
      ) {
        return {
          ...latestPolicy,
          amountPerInspection: amount,
          changed: false,
        };
      }

      const policy = repository.create({
        isEnabled: body.isEnabled,
        amountPerInspection: amount,
        effectiveFrom,
        createdBy,
        createdByName: String(
          user?.name || '',
        ),
        remarks: remarks || null,
      });

      const savedPolicy =
        await repository.save(policy);

      return {
        ...savedPolicy,
        amountPerInspection: Number(
          savedPolicy.amountPerInspection,
        ),
        changed: true,
      };
    },
  );
}

async listStaffPayrollRules(
  query: any,
) {
  const page = Math.max(
    Number(query.page || 1),
    1,
  );

  const limit = Math.min(
    Math.max(
      Number(query.limit || 20),
      1,
    ),
    100,
  );

  const showHidden =
    String(query.showHidden) ===
    'true';

  const qb =
    this.staffPayrollRuleRepo
      .createQueryBuilder('rule')
      .where(
        'rule.isHidden = :isHidden',
        {
          isHidden: showHidden,
        },
      );

  if (query.applicableRole) {
    qb.andWhere(
      `
      UPPER(
        TRIM(
          COALESCE(
            rule.applicableRole,
            ''
          )
        )
      ) = :applicableRole
      `,
      {
        applicableRole: String(
          query.applicableRole,
        )
          .trim()
          .toUpperCase(),
      },
    );
  }

  if (
    query.isActive !== undefined &&
    query.isActive !== ''
  ) {
    qb.andWhere(
      'rule.isActive = :isActive',
      {
        isActive:
          String(query.isActive) ===
          'true',
      },
    );
  }

  if (query.search) {
    qb.andWhere(
      `(
        rule.ruleName ILIKE :search
        OR COALESCE(
          rule.description,
          ''
        ) ILIKE :search
        OR COALESCE(
          rule.applicableRole,
          ''
        ) ILIKE :search
      )`,
      {
        search:
          `%${String(
            query.search,
          ).trim()}%`,
      },
    );
  }

  const [data, total] =
    await qb
      .orderBy(
        'rule.isActive',
        'DESC',
      )
      .addOrderBy(
        'rule.effectiveFrom',
        'DESC',
        'NULLS LAST',
      )
      .addOrderBy(
        'rule.updatedAt',
        'DESC',
      )
      .skip(
        (page - 1) * limit,
      )
      .take(limit)
      .getManyAndCount();

  return {
    data,
    total,
    page,
    limit,
    totalPages:
      Math.ceil(total / limit) ||
      1,
  };
}

async getStaffPayrollRule(
  id: number,
) {
  const rule =
    await this
      .staffPayrollRuleRepo
      .findOne({
        where: {
          id: Number(id),
        },
      });

  if (!rule) {
    throw new NotFoundException(
      'Payroll rule not found',
    );
  }

  return rule;
}

async createStaffPayrollRule(
  body: any,
  user: any,
) {
  const validated =
    this.validateStaffPayrollRulePayload(
      body,
    );

  const duplicateQuery =
    this.staffPayrollRuleRepo
      .createQueryBuilder('rule')
      .where(
        'rule.isHidden = false',
      )
      .andWhere(
        'rule.isActive = true',
      );

  if (
    validated.scope ===
    StaffPayrollRuleScope.ROLE
  ) {
    duplicateQuery
      .andWhere(
        'rule.scope = :scope',
        {
          scope:
            StaffPayrollRuleScope.ROLE,
        },
      )
      .andWhere(
        `
        UPPER(
          TRIM(
            COALESCE(
              rule.applicableRole,
              ''
            )
          )
        ) = :applicableRole
        `,
        {
          applicableRole:
            validated.applicableRole,
        },
      );
  } else {
    duplicateQuery
      .andWhere(
        'rule.scope = :scope',
        {
          scope:
            StaffPayrollRuleScope.STAFF,
        },
      )
      .andWhere(
        'rule.staffId = :staffId',
        {
          staffId:
            validated.staffId,
        },
      );
  }

  const activeRules =
    await duplicateQuery.getMany();

  const nextEffectiveFrom =
    validated.effectiveFrom;

  const nextEffectiveTo =
    validated.effectiveTo;

  const hasDateOverlap =
    activeRules.some(
      (existingRule) => {
        const existingFrom =
          existingRule.effectiveFrom ||
          null;

        const existingTo =
          existingRule.effectiveTo ||
          null;

        return (
          (
            nextEffectiveTo === null ||
            existingFrom === null ||
            existingFrom <=
              nextEffectiveTo
          ) &&
          (
            existingTo === null ||
            nextEffectiveFrom === null ||
            existingTo >=
              nextEffectiveFrom
          )
        );
      },
    );

  if (
    body.isActive !== false &&
    hasDateOverlap
  ) {
    throw new BadRequestException(
      validated.scope ===
        StaffPayrollRuleScope.ROLE
        ? `An active payroll rule already overlaps this date range for ${validated.applicableRole}`
        : 'An active payroll rule already overlaps this date range for the selected staff member',
    );
  }

  const rule =
    this.staffPayrollRuleRepo.create({
      ...body,

      ruleName:
        validated.ruleName,

      scope:
        validated.scope,

      applicableRole:
        validated.applicableRole,

      staffId:
        validated.staffId,

      staffName:
        String(
          body.staffName || '',
        ).trim() || null,

      effectiveFrom:
        validated.effectiveFrom,

      effectiveTo:
        validated.effectiveTo,

      salaryMode:
        validated.salaryMode,

      salaryMetricType:
        body.salaryMetricType ||
        null,

      salaryCustomMetricName:
        String(
          body.salaryCustomMetricName ||
            '',
        ).trim() || null,

      salaryTargetValue:
        Number(
          body.salaryTargetValue ||
            0,
        ),

      targetCalculationMode:
        validated.targetCalculationMode,

      targetMultiplierMetricType:
        body.targetMultiplierMetricType ||
        null,

      teamMemberTargetValue:
        Number(
          body.teamMemberTargetValue ||
            0,
        ),

      maximumSalaryPercentage:
        validated
          .maximumSalaryPercentage,

          minimumProjectPaymentPercentage:
  validated
    .minimumProjectPaymentPercentage,

applyProjectPaymentQualificationTo:
  validated
    .applyProjectPaymentQualificationTo,

      attendanceTargetHours:
        Number(
          body.attendanceTargetHours ||
            0,
        ),

      attendanceTargetDays:
        Number(
          body.attendanceTargetDays ||
            0,
        ),

      attendanceTargetPercentage:
        Number(
          body
            .attendanceTargetPercentage ||
            0,
        ),

      eligibilityConditions:
        validated
          .eligibilityConditions,

      incentiveComponents:
        validated
          .incentiveComponents,

      requireAllEligibilityConditions:
        body
          .requireAllEligibilityConditions !==
        false,

      allowProportionalSalaryOnEligibilityFailure:
        body
          .allowProportionalSalaryOnEligibilityFailure ===
        true,

      maximumSalaryAmount:
        body.maximumSalaryAmount ===
          null ||
        body.maximumSalaryAmount ===
          undefined ||
        body.maximumSalaryAmount ===
          ''
          ? null
          : Number(
              body.maximumSalaryAmount,
            ),

      maximumIncentiveAmount:
        body.maximumIncentiveAmount ===
          null ||
        body.maximumIncentiveAmount ===
          undefined ||
        body.maximumIncentiveAmount ===
          ''
          ? null
          : Number(
              body.maximumIncentiveAmount,
            ),

      additionalSettings:
        body.additionalSettings &&
        typeof body.additionalSettings ===
          'object'
          ? body.additionalSettings
          : {},

      version:
        Math.max(
          Number(body.version || 1),
          1,
        ),

      description:
        String(
          body.description || '',
        ).trim() || null,

      isActive:
        body.isActive !== false,

      isHidden: false,

      createdBy:
        user?.id || null,

      createdByName:
        user?.name || '',

      updatedBy:
        user?.id || null,

      updatedByName:
        user?.name || '',
    });

  return this.staffPayrollRuleRepo.save(
    rule,
  );
}

async updateStaffPayrollRule(
  id: number,
  body: any,
  user: any,
) {
  const rule =
    await this.staffPayrollRuleRepo
      .findOne({
        where: {
          id: Number(id),
        },
      });

  if (!rule) {
    throw new NotFoundException(
      'Payroll rule not found',
    );
  }

  const mergedPayload = {
    ...rule,
    ...body,

    eligibilityConditions:
      body.eligibilityConditions ===
      undefined
        ? rule.eligibilityConditions
        : body.eligibilityConditions,

    incentiveComponents:
      body.incentiveComponents ===
      undefined
        ? rule.incentiveComponents
        : body.incentiveComponents,
  };

  const validated =
    this.validateStaffPayrollRulePayload(
      mergedPayload,
    );

  const nextIsActive =
    body.isActive === undefined
      ? rule.isActive
      : Boolean(body.isActive);

  const duplicateQuery =
    this.staffPayrollRuleRepo
      .createQueryBuilder('otherRule')
      .where(
        'otherRule.id != :ruleId',
        {
          ruleId: rule.id,
        },
      )
      .andWhere(
        'otherRule.isHidden = false',
      )
      .andWhere(
        'otherRule.isActive = true',
      );

  if (
    validated.scope ===
    StaffPayrollRuleScope.ROLE
  ) {
    duplicateQuery
      .andWhere(
        'otherRule.scope = :scope',
        {
          scope:
            StaffPayrollRuleScope.ROLE,
        },
      )
      .andWhere(
        `
        UPPER(
          TRIM(
            COALESCE(
              otherRule.applicableRole,
              ''
            )
          )
        ) = :applicableRole
        `,
        {
          applicableRole:
            validated.applicableRole,
        },
      );
  } else {
    duplicateQuery
      .andWhere(
        'otherRule.scope = :scope',
        {
          scope:
            StaffPayrollRuleScope.STAFF,
        },
      )
      .andWhere(
        'otherRule.staffId = :staffId',
        {
          staffId:
            validated.staffId,
        },
      );
  }

  const activeRules =
    await duplicateQuery.getMany();

  const hasDateOverlap =
    activeRules.some(
      (existingRule) => {
        const existingFrom =
          existingRule.effectiveFrom ||
          null;

        const existingTo =
          existingRule.effectiveTo ||
          null;

        return (
          (
            validated.effectiveTo ===
              null ||
            existingFrom === null ||
            existingFrom <=
              validated.effectiveTo
          ) &&
          (
            existingTo === null ||
            validated.effectiveFrom ===
              null ||
            existingTo >=
              validated.effectiveFrom
          )
        );
      },
    );

  if (
    nextIsActive &&
    hasDateOverlap
  ) {
    throw new BadRequestException(
      validated.scope ===
        StaffPayrollRuleScope.ROLE
        ? `Another active payroll rule overlaps this date range for ${validated.applicableRole}`
        : 'Another active payroll rule overlaps this date range for the selected staff member',
    );
  }

  Object.assign(rule, {
    ruleName:
      validated.ruleName,

    description:
      String(
        mergedPayload.description ||
          '',
      ).trim() || null,

    scope:
      validated.scope,

    applicableRole:
      validated.applicableRole,

    staffId:
      validated.staffId,

    staffName:
      String(
        mergedPayload.staffName ||
          '',
      ).trim() || null,

    effectiveFrom:
      validated.effectiveFrom,

    effectiveTo:
      validated.effectiveTo,

    salaryMode:
      validated.salaryMode,

    salaryMetricType:
      mergedPayload
        .salaryMetricType ||
      null,

    salaryCustomMetricName:
      String(
        mergedPayload
          .salaryCustomMetricName ||
          '',
      ).trim() || null,

    salaryTargetValue:
      Number(
        mergedPayload
          .salaryTargetValue ||
          0,
      ),

    targetCalculationMode:
      validated
        .targetCalculationMode,

    targetMultiplierMetricType:
      mergedPayload
        .targetMultiplierMetricType ||
      null,

    teamMemberTargetValue:
      Number(
        mergedPayload
          .teamMemberTargetValue ||
          0,
      ),

    maximumSalaryPercentage:
      validated
        .maximumSalaryPercentage,

        minimumProjectPaymentPercentage:
  validated
    .minimumProjectPaymentPercentage,

applyProjectPaymentQualificationTo:
  validated
    .applyProjectPaymentQualificationTo,

    attendanceTargetHours:
      Number(
        mergedPayload
          .attendanceTargetHours ||
          0,
      ),

    attendanceTargetDays:
      Number(
        mergedPayload
          .attendanceTargetDays ||
          0,
      ),

    attendanceTargetPercentage:
      Number(
        mergedPayload
          .attendanceTargetPercentage ||
          0,
      ),

    eligibilityConditions:
      validated
        .eligibilityConditions,

    incentiveComponents:
      validated
        .incentiveComponents,

    requireAllEligibilityConditions:
      mergedPayload
        .requireAllEligibilityConditions !==
      false,

    allowProportionalSalaryOnEligibilityFailure:
      mergedPayload
        .allowProportionalSalaryOnEligibilityFailure ===
      true,

    maximumSalaryAmount:
      mergedPayload
          .maximumSalaryAmount ===
        null ||
      mergedPayload
          .maximumSalaryAmount ===
        undefined ||
      mergedPayload
          .maximumSalaryAmount ===
        ''
        ? null
        : Number(
            mergedPayload
              .maximumSalaryAmount,
          ),

    maximumIncentiveAmount:
      mergedPayload
          .maximumIncentiveAmount ===
        null ||
      mergedPayload
          .maximumIncentiveAmount ===
        undefined ||
      mergedPayload
          .maximumIncentiveAmount ===
        ''
        ? null
        : Number(
            mergedPayload
              .maximumIncentiveAmount,
          ),

    additionalSettings:
      mergedPayload
        .additionalSettings &&
      typeof mergedPayload
        .additionalSettings ===
        'object'
        ? mergedPayload
            .additionalSettings
        : {},

    version:
      Number(rule.version || 1) +
      1,

    isActive:
      nextIsActive,

    updatedBy:
      user?.id || null,

    updatedByName:
      user?.name || '',
  });

  return this.staffPayrollRuleRepo.save(
    rule,
  );
}

async hideStaffPayrollRule(
  id: number,
  body: any,
  user: any,
) {
  const rule =
    await this.staffPayrollRuleRepo.findOne({
      where: {
        id: Number(id),
      },
    });

  if (!rule) {
    throw new NotFoundException(
      'Payroll rule not found',
    );
  }

  rule.isHidden = true;
  rule.isActive = false;

  rule.hiddenAt = new Date();
  rule.hiddenBy =
    user?.id || null;
  rule.hiddenByName =
    user?.name || '';
  rule.hiddenReason =
    String(
      body?.reason || '',
    ).trim();

  return this.staffPayrollRuleRepo.save(
    rule,
  );
}

async restoreStaffPayrollRule(
  id: number,
  body: any,
  user: any,
) {
  const rule =
    await this.staffPayrollRuleRepo.findOne({
      where: {
        id: Number(id),
      },
    });

  if (!rule) {
    throw new NotFoundException(
      'Payroll rule not found',
    );
  }

  const restoredPayload = {
    ...rule,
    isHidden: false,
    isActive:
      body?.isActive === undefined
        ? true
        : Boolean(body.isActive),
  };

  const validated =
    this.validateStaffPayrollRulePayload(
      restoredPayload,
    );

  if (
    restoredPayload.isActive === true
  ) {
    const duplicateQuery =
      this.staffPayrollRuleRepo
        .createQueryBuilder(
          'otherRule',
        )
        .where(
          'otherRule.id != :ruleId',
          {
            ruleId: rule.id,
          },
        )
        .andWhere(
          'otherRule.isHidden = false',
        )
        .andWhere(
          'otherRule.isActive = true',
        );

    if (
      validated.scope ===
      StaffPayrollRuleScope.ROLE
    ) {
      duplicateQuery
        .andWhere(
          'otherRule.scope = :scope',
          {
            scope:
              StaffPayrollRuleScope.ROLE,
          },
        )
        .andWhere(
          `
          UPPER(
            TRIM(
              COALESCE(
                otherRule.applicableRole,
                ''
              )
            )
          ) = :applicableRole
          `,
          {
            applicableRole:
              validated.applicableRole,
          },
        );
    } else {
      duplicateQuery
        .andWhere(
          'otherRule.scope = :scope',
          {
            scope:
              StaffPayrollRuleScope.STAFF,
          },
        )
        .andWhere(
          'otherRule.staffId = :staffId',
          {
            staffId:
              validated.staffId,
          },
        );
    }

    const activeRules =
      await duplicateQuery.getMany();

    const hasDateOverlap =
      activeRules.some(
        (existingRule) => {
          const existingFrom =
            existingRule
              .effectiveFrom ||
            null;

          const existingTo =
            existingRule
              .effectiveTo ||
            null;

          return (
            (
              validated.effectiveTo ===
                null ||
              existingFrom === null ||
              existingFrom <=
                validated.effectiveTo
            ) &&
            (
              existingTo === null ||
              validated.effectiveFrom ===
                null ||
              existingTo >=
                validated.effectiveFrom
            )
          );
        },
      );

    if (hasDateOverlap) {
      throw new BadRequestException(
        validated.scope ===
          StaffPayrollRuleScope.ROLE
          ? `Another active payroll rule overlaps this date range for ${validated.applicableRole}`
          : 'Another active payroll rule overlaps this date range for the selected staff member',
      );
    }
  }

  rule.isHidden = false;
  rule.isActive =
    restoredPayload.isActive;

  rule.restoredAt =
    new Date();
  rule.restoredBy =
    user?.id || null;
  rule.restoredByName =
    user?.name || '';
  rule.restoreReason =
    String(
      body?.reason || '',
    ).trim();

  return this.staffPayrollRuleRepo.save(
    rule,
  );
}

private async calculateStaffPayrollByRole(
  staff: StaffMember,
  payrollMonth: string,
  basicSalary: number,
) {
  const linkedUserId = Number(
    staff.linkedUserId || 0,
  );

  /*
   * Supporting staff use their own payroll rule,
   * regardless of the CRM role stored against them.
   */
  if (staff.isSupportingStaff === true) {
    return this.payrollCalculator
      .calculateSupportingStaffPayroll(
        payrollMonth,
        linkedUserId,
        basicSalary,
      );
  }

  const normalizedRole = String(
    staff.staffRole || '',
  )
    .trim()
    .toUpperCase();

  switch (normalizedRole) {
    case 'MEETING_MANAGER': {
      const { periodStart } =
        this.meetingPayoutCalculationService.getMonthRange(
          payrollMonth,
        );

      if (Date.now() < periodStart.getTime()) {
        throw new BadRequestException(
          'Future-month Meeting Manager payroll cannot be generated',
        );
      }


      const payout =
        await this.meetingPayoutCalculationService
          .calculate(
            payrollMonth,
            linkedUserId,
          );

      if (!payout) {
        return this.payrollCalculator
          .calculateMeetingManagerPayroll(
            payrollMonth,
            linkedUserId,
            basicSalary,
          );
      }

      const salaryAmount = 0;
      const salaryPercentage = 0;

      return {
        eligibilityMet: payout.eligibilityMet,
        eligibilityReason: payout.eligibilityReason,

        salaryAmount,
        salaryPercentage,

        incentiveAmount: payout.totalPayout,

        actualMetrics: {
          actualMeetings:
            payout.totalVerifiedMeetings,

          actualOrders:
            payout.qualifyingProjects,

          VERIFIED_MEETINGS:
            payout.totalVerifiedMeetings,

          ELIGIBLE_VERIFIED_MEETINGS:
            payout.eligibleMeetings,

          PAYABLE_MEETINGS:
            payout.payableMeetings,

          QUALIFYING_PROJECTS:
            payout.qualifyingProjects,

          PAYABLE_PROJECTS:
            payout.payableProjects,
        },

        calculationSnapshot: {
          calculationType:
            'MEETING_MANAGER_PAYOUT',

          salaryAmount,
          salaryPercentage,

          incentiveAmount:
            payout.totalPayout,

          meetingManagerPayout: payout,
        },

        ruleSnapshot: {
          ruleType:
            'MEETING_MANAGER_PAYOUT',

          policyId: payout.policyId,

          policy:
            payout.policySnapshot,
        },
      };
    }

    case 'LEAD_MANAGER':
      return this.payrollCalculator
        .calculateLeadManagerPayroll(
          payrollMonth,
          linkedUserId,
          basicSalary,
        );

        case 'MARKETING_HEAD':
  return this.payrollCalculator
    .calculateMarketingHeadPayroll(
      payrollMonth,
      linkedUserId,
      basicSalary,
    );

        case 'TELECALLING_MANAGER':
  return this.payrollCalculator
    .calculateTelecallingManagerPayroll(
      payrollMonth,
      linkedUserId,
      basicSalary,
    );

    case 'TELECALLER':
      return this.payrollCalculator
        .calculateTelecallerPayroll(
          payrollMonth,
          linkedUserId,
          basicSalary,
        );

    case 'MEETING_ASSISTANT':
      return this.payrollCalculator
        .calculateMeetingAssistantPayroll(
          payrollMonth,
          linkedUserId,
          basicSalary,
        );

    case 'TRADING_MANAGER':
      return this.payrollCalculator
        .calculateTradingManagerPayroll(
          payrollMonth,
          linkedUserId,
          basicSalary,
        );

    case 'TRADING_HEAD':
      return this.payrollCalculator
        .calculateTradingHeadPayroll(
          payrollMonth,
          linkedUserId,
          basicSalary,
        );

    case 'HR_MANAGER':
      return this.payrollCalculator
        .calculateHrPayroll(
          payrollMonth,
          linkedUserId,
          basicSalary,
        );

    case 'SOLAR_FRANCHISE':
      return this.payrollCalculator
        .calculateSolarFranchisePayroll(
          payrollMonth,
          linkedUserId,
          basicSalary,
        );

    default:
      throw new BadRequestException(
        `Payroll calculation is not configured for staff role: ${
          normalizedRole || 'UNASSIGNED'
        }`,
      );
  }
}

private calculateMonthDays(payrollMonth: string) {
  const [year, month] = String(payrollMonth).split('-').map(Number);

  if (!year || !month) return 30;

  return new Date(year, month, 0).getDate();
}

private async assertMeetingPenaltiesReadyForPayroll(
  manager: EntityManager,
  staff: StaffMember,
  payrollMonth: string,
): Promise<void> {
  const qb = manager
    .getRepository(
      MeetingAccountabilityPenalty,
    )
    .createQueryBuilder('penalty')
    .where(
      'penalty.status = :status',
      {
        status:
          MeetingAccountabilityPenaltyStatus
            .PENDING_LINKAGE,
      },
    )
    .andWhere(
      'penalty."payrollMonth" = :payrollMonth',
      {
        payrollMonth,
      },
    )
    .andWhere(
      'penalty."staffPenaltyId" IS NULL',
    )
    .andWhere(
      'penalty."effectiveAmount" > 0',
    )
    .andWhere(
      `penalty."evidenceSnapshot"
        ->> 'payrollIntegrationEnabled' = 'true'`,
    );

  const linkedUserId = Number(
    staff.linkedUserId || 0,
  );

  if (
    Number.isSafeInteger(linkedUserId) &&
    linkedUserId > 0
  ) {
    qb.andWhere(
      `(
        penalty."managerStaffId" = :staffId
        OR
        penalty."managerUserId" = :linkedUserId
      )`,
      {
        staffId: staff.id,
        linkedUserId,
      },
    );
  } else {
    qb.andWhere(
      'penalty."managerStaffId" = :staffId',
      {
        staffId: staff.id,
      },
    );
  }

  const pendingPenalties =
    await qb
      .orderBy(
        'penalty.id',
        'ASC',
      )
      .getMany();

  if (pendingPenalties.length === 0) {
    return;
  }

  const penaltyIds =
    pendingPenalties
      .slice(0, 10)
      .map(
        (penalty) => `#${penalty.id}`,
      )
      .join(', ');

  throw new BadRequestException(
    `${pendingPenalties.length} Meeting Accountability penalty incident(s) are awaiting financial linkage for this employee and month. Resolve or waive these incidents before generating payroll. Penalty IDs: ${penaltyIds}`,
  );
}

private async getPayrollPenaltyCases(
  staffId: number,
  payrollMonth: string,
  manager?: EntityManager,
) {
  const penaltyRepository = manager
    ? manager.getRepository(StaffPenalty)
    : this.staffPenaltyRepository;
  const pending =
  await penaltyRepository.find({
      where: {
        staffId: Number(staffId),
        payrollMonth:
          String(payrollMonth),
        status:
          StaffPenaltyStatus.PENDING,
        includeInPayroll: true,
        isHidden: false,
      },
      order: {
        incidentDate: 'ASC',
        createdAt: 'ASC',
      },
    });

  if (pending.length > 0) {
    throw new BadRequestException(
      `${pending.length} payroll-linked penalty case(s) are still pending review for this employee and month. Approve or reject them before generating payroll.`,
    );
  }

  const approved =
  await penaltyRepository.find({
      where: {
        staffId: Number(staffId),
        payrollMonth:
          String(payrollMonth),
        status:
          StaffPenaltyStatus.APPROVED,
        includeInPayroll: true,
        isHidden: false,
      },
      order: {
        incidentDate: 'ASC',
        createdAt: 'ASC',
      },
    });

  const totalAmount =
    Number(
      approved
        .reduce(
          (
            total,
            penalty,
          ) =>
            total +
            Number(
              penalty.approvedAmount ||
                0,
            ),
          0,
        )
        .toFixed(2),
    );

  return {
    approved,
    totalAmount,

    snapshot:
      approved.map(
        (penalty) => ({
          id: penalty.id,

          penaltyRuleId:
            penalty.penaltyRuleId,

          penaltyRuleName:
            penalty.penaltyRuleName,

          penaltyType:
            penalty.penaltyType,

          calculationType:
            penalty.calculationType,

          incidentDate:
            penalty.incidentDate,

          payrollMonth:
            penalty.payrollMonth,

          proposedAmount:
            Number(
              penalty.proposedAmount ||
                0,
            ),

          approvedAmount:
            Number(
              penalty.approvedAmount ||
                0,
            ),

          reason:
            penalty.reason || '',

          reviewRemarks:
            penalty.reviewRemarks ||
            '',
        }),
      ),
  };
}

async generatePayroll(
  body: any,
  user: any,
) {
  if (
    !body.staffId ||
    !body.payrollMonth
  ) {
    throw new BadRequestException(
      'Staff and payroll month are required',
    );
  }

  const staff =
    await this.staffRepo.findOne({
      where: {
        id: Number(body.staffId),
        isHidden: false,
      },
    });

  if (!staff) {
    throw new NotFoundException(
      'Staff not found',
    );
  }

  const existing =
    await this.payrollRepo.findOne({
      where: {
        staffId: staff.id,
        payrollMonth:
          body.payrollMonth,
        isHidden: false,
      },
    });

  if (existing) {
    throw new BadRequestException(
      'Payroll already exists for this staff and month',
    );
  }

  /*
   * Resolve all approved payroll-linked
   * penalties before salary calculation.
   *
   * Pending cases block payroll generation.
   */
  const penaltyResult =
    await this.getPayrollPenaltyCases(
      staff.id,
      body.payrollMonth,
    );

  const basicSalary =
    Number(
      body.basicSalary || 0,
    );

  const payrollCalculation =
    await this.calculateStaffPayrollByRole(
      staff,
      body.payrollMonth,
      basicSalary,
    );

  const calculation: any =
    payrollCalculation;

  const meetingPayout =
    calculation?.calculationSnapshot?.meetingManagerPayout;

  if (meetingPayout) {
    const { periodEnd } =
      this.meetingPayoutCalculationService.getMonthRange(
        body.payrollMonth,
      );

    if (Date.now() < periodEnd.getTime()) {
      throw new BadRequestException(
        'Meeting Manager payout payroll can only be generated after the payroll month closes',
      );
    }
  }


  const eligibilityMet =
  Boolean(
    calculation?.eligibilityMet ??
      calculation?.eligibility?.met ??
      calculation?.eligibility
        ?.eligible ??
      calculation?.eligibility
        ?.isEligible ??
      false,
  );

const eligibilityReason =
  String(
    calculation?.eligibilityReason ??
      calculation?.eligibility
        ?.reason ??
      '',
  );

const salaryPercentage =
  Number(
    calculation?.salaryPercentage ??
      calculation?.salary
        ?.salaryPercentage ??
      calculation?.salary
        ?.percentage ??
      0,
  );

const actualMetrics =
  calculation?.actualMetrics ||
  {};

  const resolvedWorkingHours =
  Number(
    actualMetrics
      ?.WORKING_HOURS ??
      actualMetrics
        ?.actualWorkingHours ??
      actualMetrics
        ?.workingHours ??
      body.workingHours ??
      0,
  );

const calculatedSalaryAmount =
  Number(
    calculation?.salaryAmount ??
      calculation?.salary
        ?.salaryAmount ??
      calculation?.salary?.amount ??
      0,
  );

const incentiveAmount =
  Number(
    calculation?.incentiveAmount ??
      calculation?.incentives
        ?.totalAmount ??
      calculation?.incentives
        ?.amount ??
      0,
  );

  const monthDays =
    this.calculateMonthDays(
      body.payrollMonth,
    );

  const perDaySalary =
    monthDays > 0
      ? calculatedSalaryAmount /
        monthDays
      : 0;

  const presentDays =
    Number(
      body.presentDays || 0,
    );

  const halfDays =
    Number(
      body.halfDays || 0,
    );

  const absentDays =
    Number(
      body.absentDays || 0,
    );

  const leaveDays =
    Number(
      body.leaveDays || 0,
    );

  const attendanceDeduction =
    absentDays * perDaySalary +
    halfDays *
      (perDaySalary / 2);

  const leaveDeduction =
    Number(
      body.leaveDeduction || 0,
    );

  /*
   * IMPORTANT:
   *
   * Penalty is no longer accepted from
   * the frontend during payroll generation.
   *
   * It comes only from APPROVED
   * StaffPenalty cases for this month.
   */
  const penaltyAmount =
    penaltyResult.totalAmount;

  const otherAllowance =
    Number(
      body.otherAllowance || 0,
    );

  const otherDeduction =
    Number(
      body.otherDeduction || 0,
    );

  const grossSalary =
    calculatedSalaryAmount +
    incentiveAmount +
    otherAllowance;

  const netSalary =
    grossSalary -
    attendanceDeduction -
    leaveDeduction -
    penaltyAmount -
    otherDeduction;

  const originalCalculationSnapshot =
    payrollCalculation
      .calculationSnapshot;

  const calculationSnapshot = {
    ...(
      originalCalculationSnapshot &&
      typeof originalCalculationSnapshot ===
        'object' &&
      !Array.isArray(
        originalCalculationSnapshot,
      )
        ? originalCalculationSnapshot
        : {}
    ),

    penalties: {
      totalAmount:
        penaltyAmount,

      count:
        penaltyResult.approved
          .length,

      cases:
        penaltyResult.snapshot,
    },
  };

  const payroll =
    this.payrollRepo.create({
      staffId:
        staff.id,

      linkedUserId:
        staff.linkedUserId ||
        undefined,

      staffName:
        staff.fullName,

      employeeCode:
        staff.employeeCode || '',

      staffRole:
        staff.staffRole || '',

      department:
        staff.department || '',

      branchName:
        staff.branchName || '',

      payrollMonth:
        body.payrollMonth,

      basicSalary,

      presentDays,
      halfDays,
      absentDays,
      leaveDays,

      workingHours:
  resolvedWorkingHours,

      eligibilityMet,
      eligibilityReason,
      salaryPercentage,

      actualLeads:
  Number(
    actualMetrics
      ?.LEADS_CREATED ??
      actualMetrics
        ?.actualLeads ??
      actualMetrics
        ?.leads ??
      0,
  ),

      actualMeetings:
  Number(
    actualMetrics
      ?.MEETINGS_COMPLETED ??
      actualMetrics
        ?.actualMeetings ??
      actualMetrics
        ?.meetings ??
      0,
  ),

      actualGpsMeetings:
  Number(
    actualMetrics
      ?.GPS_SITE_VISITS_COMPLETED ??
      actualMetrics
        ?.TEAM_MEETING_MANAGER_GPS_SITE_VISITS_COMPLETED ??
      actualMetrics
        ?.actualGpsMeetings ??
      actualMetrics
        ?.gpsMeetings ??
      0,
  ),

      actualScheduledMeetings:
  Number(
    actualMetrics
      ?.MEETINGS_SCHEDULED ??
      actualMetrics
        ?.actualScheduledMeetings ??
      actualMetrics
        ?.scheduledMeetings ??
      0,
  ),

      actualOrders:
  Number(
    actualMetrics
      ?.APPROVED_PROJECTS ??
      actualMetrics
        ?.TEAM_TELECALLER_APPROVED_PROJECTS ??
      actualMetrics
        ?.TEAM_MEETING_MANAGER_APPROVED_PROJECTS ??
      actualMetrics
        ?.actualOrders ??
      actualMetrics
        ?.approvedProjects ??
      0,
  ),

      actualSales:
  Number(
    actualMetrics
      ?.DEALER_SALES_AMOUNT ??
      actualMetrics
        ?.TEAM_DEALER_SALES_AMOUNT ??
      actualMetrics
        ?.actualSales ??
      actualMetrics
        ?.sales ??
      0,
  ),

      actualNetProfit:
  Number(
    actualMetrics
      ?.DEALER_NET_PROFIT ??
      actualMetrics
        ?.TEAM_DEALER_NET_PROFIT ??
      actualMetrics
        ?.actualNetProfit ??
      actualMetrics
        ?.netProfit ??
      0,
  ),

      actualJoinings:
  Number(
    actualMetrics
      ?.STAFF_JOININGS ??
      actualMetrics
        ?.actualJoinings ??
      actualMetrics
        ?.joinings ??
      0,
  ),

      actualWorkingHours:
  resolvedWorkingHours,

      attendanceDeduction,
      leaveDeduction,

      penaltyAmount,

      incentiveAmount,
      otherAllowance,
      otherDeduction,

      grossSalary,
      netSalary,

      status:
        'GENERATED' as any,

      remarks:
        body.remarks || '',

      calculationSnapshot,

      ruleSnapshot:
        payrollCalculation
          .ruleSnapshot ||
        null,

      generatedBy:
        user?.id || null,

      generatedByName:
        user?.name || '',

      isHidden: false,
    });

  /*
   * Save payroll and consume the approved
   * penalty cases atomically.
   *
   * If either operation fails,
   * neither change is committed.
   */
  return this.payrollRepo.manager.transaction(
  async (manager) => {
    await this.solarMitraNetworkService
      .lockNetworkFinancialOperations(manager);

          await lockStaffPayrollPenaltyOperations(
      manager,
      Number(staff.id),
      String(body.payrollMonth),
    );

    /*
     * Recheck payroll duplication inside
     * the financial transaction.
     */
    const existingPayroll =
      await manager.findOne(
        StaffPayroll,
        {
          where: {
            staffId: staff.id,
            payrollMonth: body.payrollMonth,
            isHidden: false,
          },
        },
      );

   if (existingPayroll) {
  throw new BadRequestException(
    'Payroll already exists for this staff and month',
  );
}

/*
 * Revalidate penalty cases after acquiring
 * the shared payroll penalty lock.
 *
 * If penalties changed during calculation,
 * do not generate payroll using stale data.
 */

await this.assertMeetingPenaltiesReadyForPayroll(
  manager,
  staff,
  String(body.payrollMonth),
);

const latestPenaltyResult =
  await this.getPayrollPenaltyCases(
    staff.id,
    body.payrollMonth,
    manager,
  );

const normalizePenaltySnapshot = (
  snapshot: typeof penaltyResult.snapshot,
) =>
  JSON.stringify(
    [...snapshot].sort(
      (a, b) => Number(a.id) - Number(b.id),
    ),
  );

if (
  latestPenaltyResult.totalAmount !==
    penaltyResult.totalAmount ||

  normalizePenaltySnapshot(
    latestPenaltyResult.snapshot,
  ) !==
    normalizePenaltySnapshot(
      penaltyResult.snapshot,
    )
) {
  throw new BadRequestException(
    'Staff penalty cases changed during payroll calculation. Please generate payroll again.',
  );
}

/*
 * Revalidate Meeting Manager payout before
 * creating payroll and financial reservations.
 */

const originalMeetingPayout =
  payroll.calculationSnapshot?.meetingManagerPayout;

if (originalMeetingPayout) {
  const verificationGroupIds = [
    ...new Set<number>(
      originalMeetingPayout.meetingDetails.map(
        (record: any) => Number(record.meetingGroupId),
      ),
    ),
  ].sort((a, b) => a - b);

  for (const groupId of verificationGroupIds) {
    await manager.query(
      'SELECT pg_advisory_xact_lock($1::integer, $2::integer)',
      [73125, groupId],
    );
  }

  const latestMeetingPayout =
    await this.meetingPayoutCalculationService.calculate(
      String(body.payrollMonth),
      Number(originalMeetingPayout.linkedUserId),
    );

  const normalizePayout = (payout: any) => {
    if (!payout) return null;

    return JSON.stringify({
      policyId: payout.policyId,
      category: payout.category,
      eligibilityMet: payout.eligibilityMet,
      qualifyingProjects: payout.qualifyingProjects,
      qualifyingProjectIds: [...payout.qualifyingProjectIds]
        .map(Number)
        .sort((a, b) => a - b),
      payableProjectIds: [...payout.payableProjectIds]
        .map(Number)
        .sort((a, b) => a - b),
      verificationCounts: payout.verificationCounts,
      eligibleMeetings: payout.eligibleMeetings,
      payableMeetings: payout.payableMeetings,
      payableProjects: payout.payableProjects,
      amountPerMeeting: payout.amountPerMeeting,
      amountPerProject: payout.amountPerProject,
      meetingPayout: payout.meetingPayout,
      projectIncentive: payout.projectIncentive,
      totalPayout: payout.totalPayout,
      payableMeetingGroupIds: [...payout.payableMeetingGroupIds]
        .map(Number)
        .sort((a, b) => a - b),
      meetingDetails: payout.meetingDetails
        .map((record: any) => ({
          meetingGroupId: Number(record.meetingGroupId),
          meetingId: Number(record.meetingId),
          verificationId: Number(record.verificationId),
          status: record.status,
        }))
        .sort(
          (a: any, b: any) =>
            a.meetingGroupId - b.meetingGroupId,
        ),
    });
  };

  if (
    normalizePayout(originalMeetingPayout) !==
    normalizePayout(latestMeetingPayout)
  ) {
    throw new BadRequestException(
      'Meeting Manager payout changed during calculation. Please generate payroll again.',
    );
  }
}

const savedPayroll =
  await manager.save(
    payroll,
  );

    const meetingPayout =
        savedPayroll.calculationSnapshot
          ?.meetingManagerPayout;

      if (meetingPayout) {
        const meetingGroupIds = new Set<number>(
          meetingPayout.payableMeetingGroupIds.map(Number),
        );

        const payableMeetings =
          meetingPayout.meetingDetails.filter(
            (record: any) =>
              meetingGroupIds.has(
                Number(record.meetingGroupId),
              ),
          );

        const payableProjectIds: number[] =
          meetingPayout.payableProjectIds.map(Number);

        if (
          payableMeetings.length !==
            Number(meetingPayout.payableMeetings) ||
          payableProjectIds.length !==
            Number(meetingPayout.payableProjects)
        ) {
          throw new BadRequestException(
            'Meeting payout records do not match calculation',
          );
        }

        const reservedMeetingIds: number[] = [];
        const reservedProjectIds: number[] = [];

        for (const record of payableMeetings) {
          const rows = await manager.query(
            `
            INSERT INTO staff_meeting_payout_settlement (
              "meetingGroupId",
              "meetingId",
              "verificationId",
              "staffId",
              "userId",
              "policyId",
              "payrollId",
              "payrollMonth",
              "categoryId",
              "categoryName",
              amount
            )
            VALUES (
              $1, $2, $3, $4, $5, $6,
              $7, $8, $9, $10, $11
            )
            ON CONFLICT DO NOTHING
            RETURNING id
            `,
            [
              Number(record.meetingGroupId),
              Number(record.meetingId),
              Number(record.verificationId),
              savedPayroll.staffId,
              meetingPayout.linkedUserId,
              meetingPayout.policyId,
              savedPayroll.id,
              savedPayroll.payrollMonth,
              meetingPayout.category.id,
              meetingPayout.category.name,
              meetingPayout.amountPerMeeting,
            ],
          );

          if (rows.length !== 1) {
            throw new BadRequestException(
              'A meeting has already been reserved or paid. Generate payroll again.',
            );
          }

          reservedMeetingIds.push(Number(rows[0].id));
        }

        for (const projectId of payableProjectIds) {
          const rows = await manager.query(
            `
            INSERT INTO staff_meeting_project_payout_settlement (
              "projectId",
              "staffId",
              "userId",
              "policyId",
              "payrollId",
              "payrollMonth",
              "projectMilestone",
              "categoryId",
              "categoryName",
              amount
            )
            VALUES (
              $1, $2, $3, $4, $5,
              $6, $7, $8, $9, $10
            )
            ON CONFLICT DO NOTHING
            RETURNING id
            `,
            [
              projectId,
              savedPayroll.staffId,
              meetingPayout.linkedUserId,
              meetingPayout.policyId,
              savedPayroll.id,
              savedPayroll.payrollMonth,
              meetingPayout.projectMilestone,
              meetingPayout.category.id,
              meetingPayout.category.name,
              meetingPayout.amountPerProject,
            ],
          );

          if (rows.length !== 1) {
            throw new BadRequestException(
              'A project incentive has already been reserved or paid. Generate payroll again.',
            );
          }

          reservedProjectIds.push(Number(rows[0].id));
        }

        savedPayroll.calculationSnapshot = {
          ...savedPayroll.calculationSnapshot,

          meetingPayoutReservation: {
            payrollId: savedPayroll.id,
            staffId: savedPayroll.staffId,
            policyId: meetingPayout.policyId,

            meetingSettlementIds:
              reservedMeetingIds,

            projectSettlementIds:
              reservedProjectIds,

            meetingPayout:
              meetingPayout.meetingPayout,

            projectIncentive:
              meetingPayout.projectIncentive,

            totalPayout:
              meetingPayout.totalPayout,

            reservedAt:
              new Date().toISOString(),
          },
        };
      }

      const inspectionPayrollMonth =
      String(savedPayroll.payrollMonth);

    const inspectionMonthMatch =
      /^(\d{4})-(0[1-9]|1[0-2])$/.exec(
        inspectionPayrollMonth,
      );

    if (!inspectionMonthMatch) {
      throw new BadRequestException(
        'Invalid payroll month for inspection incentive',
      );
    }

    const inspectionYear =
      Number(inspectionMonthMatch[1]);

    const inspectionMonth =
      Number(inspectionMonthMatch[2]);

    const istOffsetMs =
      330 * 60 * 1000;

    const inspectionMonthStart = new Date(
      Date.UTC(
        inspectionYear,
        inspectionMonth - 1,
        1,
      ) - istOffsetMs,
    );

    const inspectionMonthEnd = new Date(
      Date.UTC(
        inspectionYear,
        inspectionMonth,
        1,
      ) - istOffsetMs,
    );

    const inspectionIncentiveRecords =
      await manager
        .getRepository(StaffInspectionIncentive)
        .createQueryBuilder('incentive')
        .where(
          'incentive."staffId" = :staffId',
          { staffId: savedPayroll.staffId },
        )
        .andWhere(
          'incentive."settlementStatus" = :settlementStatus',
          { settlementStatus: 'EARNED' },
        )
        .andWhere(
          'incentive."payrollId" IS NULL',
        )
        .andWhere(
          'incentive."earnedAt" < :monthEnd',
          { monthEnd: inspectionMonthEnd },
        )
        .orderBy('incentive.earnedAt', 'ASC')
        .addOrderBy('incentive.id', 'ASC')
        .setLock('pessimistic_write')
        .getMany();

    if (inspectionIncentiveRecords.length > 0) {
      const inspectionReservedAt = new Date();

      for (const record of inspectionIncentiveRecords) {
        record.settlementStatus = 'RESERVED';
        record.payrollId = savedPayroll.id;
        record.reservedAt = inspectionReservedAt;
      }

      await manager
        .getRepository(StaffInspectionIncentive)
        .save(inspectionIncentiveRecords);
    }

    const siteInspectionIncentiveAmount =
      Number(
        inspectionIncentiveRecords
          .reduce(
            (total, record) =>
              total + Number(record.amount || 0),
            0,
          )
          .toFixed(2),
      );

    savedPayroll.siteInspectionIncentiveAmount =
      siteInspectionIncentiveAmount;

    savedPayroll.grossSalary = Number(
      (
        Number(savedPayroll.grossSalary || 0) +
        siteInspectionIncentiveAmount
      ).toFixed(2),
    );

    savedPayroll.netSalary = Number(
      (
        Number(savedPayroll.netSalary || 0) +
        siteInspectionIncentiveAmount
      ).toFixed(2),
    );

    savedPayroll.calculationSnapshot = {
      ...(savedPayroll.calculationSnapshot || {}),

      siteInspectionIncentives: {
        payrollMonth: inspectionPayrollMonth,
        timezone: 'Asia/Kolkata',
        totalInspections:
          inspectionIncentiveRecords.length,

        currentMonthInspections:
          inspectionIncentiveRecords.filter(
            (record) =>
              new Date(record.earnedAt).getTime() >=
              inspectionMonthStart.getTime(),
          ).length,

        carryForwardInspections:
          inspectionIncentiveRecords.filter(
            (record) =>
              new Date(record.earnedAt).getTime() <
              inspectionMonthStart.getTime(),
          ).length,

        currentMonthAmount: Number(
          inspectionIncentiveRecords
            .filter(
              (record) =>
                new Date(record.earnedAt).getTime() >=
                inspectionMonthStart.getTime(),
            )
            .reduce(
              (total, record) =>
                total + Number(record.amount),
              0,
            )
            .toFixed(2),
        ),

        carryForwardAmount: Number(
          inspectionIncentiveRecords
            .filter(
              (record) =>
                new Date(record.earnedAt).getTime() <
                inspectionMonthStart.getTime(),
            )
            .reduce(
              (total, record) =>
                total + Number(record.amount),
              0,
            )
            .toFixed(2),
        ),
        totalIncentiveAmount:
          siteInspectionIncentiveAmount,
        records: inspectionIncentiveRecords.map(
          (record) => ({
            id: record.id,
            projectId: record.projectId,
            inspectionId: record.inspectionId,
            staffId: record.staffId,
            userId: record.userId,
            policyId: record.policyId,
            amount: Number(record.amount),
            earnedAt: record.earnedAt,
          }),
        ),
        calculatedAt: new Date().toISOString(),
      },
    };

    const solarMitraIncentives =
      await this.solarMitraNetworkService
        .reservePayrollIncentives(
          manager,
          savedPayroll,
        );

    savedPayroll.solarMitraCreatorIncentiveAmount =
      Number(solarMitraIncentives.creatorAmount);

    savedPayroll.solarMitraProjectIncentiveAmount =
      Number(solarMitraIncentives.projectAmount);

    savedPayroll.solarMitraNetworkIncentiveAmount =
      Number(solarMitraIncentives.networkAmount);

    const solarMitraRecovery =
  await this.solarMitraNetworkService
    .calculatePayrollNetworkRecovery(
      manager,
      savedPayroll,
    );

savedPayroll.solarMitraRecoveryDeduction =
  Number(solarMitraRecovery.recoveryDeduction);

    const totalSolarMitraIncentive =
      savedPayroll.solarMitraCreatorIncentiveAmount +
      savedPayroll.solarMitraProjectIncentiveAmount +
      savedPayroll.solarMitraNetworkIncentiveAmount;

    savedPayroll.grossSalary = Number(
      (
        Number(savedPayroll.grossSalary || 0) +
        totalSolarMitraIncentive
      ).toFixed(2),
    );

    savedPayroll.netSalary = Number(
  (
    Number(savedPayroll.netSalary || 0) +
    totalSolarMitraIncentive -
    Number(
      savedPayroll.solarMitraRecoveryDeduction || 0,
    )
  ).toFixed(2),
);

    savedPayroll.calculationSnapshot = {
      ...(savedPayroll.calculationSnapshot || {}),

      solarMitraIncentives: {
        ...solarMitraIncentives,

        totalIncentiveAmount:
          totalSolarMitraIncentive.toFixed(2),

        recoveryDeduction:
  solarMitraRecovery.recoveryDeduction,

outstandingRecovery:
  solarMitraRecovery.outstandingRecovery,

remainingRecovery:
  solarMitraRecovery.remainingRecovery,

creatorRecoveryDeduction:
  solarMitraRecovery.creatorRecoveryDeduction,

projectRecoveryDeduction:
  solarMitraRecovery.projectRecoveryDeduction,

networkRecoveryDeduction:
  solarMitraRecovery.networkRecoveryDeduction,

netCreatorIncentive:
  solarMitraRecovery.netCreatorIncentive,

netProjectIncentive:
  solarMitraRecovery.netProjectIncentive,

netNetworkIncentive:
  solarMitraRecovery.netNetworkIncentive,

netTotalIncentive:
  solarMitraRecovery.netTotalIncentive,

        reservedAt: new Date().toISOString(),
      },
    };

    await manager.save(savedPayroll);

      if (
  latestPenaltyResult.approved
    .length > 0
) {
  const appliedAt =
    new Date();

  for (
    const penalty of
    latestPenaltyResult.approved
  ) {
    penalty.status =
      StaffPenaltyStatus.APPLIED_TO_PAYROLL;

    penalty.payrollId =
      savedPayroll.id;

    penalty.appliedToPayrollAt =
      appliedAt;
  }

  // Persist sequentially on the same transaction connection.
  for (const penalty of latestPenaltyResult.approved) {
    await manager.save(penalty);
  }
}

      return savedPayroll;
    },
  );
}

async listPayrolls(query: any) {
  const page = Math.max(Number(query.page || 1), 1);
  const limit = Math.min(Math.max(Number(query.limit || 20), 1), 100);
  const showHidden = query.showHidden === 'true';

  const where: any = { isHidden: showHidden };

  if (query.staffId) where.staffId = Number(query.staffId);
  if (query.payrollMonth) where.payrollMonth = query.payrollMonth;
  if (query.status) where.status = query.status;

  const [data, total] = await this.payrollRepo.findAndCount({
    where,
    order: { createdAt: 'DESC' },
    skip: (page - 1) * limit,
    take: limit,
  });

  return {
    data,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit) || 1,
  };
}

async listMyPayrolls(
  query: any,
  user: any,
) {
  const staff =
    await this.getMyStaffProfile(
      user,
    );

  const page = Math.max(
    Number(query.page || 1),
    1,
  );

  const limit = Math.min(
    Math.max(
      Number(query.limit || 12),
      1,
    ),
    100,
  );

  const qb =
    this.payrollRepo
      .createQueryBuilder('payroll')
      .where(
        'payroll.staffId = :staffId',
        {
          staffId:
            Number(staff.id),
        },
      )
      .andWhere(
        'COALESCE(payroll.isHidden, false) = false',
      );

  if (query.payrollMonth) {
    qb.andWhere(
      'payroll.payrollMonth = :payrollMonth',
      {
        payrollMonth:
          String(
            query.payrollMonth,
          ),
      },
    );
  }

  /*
   * GENERATED payroll is also visible.
   *
   * This matches your requirement that once
   * Owner/HR generates payroll, the employee
   * should immediately be able to inspect it.
   */
  const [data, total] =
    await qb
      .orderBy(
        'payroll.payrollMonth',
        'DESC',
      )
      .addOrderBy(
        'payroll.createdAt',
        'DESC',
      )
      .skip(
        (page - 1) * limit,
      )
      .take(limit)
      .getManyAndCount();

  return {
    staff,

    data,

    total,
    page,
    limit,

    totalPages:
      Math.ceil(
        total / limit,
      ) || 1,
  };
}

async getMyPayroll(
  id: number,
  user: any,
) {
  const staff =
    await this.getMyStaffProfile(
      user,
    );

  const payroll =
    await this.payrollRepo.findOne({
      where: {
        id: Number(id),
        staffId:
          Number(staff.id),
        isHidden: false,
      },
    });

  if (!payroll) {
    throw new NotFoundException(
      'Payroll not found',
    );
  }

  return {
    staff,
    payroll,
  };
}

async generatePayrollSalarySlipPdf(
  payrollId: number,
  res: Response,
  user?: any,
  selfOnly = false,
) {
  let payroll =
    await this.payrollRepo.findOne({
      where: {
        id: Number(payrollId),
        isHidden: false,
      },
    });

  if (!payroll) {
    throw new NotFoundException(
      'Payroll not found',
    );
  }

  /*
   * Employee self-service download must never
   * expose another employee's payroll.
   */
  if (selfOnly) {
    const staff =
      await this.getMyStaffProfile(
        user,
      );

    if (
      Number(payroll.staffId) !==
      Number(staff.id)
    ) {
      throw new NotFoundException(
        'Payroll not found',
      );
    }
  }

  const calculationSnapshot =
    payroll.calculationSnapshot || {};

  const meetingManagerPayout =
    calculationSnapshot.meetingManagerPayout || null;

  const ruleSnapshot =
    payroll.ruleSnapshot || {};

  const eligibilityConditions =
    Array.isArray(
      calculationSnapshot
        .eligibilityConditions,
    )
      ? calculationSnapshot
          .eligibilityConditions
      : [];

  const incentiveComponents =
    Array.isArray(
      calculationSnapshot
        .incentiveComponents,
    )
      ? calculationSnapshot
          .incentiveComponents
      : [];

  const actualMetrics =
    calculationSnapshot.actualMetrics &&
    typeof calculationSnapshot
      .actualMetrics === 'object'
      ? calculationSnapshot.actualMetrics
      : {};

  const formatMoney = (
    value: any,
  ) =>
    `Rs. ${Number(
      value || 0,
    ).toLocaleString(
      'en-IN',
      {
        maximumFractionDigits: 2,
      },
    )}`;

  const formatLabel = (
    value: any,
  ) =>
    String(value || '')
      .replace(/_/g, ' ')
      .toLowerCase()
      .replace(
        /\b\w/g,
        (char) =>
          char.toUpperCase(),
      );

  const safeName =
    String(
      payroll.staffName ||
        `Staff-${payroll.staffId}`,
    )
      .replace(
        /[\/\\:*?"<>|]/g,
        '-',
      )
      .trim();

  const safeMonth =
    String(
      payroll.payrollMonth ||
        'payroll',
    ).replace(
      /[\/\\:*?"<>|]/g,
      '-',
    );

  const doc =
    new PDFDocument({
      size: 'A4',
      margin: 36,
    });

  res.setHeader(
    'Content-Type',
    'application/pdf',
  );

  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${safeName}-${safeMonth}-salary-slip.pdf"`,
  );

  doc.pipe(res);

  const pageLeft = 36;
  const pageRight = 559;
  const pageWidth =
    pageRight - pageLeft;

  const drawSectionTitle = (
    title: string,
  ) => {
    if (doc.y > 740) {
      doc.addPage();
    }

    doc
      .moveDown(0.6)
      .font('Helvetica-Bold')
      .fontSize(12)
      .text(title);

    doc
      .moveTo(
        pageLeft,
        doc.y + 3,
      )
      .lineTo(
        pageRight,
        doc.y + 3,
      )
      .strokeColor('#d1d5db')
      .stroke();

    doc.moveDown(0.7);
  };

  const drawKeyValue = (
    label: string,
    value: any,
  ) => {
    if (doc.y > 760) {
      doc.addPage();
    }

    const y = doc.y;

    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor('#4b5563')
      .text(
        label,
        pageLeft,
        y,
        {
          width: 210,
        },
      );

    doc
      .font('Helvetica-Bold')
      .fillColor('#111827')
      .text(
        String(
          value ?? '-',
        ),
        pageLeft + 220,
        y,
        {
          width:
            pageWidth - 220,
        },
      );

    doc.moveDown(0.45);
  };

  /*
   * HEADER
   */
  doc
    .font('Helvetica-Bold')
    .fontSize(20)
    .fillColor('#111827')
    .text(
      'SALARY SLIP',
      {
        align: 'center',
      },
    );

  doc
    .moveDown(0.2)
    .font('Helvetica')
    .fontSize(10)
    .fillColor('#6b7280')
    .text(
      payroll.payrollMonth ||
        '-',
      {
        align: 'center',
      },
    );

  doc.moveDown(1);

  drawSectionTitle(
    'Employee Details',
  );

  drawKeyValue(
    'Employee Name',
    payroll.staffName || '-',
  );

  drawKeyValue(
    'Employee Code',
    payroll.employeeCode || '-',
  );

  drawKeyValue(
    'Role',
    formatLabel(
      payroll.staffRole,
    ) || '-',
  );

  drawKeyValue(
    'Department',
    payroll.department || '-',
  );

  drawKeyValue(
    'Branch',
    payroll.branchName || '-',
  );

  drawKeyValue(
    'Payroll Status',
    payroll.status || '-',
  );

  /*
   * ATTENDANCE
   */
  drawSectionTitle(
    'Attendance Summary',
  );

  drawKeyValue(
    'Present Days',
    payroll.presentDays,
  );

  drawKeyValue(
    'Half Days',
    payroll.halfDays,
  );

  drawKeyValue(
    'Absent Days',
    payroll.absentDays,
  );

  drawKeyValue(
    'Leave Days',
    payroll.leaveDays,
  );

  drawKeyValue(
    'Working Hours',
    Number(
      payroll.workingHours || 0,
    ).toFixed(2),
  );

  /*
   * ELIGIBILITY
   */
  drawSectionTitle(
    'Payroll Eligibility',
  );

  drawKeyValue(
    'Eligibility',
    payroll.eligibilityMet
      ? 'Eligible'
      : 'Not Eligible',
  );

  drawKeyValue(
    'Eligibility Reason',
    payroll.eligibilityReason ||
      '-',
  );

  drawKeyValue(
    'Salary Percentage',
    `${Number(
      payroll.salaryPercentage ||
        0,
    ).toFixed(2)}%`,
  );

  /*
   * TARGETS
   */
  if (
    eligibilityConditions.length >
    0
  ) {
    drawSectionTitle(
      'Eligibility Targets',
    );

    eligibilityConditions.forEach(
      (
        condition: any,
      ) => {
        const label =
          condition.label ||
          formatLabel(
            condition.metricType,
          );

        drawKeyValue(
          label,
          `${Number(
            condition.actualValue ||
              0,
          ).toLocaleString(
            'en-IN',
          )} / ${Number(
            condition.targetValue ||
              0,
          ).toLocaleString(
            'en-IN',
          )} - ${
            condition.passed
              ? 'Achieved'
              : 'Not Achieved'
          }`,
        );
      },
    );
  }

  /*
   * ACTUAL METRICS
   */
  if (
    Object.keys(
      actualMetrics,
    ).length > 0
  ) {
    drawSectionTitle(
      'Performance Metrics',
    );

    Object.entries(
      actualMetrics,
    ).forEach(
      ([key, value]) => {
        drawKeyValue(
          formatLabel(key),
          Number(
            value || 0,
          ).toLocaleString(
            'en-IN',
            {
              maximumFractionDigits:
                2,
            },
          ),
        );
      },
    );
  }

  /*
   * INCENTIVES
   */
  if (
    incentiveComponents.length >
    0
  ) {
    drawSectionTitle(
      'Incentive Breakdown',
    );

    incentiveComponents.forEach(
      (
        component: any,
      ) => {
        drawKeyValue(
          component.label ||
            'Incentive',
          `${formatLabel(
            component.metricType,
          )} | Achieved: ${Number(
            component.metricValue ||
              0,
          ).toLocaleString(
            'en-IN',
            {
              maximumFractionDigits:
                2,
            },
          )} | Amount: ${formatMoney(
            component.amount,
          )}`,
        );
      },
    );
  }

  /*
   * RULE
   */
  if (meetingManagerPayout) {
    const payout = meetingManagerPayout;

    drawSectionTitle('Meeting Manager Payout Policy');

    drawKeyValue(
      'Payout Mode',
      'Meeting and Project Payout Only',
    );

    drawKeyValue(
      'Policy Effective Month',
      payout.policyEffectiveMonth || '-',
    );

    drawKeyValue(
      'Achieved Category',
      payout.category?.name || 'Not Eligible',
    );

    drawKeyValue(
      'Minimum Projects Required',
      payout.minimumQualifyingProjects,
    );

    drawKeyValue(
      'Qualifying Projects',
      payout.qualifyingProjects,
    );

    drawKeyValue(
      'Project Milestone',
      formatLabel(payout.projectMilestone),
    );

    if (payout.projectMilestone === 'PAYMENT_THRESHOLD') {
      drawKeyValue(
        'Minimum Project Payment',
        `${payout.minimumPaymentPercentage}%`,
      );
    }

    drawKeyValue(
      'Meeting Month Basis',
      formatLabel(payout.meetingMonthBasis),
    );

    drawSectionTitle('Meeting and Project Performance');

    drawKeyValue(
      'Total Verified Meetings',
      payout.totalVerifiedMeetings,
    );

    drawKeyValue(
      'Interested Meetings',
      payout.verificationCounts?.INTERESTED || 0,
    );

    drawKeyValue(
      'Not Interested Meetings',
      payout.verificationCounts?.NOT_INTERESTED || 0,
    );

    drawKeyValue(
      'Fake Meetings',
      payout.verificationCounts?.FAKE || 0,
    );

    drawKeyValue(
      'Eligible Meetings',
      payout.eligibleMeetings,
    );

    drawKeyValue(
      'Payable Meetings',
      payout.payableMeetings,
    );

    drawKeyValue(
      'Payable Projects',
      payout.payableProjects,
    );

    drawKeyValue(
      'Rate Per Meeting',
      formatMoney(payout.amountPerMeeting),
    );

    drawKeyValue(
      'Rate Per Project',
      formatMoney(payout.amountPerProject),
    );
  } else {
    drawSectionTitle(
    'Applied Payroll Rule',
  );

  drawKeyValue(
    'Rule Name',
    ruleSnapshot.ruleName ||
      '-',
  );

  drawKeyValue(
    'Rule Version',
    ruleSnapshot.version ??
      '-',
  );

  drawKeyValue(
    'Salary Mode',
    formatLabel(
      ruleSnapshot.salaryMode,
    ) || '-',
  );

  drawKeyValue(
    'Salary Metric',
    ruleSnapshot
      .salaryMetricType
      ? formatLabel(
          ruleSnapshot
            .salaryMetricType,
        )
      : '-',
  );

  drawKeyValue(
    'Salary Target',
    ruleSnapshot
      .salaryTargetValue ??
      '-',
  );

  drawKeyValue(
    'Minimum Project Payment',
    `${Number(
      ruleSnapshot
        .minimumProjectPaymentPercentage ||
        0,
    )}%`,
  );
  }

  /*
   * SALARY STATEMENT
   */
  drawSectionTitle(
    'Salary Statement',
  );

  drawKeyValue(
    'Basic Salary',
    formatMoney(
      meetingManagerPayout ? 0 : payroll.basicSalary,
    ),
  );

  drawKeyValue(
    'Earned Salary Percentage',
    `${Number(
      payroll.salaryPercentage ||
        0,
    ).toFixed(2)}%`,
  );

  if (meetingManagerPayout) {
    drawKeyValue(
      'Meeting Payout',
      formatMoney(meetingManagerPayout.meetingPayout),
    );

    drawKeyValue(
      'Project Incentive',
      formatMoney(meetingManagerPayout.projectIncentive),
    );

    drawKeyValue(
      'Total Meeting and Project Payout',
      formatMoney(meetingManagerPayout.totalPayout),
    );
  } else {
    drawKeyValue(
  'Staff Incentive',
  formatMoney(
    payroll.incentiveAmount,
  ),
);
  }

drawKeyValue(
  'Site Inspection Incentive',
  formatMoney(
    payroll.siteInspectionIncentiveAmount || 0,
  ),
);

drawKeyValue(
  'Solar Mitra Creator Incentive',
  formatMoney(
    payroll.solarMitraCreatorIncentiveAmount,
  ),
);

drawKeyValue(
  'Solar Mitra Direct Project Incentive',
  formatMoney(
    payroll.solarMitraProjectIncentiveAmount,
  ),
);

drawKeyValue(
  'Solar Mitra Network Incentive',
  formatMoney(
    payroll.solarMitraNetworkIncentiveAmount,
  ),
);

  drawKeyValue(
    'Other Allowance',
    formatMoney(
      payroll.otherAllowance,
    ),
  );

  drawKeyValue(
    'Gross Salary',
    formatMoney(
      payroll.grossSalary,
    ),
  );

  drawKeyValue(
    'Attendance Deduction',
    formatMoney(
      payroll.attendanceDeduction,
    ),
  );

  drawKeyValue(
    'Leave Deduction',
    formatMoney(
      payroll.leaveDeduction,
    ),
  );

  drawKeyValue(
    'Penalty',
    formatMoney(
      payroll.penaltyAmount,
    ),
  );

  drawKeyValue(
    'Other Deduction',
    formatMoney(
      payroll.otherDeduction,
    ),
  );

  drawKeyValue(
  'Solar Mitra Recovery Deduction',
  formatMoney(
    payroll.solarMitraRecoveryDeduction,
  ),
);

  if (
    payroll.ownerOverrideApplied
  ) {
    drawKeyValue(
  'Owner Override (Excl. SM & Inspection)',
  formatMoney(
    payroll.ownerOverrideNetSalary,
  ),
);


    drawKeyValue(
      'Override Reason',
      payroll.ownerOverrideReason ||
        '-',
    );
  }

  drawKeyValue(
    'Net Salary',
    formatMoney(
      payroll.netSalary,
    ),
  );

  /*
   * APPROVAL / PAYMENT
   */
  drawSectionTitle(
    'Approval & Payment',
  );

  drawKeyValue(
    'Generated By',
    payroll.generatedByName ||
      '-',
  );

  drawKeyValue(
    'Approved By',
    payroll.approvedByName ||
      '-',
  );

  drawKeyValue(
    'Approved At',
    payroll.approvedAt
      ? new Date(
          payroll.approvedAt,
        ).toLocaleString(
          'en-IN',
        )
      : '-',
  );

  drawKeyValue(
    'Paid By',
    payroll.paidByName ||
      '-',
  );

  drawKeyValue(
    'Paid At',
    payroll.paidAt
      ? new Date(
          payroll.paidAt,
        ).toLocaleString(
          'en-IN',
        )
      : '-',
  );

  if (payroll.paymentRemarks) {
    drawKeyValue(
      'Payment Remarks',
      payroll.paymentRemarks,
    );
  }

  doc
    .moveDown(1)
    .font('Helvetica')
    .fontSize(8)
    .fillColor('#6b7280')
    .text(
      'This salary slip is generated from the payroll calculation snapshot stored in the CRM.',
      {
        align: 'center',
      },
    );

  doc.end();
}

async updatePayroll(id: number, body: any) {
  return this.payrollRepo.manager.transaction(
    async (manager) => {
      await this.solarMitraNetworkService
        .lockNetworkFinancialOperations(manager);

      const payroll = await manager.findOne(
        StaffPayroll,
        {
          where: { id },
          lock: {
            mode: 'pessimistic_write',
          },
        },
      );

  if (!payroll) {
    throw new NotFoundException('Payroll not found');
  }

  if (payroll.status === 'PAID') {
    throw new BadRequestException('Paid payroll cannot be edited');
  }

  if (
  payroll.isHidden ||
  payroll.status === 'CANCELLED'
) {
  throw new BadRequestException(
    'Hidden or cancelled payroll cannot be edited',
  );
}

if (payroll.status === 'APPROVED') {
  throw new BadRequestException(
    'Approved payroll cannot be edited. Payroll must be reopened before making changes.',
  );
}

  const meetingManagerPayout =
      payroll.calculationSnapshot?.meetingManagerPayout;

    if (meetingManagerPayout) {
      await this.validateMeetingPayoutReservations(
        manager,
        payroll,
      );

      if (
        body.basicSalary !== undefined &&
        Number(body.basicSalary) !==
          Number(payroll.basicSalary)
      ) {
        throw new BadRequestException(
          'Basic salary cannot be changed in a calculated Meeting Manager payout payroll. Generate a fresh payroll.',
        );
      }

      if (
        body.incentiveAmount !== undefined &&
        Number(body.incentiveAmount) !==
          Number(payroll.incentiveAmount)
      ) {
        throw new BadRequestException(
          'Calculated meeting and project payout cannot be manually changed. Generate a fresh payroll.',
        );
      }
    }

    const applicableSalary = meetingManagerPayout
      ? Number(
          payroll.calculationSnapshot?.salaryAmount,
        )
      : Number(
          body.basicSalary ?? payroll.basicSalary,
        );

    if (
      meetingManagerPayout &&
      (
        !Number.isFinite(applicableSalary) ||
        applicableSalary < 0
      )
    ) {
      throw new BadRequestException(
        'Invalid Meeting Manager salary calculation snapshot',
      );
    }

    Object.assign(payroll, {
    basicSalary: Number(body.basicSalary ?? payroll.basicSalary),
    presentDays: Number(body.presentDays ?? payroll.presentDays),
    halfDays: Number(body.halfDays ?? payroll.halfDays),
    absentDays: Number(body.absentDays ?? payroll.absentDays),
    leaveDays: Number(body.leaveDays ?? payroll.leaveDays),
    workingHours: Number(body.workingHours ?? payroll.workingHours),
    leaveDeduction: Number(body.leaveDeduction ?? payroll.leaveDeduction),
    incentiveAmount: Number(body.incentiveAmount ?? payroll.incentiveAmount),
    otherAllowance: Number(body.otherAllowance ?? payroll.otherAllowance),
    otherDeduction: Number(body.otherDeduction ?? payroll.otherDeduction),
    remarks: body.remarks ?? payroll.remarks,
  });

  const monthDays = this.calculateMonthDays(payroll.payrollMonth);
  const perDaySalary =
    monthDays > 0
      ? applicableSalary / monthDays
      : 0;

  payroll.attendanceDeduction =
    Number(payroll.absentDays || 0) * perDaySalary +
    Number(payroll.halfDays || 0) * (perDaySalary / 2);

  const totalSolarMitraIncentive =
  Number(payroll.solarMitraCreatorIncentiveAmount || 0) +
  Number(payroll.solarMitraProjectIncentiveAmount || 0) +
  Number(payroll.solarMitraNetworkIncentiveAmount || 0);

const siteInspectionIncentiveAmount =
  Number(payroll.siteInspectionIncentiveAmount || 0);

payroll.grossSalary =
  applicableSalary +
  Number(payroll.incentiveAmount || 0) +
  Number(payroll.otherAllowance || 0) +
  totalSolarMitraIncentive +
  siteInspectionIncentiveAmount;

  payroll.netSalary =
  Number(payroll.grossSalary || 0) -
  Number(payroll.attendanceDeduction || 0) -
  Number(payroll.leaveDeduction || 0) -
  Number(payroll.penaltyAmount || 0) -
  Number(payroll.otherDeduction || 0) -
  Number(payroll.solarMitraRecoveryDeduction || 0);

  if (
    payroll.calculationSnapshot?.meetingManagerPayout &&
    body.ownerOverrideNetSalary !== undefined
  ) {
    throw new BadRequestException(
      'Manual net salary override is not allowed for Meeting Manager payout payroll',
    );
  }

  if (body.ownerOverrideNetSalary !== undefined) {
  payroll.ownerOverrideApplied = true;

  payroll.ownerOverrideNetSalary =
    Number(body.ownerOverrideNetSalary || 0);

  payroll.ownerOverrideReason =
    body.ownerOverrideReason || '';
}

if (payroll.ownerOverrideApplied) {
  payroll.netSalary = Number(
    (
      Number(payroll.ownerOverrideNetSalary || 0) +
      totalSolarMitraIncentive +
      siteInspectionIncentiveAmount -
      Number(payroll.solarMitraRecoveryDeduction || 0)
    ).toFixed(2),
  );
}

        return manager.save(payroll);
    },
  );
}

private async validatePayrollInspectionIncentives(
  manager: InspectionPayrollEntityManager,
  payroll: StaffPayroll,
): Promise<StaffInspectionIncentive[]> {
  const records = await manager
    .getRepository(StaffInspectionIncentive)
    .createQueryBuilder('incentive')
    .where(
      'incentive."payrollId" = :payrollId',
      { payrollId: payroll.id },
    )
    .orderBy('incentive.id', 'ASC')
    .setLock('pessimistic_write')
    .getMany();

  const invalidRecords = records.some(
    (record) =>
      Number(record.staffId) !== Number(payroll.staffId) ||
      record.settlementStatus !== 'RESERVED' ||
      !record.reservedAt ||
      record.paidAt !== null,
  );

  if (invalidRecords) {
    throw new BadRequestException(
      'Invalid site inspection incentive reservation for this payroll',
    );
  }

  const reservedAmount = Number(
    records
      .reduce(
        (total, record) =>
          total + Number(record.amount || 0),
        0,
      )
      .toFixed(2),
  );

  const payrollAmount = Number(
    Number(
      payroll.siteInspectionIncentiveAmount || 0,
    ).toFixed(2),
  );

  if (reservedAmount !== payrollAmount) {
    throw new BadRequestException(
      'Site inspection incentive amount does not match payroll. Generate a fresh payroll.',
    );
  }

  const snapshot: any =
    payroll.calculationSnapshot || {};

  const inspectionSnapshot =
    snapshot.siteInspectionIncentives;

  const snapshotRecords =
    Array.isArray(inspectionSnapshot?.records)
      ? inspectionSnapshot.records
      : [];

  const normalizeRecords = (items: any[]) =>
    JSON.stringify(
      items
        .map((item) => ({
          id: Number(item.id),
          projectId: Number(item.projectId),
          inspectionId: Number(item.inspectionId),
          staffId: Number(item.staffId),
          userId: Number(item.userId),
          policyId: Number(item.policyId),
          amount: Number(item.amount),
          earnedAt: new Date(item.earnedAt).toISOString(),
        }))
        .sort((a, b) => a.id - b.id),
    );

  if (
    normalizeRecords(records) !==
    normalizeRecords(snapshotRecords)
  ) {
    throw new BadRequestException(
      'Site inspection incentive records do not match payroll snapshot',
    );
  }

  if (
    inspectionSnapshot &&
    (
      Number(inspectionSnapshot.totalInspections) !==
        records.length ||
      Number(inspectionSnapshot.totalIncentiveAmount) !==
        reservedAmount
    )
  ) {
    throw new BadRequestException(
      'Site inspection incentive snapshot totals do not match payroll',
    );
  }

  return records;
}

  private async validateMeetingPayoutReservations(
    manager: EntityManager,
    payroll: StaffPayroll,
  ) {
    const snapshot =
      payroll.calculationSnapshot;

    const payout =
      snapshot?.meetingManagerPayout;

    const reservation =
      snapshot?.meetingPayoutReservation;

    if (!payout && !reservation) {
      return null;
    }

    if (!payout || !reservation) {
      throw new BadRequestException(
        'Meeting payout reservation snapshot is incomplete',
      );
    }

    const validateRecords = async (
      table: string,
      expectedIds: number[],
      expectedAmount: number,
    ) => {
      const rows = await manager.query(
        `
        SELECT
          id,
          "staffId",
          "userId",
          "policyId",
          "payrollMonth",
          "categoryId",
          amount,
          "settlementStatus"
        FROM ${table}
        WHERE "payrollId" = $1
          AND "settlementStatus" IN (
            'RESERVED', 'PAID'
          )
        ORDER BY id ASC
        FOR UPDATE
        `,
        [payroll.id],
      );

      const actualIds = rows.map(
        (row: any) => Number(row.id),
      );

      const sortedExpectedIds =
        expectedIds.map(Number).sort(
          (a, b) => a - b,
        );

      if (
        JSON.stringify(actualIds) !==
        JSON.stringify(sortedExpectedIds)
      ) {
        throw new BadRequestException(
          'Meeting payout settlement records do not match payroll',
        );
      }

      let totalPaise = 0;

      for (const row of rows) {
        if (
          row.settlementStatus !== 'RESERVED' ||
          Number(row.staffId) !== Number(payroll.staffId) ||
          Number(row.userId) !== Number(payout.linkedUserId) ||
          Number(row.policyId) !== Number(payout.policyId) ||
          row.payrollMonth !== payroll.payrollMonth ||
          row.categoryId !== payout.category?.id
        ) {
          throw new BadRequestException(
            'Invalid meeting payout settlement record',
          );
        }

        totalPaise += Math.round(
          Number(row.amount) * 100,
        );
      }

      if (
        totalPaise !==
        Math.round(Number(expectedAmount) * 100)
      ) {
        throw new BadRequestException(
          'Meeting payout settlement amount mismatch',
        );
      }

      return actualIds;
    };

    const meetingSettlementIds =
      await validateRecords(
        'staff_meeting_payout_settlement',
        reservation.meetingSettlementIds,
        payout.meetingPayout,
      );

    const projectSettlementIds =
      await validateRecords(
        'staff_meeting_project_payout_settlement',
        reservation.projectSettlementIds,
        payout.projectIncentive,
      );

    const expectedTotalPaise =
      Math.round(Number(payout.meetingPayout) * 100) +
      Math.round(Number(payout.projectIncentive) * 100);

    if (
      expectedTotalPaise !==
        Math.round(Number(payout.totalPayout) * 100) ||
      expectedTotalPaise !==
        Math.round(Number(payroll.incentiveAmount) * 100)
    ) {
      throw new BadRequestException(
        'Meeting Manager payroll payout amount mismatch',
      );
    }

    return {
      meetingSettlementIds,
      projectSettlementIds,
    };
  }

  private async transitionMeetingPayoutReservations(
    manager: EntityManager,
    payroll: StaffPayroll,
    status: 'PAID' | 'RELEASED',
    user: any,
    reason?: string,
  ) {
    const reservation =
      await this.validateMeetingPayoutReservations(
        manager,
        payroll,
      );

    if (!reservation) {
      return;
    }

    const actorId = Number(
      user?.id ||
      user?.userId ||
      user?.sub ||
      0,
    ) || null;

    const transitionAt = new Date();

    const transitionRecords = async (
      table: string,
      ids: number[],
    ) => {
      if (ids.length === 0) {
        return;
      }

      const timestampColumn =
        status === 'PAID'
          ? 'paidAt'
          : 'releasedAt';

      const actorColumn =
        status === 'PAID'
          ? 'paidBy'
          : 'releasedBy';

      const rows = await manager.query(
        `
        WITH updated AS (
          UPDATE ${table}
          SET
            "settlementStatus" = $1,
            "${timestampColumn}" = $2,
            "${actorColumn}" = $3
          WHERE "payrollId" = $4
            AND id = ANY($5::integer[])
            AND "settlementStatus" = 'RESERVED'
          RETURNING id
        )
        SELECT id FROM updated
        `,
        [
          status,
          transitionAt,
          actorId,
          payroll.id,
          ids,
        ],
      );

      if (rows.length !== ids.length) {
        throw new BadRequestException(
          'Meeting payout settlement transition failed',
        );
      }
    };

    await transitionRecords(
      'staff_meeting_payout_settlement',
      reservation.meetingSettlementIds,
    );

    await transitionRecords(
      'staff_meeting_project_payout_settlement',
      reservation.projectSettlementIds,
    );

    const snapshotKey =
      status === 'PAID'
        ? 'meetingPayoutSettlement'
        : 'meetingPayoutRelease';

    payroll.calculationSnapshot = {
      ...payroll.calculationSnapshot,

      [snapshotKey]: {
        payrollId: payroll.id,
        staffId: payroll.staffId,
        payrollMonth: payroll.payrollMonth,

        settlementStatus: status,

        meetingSettlementIds:
          reservation.meetingSettlementIds,

        projectSettlementIds:
          reservation.projectSettlementIds,

        meetingCount:
          reservation.meetingSettlementIds.length,

        projectCount:
          reservation.projectSettlementIds.length,

        totalPayout:
          Number(payroll.incentiveAmount || 0),

        processedAt:
          transitionAt.toISOString(),

        processedBy: actorId,

        processedByName:
          user?.name || '',

        reason: reason || '',
      },
    };
  }

async approvePayroll(
  id: number,
  body: any,
  user: any,
) {
  return this.payrollRepo.manager.transaction(
    async (manager) => {
      await this.solarMitraNetworkService
        .lockNetworkFinancialOperations(manager);

      const payroll = await manager.findOne(
        StaffPayroll,
        {
          where: { id },
          lock: {
            mode: 'pessimistic_write',
          },
        },
      );

      if (!payroll) {
        throw new NotFoundException(
          'Payroll not found',
        );
      }

      if (payroll.isHidden) {
        throw new BadRequestException(
          'Hidden payroll cannot be approved',
        );
      }

      if (payroll.status !== 'GENERATED') {
        throw new BadRequestException(
          'Only generated payroll can be approved',
        );
      }

      await this.solarMitraNetworkService
        .validatePayrollIncentives(
          manager,
          payroll,
        );

      await this.validatePayrollInspectionIncentives(
        manager,
        payroll,
      );

      await this.validateMeetingPayoutReservations(
        manager,
        payroll,
      );

      payroll.status = 'APPROVED' as any;

      payroll.approvedBy =
        user?.id || null;

      payroll.approvedByName =
        user?.name || '';

      payroll.approvedAt =
        new Date();

      payroll.remarks =
        body?.remarks ||
        payroll.remarks ||
        '';

      return manager.save(payroll);
    },
  );
}

async markPayrollPaid(
  id: number,
  body: any,
  user: any,
) {
  return this.payrollRepo.manager.transaction(
    async (manager) => {
      await this.solarMitraNetworkService
        .lockNetworkFinancialOperations(manager);

      const payroll = await manager.findOne(
        StaffPayroll,
        {
          where: { id },
          lock: {
            mode: 'pessimistic_write',
          },
        },
      );

      if (!payroll) {
        throw new NotFoundException(
          'Payroll not found',
        );
      }

      if (payroll.isHidden) {
        throw new BadRequestException(
          'Hidden payroll cannot be paid',
        );
      }

      if (
        payroll.status === StaffPayrollStatus.PAID
      ) {
        throw new BadRequestException(
          'Payroll is already paid',
        );
      }

      if (
        payroll.status !== StaffPayrollStatus.APPROVED
      ) {
        throw new BadRequestException(
          'Only approved payroll can be marked as paid',
        );
      }

      const solarMitraSettlement =
  await this.solarMitraNetworkService
    .settlePayrollIncentives(
      manager,
      payroll,
      user,
    );

payroll.calculationSnapshot = {
  ...(payroll.calculationSnapshot || {}),
  solarMitraSettlement,
};

      const inspectionIncentiveRecords =
        await this.validatePayrollInspectionIncentives(
          manager,
          payroll,
        );

      const inspectionPaidAt = new Date();

      const inspectionPaidBy =
        Number(
          user?.id ||
          user?.userId ||
          user?.sub ||
          0,
        ) || null;

      if (inspectionIncentiveRecords.length > 0) {
        for (const record of inspectionIncentiveRecords) {
          record.settlementStatus = 'PAID';
          record.paidAt = inspectionPaidAt;
          record.paidBy = inspectionPaidBy;
        }

        await manager
          .getRepository(StaffInspectionIncentive)
          .save(inspectionIncentiveRecords);
      }

      payroll.calculationSnapshot = {
        ...(payroll.calculationSnapshot || {}),

        siteInspectionSettlement: {
          payrollId: payroll.id,
          staffId: payroll.staffId,
          payrollMonth: payroll.payrollMonth,

          settledCount:
            inspectionIncentiveRecords.length,

          settledAmount:
            Number(
              payroll.siteInspectionIncentiveAmount || 0,
            ),

          incentiveIds:
            inspectionIncentiveRecords.map(
              (record) => record.id,
            ),

          settledAt:
            inspectionPaidAt.toISOString(),

          settledBy:
            inspectionPaidBy,

          settledByName:
            user?.name || '',
        },
      };

      await this.transitionMeetingPayoutReservations(
        manager,
        payroll,
        'PAID',
        user,
      );

      payroll.status = StaffPayrollStatus.PAID;
      payroll.paidAt = new Date();
      payroll.paidBy = user?.id || null;
      payroll.paidByName = user?.name || '';
      payroll.paymentRemarks =
        body?.paymentRemarks || '';

      return manager.save(
        StaffPayroll,
        payroll,
      );
    },
  );
}

async hidePayroll(
  id: number,
  body: any,
  user: any,
) {
  return this.payrollRepo.manager.transaction(
    async (manager) => {
      await this.solarMitraNetworkService
        .lockNetworkFinancialOperations(manager);

      const payroll = await manager.findOne(
        StaffPayroll,
        {
          where: { id },
          lock: {
            mode: 'pessimistic_write',
          },
        },
      );

      if (!payroll) {
        throw new NotFoundException(
          'Payroll not found',
        );
      }

      if (payroll.status === 'PAID') {
        throw new BadRequestException(
          'Paid payroll cannot be hidden',
        );
      }

      if (payroll.isHidden) {
        throw new BadRequestException(
          'Payroll is already hidden',
        );
      }

      await this.solarMitraNetworkService
        .releasePayrollIncentives(
          manager,
          payroll,
        );
      const inspectionIncentiveRecords =
        await this.validatePayrollInspectionIncentives(
          manager,
          payroll,
        );

      const inspectionReleasedAt = new Date();

      if (inspectionIncentiveRecords.length > 0) {
        for (const record of inspectionIncentiveRecords) {
          record.settlementStatus = 'EARNED';
          record.payrollId = null;
          record.reservedAt = null;
          record.paidAt = null;
          record.paidBy = null;
        }

        await manager
          .getRepository(StaffInspectionIncentive)
          .save(inspectionIncentiveRecords);
      }

      payroll.calculationSnapshot = {
        ...(payroll.calculationSnapshot || {}),

        siteInspectionRelease: {
          payrollId: payroll.id,
          staffId: payroll.staffId,
          payrollMonth: payroll.payrollMonth,

          releasedCount:
            inspectionIncentiveRecords.length,

          releasedAmount:
            Number(
              payroll.siteInspectionIncentiveAmount || 0,
            ),

          incentiveIds:
            inspectionIncentiveRecords.map(
              (record) => record.id,
            ),

          releasedAt:
            inspectionReleasedAt.toISOString(),

          releasedBy:
            Number(
              user?.id ||
              user?.userId ||
              user?.sub ||
              0,
            ) || null,

          releasedByName:
            user?.name || '',

          reason:
            body?.reason || '',
        },
      };

      await this.transitionMeetingPayoutReservations(
        manager,
        payroll,
        'RELEASED',
        user,
        body?.reason || '',
      );

      payroll.isHidden = true;

      payroll.hiddenAt =
        new Date();

      payroll.hiddenBy =
        user?.id || null;

      payroll.hiddenByName =
        user?.name || '';

      payroll.hiddenReason =
        body?.reason || '';

      const savedPayroll =
        await manager.save(
          payroll,
        );

      /*
       * Release penalty cases so a corrected
       * payroll can consume them again.
       */
      const linkedPenalties =
        await manager.find(
          StaffPenalty,
          {
            where: {
              payrollId:
                payroll.id,

              status:
                StaffPenaltyStatus
                  .APPLIED_TO_PAYROLL,

              isHidden: false,
            },
          },
        );

      if (
        linkedPenalties.length >
        0
      ) {
        for (
          const penalty of
          linkedPenalties
        ) {
          penalty.status =
            StaffPenaltyStatus.APPROVED;

          penalty.payrollId =
            null;

          penalty.appliedToPayrollAt =
            null;
        }

        await manager.save(
          linkedPenalties,
        );
      }

      return savedPayroll;
    },
  );
}

async restorePayroll(
  id: number,
  body: any,
  user: any,
) {
  return this.payrollRepo.manager.transaction(
    async (manager) => {
      await this.solarMitraNetworkService
        .lockNetworkFinancialOperations(manager);

      const payroll = await manager.findOne(
        StaffPayroll,
        {
          where: { id },
          lock: {
            mode: 'pessimistic_write',
          },
        },
      );

      if (!payroll) {
        throw new NotFoundException(
          'Payroll not found',
        );
      }

      if (!payroll.isHidden) {
        throw new BadRequestException(
          'Payroll is already active',
        );
      }

      if (
        payroll.calculationSnapshot?.meetingManagerPayout ||
        payroll.calculationSnapshot?.meetingPayoutReservation
      ) {
        throw new BadRequestException(
          'Meeting Manager payout payroll cannot be restored. Generate a fresh payroll to recalculate eligible meetings and project incentives.',
        );
      }

      const hasSolarMitraIncentives = [
        payroll.solarMitraCreatorIncentiveAmount,
        payroll.solarMitraProjectIncentiveAmount,
        payroll.solarMitraNetworkIncentiveAmount,
        payroll.solarMitraRecoveryDeduction,
      ].some(
        (amount) => Number(amount || 0) !== 0,
      );

      if (hasSolarMitraIncentives) {
        throw new BadRequestException(
          'Payroll containing Solar Mitra incentives cannot be restored. Generate a fresh payroll to recalculate incentives and recovery deductions.',
        );
      }

      const inspectionSnapshot: any =
        payroll.calculationSnapshot || {};

      const hasSiteInspectionIncentives =
        Number(
          payroll.siteInspectionIncentiveAmount || 0,
        ) !== 0 ||
        Number(
          inspectionSnapshot
            ?.siteInspectionIncentives
            ?.totalInspections || 0,
        ) > 0 ||
        Number(
          inspectionSnapshot
            ?.siteInspectionRelease
            ?.releasedCount || 0,
        ) > 0 ||
        (
          Array.isArray(
            inspectionSnapshot
              ?.siteInspectionIncentives
              ?.records,
          ) &&
          inspectionSnapshot
            .siteInspectionIncentives
            .records.length > 0
        );

      if (hasSiteInspectionIncentives) {
        throw new BadRequestException(
          'Payroll containing site inspection incentives cannot be restored. Generate a fresh payroll to recalculate eligible inspection incentives.',
        );
      }

      const linkedInspectionIncentives =
        await manager
          .getRepository(StaffInspectionIncentive)
          .count({
            where: {
              payrollId: payroll.id,
            },
          });

      if (linkedInspectionIncentives > 0) {
        throw new BadRequestException(
          'Inspection incentive records are still linked to this hidden payroll. Resolve the financial records before restoration.',
        );
      }

      /*
       * Never restore an old payroll if a
       * replacement payroll already exists
       * for the same employee/month.
       */
      const conflictingPayroll =
        await manager
          .getRepository(
            StaffPayroll,
          )
          .createQueryBuilder(
            'otherPayroll',
          )
          .where(
            'otherPayroll.id != :id',
            {
              id:
                payroll.id,
            },
          )
          .andWhere(
            'otherPayroll."staffId" = :staffId',
            {
              staffId:
                payroll.staffId,
            },
          )
          .andWhere(
            'otherPayroll."payrollMonth" = :payrollMonth',
            {
              payrollMonth:
                payroll.payrollMonth,
            },
          )
          .andWhere(
            'COALESCE(otherPayroll."isHidden", false) = false',
          )
          .getOne();

      if (conflictingPayroll) {
        throw new BadRequestException(
          'Another active payroll already exists for this employee and month. The old payroll cannot be restored.',
        );
      }

      const snapshot: any =
        payroll.calculationSnapshot ||
        {};

      const penaltyCases =
        Array.isArray(
          snapshot?.penalties?.cases,
        )
          ? snapshot.penalties.cases
          : [];

      const penaltyIds =
        penaltyCases
          .map(
            (item: any) =>
              Number(item.id),
          )
          .filter(
            (penaltyId: number) =>
              Number.isInteger(
                penaltyId,
              ) &&
              penaltyId > 0,
          );

      if (
        penaltyIds.length > 0
      ) {
        const penaltyRepo =
          manager.getRepository(
            StaffPenalty,
          );

        const penalties =
          await penaltyRepo.findByIds(
            penaltyIds,
          );

        if (
          penalties.length !==
          penaltyIds.length
        ) {
          throw new BadRequestException(
            'One or more original payroll penalties no longer exist. Payroll cannot be restored safely.',
          );
        }

        for (
          const penalty of
          penalties
        ) {
          if (
            penalty.isHidden
          ) {
            throw new BadRequestException(
              `Penalty #${penalty.id} is hidden. Payroll cannot be restored until the penalty record is resolved.`,
            );
          }

          if (
            penalty.status ===
              StaffPenaltyStatus
                .APPLIED_TO_PAYROLL &&
            Number(
              penalty.payrollId,
            ) !==
              Number(
                payroll.id,
              )
          ) {
            throw new BadRequestException(
              `Penalty #${penalty.id} has already been applied to another payroll.`,
            );
          }

          if (
            penalty.status !==
              StaffPenaltyStatus
                .APPROVED &&
            !(
              penalty.status ===
                StaffPenaltyStatus
                  .APPLIED_TO_PAYROLL &&
              Number(
                penalty.payrollId,
              ) ===
                Number(
                  payroll.id,
                )
            )
          ) {
            throw new BadRequestException(
              `Penalty #${penalty.id} is currently ${penalty.status} and cannot be re-linked to this payroll.`,
            );
          }
        }

        const appliedAt =
          new Date();

        for (
          const penalty of
          penalties
        ) {
          penalty.status =
            StaffPenaltyStatus
              .APPLIED_TO_PAYROLL;

          penalty.payrollId =
            payroll.id;

          penalty.appliedToPayrollAt =
            appliedAt;
        }

        await penaltyRepo.save(
          penalties,
        );
      }

      payroll.isHidden = false;

      payroll.restoredAt =
        new Date();

      payroll.restoredBy =
        user?.id || null;

      payroll.restoredByName =
        user?.name || '';

      payroll.restoreReason =
        String(
          body?.reason || '',
        ).trim();

      return manager.save(
        payroll,
      );
    },
  );
}

async createIncentiveRule(body: any, user: any) {
  if (!String(body.ruleName || '').trim()) {
    throw new BadRequestException('Rule name is required');
  }

  const item = this.incentiveRuleRepo.create({
    ruleName: String(body.ruleName).trim(),
    description: body.description || '',
    applicableRoles: Array.isArray(body.applicableRoles)
      ? body.applicableRoles
      : [],
    applicableStaffIds: Array.isArray(body.applicableStaffIds)
      ? body.applicableStaffIds
      : [],
    metricType: body.metricType || 'CUSTOM',
    customMetricName: body.customMetricName || '',
    calculationType: body.calculationType || 'MANUAL',
    eligibilityTarget: Number(body.eligibilityTarget || 0),
    rateAmount: Number(body.rateAmount || 0),
    percentageRate: Number(body.percentageRate || 0),
    slabRules: body.slabRules || null,
    periodType: body.periodType || 'MONTHLY',
    requiresApproval: body.requiresApproval !== false,
    includeInPayroll: body.includeInPayroll !== false,
    isActive: body.isActive !== false,
    isHidden: false,
    createdBy: user?.id || null,
    createdByName: user?.name || '',
  });

  return this.incentiveRuleRepo.save(item);
}

async listIncentiveRules(query: any) {
  const page = Math.max(Number(query.page || 1), 1);
  const limit = Math.min(Math.max(Number(query.limit || 20), 1), 100);
  const showHidden = query.showHidden === 'true';

  const qb = this.incentiveRuleRepo
    .createQueryBuilder('rule')
    .where('rule.isHidden = :showHidden', { showHidden });

  if (query.metricType) {
    qb.andWhere('rule.metricType = :metricType', {
      metricType: query.metricType,
    });
  }

  if (query.calculationType) {
    qb.andWhere('rule.calculationType = :calculationType', {
      calculationType: query.calculationType,
    });
  }

  if (query.search) {
    qb.andWhere(
      '(rule.ruleName ILIKE :search OR rule.description ILIKE :search)',
      { search: `%${query.search}%` },
    );
  }

  const [data, total] = await qb
    .orderBy('rule.createdAt', 'DESC')
    .skip((page - 1) * limit)
    .take(limit)
    .getManyAndCount();

  return {
    data,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit) || 1,
  };
}

async updateIncentiveRule(id: number, body: any, user: any) {
  const item = await this.incentiveRuleRepo.findOne({ where: { id } });

  if (!item) {
    throw new NotFoundException('Incentive rule not found');
  }

  Object.assign(item, {
    ruleName: body.ruleName ?? item.ruleName,
    description: body.description ?? item.description,
    applicableRoles: Array.isArray(body.applicableRoles)
      ? body.applicableRoles
      : item.applicableRoles,
    applicableStaffIds: Array.isArray(body.applicableStaffIds)
      ? body.applicableStaffIds
      : item.applicableStaffIds,
    metricType: body.metricType ?? item.metricType,
    customMetricName: body.customMetricName ?? item.customMetricName,
    calculationType: body.calculationType ?? item.calculationType,
    eligibilityTarget:
      body.eligibilityTarget === undefined
        ? item.eligibilityTarget
        : Number(body.eligibilityTarget || 0),
    rateAmount:
      body.rateAmount === undefined
        ? item.rateAmount
        : Number(body.rateAmount || 0),
    percentageRate:
      body.percentageRate === undefined
        ? item.percentageRate
        : Number(body.percentageRate || 0),
    slabRules: body.slabRules === undefined ? item.slabRules : body.slabRules,
    periodType: body.periodType ?? item.periodType,
    requiresApproval:
      body.requiresApproval === undefined
        ? item.requiresApproval
        : body.requiresApproval,
    includeInPayroll:
      body.includeInPayroll === undefined
        ? item.includeInPayroll
        : body.includeInPayroll,
    isActive: body.isActive === undefined ? item.isActive : body.isActive,
    updatedBy: user?.id || null,
    updatedByName: user?.name || '',
  });

  return this.incentiveRuleRepo.save(item);
}

async hideIncentiveRule(id: number, body: any, user: any) {
  const item = await this.incentiveRuleRepo.findOne({ where: { id } });

  if (!item) {
    throw new NotFoundException('Incentive rule not found');
  }

  item.isHidden = true;
  item.isActive = false;
  item.hiddenAt = new Date();
  item.hiddenBy = user?.id || null;
  item.hiddenByName = user?.name || '';
  item.hiddenReason = body?.reason || '';

  return this.incentiveRuleRepo.save(item);
}

async restoreIncentiveRule(id: number, body: any, user: any) {
  const item = await this.incentiveRuleRepo.findOne({ where: { id } });

  if (!item) {
    throw new NotFoundException('Incentive rule not found');
  }

  item.isHidden = false;
  item.isActive = true;
  item.restoredAt = new Date();
  item.restoredBy = user?.id || null;
  item.restoredByName = user?.name || '';
  item.restoreReason = body?.reason || '';

  return this.incentiveRuleRepo.save(item);
}

async uploadRecruitmentFile(file: any) {
  return this.uploadFileToSupabase(
    file,
    'recruitment',
    ['image/', 'application/pdf'],
    20,
  );
}

async createRecruitmentCandidate(body: any, user: any) {
  if (
    body?.recruitmentPurpose &&
    body.recruitmentPurpose !== 'COMPANY'
  ) {
    throw new BadRequestException(
      'Create dealer manpower candidates from the Dealer Manpower module',
    );
  }

  if (!String(body.candidateName || '').trim()) {
    throw new BadRequestException('Candidate name is required');
  }

  const item = this.recruitmentRepo.create({
    recruitmentPurpose: 'COMPANY',
    candidateName: String(body.candidateName).trim(),
    mobile: body.mobile || '',
    alternateMobile: body.alternateMobile || '',
    email: body.email || '',
    appliedRole: body.appliedRole || '',
    department: body.department || '',
    branchName: body.branchName || '',
    source: body.source || '',
    expectedSalary: Number(body.expectedSalary || 0),
    experience: body.experience || '',
    noticePeriod: body.noticePeriod || '',
    resumeUrl: body.resumeUrl || '',
    photoUrl: body.photoUrl || '',
    documentUrl: body.documentUrl || '',
    stage: body.stage || 'APPLIED',
    interviewDate: body.interviewDate || null,
    interviewerName: body.interviewerName || '',
    interviewRating: Number(body.interviewRating || 0),
    interviewRemarks: body.interviewRemarks || '',
    offeredSalary: Number(body.offeredSalary || 0),
    joiningDate: body.joiningDate || null,
    offerLetterUrl: body.offerLetterUrl || '',
    remarks: body.remarks || '',
    isActive: body.isActive !== false,
    isHidden: false,
    createdBy: user?.id || null,
    createdByName: user?.name || '',
  });

  return this.recruitmentRepo.save(item);
}

async listRecruitmentCandidates(query: any) {
  const page = Math.max(Number(query.page || 1), 1);
  const limit = Math.min(Math.max(Number(query.limit || 20), 1), 100);
  const showHidden = query.showHidden === 'true';

  const qb = this.recruitmentRepo
    .createQueryBuilder('candidate')
    .where('candidate.isHidden = :showHidden', { showHidden });

  const purpose = String(
    query.recruitmentPurpose || 'COMPANY',
  ).toUpperCase();

  if (!['COMPANY', 'DEALER_MANPOWER', 'ALL'].includes(purpose)) {
    throw new BadRequestException('Invalid recruitment purpose');
  }

  if (purpose !== 'ALL') {
    qb.andWhere(
      'candidate.recruitmentPurpose = :purpose',
      { purpose },
    );
  }

  if (query.stage) {
    qb.andWhere('candidate.stage = :stage', { stage: query.stage });
  }

  if (query.branchName) {
    qb.andWhere('candidate.branchName = :branchName', {
      branchName: query.branchName,
    });
  }

  if (query.department) {
    qb.andWhere('candidate.department = :department', {
      department: query.department,
    });
  }

  if (query.search) {
    qb.andWhere(
      `(candidate.candidateName ILIKE :search 
        OR candidate.mobile ILIKE :search 
        OR candidate.email ILIKE :search 
        OR candidate.appliedRole ILIKE :search)`,
      { search: `%${query.search}%` },
    );
  }

  const [data, total] = await qb
    .orderBy('candidate.createdAt', 'DESC')
    .skip((page - 1) * limit)
    .take(limit)
    .getManyAndCount();

  return {
    data,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit) || 1,
  };
}

async updateRecruitmentCandidate(id: number, body: any, user: any) {
  const item = await this.recruitmentRepo.findOne({ where: { id } });

  if (!item) {
    throw new NotFoundException('Candidate not found');
  }

  const previousStage =
  item.stage;

const nextStage =
  body.stage ??
  item.stage;

if (
  body.recruitmentPurpose !== undefined &&
  body.recruitmentPurpose !== item.recruitmentPurpose
) {
  throw new BadRequestException(
    'Recruitment purpose cannot be changed',
  );
}

if (
  item.recruitmentPurpose === 'DEALER_MANPOWER' &&
  nextStage === RecruitmentStage.JOINED
) {
  throw new BadRequestException(
    'Record dealer candidate joining through Dealer Manpower deployment',
  );
}

const nextJoiningDate =
  body.joiningDate ??
  item.joiningDate;

const isNewlyMarkedJoined =
  previousStage !==
    RecruitmentStage.JOINED &&
  nextStage ===
    RecruitmentStage.JOINED;

  Object.assign(item, {
    candidateName: body.candidateName ?? item.candidateName,
    mobile: body.mobile ?? item.mobile,
    alternateMobile: body.alternateMobile ?? item.alternateMobile,
    email: body.email ?? item.email,
    appliedRole: body.appliedRole ?? item.appliedRole,
    department: body.department ?? item.department,
    branchName: body.branchName ?? item.branchName,
    source: body.source ?? item.source,
    expectedSalary:
      body.expectedSalary === undefined
        ? item.expectedSalary
        : Number(body.expectedSalary || 0),
    experience: body.experience ?? item.experience,
    noticePeriod: body.noticePeriod ?? item.noticePeriod,
    resumeUrl: body.resumeUrl ?? item.resumeUrl,
    photoUrl: body.photoUrl ?? item.photoUrl,
    documentUrl: body.documentUrl ?? item.documentUrl,
    stage: body.stage ?? item.stage,
    interviewDate: body.interviewDate ?? item.interviewDate,
    interviewTime: body.interviewTime ?? item.interviewTime,
    interviewerName: body.interviewerName ?? item.interviewerName,
    interviewRating:
      body.interviewRating === undefined
        ? item.interviewRating
        : Number(body.interviewRating || 0),
    interviewRemarks: body.interviewRemarks ?? item.interviewRemarks,
    offeredSalary:
      body.offeredSalary === undefined
        ? item.offeredSalary
        : Number(body.offeredSalary || 0),
    joiningDate: body.joiningDate ?? item.joiningDate,
    offerLetterUrl: body.offerLetterUrl ?? item.offerLetterUrl,
    remarks: body.remarks ?? item.remarks,
    isActive: body.isActive === undefined ? item.isActive : body.isActive,
    updatedBy: user?.id || null,
    updatedByName: user?.name || '',
  });

  /*
 * Capture permanent HR payroll credit only
 * when the candidate first becomes JOINED.
 *
 * Later edits must not overwrite this credit.
 */
if (isNewlyMarkedJoined) {
  if (!nextJoiningDate) {
    throw new BadRequestException(
      'Joining date is required when marking candidate as joined',
    );
  }

  item.joinedBy =
    user?.id || null;

  item.joinedByName =
    user?.name || '';

  item.joinedAt =
    new Date();
}

  return this.recruitmentRepo.save(item);
}

async hideRecruitmentCandidate(id: number, body: any, user: any) {
  const item = await this.recruitmentRepo.findOne({ where: { id } });

  if (!item) {
    throw new NotFoundException('Candidate not found');
  }

  item.isHidden = true;
  item.isActive = false;
  item.hiddenAt = new Date();
  item.hiddenBy = user?.id || null;
  item.hiddenByName = user?.name || '';
  item.hiddenReason = body?.reason || '';

  return this.recruitmentRepo.save(item);
}

async restoreRecruitmentCandidate(id: number, body: any, user: any) {
  const item = await this.recruitmentRepo.findOne({ where: { id } });

  if (!item) {
    throw new NotFoundException('Candidate not found');
  }

  item.isHidden = false;
  item.isActive = true;
  item.restoredAt = new Date();
  item.restoredBy = user?.id || null;
  item.restoredByName = user?.name || '';
  item.restoreReason = body?.reason || '';

  return this.recruitmentRepo.save(item);
}

async addRecruitmentCandidateDocument(body: any, user: any) {
  if (!body.candidateId || !String(body.documentLabel || '').trim()) {
    throw new BadRequestException('Candidate and document label are required');
  }

  if (!body.fileUrl) {
    throw new BadRequestException('Document file is required');
  }

  const candidate = await this.recruitmentRepo.findOne({
    where: { id: Number(body.candidateId), isHidden: false },
  });

  if (!candidate) {
    throw new NotFoundException('Candidate not found');
  }

  const document = this.recruitmentDocumentRepo.create({
    candidateId: Number(body.candidateId),
    documentLabel: String(body.documentLabel).trim(),
    fileName: body.fileName || '',
    fileUrl: body.fileUrl,
    uploadedBy: user?.id || null,
    uploadedByName: user?.name || '',
    remarks: body.remarks || '',
    isHidden: false,
  });

  return this.recruitmentDocumentRepo.save(document);
}

async listRecruitmentCandidateDocuments(candidateId: number) {
  return this.recruitmentDocumentRepo.find({
    where: {
      candidateId,
      isHidden: false,
    },
    order: {
      createdAt: 'DESC',
    },
  });
}

async hideRecruitmentCandidateDocument(id: number) {
  const document = await this.recruitmentDocumentRepo.findOne({
    where: { id },
  });

  if (!document) {
    throw new NotFoundException('Candidate document not found');
  }

  document.isHidden = true;

  return this.recruitmentDocumentRepo.save(document);
}

async createPerformanceTemplate(body: any, user: any) {
  if (!String(body.templateName || '').trim()) {
    throw new BadRequestException('Template name is required');
  }

  if (!String(body.applicableRole || '').trim()) {
    throw new BadRequestException('Applicable role is required');
  }

  const template = this.performanceTemplateRepo.create({
    templateName: String(body.templateName).trim(),
    applicableRole: body.applicableRole,
    department: body.department || '',
    branchName: body.branchName || '',
    isDefault: body.isDefault !== false,
    description: body.description || '',
    isActive: body.isActive !== false,
    isHidden: false,
    createdBy: user?.id || null,
    createdByName: user?.name || '',
  });

  const saved = await this.performanceTemplateRepo.save(template);

  const metrics = Array.isArray(body.metrics) ? body.metrics : [];

  for (const metric of metrics) {
    if (!String(metric.metricName || '').trim()) continue;

    const metricRow = this.performanceTemplateMetricRepo.create({
  templateId: saved.id,

  metricName:
    String(
      metric.metricName || '',
    ).trim(),

  targetValue:
    Number(
      metric.targetValue || 0,
    ),

  metricType:
    metric.metricType ||
    'NUMBER',

  metricUnit:
    metric.metricUnit ||
    'COUNT',

  sourceType:
    metric.sourceType ||
    'MANUAL',

  crmMetricType:
    String(
      metric.crmMetricType || '',
    )
      .trim()
      .toUpperCase(),

  customMetricName:
    String(
      metric.customMetricName ||
        '',
    ).trim(),

  mandatory:
    metric.mandatory === true,

  weightage:
    Number(
      metric.weightage || 1,
    ),

  capScoreAtTarget:
    metric.capScoreAtTarget !==
    false,
});

    await this.performanceTemplateMetricRepo.save(metricRow);
  }

  return saved;
}

async listPerformanceTemplates(query: any) {
  const page = Math.max(Number(query.page || 1), 1);
  const limit = Math.min(Math.max(Number(query.limit || 20), 1), 100);
  const showHidden = query.showHidden === 'true';

  const qb = this.performanceTemplateRepo
    .createQueryBuilder('template')
    .where('template.isHidden = :showHidden', { showHidden });

  if (query.applicableRole) {
    qb.andWhere('template.applicableRole = :applicableRole', {
      applicableRole: query.applicableRole,
    });
  }

  if (query.search) {
    qb.andWhere(
      '(template.templateName ILIKE :search OR template.description ILIKE :search)',
      { search: `%${query.search}%` },
    );
  }

  const [data, total] = await qb
    .orderBy('template.createdAt', 'DESC')
    .skip((page - 1) * limit)
    .take(limit)
    .getManyAndCount();

  return {
    data,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit) || 1,
  };
}

async getPerformanceTemplateMetrics(templateId: number) {
  return this.performanceTemplateMetricRepo.find({
    where: { templateId },
    order: { id: 'ASC' },
  });
}

async updatePerformanceTemplate(id: number, body: any, user: any) {
  const template = await this.performanceTemplateRepo.findOne({ where: { id } });

  if (!template) {
    throw new NotFoundException('Performance template not found');
  }

  Object.assign(template, {
    templateName: body.templateName ?? template.templateName,
    applicableRole: body.applicableRole ?? template.applicableRole,
    department: body.department ?? template.department,
    branchName: body.branchName ?? template.branchName,
    isDefault: body.isDefault === undefined ? template.isDefault : body.isDefault,
    description: body.description ?? template.description,
    isActive: body.isActive === undefined ? template.isActive : body.isActive,
  });

  const saved = await this.performanceTemplateRepo.save(template);

  if (Array.isArray(body.metrics)) {
    await this.performanceTemplateMetricRepo.delete({ templateId: id });

    for (const metric of body.metrics) {
      if (!String(metric.metricName || '').trim()) continue;

      await this.performanceTemplateMetricRepo.save(
        this.performanceTemplateMetricRepo.create({
  templateId: id,

  metricName:
    String(
      metric.metricName || '',
    ).trim(),

  targetValue:
    Number(
      metric.targetValue || 0,
    ),

  metricType:
    metric.metricType ||
    'NUMBER',

  metricUnit:
    metric.metricUnit ||
    'COUNT',

  sourceType:
    metric.sourceType ||
    'MANUAL',

  crmMetricType:
    String(
      metric.crmMetricType || '',
    )
      .trim()
      .toUpperCase(),

  customMetricName:
    String(
      metric.customMetricName ||
        '',
    ).trim(),

  mandatory:
    metric.mandatory === true,

  weightage:
    Number(
      metric.weightage || 1,
    ),

  capScoreAtTarget:
    metric.capScoreAtTarget !==
    false,
}),
      );
    }
  }

  return saved;
}

async hidePerformanceTemplate(id: number) {
  const template = await this.performanceTemplateRepo.findOne({ where: { id } });

  if (!template) {
    throw new NotFoundException('Performance template not found');
  }

  template.isHidden = true;
  template.isActive = false;

  return this.performanceTemplateRepo.save(template);
}

async restorePerformanceTemplate(id: number) {
  const template = await this.performanceTemplateRepo.findOne({ where: { id } });

  if (!template) {
    throw new NotFoundException('Performance template not found');
  }

  template.isHidden = false;
  template.isActive = true;

  return this.performanceTemplateRepo.save(template);
}

// =====================================================
// STAFF PERFORMANCE EVALUATIONS
// =====================================================

private getPerformanceMonthRange(
  performanceMonth: string,
) {
  if (
    !/^\d{4}-\d{2}$/.test(
      String(
        performanceMonth || '',
      ),
    )
  ) {
    throw new BadRequestException(
      'Performance month must be in YYYY-MM format',
    );
  }

  const [year, month] =
    performanceMonth
      .split('-')
      .map(Number);

  if (
    !year ||
    !month ||
    month < 1 ||
    month > 12
  ) {
    throw new BadRequestException(
      'Invalid performance month',
    );
  }

  /*
   * Resolver uses an exclusive end date.
   *
   * Example August:
   * start = 2026-08-01
   * end   = 2026-09-01
   */
  const periodStart =
    new Date(
      Date.UTC(
        year,
        month - 1,
        1,
      ),
    );

  const periodEnd =
    new Date(
      Date.UTC(
        year,
        month,
        1,
      ),
    );

  return {
    periodStart,
    periodEnd,

    periodStartDate:
      periodStart
        .toISOString()
        .slice(0, 10),

    /*
     * StaffPerformance stores an inclusive
     * human-readable periodEnd date.
     */
    periodEndDate:
      new Date(
        periodEnd.getTime() -
          24 * 60 * 60 * 1000,
      )
        .toISOString()
        .slice(0, 10),
  };
}

private normalizePerformanceRole(
  staff: StaffMember,
) {
  return String(
    staff.staffRole ||
      staff.designation ||
      '',
  )
    .trim()
    .toUpperCase()
    .replaceAll(' ', '_');
}

private async findApplicablePerformanceTemplate(
  staff: StaffMember,
) {
  const staffRole =
    this.normalizePerformanceRole(
      staff,
    );

  if (!staffRole) {
    throw new BadRequestException(
      'Staff role is required to resolve performance template',
    );
  }

  /*
   * Avoid raw QueryBuilder SQL here.
   *
   * This also avoids camelCase quoting
   * problems in PostgreSQL.
   */
  const templates =
    await this.performanceTemplateRepo.find({
      where: {
        isActive: true,
        isHidden: false,
      },
      order: {
        isDefault: 'DESC',
        createdAt: 'DESC',
      },
    });

  const applicable =
    templates.filter(
      (template) => {
        const templateRole =
          String(
            template.applicableRole ||
              '',
          )
            .trim()
            .toUpperCase()
            .replaceAll(' ', '_');

        if (
          templateRole !==
          staffRole
        ) {
          return false;
        }

        if (
          String(
            template.department ||
              '',
          ).trim() &&
          String(
            template.department,
          )
            .trim()
            .toLowerCase() !==
            String(
              staff.department ||
                '',
            )
              .trim()
              .toLowerCase()
        ) {
          return false;
        }

        if (
          String(
            template.branchName ||
              '',
          ).trim() &&
          String(
            template.branchName,
          )
            .trim()
            .toLowerCase() !==
            String(
              staff.branchName ||
                '',
            )
              .trim()
              .toLowerCase()
        ) {
          return false;
        }

        return true;
      },
    );

  if (applicable.length === 0) {
    throw new NotFoundException(
      `No active performance template is configured for ${staffRole}`,
    );
  }

  /*
   * More specific template wins:
   *
   * branch + department
   * then department/branch
   * then generic role default.
   */
  applicable.sort(
    (a, b) => {
      const specificity = (
        template: any,
      ) =>
        (
          String(
            template.department ||
              '',
          ).trim()
            ? 1
            : 0
        ) +
        (
          String(
            template.branchName ||
              '',
          ).trim()
            ? 1
            : 0
        );

      const specificityDiff =
        specificity(b) -
        specificity(a);

      if (
        specificityDiff !== 0
      ) {
        return specificityDiff;
      }

      if (
        b.isDefault !==
        a.isDefault
      ) {
        return b.isDefault
          ? 1
          : -1;
      }

      return (
        new Date(
          b.createdAt,
        ).getTime() -
        new Date(
          a.createdAt,
        ).getTime()
      );
    },
  );

  return applicable[0];
}

private calculatePerformanceMetricScore(
  targetValue: number,
  actualValue: number,
  weightage: number,
  capScoreAtTarget: boolean,
) {
  const target =
    Number(targetValue || 0);

  const actual =
    Number(actualValue || 0);

  const weight =
    Number(weightage || 0);

  let achievementPercent = 0;

  if (target > 0) {
    achievementPercent =
      (actual / target) * 100;
  } else if (
    target === 0 &&
    actual >= 0
  ) {
    achievementPercent = 100;
  }

  if (
    !Number.isFinite(
      achievementPercent,
    )
  ) {
    achievementPercent = 0;
  }

  const scorePercent =
    capScoreAtTarget
      ? Math.min(
          achievementPercent,
          100,
        )
      : achievementPercent;

  const weightedScore =
    weight *
    (scorePercent / 100);

  return {
    achievementPercent:
      Number(
        achievementPercent.toFixed(
          2,
        ),
      ),

    weightedScore:
      Number(
        weightedScore.toFixed(2),
      ),
  };
}

async generateStaffPerformanceEvaluation(
  body: any,
  user: any,
) {
  const staffId =
    Number(body.staffId);

  const performanceMonth =
    String(
      body.performanceMonth ||
        '',
    ).trim();

  if (
    !Number.isInteger(staffId) ||
    staffId <= 0
  ) {
    throw new BadRequestException(
      'Valid staff member is required',
    );
  }

  const staff =
    await this.staffRepo.findOne({
      where: {
        id: staffId,
        isHidden: false,
      },
    });

  if (!staff) {
    throw new NotFoundException(
      'Staff member not found',
    );
  }

  const {
    periodStart,
    periodEnd,
    periodStartDate,
    periodEndDate,
  } =
    this.getPerformanceMonthRange(
      performanceMonth,
    );

  const existing =
    await this.staffPerformanceRepo.findOne({
      where: {
        staffId:
          staff.id,

        performanceMonth,

        isHidden: false,
      },
    });

  if (existing) {
    throw new BadRequestException(
      'Performance evaluation already exists for this employee and month',
    );
  }

  const template =
    body.templateId
      ? await this.performanceTemplateRepo.findOne({
          where: {
            id: Number(
              body.templateId,
            ),
            isActive: true,
            isHidden: false,
          },
        })
      : await this.findApplicablePerformanceTemplate(
          staff,
        );

  if (!template) {
    throw new NotFoundException(
      'Performance template not found',
    );
  }

  /*
   * If HR explicitly chooses a template,
   * still validate role applicability.
   */
  const staffRole =
    this.normalizePerformanceRole(
      staff,
    );

  const templateRole =
    String(
      template.applicableRole ||
        '',
    )
      .trim()
      .toUpperCase()
      .replaceAll(' ', '_');

  if (
    templateRole &&
    templateRole !== staffRole
  ) {
    throw new BadRequestException(
      'Selected performance template is not applicable to this employee role',
    );
  }

  const templateMetrics =
    await this.performanceTemplateMetricRepo.find({
      where: {
        templateId:
          template.id,
      },
      order: {
        id: 'ASC',
      },
    });

  if (
    templateMetrics.length ===
    0
  ) {
    throw new BadRequestException(
      'Selected performance template has no KPI metrics',
    );
  }

  const resolvedMetrics: any[] =
    [];

  for (
    const metric of
    templateMetrics
  ) {
    const sourceType =
      String(
        metric.sourceType ||
          'MANUAL',
      )
        .trim()
        .toUpperCase();

    let actualValue = 0;

    let calculationSnapshot:
      | Record<string, any>
      | null = null;

    if (
      sourceType ===
      'CRM_METRIC'
    ) {
      const crmMetricType =
        String(
          metric.crmMetricType ||
            '',
        )
          .trim()
          .toUpperCase();

      if (
        !Object.values(
          StaffPayrollMetricType,
        ).includes(
          crmMetricType as
            StaffPayrollMetricType,
        )
      ) {
        throw new BadRequestException(
          `Invalid CRM metric "${crmMetricType || 'blank'}" for KPI "${metric.metricName}"`,
        );
      }

      if (
        crmMetricType ===
        StaffPayrollMetricType
          .MANUAL_NUMBER
      ) {
        throw new BadRequestException(
          `Manual Number cannot be used as CRM source for KPI "${metric.metricName}"`,
        );
      }

      actualValue =
        Number(
          await this.payrollMetricResolverService.resolve({
            metricType:
              crmMetricType as
                StaffPayrollMetricType,

            staffId:
              staff.id,

            linkedUserId:
              staff.linkedUserId ||
              null,

            staffRole,

            periodStart,
            periodEnd,
          }),
        ) || 0;

      calculationSnapshot = {
        source:
          'CRM_METRIC',

        crmMetricType,

        periodStart:
          periodStart.toISOString(),

        periodEnd:
          periodEnd.toISOString(),

        resolvedValue:
          actualValue,
      };
    }

    /*
     * MANUAL / MANAGER_RATING /
     * BOOLEAN start at zero and are filled
     * during evaluation review.
     */
    const targetValue =
      Number(
        metric.targetValue || 0,
      );

    const weightage =
      Number(
        metric.weightage || 0,
      );

    const capScoreAtTarget =
      metric.capScoreAtTarget !==
      false;

    const {
      achievementPercent,
      weightedScore,
    } =
      this.calculatePerformanceMetricScore(
        targetValue,
        actualValue,
        weightage,
        capScoreAtTarget,
      );

    const mandatoryMet =
      metric.mandatory
        ? actualValue >=
          targetValue
        : true;

    resolvedMetrics.push({
      templateMetric:
        metric,

      sourceType,
      actualValue,
      achievementPercent,
      weightedScore,
      mandatoryMet,
      calculationSnapshot,
    });
  }

  const totalWeight =
    resolvedMetrics.reduce(
      (
        total,
        item,
      ) =>
        total +
        Number(
          item.templateMetric
            .weightage || 0,
        ),
      0,
    );

  const currentWeightedScore =
    resolvedMetrics.reduce(
      (
        total,
        item,
      ) =>
        total +
        Number(
          item.weightedScore ||
            0,
        ),
      0,
    );

  const overallScore =
    totalWeight > 0
      ? Number(
          (
            (
              currentWeightedScore /
              totalWeight
            ) *
            100
          ).toFixed(2),
        )
      : 0;

  const mandatoryMetricsMet =
    resolvedMetrics.every(
      (item) =>
        item.mandatoryMet !==
        false,
    );

  /*
   * Do not treat this band as final yet
   * because manual/rating KPIs may still
   * need values.
   */
  const performanceBand =
    overallScore >= 90
      ? 'EXCELLENT'
      : overallScore >= 75
        ? 'GOOD'
        : overallScore >= 60
          ? 'SATISFACTORY'
          : 'NEEDS_IMPROVEMENT';

  const templateSnapshot = {
    id:
      template.id,

    templateName:
      template.templateName,

    applicableRole:
      template.applicableRole,

    department:
      template.department,

    branchName:
      template.branchName,

    description:
      template.description,

    metrics:
      templateMetrics.map(
        (metric) => ({
          id:
            metric.id,

          metricName:
            metric.metricName,

          targetValue:
            Number(
              metric.targetValue ||
                0,
            ),

          metricType:
            metric.metricType,

          metricUnit:
            metric.metricUnit,

          sourceType:
            metric.sourceType,

          crmMetricType:
            metric.crmMetricType,

          customMetricName:
            metric.customMetricName,

          mandatory:
            metric.mandatory,

          weightage:
            Number(
              metric.weightage ||
                0,
            ),

          capScoreAtTarget:
            metric.capScoreAtTarget !==
            false,
        }),
      ),
  };

  return this.staffPerformanceRepo.manager.transaction(
    async (manager) => {
      const performance =
        manager.create(
          StaffPerformance,
          {
            staffId:
              staff.id,

            staffName:
              staff.fullName || '',

            employeeCode:
              staff.employeeCode ||
              '',

            staffRole:
              staff.staffRole ||
              staff.designation ||
              '',

            department:
              staff.department || '',

            branchName:
              staff.branchName || '',

            performanceMonth,

            templateId:
              template.id,

            templateName:
              template.templateName ||
              '',

            periodStart:
              periodStartDate,

            periodEnd:
              periodEndDate,

            overallScore,

            mandatoryMetricsMet,

            performanceBand,

            templateSnapshot,

            /*
             * Keep legacy summary fields
             * populated safely.
             */
            targetType:
              'TEMPLATE',

            customTargetName:
              template.templateName ||
              '',

            targetValue:
              totalWeight,

            achievedValue:
              currentWeightedScore,

            achievementPercent:
              overallScore,

            rating:
              Number(
                (
                  overallScore / 20
                ).toFixed(2),
              ),

            reviewRemarks:
              '',

            managerRemarks:
              '',

            employeeRemarks:
              '',

            incentiveEligible:
              false,

            salaryEligible:
              false,

            status:
              StaffPerformanceStatus.DRAFT,

            isActive: true,
            isHidden: false,

            createdBy:
              user?.id || null,

            createdByName:
              user?.name || '',
          },
        );

      const savedPerformance =
        await manager.save(
          performance,
        );

      const metricRows =
        resolvedMetrics.map(
          (item) =>
            manager.create(
              StaffPerformanceMetric,
              {
                performanceId:
                  savedPerformance.id,

                staffId:
                  staff.id,

                performanceMonth,

                templateMetricId:
                  item.templateMetric
                    .id,

                metricName:
                  item.templateMetric
                    .metricName,

                metricType:
                  item.templateMetric
                    .metricType ||
                  'NUMBER',

                metricUnit:
                  item.templateMetric
                    .metricUnit ||
                  'COUNT',

                sourceType:
                  item.sourceType,

                crmMetricType:
                  item.templateMetric
                    .crmMetricType ||
                  '',

                customMetricName:
                  item.templateMetric
                    .customMetricName ||
                  '',

                targetValue:
                  Number(
                    item.templateMetric
                      .targetValue ||
                      0,
                  ),

                actualValue:
                  item.actualValue,

                achievementPercent:
                  item
                    .achievementPercent,

                weightage:
                  Number(
                    item.templateMetric
                      .weightage ||
                      0,
                  ),

                weightedScore:
                  item.weightedScore,

                mandatory:
                  item.templateMetric
                    .mandatory ===
                  true,

                mandatoryMet:
                  item.mandatoryMet,

                capScoreAtTarget:
                  item.templateMetric
                    .capScoreAtTarget !==
                  false,

                remarks: '',

                calculationSnapshot:
                  item.calculationSnapshot,
              },
            ),
        );

      await manager.save(
        metricRows,
      );

      return {
        ...savedPerformance,

        metrics:
          metricRows,
      };
    },
  );
}

private async recalculateStaffPerformance(
  performanceId: number,
) {
  const performance =
    await this.staffPerformanceRepo.findOne({
      where: {
        id: performanceId,
      },
    });

  if (!performance) {
    throw new NotFoundException(
      'Performance evaluation not found',
    );
  }

  const metrics =
    await this.staffPerformanceMetricRepo.find({
      where: {
        performanceId,
      },
      order: {
        id: 'ASC',
      },
    });

  const totalWeight =
    metrics.reduce(
      (total, metric) =>
        total +
        Number(
          metric.weightage || 0,
        ),
      0,
    );

  let totalWeightedScore = 0;

  let mandatoryMetricsMet =
    true;

  for (const metric of metrics) {
    const targetValue =
      Number(
        metric.targetValue || 0,
      );

    const actualValue =
      Number(
        metric.actualValue || 0,
      );

    const weightage =
      Number(
        metric.weightage || 0,
      );

    const {
      achievementPercent,
      weightedScore,
    } =
      this.calculatePerformanceMetricScore(
        targetValue,
        actualValue,
        weightage,
        metric.capScoreAtTarget !==
          false,
      );

    metric.achievementPercent =
      achievementPercent;

    metric.weightedScore =
      weightedScore;

    metric.mandatoryMet =
      metric.mandatory
        ? actualValue >=
          targetValue
        : true;

    if (
      metric.mandatory &&
      !metric.mandatoryMet
    ) {
      mandatoryMetricsMet =
        false;
    }

    totalWeightedScore +=
      weightedScore;
  }

  const overallScore =
    totalWeight > 0
      ? Number(
          (
            (
              totalWeightedScore /
              totalWeight
            ) *
            100
          ).toFixed(2),
        )
      : 0;

  const performanceBand =
    overallScore >= 90
      ? 'EXCELLENT'
      : overallScore >= 75
        ? 'GOOD'
        : overallScore >= 60
          ? 'SATISFACTORY'
          : 'NEEDS_IMPROVEMENT';

  performance.overallScore =
    overallScore;

  performance.mandatoryMetricsMet =
    mandatoryMetricsMet;

  performance.performanceBand =
    performanceBand;

  /*
   * Maintain legacy summary fields.
   */
  performance.achievedValue =
    Number(
      totalWeightedScore.toFixed(
        2,
      ),
    );

  performance.achievementPercent =
    overallScore;

  performance.rating =
    Number(
      (
        overallScore / 20
      ).toFixed(2),
    );

  await this.staffPerformanceMetricRepo.save(
    metrics,
  );

  await this.staffPerformanceRepo.save(
    performance,
  );

  return {
    performance,
    metrics,
  };
}

async listStaffPerformanceEvaluations(
  query: any,
) {
  const page = Math.max(
    Number(query.page || 1),
    1,
  );

  const limit = Math.min(
    Math.max(
      Number(query.limit || 20),
      1,
    ),
    100,
  );

  const showHidden =
    query.showHidden === 'true';

  const qb =
    this.staffPerformanceRepo
      .createQueryBuilder(
        'performance',
      )
      .where(
        'performance."isHidden" = :showHidden',
        {
          showHidden,
        },
      );

  if (query.staffId) {
    qb.andWhere(
      'performance."staffId" = :staffId',
      {
        staffId:
          Number(query.staffId),
      },
    );
  }

  if (
    query.performanceMonth
  ) {
    qb.andWhere(
      'performance."performanceMonth" = :performanceMonth',
      {
        performanceMonth:
          String(
            query.performanceMonth,
          ),
      },
    );
  }

  if (query.status) {
    qb.andWhere(
      'performance.status = :status',
      {
        status:
          String(query.status),
      },
    );
  }

  if (query.search) {
    qb.andWhere(
      `(
        performance."staffName" ILIKE :search
        OR performance."employeeCode" ILIKE :search
        OR performance."templateName" ILIKE :search
      )`,
      {
        search:
          `%${String(
            query.search,
          ).trim()}%`,
      },
    );
  }

  const [data, total] =
    await qb
      .orderBy(
        'performance."performanceMonth"',
        'DESC',
      )
      .addOrderBy(
        'performance."createdAt"',
        'DESC',
      )
      .skip(
        (page - 1) * limit,
      )
      .take(limit)
      .getManyAndCount();

  return {
    data,
    total,
    page,
    limit,
    totalPages:
      Math.ceil(
        total / limit,
      ) || 1,
  };
}

async getStaffPerformanceEvaluation(
  id: number,
) {
  const performance =
    await this.staffPerformanceRepo.findOne({
      where: {
        id,
      },
    });

  if (!performance) {
    throw new NotFoundException(
      'Performance evaluation not found',
    );
  }

  const metrics =
    await this.staffPerformanceMetricRepo.find({
      where: {
        performanceId: id,
      },
      order: {
        id: 'ASC',
      },
    });

  return {
    ...performance,
    metrics,
  };
}

async updateStaffPerformanceMetric(
  performanceId: number,
  metricId: number,
  body: any,
  user: any,
) {
  const performance =
    await this.staffPerformanceRepo.findOne({
      where: {
        id: performanceId,
      },
    });

  if (!performance) {
    throw new NotFoundException(
      'Performance evaluation not found',
    );
  }

  if (
    performance.status ===
    StaffPerformanceStatus.APPROVED
  ) {
    throw new BadRequestException(
      'Approved performance evaluation cannot be edited',
    );
  }

  if (
    performance.isHidden
  ) {
    throw new BadRequestException(
      'Hidden performance evaluation cannot be edited',
    );
  }

  const metric =
    await this.staffPerformanceMetricRepo.findOne({
      where: {
        id: metricId,
        performanceId,
      },
    });

  if (!metric) {
    throw new NotFoundException(
      'Performance metric not found',
    );
  }

  const sourceType =
    String(
      metric.sourceType ||
        'MANUAL',
    )
      .trim()
      .toUpperCase();

  /*
   * CRM_METRIC is system-calculated.
   *
   * HR should not manually overwrite
   * operational CRM data.
   */
  if (
    sourceType ===
    'CRM_METRIC'
  ) {
    throw new BadRequestException(
      'CRM-based performance metric cannot be edited manually',
    );
  }

  if (
    body.actualValue !==
    undefined
  ) {
    let actualValue =
      Number(
        body.actualValue,
      );

    if (
      !Number.isFinite(
        actualValue,
      ) ||
      actualValue < 0
    ) {
      throw new BadRequestException(
        'Actual value must be a valid non-negative number',
      );
    }

    if (
      sourceType ===
      'BOOLEAN'
    ) {
      actualValue =
        actualValue > 0
          ? 1
          : 0;
    }

    if (
      sourceType ===
      'MANAGER_RATING'
    ) {
      if (
        actualValue < 0 ||
        actualValue > 5
      ) {
        throw new BadRequestException(
          'Manager rating must be between 0 and 5',
        );
      }
    }

    metric.actualValue =
      actualValue;
  }

  if (
    body.remarks !==
    undefined
  ) {
    metric.remarks =
      String(
        body.remarks || '',
      ).trim();
  }

  /*
   * Manual edits replace any previous
   * calculation snapshot with an audit
   * snapshot describing the input source.
   */
  metric.calculationSnapshot = {
    source:
      sourceType,

    updatedBy:
      user?.id || null,

    updatedByName:
      user?.name || '',

    updatedAt:
      new Date().toISOString(),

    actualValue:
      Number(
        metric.actualValue || 0,
      ),
  };

  await this.staffPerformanceMetricRepo.save(
    metric,
  );

  performance.updatedBy =
    user?.id || null;

  performance.updatedByName =
    user?.name || '';

  await this.staffPerformanceRepo.save(
    performance,
  );

  return this.recalculateStaffPerformance(
    performanceId,
  );
}

async refreshStaffPerformanceCrmMetrics(
  id: number,
  user: any,
) {
  const performance =
    await this.staffPerformanceRepo.findOne({
      where: {
        id,
      },
    });

  if (!performance) {
    throw new NotFoundException(
      'Performance evaluation not found',
    );
  }

  if (
    performance.status ===
    StaffPerformanceStatus.APPROVED
  ) {
    throw new BadRequestException(
      'Approved performance evaluation cannot be refreshed',
    );
  }

  if (
    performance.isHidden
  ) {
    throw new BadRequestException(
      'Hidden performance evaluation cannot be refreshed',
    );
  }

  const staff =
    await this.staffRepo.findOne({
      where: {
        id:
          performance.staffId,
        isHidden: false,
      },
    });

  if (!staff) {
    throw new NotFoundException(
      'Staff member not found',
    );
  }

  const metrics =
    await this.staffPerformanceMetricRepo.find({
      where: {
        performanceId: id,
      },
      order: {
        id: 'ASC',
      },
    });

  const {
    periodStart,
    periodEnd,
  } =
    this.getPerformanceMonthRange(
      performance.performanceMonth,
    );

  const staffRole =
    this.normalizePerformanceRole(
      staff,
    );

  for (const metric of metrics) {
    if (
      String(
        metric.sourceType ||
          '',
      )
        .trim()
        .toUpperCase() !==
      'CRM_METRIC'
    ) {
      continue;
    }

    const crmMetricType =
      String(
        metric.crmMetricType ||
          '',
      )
        .trim()
        .toUpperCase();

    if (
      !Object.values(
        StaffPayrollMetricType,
      ).includes(
        crmMetricType as
          StaffPayrollMetricType,
      )
    ) {
      throw new BadRequestException(
        `Invalid CRM metric "${crmMetricType}"`,
      );
    }

    const actualValue =
      Number(
        await this.payrollMetricResolverService.resolve({
          metricType:
            crmMetricType as
              StaffPayrollMetricType,

          staffId:
            staff.id,

          linkedUserId:
            staff.linkedUserId ||
            null,

          staffRole,

          periodStart,

          periodEnd,
        }),
      ) || 0;

    metric.actualValue =
      actualValue;

    metric.calculationSnapshot = {
      source:
        'CRM_METRIC',

      crmMetricType,

      periodStart:
        periodStart.toISOString(),

      periodEnd:
        periodEnd.toISOString(),

      resolvedValue:
        actualValue,

      refreshedBy:
        user?.id || null,

      refreshedByName:
        user?.name || '',

      refreshedAt:
        new Date().toISOString(),
    };
  }

  await this.staffPerformanceMetricRepo.save(
    metrics,
  );

  performance.updatedBy =
    user?.id || null;

  performance.updatedByName =
    user?.name || '';

  await this.staffPerformanceRepo.save(
    performance,
  );

  return this.recalculateStaffPerformance(
    id,
  );
}

async reviewStaffPerformanceEvaluation(
  id: number,
  body: any,
  user: any,
) {
  const performance =
    await this.staffPerformanceRepo.findOne({
      where: {
        id,
      },
    });

  if (!performance) {
    throw new NotFoundException(
      'Performance evaluation not found',
    );
  }

  if (
    performance.status ===
    StaffPerformanceStatus.APPROVED
  ) {
    throw new BadRequestException(
      'Approved performance evaluation cannot be reviewed again',
    );
  }

  if (
    performance.isHidden
  ) {
    throw new BadRequestException(
      'Hidden performance evaluation cannot be reviewed',
    );
  }

  const result =
    await this.recalculateStaffPerformance(
      id,
    );

  performance.reviewRemarks =
    String(
      body.reviewRemarks ||
        performance.reviewRemarks ||
        '',
    ).trim();

  performance.managerRemarks =
    String(
      body.managerRemarks ||
        performance.managerRemarks ||
        '',
    ).trim();

  performance.employeeRemarks =
    String(
      body.employeeRemarks ||
        performance.employeeRemarks ||
        '',
    ).trim();

  performance.status =
    StaffPerformanceStatus.REVIEWED;

  performance.reviewedBy =
    user?.id || null;

  performance.reviewedByName =
    user?.name || '';

  performance.reviewedAt =
    new Date();

  performance.updatedBy =
    user?.id || null;

  performance.updatedByName =
    user?.name || '';

  /*
   * Do not automatically link this
   * to salary/incentive eligibility.
   *
   * Those remain payroll responsibilities.
   */
  performance.salaryEligible =
    false;

  performance.incentiveEligible =
    false;

  Object.assign(
    performance,
    result.performance,
  );

  return this.staffPerformanceRepo.save(
    performance,
  );
}

async approveStaffPerformanceEvaluation(
  id: number,
  body: any,
  user: any,
) {
  const performance =
    await this.staffPerformanceRepo.findOne({
      where: {
        id,
      },
    });

  if (!performance) {
    throw new NotFoundException(
      'Performance evaluation not found',
    );
  }

  if (
    performance.status !==
    StaffPerformanceStatus.REVIEWED
  ) {
    throw new BadRequestException(
      'Performance evaluation must be reviewed before approval',
    );
  }

  const result =
    await this.recalculateStaffPerformance(
      id,
    );

  if (
    body.managerRemarks !==
    undefined
  ) {
    performance.managerRemarks =
      String(
        body.managerRemarks ||
          '',
      ).trim();
  }

  if (
    body.reviewRemarks !==
    undefined
  ) {
    performance.reviewRemarks =
      String(
        body.reviewRemarks ||
          '',
      ).trim();
  }

  performance.status =
    StaffPerformanceStatus.APPROVED;

  performance.approvedBy =
    user?.id || null;

  performance.approvedByName =
    user?.name || '';

  performance.approvedAt =
    new Date();

  performance.updatedBy =
    user?.id || null;

  performance.updatedByName =
    user?.name || '';

  Object.assign(
    performance,
    result.performance,
  );

  return this.staffPerformanceRepo.save(
    performance,
  );
}

async hideStaffPerformanceEvaluation(
  id: number,
  body: any,
  user: any,
) {
  const performance =
    await this.staffPerformanceRepo.findOne({
      where: {
        id,
      },
    });

  if (!performance) {
    throw new NotFoundException(
      'Performance evaluation not found',
    );
  }

  if (
    performance.status ===
    StaffPerformanceStatus.APPROVED
  ) {
    throw new BadRequestException(
      'Approved performance evaluation cannot be hidden',
    );
  }

  performance.isHidden =
    true;

  performance.hiddenAt =
    new Date();

  performance.hiddenBy =
    user?.id || null;

  performance.hiddenByName =
    user?.name || '';

  performance.hiddenReason =
    String(
      body?.reason || '',
    );

  return this.staffPerformanceRepo.save(
    performance,
  );
}

async restoreStaffPerformanceEvaluation(
  id: number,
  body: any,
  user: any,
) {
  const performance =
    await this.staffPerformanceRepo.findOne({
      where: {
        id,
      },
    });

  if (!performance) {
    throw new NotFoundException(
      'Performance evaluation not found',
    );
  }

  performance.isHidden =
    false;

  performance.restoredAt =
    new Date();

  performance.restoredBy =
    user?.id || null;

  performance.restoredByName =
    user?.name || '';

  performance.restoreReason =
    String(
      body?.reason || '',
    );

  return this.staffPerformanceRepo.save(
    performance,
  );
}

// =====================================================
// PENALTY MANAGEMENT
// =====================================================

async listPenaltyRules(query: any) {
  const page = Math.max(Number(query.page || 1), 1);
  const limit = Math.min(Math.max(Number(query.limit || 20), 1), 100);
  const showHidden = query.showHidden === 'true';

  const qb = this.penaltyRuleRepository
    .createQueryBuilder('rule')
    .where('rule.isHidden = :showHidden', { showHidden });

  if (query.penaltyType) {
    qb.andWhere('rule.penaltyType = :penaltyType', {
      penaltyType: query.penaltyType,
    });
  }

  if (query.calculationType) {
    qb.andWhere('rule.calculationType = :calculationType', {
      calculationType: query.calculationType,
    });
  }

  if (query.search) {
    qb.andWhere(
      '(rule.ruleName ILIKE :search OR rule.description ILIKE :search)',
      { search: `%${query.search}%` },
    );
  }

  const [data, total] = await qb
    .orderBy('rule.createdAt', 'DESC')
    .skip((page - 1) * limit)
    .take(limit)
    .getManyAndCount();

  return {
    data,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit) || 1,
  };
}

private normalizePenaltyRulePayload(
  body: any,
  existing?: PenaltyRule,
) {
  const ruleName = String(
    body.ruleName ??
      existing?.ruleName ??
      '',
  ).trim();

  if (!ruleName) {
    throw new BadRequestException(
      'Penalty rule name is required',
    );
  }

  const calculationType =
    String(
      body.calculationType ??
        existing?.calculationType ??
        PenaltyCalculationType.MANUAL,
    )
      .trim()
      .toUpperCase() as
      PenaltyCalculationType;

  if (
    !Object.values(
      PenaltyCalculationType,
    ).includes(
      calculationType,
    )
  ) {
    throw new BadRequestException(
      'Invalid penalty calculation type',
    );
  }

  let amount =
    body.amount === undefined
      ? Number(
          existing?.amount || 0,
        )
      : Number(
          body.amount || 0,
        );

  let percentageRate =
    body.percentageRate ===
      undefined
      ? Number(
          existing?.percentageRate ||
            0,
        )
      : Number(
          body.percentageRate || 0,
        );

  if (
    !Number.isFinite(amount) ||
    amount < 0
  ) {
    throw new BadRequestException(
      'Penalty amount must be a valid non-negative amount',
    );
  }

  if (
    !Number.isFinite(
      percentageRate,
    ) ||
    percentageRate < 0 ||
    percentageRate > 100
  ) {
    throw new BadRequestException(
      'Penalty percentage must be between 0 and 100',
    );
  }

  /*
   * Normalize irrelevant values so the
   * rule has one clear calculation source.
   */
  if (
    calculationType ===
    PenaltyCalculationType.FIXED
  ) {
    percentageRate = 0;
  }

  if (
    calculationType ===
    PenaltyCalculationType.PERCENTAGE
  ) {
    amount = 0;
  }

  if (
    calculationType ===
      PenaltyCalculationType.MANUAL ||
    calculationType ===
      PenaltyCalculationType.WARNING_ONLY
  ) {
    amount = 0;
    percentageRate = 0;
  }

  /*
   * Warning-only cases are disciplinary
   * records and must never block/deduct
   * payroll.
   */
  const includeInPayroll =
    calculationType ===
    PenaltyCalculationType.WARNING_ONLY
      ? false
      : body.includeInPayroll ===
          undefined
        ? existing
          ? existing.includeInPayroll
          : true
        : body.includeInPayroll ===
          true;

  return {
    ruleName,
    calculationType,
    amount:
      Number(
        amount.toFixed(2),
      ),
    percentageRate:
      Number(
        percentageRate.toFixed(2),
      ),
    includeInPayroll,
  };
}

async createPenaltyRule(
  body: any,
  user: any,
) {
  const validated =
    this.normalizePenaltyRulePayload(
      body,
    );

  const item =
    this.penaltyRuleRepository.create({
      ruleName:
        validated.ruleName,

      description:
        String(
          body.description || '',
        ).trim(),

      applicableRoles:
        Array.isArray(
          body.applicableRoles,
        )
          ? body.applicableRoles
          : [],

      department:
        String(
          body.department || '',
        ).trim(),

      branchName:
        String(
          body.branchName || '',
        ).trim(),

      penaltyType:
        body.penaltyType ||
        'CUSTOM',

      calculationType:
        validated.calculationType,

      amount:
        validated.amount,

      percentageRate:
        validated.percentageRate,

      requiresApproval:
        body.requiresApproval !==
        false,

      includeInPayroll:
        validated.includeInPayroll,

      isActive:
        body.isActive !== false,

      isHidden: false,

      createdBy:
        user?.id || null,

      createdByName:
        user?.name || '',
    });

  return this.penaltyRuleRepository.save(
    item,
  );
}

async updatePenaltyRule(
  id: number,
  body: any,
  user: any,
) {
  const item =
    await this.penaltyRuleRepository.findOne({
      where: {
        id,
      },
    });

  if (!item) {
    throw new NotFoundException(
      'Penalty rule not found',
    );
  }

  const validated =
    this.normalizePenaltyRulePayload(
      body,
      item,
    );

  Object.assign(item, {
    ruleName:
      validated.ruleName,

    description:
      body.description ===
        undefined
        ? item.description
        : String(
            body.description || '',
          ).trim(),

    applicableRoles:
      Array.isArray(
        body.applicableRoles,
      )
        ? body.applicableRoles
        : item.applicableRoles,

    department:
      body.department === undefined
        ? item.department
        : String(
            body.department || '',
          ).trim(),

    branchName:
      body.branchName === undefined
        ? item.branchName
        : String(
            body.branchName || '',
          ).trim(),

    penaltyType:
      body.penaltyType ??
      item.penaltyType,

    calculationType:
      validated.calculationType,

    amount:
      validated.amount,

    percentageRate:
      validated.percentageRate,

    requiresApproval:
      body.requiresApproval ===
        undefined
        ? item.requiresApproval
        : body.requiresApproval ===
          true,

    includeInPayroll:
      validated.includeInPayroll,

    isActive:
      body.isActive === undefined
        ? item.isActive
        : body.isActive === true,

    updatedBy:
      user?.id || null,

    updatedByName:
      user?.name || '',
  });

  return this.penaltyRuleRepository.save(
    item,
  );
}

async hidePenaltyRule(id: number, body: any, user: any) {
  const item = await this.penaltyRuleRepository.findOne({ where: { id } });

  if (!item) {
    throw new NotFoundException('Penalty rule not found');
  }

  item.isHidden = true;
  item.isActive = false;
  item.hiddenAt = new Date();
  item.hiddenBy = user?.id || null;
  item.hiddenByName = user?.name || '';
  item.hiddenReason = body?.reason || '';

  return this.penaltyRuleRepository.save(item);
}

async restorePenaltyRule(id: number, body: any, user: any) {
  const item = await this.penaltyRuleRepository.findOne({ where: { id } });

  if (!item) {
    throw new NotFoundException('Penalty rule not found');
  }

  item.isHidden = false;
  item.isActive = true;
  item.restoredAt = new Date();
  item.restoredBy = user?.id || null;
  item.restoredByName = user?.name || '';
  item.restoreReason = body?.reason || '';

  return this.penaltyRuleRepository.save(item);
}

// =====================================================
// STAFF PENALTY CASES
// =====================================================

async listStaffPenalties(query: any) {
  const page = Math.max(
    Number(query.page || 1),
    1,
  );

  const limit = Math.min(
    Math.max(
      Number(query.limit || 20),
      1,
    ),
    100,
  );

  const showHidden =
    query.showHidden === 'true';

  const qb =
    this.staffPenaltyRepository
      .createQueryBuilder('penalty')
      .where(
        'penalty."isHidden" = :showHidden',
        {
          showHidden,
        },
      );

  if (query.staffId) {
    qb.andWhere(
      'penalty."staffId" = :staffId',
      {
        staffId: Number(
          query.staffId,
        ),
      },
    );
  }

  if (query.penaltyRuleId) {
    qb.andWhere(
      'penalty."penaltyRuleId" = :penaltyRuleId',
      {
        penaltyRuleId: Number(
          query.penaltyRuleId,
        ),
      },
    );
  }

  if (query.status) {
    qb.andWhere(
      'penalty.status = :status',
      {
        status: String(
          query.status,
        ),
      },
    );
  }

  if (query.penaltyType) {
    qb.andWhere(
      'penalty."penaltyType" = :penaltyType',
      {
        penaltyType: String(
          query.penaltyType,
        ),
      },
    );
  }

  if (query.payrollMonth) {
    qb.andWhere(
      'penalty."payrollMonth" = :payrollMonth',
      {
        payrollMonth: String(
          query.payrollMonth,
        ),
      },
    );
  }

  if (query.incidentDate) {
    qb.andWhere(
      'penalty."incidentDate" = :incidentDate',
      {
        incidentDate: String(
          query.incidentDate,
        ),
      },
    );
  }

  if (query.search) {
    qb.andWhere(
      `(
        penalty.staffName ILIKE :search
        OR penalty.employeeCode ILIKE :search
        OR penalty.penaltyRuleName ILIKE :search
        OR penalty.reason ILIKE :search
      )`,
      {
        search: `%${String(
          query.search,
        ).trim()}%`,
      },
    );
  }

  const [data, total] =
    await qb
      .orderBy(
  'penalty."incidentDate"',
  'DESC',
)
.addOrderBy(
  'penalty."createdAt"',
  'DESC',
)
      .skip(
        (page - 1) * limit,
      )
      .take(limit)
      .getManyAndCount();

  return {
    data,
    total,
    page,
    limit,
    totalPages:
      Math.ceil(total / limit) ||
      1,
  };
}

async getStaffPenalty(id: number) {
  const penalty =
    await this.staffPenaltyRepository.findOne({
      where: {
        id,
      },
    });

  if (!penalty) {
    throw new NotFoundException(
      'Staff penalty not found',
    );
  }

  return penalty;
}

async createStaffPenalty(
  body: any,
  user: any,
) {
  const staffId = Number(
    body.staffId,
  );

  const penaltyRuleId = Number(
    body.penaltyRuleId,
  );

  if (
    !Number.isInteger(staffId) ||
    staffId <= 0
  ) {
    throw new BadRequestException(
      'Valid staff member is required',
    );
  }

  if (
    !Number.isInteger(
      penaltyRuleId,
    ) ||
    penaltyRuleId <= 0
  ) {
    throw new BadRequestException(
      'Valid penalty rule is required',
    );
  }

  const incidentDate = String(
    body.incidentDate || '',
  ).trim();

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(
      incidentDate,
    )
  ) {
    throw new BadRequestException(
      'Valid incident date is required',
    );
  }

  const payrollMonth =
    String(
      body.payrollMonth ||
        incidentDate.slice(0, 7),
    ).trim();

  if (
    !/^\d{4}-\d{2}$/.test(
      payrollMonth,
    )
  ) {
    throw new BadRequestException(
      'Payroll month must be in YYYY-MM format',
    );
  }

  const reason = String(
    body.reason || '',
  ).trim();

  if (!reason) {
    throw new BadRequestException(
      'Penalty reason is required',
    );
  }

  const staff =
    await this.staffRepo.findOne({
      where: {
        id: staffId,
        isHidden: false,
      },
    });

  if (!staff) {
    throw new NotFoundException(
      'Staff member not found',
    );
  }

  const rule =
    await this.penaltyRuleRepository.findOne({
      where: {
        id: penaltyRuleId,
        isHidden: false,
      },
    });

  if (!rule) {
    throw new NotFoundException(
      'Penalty rule not found',
    );
  }

  if (!rule.isActive) {
    throw new BadRequestException(
      'Selected penalty rule is inactive',
    );
  }

  /*
   * Validate role applicability.
   *
   * Empty applicableRoles means
   * rule is not restricted by role.
   */
  const applicableRoles =
    Array.isArray(
      rule.applicableRoles,
    )
      ? rule.applicableRoles.map(
          (item) =>
            String(item)
              .trim()
              .toUpperCase(),
        )
      : [];

  const staffRole =
    String(
      staff.staffRole ||
        staff.designation ||
        '',
    )
      .trim()
      .toUpperCase();

  if (
    applicableRoles.length > 0 &&
    !applicableRoles.includes(
      staffRole,
    )
  ) {
    throw new BadRequestException(
      `This penalty rule is not applicable to ${staff.fullName || 'the selected employee'}'s role`,
    );
  }

  /*
   * Department / branch restrictions
   * are enforced only when configured
   * on the rule.
   */
  if (
    String(rule.department || '')
      .trim() &&
    String(
      rule.department,
    )
      .trim()
      .toLowerCase() !==
      String(
        staff.department || '',
      )
        .trim()
        .toLowerCase()
  ) {
    throw new BadRequestException(
      'This penalty rule is not applicable to the selected employee department',
    );
  }

  if (
    String(rule.branchName || '')
      .trim() &&
    String(
      rule.branchName,
    )
      .trim()
      .toLowerCase() !==
      String(
        staff.branchName || '',
      )
        .trim()
        .toLowerCase()
  ) {
    throw new BadRequestException(
      'This penalty rule is not applicable to the selected employee branch',
    );
  }

  const calculationType =
    String(
      rule.calculationType ||
        'MANUAL',
    )
      .trim()
      .toUpperCase();

  const ruleAmount = Number(
    rule.amount || 0,
  );

  const percentageRate =
    Number(
      rule.percentageRate || 0,
    );

  let calculationBaseAmount = 0;
  let proposedAmount = 0;

  if (
    calculationType ===
    'WARNING_ONLY'
  ) {
    proposedAmount = 0;
    calculationBaseAmount = 0;
  } else if (
    calculationType === 'FIXED'
  ) {
    proposedAmount =
      Math.max(
        ruleAmount,
        0,
      );
  } else if (
    calculationType ===
    'PERCENTAGE'
  ) {
    /*
     * Percentage penalties default
     * to employee monthly basic salary.
     *
     * HR may explicitly provide another
     * calculation base when required.
     */
    calculationBaseAmount =
      body.calculationBaseAmount ===
        undefined ||
      body.calculationBaseAmount ===
        null ||
      body.calculationBaseAmount ===
        ''
        ? Number(
            staff.monthlyBasicSalary ||
              0,
          )
        : Number(
            body.calculationBaseAmount,
          );

    if (
      !Number.isFinite(
        calculationBaseAmount,
      ) ||
      calculationBaseAmount < 0
    ) {
      throw new BadRequestException(
        'Percentage calculation base amount must be a valid non-negative amount',
      );
    }

    if (
      !Number.isFinite(
        percentageRate,
      ) ||
      percentageRate < 0
    ) {
      throw new BadRequestException(
        'Penalty percentage rate is invalid',
      );
    }

    proposedAmount =
      calculationBaseAmount *
      (percentageRate / 100);
  } else {
    /*
     * MANUAL penalties require HR
     * to enter the proposed amount.
     */
    proposedAmount = Number(
      body.proposedAmount || 0,
    );

    if (
      !Number.isFinite(
        proposedAmount,
      ) ||
      proposedAmount < 0
    ) {
      throw new BadRequestException(
        'Manual penalty amount must be a valid non-negative amount',
      );
    }
  }

  proposedAmount =
    Number(
      proposedAmount.toFixed(2),
    );

  calculationBaseAmount =
    Number(
      calculationBaseAmount.toFixed(
        2,
      ),
    );

  const requiresApproval =
    rule.requiresApproval !== false;

  const initialStatus =
    requiresApproval
      ? StaffPenaltyStatus.PENDING
      : StaffPenaltyStatus.APPROVED;

  const approvedAmount =
    requiresApproval
      ? 0
      : proposedAmount;

      const caseIncludeInPayroll =
  calculationType ===
    PenaltyCalculationType.WARNING_ONLY
    ? false
    : typeof body.includeInPayroll ===
        'boolean'
      ? body.includeInPayroll
      : rule.includeInPayroll !==
        false;

  const penalty =
    this.staffPenaltyRepository.create({
      staffId: staff.id,

      staffName:
        staff.fullName || '',

      employeeCode:
        staff.employeeCode || '',

      staffRole:
        staff.staffRole ||
        staff.designation ||
        '',

      department:
        staff.department || '',

      branchName:
        staff.branchName || '',

      penaltyRuleId:
        rule.id,

      penaltyRuleName:
        rule.ruleName || '',

      penaltyType:
        String(
          rule.penaltyType ||
            'CUSTOM',
        ),

      calculationType,

      ruleAmount:
        Number(
          ruleAmount.toFixed(2),
        ),

      percentageRate,

      calculationBaseAmount,

      proposedAmount,

      approvedAmount,

      incidentDate,

      payrollMonth,

      reason,

      evidenceUrl:
        String(
          body.evidenceUrl || '',
        ),

      evidenceRemarks:
        String(
          body.evidenceRemarks ||
            '',
        ),

      requiresApproval,

includeInPayroll:
  caseIncludeInPayroll,

status:
  initialStatus,

      reviewedBy:
        requiresApproval
          ? null
          : user?.id || null,

      reviewedByName:
        requiresApproval
          ? ''
          : user?.name || '',

      reviewedAt:
        requiresApproval
          ? null
          : new Date(),

      reviewRemarks:
        requiresApproval
          ? ''
          : 'Auto-approved because this penalty rule does not require approval',

      payrollId: null,

      appliedToPayrollAt:
        null,

      createdBy:
        user?.id || null,

      createdByName:
        user?.name || '',

      isHidden: false,
    });

  return this.staffPenaltyRepository
  .manager.transaction(
    async (manager) => {
      await lockStaffPayrollPenaltyOperations(
        manager,
        Number(penalty.staffId),
        String(penalty.payrollMonth),
      );

      return manager.save(
        penalty,
      );
    },
  );
}

private async withLockedStaffPenalty(
  id: number,
  operation: (
    penalty: StaffPenalty,
    manager: EntityManager,
  ) => Promise<StaffPenalty>,
): Promise<StaffPenalty> {
  return this.staffPenaltyRepository
    .manager.transaction(
      async (manager) => {
        const repo =
          manager.getRepository(
            StaffPenalty,
          );

        const existing =
          await repo.findOne({
            where: { id },
          });

        if (!existing) {
          throw new NotFoundException(
            'Staff penalty not found',
          );
        }

        await lockStaffPayrollPenaltyOperations(
          manager,
          Number(existing.staffId),
          String(existing.payrollMonth),
        );

        const penalty =
          await repo.findOne({
            where: { id },

            lock: {
              mode: 'pessimistic_write',
            },
          });

        if (!penalty) {
          throw new NotFoundException(
            'Staff penalty not found',
          );
        }

        if (
          penalty.staffId !==
            existing.staffId ||
          penalty.payrollMonth !==
            existing.payrollMonth
        ) {
          throw new BadRequestException(
            'Penalty details changed. Please retry.',
          );
        }

        return operation(
          penalty,
          manager,
        );
      },
    );
}

async reviewStaffPenalty(
  id: number,
  body: any,
  user: any,
) {
  return this.withLockedStaffPenalty(
    id,
    async (penalty, manager) => {

  if (penalty.isHidden) {
    throw new BadRequestException(
      'Hidden penalty cannot be reviewed',
    );
  }

  if (
    penalty.status !==
    StaffPenaltyStatus.PENDING
  ) {
    throw new BadRequestException(
      'Only pending penalties can be reviewed',
    );
  }

  const decision =
    String(
      body.status || '',
    )
      .trim()
      .toUpperCase();

  if (
    decision !==
      StaffPenaltyStatus.APPROVED &&
    decision !==
      StaffPenaltyStatus.REJECTED
  ) {
    throw new BadRequestException(
      'Status must be APPROVED or REJECTED',
    );
  }

  const reviewRemarks =
    String(
      body.reviewRemarks || '',
    ).trim();

  if (
    decision ===
      StaffPenaltyStatus.REJECTED &&
    !reviewRemarks
  ) {
    throw new BadRequestException(
      'Rejection remarks are required',
    );
  }

  if (
  decision ===
  StaffPenaltyStatus.APPROVED
) {
  if (
    penalty.calculationType ===
    PenaltyCalculationType
      .WARNING_ONLY
  ) {
    penalty.approvedAmount = 0;
    penalty.includeInPayroll =
      false;
  } else {
    const approvedAmount =
      body.approvedAmount ===
          undefined ||
        body.approvedAmount ===
          null ||
        body.approvedAmount ===
          ''
        ? Number(
            penalty.proposedAmount ||
              0,
          )
        : Number(
            body.approvedAmount,
          );

    if (
      !Number.isFinite(
        approvedAmount,
      ) ||
      approvedAmount < 0
    ) {
      throw new BadRequestException(
        'Approved penalty amount must be a valid non-negative amount',
      );
    }

    penalty.approvedAmount =
      Number(
        approvedAmount.toFixed(2),
      );
  }
} else {
  penalty.approvedAmount = 0;
}

  penalty.status =
    decision as
      StaffPenaltyStatus;

  penalty.reviewedBy =
    user?.id || null;

  penalty.reviewedByName =
    user?.name || '';

  penalty.reviewedAt =
    new Date();

  penalty.reviewRemarks =
    reviewRemarks;

        return manager.save(
        penalty,
      );
    },
  );
}

async cancelStaffPenalty(
  id: number,
  body: any,
  user: any,
) {
  return this.withLockedStaffPenalty(
    id,
    async (penalty, manager) => {

  if (penalty.isHidden) {
    throw new BadRequestException(
      'Hidden penalty cannot be cancelled',
    );
  }

  if (
    penalty.status ===
    StaffPenaltyStatus
      .APPLIED_TO_PAYROLL
  ) {
    throw new BadRequestException(
      'Penalty already applied to payroll cannot be cancelled',
    );
  }

  if (
    penalty.status ===
      StaffPenaltyStatus.REJECTED ||
    penalty.status ===
      StaffPenaltyStatus.CANCELLED
  ) {
    throw new BadRequestException(
      `Penalty is already ${penalty.status.toLowerCase()}`,
    );
  }

  const reason =
    String(
      body?.reason || '',
    ).trim();

  if (!reason) {
    throw new BadRequestException(
      'Cancellation reason is required',
    );
  }

  /*
   * Re-use the review audit fields so we
   * retain who cancelled it and why,
   * without adding another migration.
   */
  penalty.status =
    StaffPenaltyStatus.CANCELLED;

  penalty.approvedAmount = 0;

  penalty.reviewedBy =
    user?.id || null;

  penalty.reviewedByName =
    user?.name || '';

  penalty.reviewedAt =
    new Date();

  penalty.reviewRemarks =
    `Cancelled: ${reason}`;

        return manager.save(
        penalty,
      );
    },
  );
}

async hideStaffPenalty(
  id: number,
  body: any,
  user: any,
) {
  return this.withLockedStaffPenalty(
    id,
    async (penalty, manager) => {

  if (
    penalty.status ===
    StaffPenaltyStatus.APPLIED_TO_PAYROLL
  ) {
    throw new BadRequestException(
      'Penalty already applied to payroll cannot be hidden',
    );
  }

  penalty.isHidden = true;

  penalty.hiddenAt =
    new Date();

  penalty.hiddenBy =
    user?.id || null;

  penalty.hiddenByName =
    user?.name || '';

  penalty.hiddenReason =
    String(
      body?.reason || '',
    );

        return manager.save(
        penalty,
      );
    },
  );
}

async restoreStaffPenalty(
  id: number,
  body: any,
  user: any,
) {
  return this.withLockedStaffPenalty(
    id,
    async (penalty, manager) => {
      penalty.isHidden = false;

      penalty.restoredAt =
        new Date();

      penalty.restoredBy =
        user?.id || null;

      penalty.restoredByName =
        user?.name || '';

      penalty.restoreReason =
        String(
          body?.reason || '',
        );

      return manager.save(
        penalty,
      );
    },
  );
}

async createAttendanceLocation(body: any, user: any) {
  const name = String(body.name || '').trim();

  if (!name) {
    throw new BadRequestException('Location name is required');
  }

  const latitude = Number(body.latitude);
  const longitude = Number(body.longitude);
  const allowedRadiusMeters = Number(
    body.allowedRadiusMeters || 150,
  );

  if (!Number.isFinite(latitude)) {
    throw new BadRequestException(
      'Valid latitude is required',
    );
  }

  if (!Number.isFinite(longitude)) {
    throw new BadRequestException(
      'Valid longitude is required',
    );
  }

  if (latitude < -90 || latitude > 90) {
    throw new BadRequestException(
      'Latitude must be between -90 and 90',
    );
  }

  if (longitude < -180 || longitude > 180) {
    throw new BadRequestException(
      'Longitude must be between -180 and 180',
    );
  }

  if (
    !Number.isFinite(allowedRadiusMeters) ||
    allowedRadiusMeters < 10 ||
    allowedRadiusMeters > 10000
  ) {
    throw new BadRequestException(
      'Allowed radius must be between 10 and 10000 metres',
    );
  }

  const duplicate =
    await this.attendanceLocationRepo.findOne({
      where: {
        name,
        isHidden: false,
      },
    });

  if (duplicate) {
    throw new BadRequestException(
      'An active attendance location with this name already exists',
    );
  }

  const location =
    this.attendanceLocationRepo.create({
      name,
      address: String(body.address || '').trim(),
      latitude,
      longitude,
      allowedRadiusMeters: Math.round(
        allowedRadiusMeters,
      ),
      branchName: String(
        body.branchName || '',
      ).trim(),
      isActive:
        body.isActive === undefined
          ? true
          : Boolean(body.isActive),
      isHidden: false,
      createdBy: user?.id || null,
      createdByName: user?.name || '',
    });

  return this.attendanceLocationRepo.save(location);
}

async listAttendanceLocations(query: any) {
  const page = Math.max(
    Number(query.page || 1),
    1,
  );

  const limit = Math.min(
    Math.max(Number(query.limit || 20), 1),
    100,
  );

  const qb =
    this.attendanceLocationRepo
      .createQueryBuilder('location');

  if (String(query.showHidden) === 'true') {
    qb.andWhere('location.isHidden = :isHidden', {
      isHidden: true,
    });
  } else {
    qb.andWhere('location.isHidden = :isHidden', {
      isHidden: false,
    });
  }

  if (
    query.isActive !== undefined &&
    query.isActive !== ''
  ) {
    qb.andWhere('location.isActive = :isActive', {
      isActive:
        String(query.isActive) === 'true',
    });
  }

  if (query.branchName) {
    qb.andWhere(
      'LOWER(location.branchName) = LOWER(:branchName)',
      {
        branchName: String(
          query.branchName,
        ).trim(),
      },
    );
  }

  if (query.search) {
    qb.andWhere(
      `(
        LOWER(location.name) LIKE LOWER(:search)
        OR LOWER(COALESCE(location.address, '')) LIKE LOWER(:search)
        OR LOWER(COALESCE(location.branchName, '')) LIKE LOWER(:search)
      )`,
      {
        search: `%${String(query.search).trim()}%`,
      },
    );
  }

  qb.orderBy('location.isActive', 'DESC')
    .addOrderBy('location.name', 'ASC')
    .skip((page - 1) * limit)
    .take(limit);

  const [data, total] =
    await qb.getManyAndCount();

  return {
    data,
    total,
    page,
    limit,
    totalPages:
      Math.ceil(total / limit) || 1,
  };
}

async getAttendanceLocation(id: number) {
  const location =
    await this.attendanceLocationRepo.findOne({
      where: {
        id: Number(id),
      },
    });

  if (!location) {
    throw new NotFoundException(
      'Attendance location not found',
    );
  }

  return location;
}

async updateAttendanceLocation(
  id: number,
  body: any,
) {
  const location =
    await this.getAttendanceLocation(id);

  if (body.name !== undefined) {
    const name = String(body.name || '').trim();

    if (!name) {
      throw new BadRequestException(
        'Location name is required',
      );
    }

    const duplicate =
      await this.attendanceLocationRepo
        .createQueryBuilder('location')
        .where(
          'LOWER(location.name) = LOWER(:name)',
          {
            name,
          },
        )
        .andWhere(
          'location.id != :locationId',
          {
            locationId: location.id,
          },
        )
        .andWhere(
          'location.isHidden = :isHidden',
          {
            isHidden: false,
          },
        )
        .getOne();

    if (duplicate) {
      throw new BadRequestException(
        'Another active attendance location with this name already exists',
      );
    }

    location.name = name;
  }

  if (body.latitude !== undefined) {
    const latitude = Number(body.latitude);

    if (
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90
    ) {
      throw new BadRequestException(
        'Latitude must be between -90 and 90',
      );
    }

    location.latitude = latitude;
  }

  if (body.longitude !== undefined) {
    const longitude = Number(
      body.longitude,
    );

    if (
      !Number.isFinite(longitude) ||
      longitude < -180 ||
      longitude > 180
    ) {
      throw new BadRequestException(
        'Longitude must be between -180 and 180',
      );
    }

    location.longitude = longitude;
  }

  if (
    body.allowedRadiusMeters !== undefined
  ) {
    const allowedRadiusMeters = Number(
      body.allowedRadiusMeters,
    );

    if (
      !Number.isFinite(
        allowedRadiusMeters,
      ) ||
      allowedRadiusMeters < 10 ||
      allowedRadiusMeters > 10000
    ) {
      throw new BadRequestException(
        'Allowed radius must be between 10 and 10000 metres',
      );
    }

    location.allowedRadiusMeters =
      Math.round(allowedRadiusMeters);
  }

  if (body.address !== undefined) {
    location.address = String(
      body.address || '',
    ).trim();
  }

  if (body.branchName !== undefined) {
    location.branchName = String(
      body.branchName || '',
    ).trim();
  }

  if (body.isActive !== undefined) {
    location.isActive = Boolean(
      body.isActive,
    );
  }

  return this.attendanceLocationRepo.save(
    location,
  );
}

async hideAttendanceLocation(
  id: number,
) {
  const location =
    await this.getAttendanceLocation(id);

  location.isHidden = true;
  location.isActive = false;

  await this.attendanceLocationRepo.save(
    location,
  );

  return {
    message:
      'Attendance location hidden successfully',
  };
}

async restoreAttendanceLocation(
  id: number,
) {
  const location =
    await this.getAttendanceLocation(id);

  location.isHidden = false;
  location.isActive = true;

  await this.attendanceLocationRepo.save(
    location,
  );

  return {
    message:
      'Attendance location restored successfully',
  };
}

async getActiveAttendanceLocations() {
  return this.attendanceLocationRepo.find({
    where: {
      isActive: true,
      isHidden: false,
    },
    order: {
      name: 'ASC',
    },
  });
}

private parseAttendanceLocationRule(
  value: any,
): StaffAttendanceLocationRule {
  if (
    value ===
      StaffAttendanceLocationRule.ANYWHERE_ALLOWED ||
    value ===
      StaffAttendanceLocationRule.OFFICE_LOCATION_REQUIRED
  ) {
    return value;
  }

  throw new BadRequestException(
    'Attendance rule must be ANYWHERE_ALLOWED or OFFICE_LOCATION_REQUIRED',
  );
}

private async validateAttendancePolicyLocation(
  rule: StaffAttendanceLocationRule,
  locationId: any,
  punchLabel: string,
) {
  if (
    rule ===
    StaffAttendanceLocationRule.ANYWHERE_ALLOWED
  ) {
    return null;
  }

  const numericLocationId = Number(locationId);

  if (
    !Number.isInteger(numericLocationId) ||
    numericLocationId <= 0
  ) {
    throw new BadRequestException(
      `${punchLabel} location is required when office location is mandatory`,
    );
  }

  const location =
    await this.attendanceLocationRepo.findOne({
      where: {
        id: numericLocationId,
        isActive: true,
        isHidden: false,
      },
    });

  if (!location) {
    throw new BadRequestException(
      `${punchLabel} attendance location is invalid or inactive`,
    );
  }

  return location;
}

private parseAttendanceOverrideDate(
  value: any,
): string {
  const attendanceDate = String(
    value || '',
  ).trim();

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(
      attendanceDate,
    )
  ) {
    throw new BadRequestException(
      'Attendance date must be in YYYY-MM-DD format',
    );
  }

  const parsedDate = new Date(
    `${attendanceDate}T00:00:00.000Z`,
  );

  if (
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate
      .toISOString()
      .slice(0, 10) !== attendanceDate
  ) {
    throw new BadRequestException(
      'Invalid attendance date',
    );
  }

  return attendanceDate;
}

private parseOptionalAttendanceLocationRule(
  value: any,
): StaffAttendanceLocationRule | null {
  if (
    value === undefined ||
    value === null ||
    value === ''
  ) {
    return null;
  }

  return this.parseAttendanceLocationRule(
    value,
  );
}

async saveStaffAttendanceOverride(
  body: any,
  user: any,
) {
  const staffId = Number(body.staffId);

  if (
    !Number.isInteger(staffId) ||
    staffId <= 0
  ) {
    throw new BadRequestException(
      'Valid staff is required',
    );
  }

  const attendanceDate =
    this.parseAttendanceOverrideDate(
      body.attendanceDate,
    );

  const staff = await this.staffRepo.findOne({
    where: {
      id: staffId,
      isHidden: false,
    },
  });

  if (!staff) {
    throw new NotFoundException(
      'Staff not found',
    );
  }

  const punchInRule =
    this.parseOptionalAttendanceLocationRule(
      body.punchInRule,
    );

  const punchOutRule =
    this.parseOptionalAttendanceLocationRule(
      body.punchOutRule,
    );

  if (
    punchInRule === null &&
    punchOutRule === null
  ) {
    throw new BadRequestException(
      'At least one punch rule must be selected for the override',
    );
  }

  const punchInLocation =
    punchInRule === null
      ? null
      : await this.validateAttendancePolicyLocation(
          punchInRule,
          body.punchInLocationId,
          'Punch in',
        );

  const punchOutLocation =
    punchOutRule === null
      ? null
      : await this.validateAttendancePolicyLocation(
          punchOutRule,
          body.punchOutLocationId,
          'Punch out',
        );

  let override =
    await this.attendanceOverrideRepo.findOne({
      where: {
        staffId: staff.id,
        attendanceDate,
      },
    });

  if (!override) {
    override =
      this.attendanceOverrideRepo.create({
        staffId: staff.id,
        staffName: staff.fullName || '',
        attendanceDate,
        createdBy: user?.id || null,
        createdByName: user?.name || '',
      });
  }

  override.staffName =
    staff.fullName || '';

  override.punchInRule =
    punchInRule;

  override.punchInLocationId =
    punchInLocation?.id || null;

  override.punchOutRule =
    punchOutRule;

  override.punchOutLocationId =
    punchOutLocation?.id || null;

  override.reason = String(
    body.reason || '',
  ).trim();

  override.isActive =
    body.isActive === undefined
      ? true
      : Boolean(body.isActive);

  override.updatedBy =
    user?.id || null;

  override.updatedByName =
    user?.name || '';

  return this.attendanceOverrideRepo.save(
    override,
  );
}

async listStaffAttendanceOverrides(
  query: any,
) {
  const page = Math.max(
    Number(query.page || 1),
    1,
  );

  const limit = Math.min(
    Math.max(Number(query.limit || 20), 1),
    100,
  );

  const qb =
    this.attendanceOverrideRepo
      .createQueryBuilder('override');

  if (query.staffId) {
    qb.andWhere(
      'override.staffId = :staffId',
      {
        staffId: Number(query.staffId),
      },
    );
  }

  if (query.attendanceDate) {
    qb.andWhere(
      'override.attendanceDate = :attendanceDate',
      {
        attendanceDate:
          this.parseAttendanceOverrideDate(
            query.attendanceDate,
          ),
      },
    );
  }

  if (query.dateFrom) {
    qb.andWhere(
      'override.attendanceDate >= :dateFrom',
      {
        dateFrom:
          this.parseAttendanceOverrideDate(
            query.dateFrom,
          ),
      },
    );
  }

  if (query.dateTo) {
    qb.andWhere(
      'override.attendanceDate <= :dateTo',
      {
        dateTo:
          this.parseAttendanceOverrideDate(
            query.dateTo,
          ),
      },
    );
  }

  if (
    query.isActive !== undefined &&
    query.isActive !== ''
  ) {
    qb.andWhere(
      'override.isActive = :isActive',
      {
        isActive:
          String(query.isActive) === 'true',
      },
    );
  }

  if (query.search) {
    qb.andWhere(
      `(
        LOWER(COALESCE(override.staffName, ''))
        LIKE LOWER(:search)
        OR LOWER(COALESCE(override.reason, ''))
        LIKE LOWER(:search)
      )`,
      {
        search: `%${String(
          query.search,
        ).trim()}%`,
      },
    );
  }

  qb.orderBy(
    'override.attendanceDate',
    'DESC',
  )
    .addOrderBy(
      'override.staffName',
      'ASC',
    )
    .skip((page - 1) * limit)
    .take(limit);

  const [data, total] =
    await qb.getManyAndCount();

  const locationIds = Array.from(
    new Set(
      data
        .flatMap((item) => [
          item.punchInLocationId,
          item.punchOutLocationId,
        ])
        .filter(
          (value): value is number =>
            Number(value) > 0,
        ),
    ),
  );

  const locations =
    locationIds.length > 0
      ? await this.attendanceLocationRepo
          .createQueryBuilder('location')
          .where(
            'location.id IN (:...locationIds)',
            {
              locationIds,
            },
          )
          .getMany()
      : [];

  const locationMap = new Map(
    locations.map((location) => [
      Number(location.id),
      location,
    ]),
  );

  return {
    data: data.map((override) => ({
      ...override,
      punchInLocation:
        override.punchInLocationId
          ? locationMap.get(
              Number(
                override.punchInLocationId,
              ),
            ) || null
          : null,
      punchOutLocation:
        override.punchOutLocationId
          ? locationMap.get(
              Number(
                override.punchOutLocationId,
              ),
            ) || null
          : null,
    })),
    total,
    page,
    limit,
    totalPages:
      Math.ceil(total / limit) || 1,
  };
}

async getStaffAttendanceOverride(
  id: number,
) {
  const override =
    await this.attendanceOverrideRepo.findOne({
      where: {
        id: Number(id),
      },
    });

  if (!override) {
    throw new NotFoundException(
      'Attendance override not found',
    );
  }

  const punchInLocation =
    override.punchInLocationId
      ? await this.attendanceLocationRepo.findOne({
          where: {
            id: Number(
              override.punchInLocationId,
            ),
          },
        })
      : null;

  const punchOutLocation =
    override.punchOutLocationId
      ? await this.attendanceLocationRepo.findOne({
          where: {
            id: Number(
              override.punchOutLocationId,
            ),
          },
        })
      : null;

  return {
    ...override,
    punchInLocation,
    punchOutLocation,
  };
}

async setStaffAttendanceOverrideActive(
  id: number,
  isActive: boolean,
  user: any,
) {
  const override =
    await this.attendanceOverrideRepo.findOne({
      where: {
        id: Number(id),
      },
    });

  if (!override) {
    throw new NotFoundException(
      'Attendance override not found',
    );
  }

  override.isActive =
    Boolean(isActive);

  override.updatedBy =
    user?.id || null;

  override.updatedByName =
    user?.name || '';

  return this.attendanceOverrideRepo.save(
    override,
  );
}

async saveStaffAttendancePolicy(
  body: any,
  user: any,
) {
  const staffId = Number(body.staffId);

  if (
    !Number.isInteger(staffId) ||
    staffId <= 0
  ) {
    throw new BadRequestException(
      'Valid staff is required',
    );
  }

  const staff = await this.staffRepo.findOne({
    where: {
      id: staffId,
      isHidden: false,
    },
  });

  if (!staff) {
    throw new NotFoundException(
      'Staff not found',
    );
  }

  const punchInRule =
    this.parseAttendanceLocationRule(
      body.punchInRule,
    );

  const punchOutRule =
    this.parseAttendanceLocationRule(
      body.punchOutRule,
    );

  const punchInLocation =
    await this.validateAttendancePolicyLocation(
      punchInRule,
      body.punchInLocationId,
      'Punch in',
    );

  const punchOutLocation =
    await this.validateAttendancePolicyLocation(
      punchOutRule,
      body.punchOutLocationId,
      'Punch out',
    );

  let policy =
    await this.attendancePolicyRepo.findOne({
      where: {
        staffId: staff.id,
      },
    });

  if (!policy) {
    policy = this.attendancePolicyRepo.create({
      staffId: staff.id,
      staffName: staff.fullName || '',
      createdBy: user?.id || null,
      createdByName: user?.name || '',
    });
  }

  policy.staffName = staff.fullName || '';

  policy.punchInRule = punchInRule;
  policy.punchInLocationId =
    punchInLocation?.id || null;

  policy.punchOutRule = punchOutRule;
  policy.punchOutLocationId =
    punchOutLocation?.id || null;

  policy.isActive =
    body.isActive === undefined
      ? true
      : Boolean(body.isActive);

  policy.updatedBy = user?.id || null;
  policy.updatedByName = user?.name || '';

  return this.attendancePolicyRepo.save(
    policy,
  );
}

async listStaffAttendancePolicies(
  query: any,
) {
  const page = Math.max(
    Number(query.page || 1),
    1,
  );

  const limit = Math.min(
    Math.max(Number(query.limit || 20), 1),
    100,
  );

  const qb =
    this.attendancePolicyRepo
      .createQueryBuilder('policy');

  if (
    query.isActive !== undefined &&
    query.isActive !== ''
  ) {
    qb.andWhere(
      'policy.isActive = :isActive',
      {
        isActive:
          String(query.isActive) === 'true',
      },
    );
  }

  if (query.staffId) {
    qb.andWhere(
      'policy.staffId = :staffId',
      {
        staffId: Number(query.staffId),
      },
    );
  }

  if (query.search) {
    qb.andWhere(
      `(
        LOWER(COALESCE(policy.staffName, ''))
        LIKE LOWER(:search)
      )`,
      {
        search: `%${String(
          query.search,
        ).trim()}%`,
      },
    );
  }

  qb.orderBy('policy.staffName', 'ASC')
    .skip((page - 1) * limit)
    .take(limit);

  const [data, total] =
    await qb.getManyAndCount();

  const locationIds = Array.from(
    new Set(
      data
        .flatMap((item) => [
          item.punchInLocationId,
          item.punchOutLocationId,
        ])
        .filter(
          (value): value is number =>
            Number(value) > 0,
        ),
    ),
  );

  const locations =
    locationIds.length > 0
      ? await this.attendanceLocationRepo
          .createQueryBuilder('location')
          .where(
            'location.id IN (:...locationIds)',
            {
              locationIds,
            },
          )
          .getMany()
      : [];

  const locationMap = new Map(
    locations.map((location) => [
      Number(location.id),
      location,
    ]),
  );

  return {
    data: data.map((policy) => ({
      ...policy,
      punchInLocation:
        policy.punchInLocationId
          ? locationMap.get(
              Number(
                policy.punchInLocationId,
              ),
            ) || null
          : null,
      punchOutLocation:
        policy.punchOutLocationId
          ? locationMap.get(
              Number(
                policy.punchOutLocationId,
              ),
            ) || null
          : null,
    })),
    total,
    page,
    limit,
    totalPages:
      Math.ceil(total / limit) || 1,
  };
}

async getStaffAttendancePolicy(
  staffId: number,
) {
  const staff = await this.staffRepo.findOne({
    where: {
      id: Number(staffId),
      isHidden: false,
    },
  });

  if (!staff) {
    throw new NotFoundException(
      'Staff not found',
    );
  }

  const policy =
    await this.attendancePolicyRepo.findOne({
      where: {
        staffId: staff.id,
      },
    });

  if (!policy) {
    return {
      staffId: staff.id,
      staffName: staff.fullName || '',
      punchInRule:
        StaffAttendanceLocationRule.ANYWHERE_ALLOWED,
      punchInLocationId: null,
      punchOutRule:
        StaffAttendanceLocationRule.ANYWHERE_ALLOWED,
      punchOutLocationId: null,
      isActive: true,
      isDefaultPolicy: true,
    };
  }

  const punchInLocation =
    policy.punchInLocationId
      ? await this.attendanceLocationRepo.findOne({
          where: {
            id: Number(
              policy.punchInLocationId,
            ),
          },
        })
      : null;

  const punchOutLocation =
    policy.punchOutLocationId
      ? await this.attendanceLocationRepo.findOne({
          where: {
            id: Number(
              policy.punchOutLocationId,
            ),
          },
        })
      : null;

  return {
    ...policy,
    punchInLocation,
    punchOutLocation,
    isDefaultPolicy: false,
  };
}

async setStaffAttendancePolicyActive(
  staffId: number,
  isActive: boolean,
  user: any,
) {
  const policy =
    await this.attendancePolicyRepo.findOne({
      where: {
        staffId: Number(staffId),
      },
    });

  if (!policy) {
    throw new NotFoundException(
      'Staff attendance policy not found',
    );
  }

  policy.isActive = Boolean(isActive);
  policy.updatedBy = user?.id || null;
  policy.updatedByName = user?.name || '';

  return this.attendancePolicyRepo.save(
    policy,
  );
}

private calculateDistanceMeters(
  latitude1: number,
  longitude1: number,
  latitude2: number,
  longitude2: number,
): number {
  const earthRadiusMeters = 6371000;

  const toRadians = (value: number) =>
    (value * Math.PI) / 180;

  const latitudeDifference = toRadians(
    latitude2 - latitude1,
  );

  const longitudeDifference = toRadians(
    longitude2 - longitude1,
  );

  const firstLatitudeRadians =
    toRadians(latitude1);

  const secondLatitudeRadians =
    toRadians(latitude2);

  const haversineValue =
    Math.sin(latitudeDifference / 2) ** 2 +
    Math.cos(firstLatitudeRadians) *
      Math.cos(secondLatitudeRadians) *
      Math.sin(
        longitudeDifference / 2,
      ) **
        2;

  const angularDistance =
    2 *
    Math.atan2(
      Math.sqrt(haversineValue),
      Math.sqrt(1 - haversineValue),
    );

  return Math.round(
    earthRadiusMeters * angularDistance,
  );
}

private validateAttendanceCoordinates(
  latitudeValue: any,
  longitudeValue: any,
) {
  const latitude = Number(latitudeValue);
  const longitude = Number(longitudeValue);

  if (
    !Number.isFinite(latitude) ||
    latitude < -90 ||
    latitude > 90
  ) {
    throw new BadRequestException(
      'Valid current latitude is required',
    );
  }

  if (
    !Number.isFinite(longitude) ||
    longitude < -180 ||
    longitude > 180
  ) {
    throw new BadRequestException(
      'Valid current longitude is required',
    );
  }

  return {
    latitude,
    longitude,
  };
}

private async resolveEffectiveAttendanceRule(
  staffId: number,
  attendanceDate: string,
  punchType: 'PUNCH_IN' | 'PUNCH_OUT',
) {
  const activeOverride =
    await this.attendanceOverrideRepo.findOne({
      where: {
        staffId: Number(staffId),
        attendanceDate,
        isActive: true,
      },
    });

  const activePolicy =
    await this.attendancePolicyRepo.findOne({
      where: {
        staffId: Number(staffId),
        isActive: true,
      },
    });

  let rule =
    StaffAttendanceLocationRule.ANYWHERE_ALLOWED;

  let locationId: number | null = null;

  let source:
    | 'DEFAULT'
    | 'PERMANENT_POLICY'
    | 'DATE_OVERRIDE' = 'DEFAULT';

  if (punchType === 'PUNCH_IN') {
    if (activePolicy) {
      rule =
        activePolicy.punchInRule ||
        StaffAttendanceLocationRule.ANYWHERE_ALLOWED;

      locationId =
        activePolicy.punchInLocationId ||
        null;

      source = 'PERMANENT_POLICY';
    }

    if (
      activeOverride &&
      activeOverride.punchInRule !== null
    ) {
      rule = activeOverride.punchInRule;

      locationId =
        activeOverride.punchInLocationId ||
        null;

      source = 'DATE_OVERRIDE';
    }
  } else {
    if (activePolicy) {
      rule =
        activePolicy.punchOutRule ||
        StaffAttendanceLocationRule.ANYWHERE_ALLOWED;

      locationId =
        activePolicy.punchOutLocationId ||
        null;

      source = 'PERMANENT_POLICY';
    }

    if (
      activeOverride &&
      activeOverride.punchOutRule !== null
    ) {
      rule = activeOverride.punchOutRule;

      locationId =
        activeOverride.punchOutLocationId ||
        null;

      source = 'DATE_OVERRIDE';
    }
  }

  if (
    rule ===
    StaffAttendanceLocationRule.ANYWHERE_ALLOWED
  ) {
    return {
      rule,
      locationId: null,
      location: null,
      source,
      overrideReason:
        source === 'DATE_OVERRIDE'
          ? activeOverride?.reason || ''
          : '',
    };
  }

  if (!locationId) {
    throw new BadRequestException(
      `${punchType === 'PUNCH_IN' ? 'Punch in' : 'Punch out'} office location is not configured correctly`,
    );
  }

  const location =
    await this.attendanceLocationRepo.findOne({
      where: {
        id: Number(locationId),
        isActive: true,
        isHidden: false,
      },
    });

  if (!location) {
    throw new BadRequestException(
      `${punchType === 'PUNCH_IN' ? 'Punch in' : 'Punch out'} office location is inactive or unavailable`,
    );
  }

  return {
    rule,
    locationId: location.id,
    location,
    source,
    overrideReason:
      source === 'DATE_OVERRIDE'
        ? activeOverride?.reason || ''
        : '',
  };
}

private async evaluateAttendanceLocation(
  staffId: number,
  attendanceDate: string,
  punchType: 'PUNCH_IN' | 'PUNCH_OUT',
  latitudeValue: any,
  longitudeValue: any,
) {
  const {
    latitude,
    longitude,
  } = this.validateAttendanceCoordinates(
    latitudeValue,
    longitudeValue,
  );

  const effectiveRule =
    await this.resolveEffectiveAttendanceRule(
      staffId,
      attendanceDate,
      punchType,
    );

  if (
    effectiveRule.rule ===
    StaffAttendanceLocationRule.ANYWHERE_ALLOWED
  ) {
    return {
      allowed: true,
      latitude,
      longitude,
      rule: effectiveRule.rule,
      ruleSource: effectiveRule.source,
      location: null,
      distanceMeters: null,
      allowedRadiusMeters: null,
      overrideReason:
        effectiveRule.overrideReason,
    };
  }

  const location = effectiveRule.location;

  if (!location) {
    throw new BadRequestException(
      'Required attendance location could not be resolved',
    );
  }

  const distanceMeters =
    this.calculateDistanceMeters(
      latitude,
      longitude,
      Number(location.latitude),
      Number(location.longitude),
    );

  const allowedRadiusMeters = Number(
    location.allowedRadiusMeters,
  );

  return {
    allowed:
      distanceMeters <= allowedRadiusMeters,
    latitude,
    longitude,
    rule: effectiveRule.rule,
    ruleSource: effectiveRule.source,
    location,
    distanceMeters,
    allowedRadiusMeters,
    overrideReason:
      effectiveRule.overrideReason,
  };
}

private parseAttendanceExceptionPunchType(
  value: any,
): StaffAttendanceExceptionPunchType {
  if (
    value ===
      StaffAttendanceExceptionPunchType.PUNCH_IN ||
    value ===
      StaffAttendanceExceptionPunchType.PUNCH_OUT
  ) {
    return value;
  }

  throw new BadRequestException(
    'Punch type must be PUNCH_IN or PUNCH_OUT',
  );
}

private parseAttendanceExceptionAttemptedAt(
  value: any,
): Date {
  const attemptedAt = new Date(value);

  if (Number.isNaN(attemptedAt.getTime())) {
    throw new BadRequestException(
      'Valid attempted attendance time is required',
    );
  }

  const now = new Date();

  const differenceMilliseconds =
    now.getTime() - attemptedAt.getTime();

  const maximumAgeMilliseconds =
    15 * 60 * 1000;

  const maximumFutureDifferenceMilliseconds =
    60 * 1000;

  if (
    differenceMilliseconds >
    maximumAgeMilliseconds
  ) {
    throw new BadRequestException(
      'Attendance exception request must be submitted within 15 minutes of the failed punch attempt',
    );
  }

  if (
    differenceMilliseconds <
    -maximumFutureDifferenceMilliseconds
  ) {
    throw new BadRequestException(
      'Attempted attendance time cannot be in the future',
    );
  }

  return attemptedAt;
}

async createAttendanceExceptionRequest(
  body: any,
  user: any,
) {
  const linkedStaff =
    await this.getMyStaffProfile(user);

  const staff = await this.staffRepo.findOne({
    where: {
      id: Number(linkedStaff.id),
      isHidden: false,
    },
  });

  if (!staff) {
    throw new NotFoundException(
      'Staff not found',
    );
  }

  const attendanceDate =
    this.parseAttendanceOverrideDate(
      body.attendanceDate ||
        this.getTodayDate(),
    );

  const punchType =
    this.parseAttendanceExceptionPunchType(
      body.punchType,
    );

  const attemptedAt =
    this.parseAttendanceExceptionAttemptedAt(
      body.attemptedAt,
    );

  const employeeReason = String(
    body.employeeReason || '',
  ).trim();

  if (!employeeReason) {
    throw new BadRequestException(
      'Reason for attendance exception is required',
    );
  }

  if (employeeReason.length > 2000) {
    throw new BadRequestException(
      'Exception reason cannot exceed 2000 characters',
    );
  }

  const locationEvaluation =
    await this.evaluateAttendanceLocation(
      staff.id,
      attendanceDate,
      punchType,
      body.latitude,
      body.longitude,
    );

  if (
    locationEvaluation.rule ===
    StaffAttendanceLocationRule.ANYWHERE_ALLOWED
  ) {
    throw new BadRequestException(
      'An attendance exception is not required because attendance is allowed from any location',
    );
  }

  if (locationEvaluation.allowed) {
    throw new BadRequestException(
      'You are currently within the approved attendance radius. Please punch attendance normally',
    );
  }

  const attendance =
    await this.attendanceRepo.findOne({
      where: {
        staffId: staff.id,
        attendanceDate,
      },
    });

  if (
    punchType ===
    StaffAttendanceExceptionPunchType.PUNCH_IN
  ) {
    if (attendance?.punchInTime) {
      throw new BadRequestException(
        'Punch in attendance has already been recorded',
      );
    }
  }

  if (
    punchType ===
    StaffAttendanceExceptionPunchType.PUNCH_OUT
  ) {
    if (
      !attendance ||
      !attendance.punchInTime
    ) {
      throw new BadRequestException(
        'Punch in is required before requesting a punch out exception',
      );
    }

    if (attendance.punchOutTime) {
      throw new BadRequestException(
        'Punch out attendance has already been recorded',
      );
    }
  }

  const existingPendingRequest =
    await this.attendanceExceptionRepo.findOne({
      where: {
        staffId: staff.id,
        attendanceDate,
        punchType,
        status:
          StaffAttendanceExceptionStatus.PENDING,
      },
    });

  if (existingPendingRequest) {
    throw new BadRequestException(
      'A pending exception request already exists for this attendance punch',
    );
  }

  const exceptionRequest =
    this.attendanceExceptionRepo.create({
      staffId: staff.id,
      staffName: staff.fullName || '',
      employeeCode:
        staff.employeeCode || '',
      attendanceDate,
      punchType,
      attemptedAt,
      latitude: String(
        locationEvaluation.latitude,
      ),
      longitude: String(
        locationEvaluation.longitude,
      ),
      gpsAddress: String(
        body.gpsAddress || '',
      ).trim(),
      photoUrl: String(
        body.photoUrl || '',
      ).trim(),
      attendanceLocationId:
        Number(
          locationEvaluation.location?.id,
        ),
      attendanceLocationName:
        locationEvaluation.location?.name ||
        '',
      distanceMeters: Number(
        locationEvaluation.distanceMeters ||
          0,
      ),
      allowedRadiusMeters: Number(
        locationEvaluation.allowedRadiusMeters ||
          0,
      ),
      employeeReason,
      status:
        StaffAttendanceExceptionStatus.PENDING,
    });

  return this.attendanceExceptionRepo.save(
    exceptionRequest,
  );
}

async listMyAttendanceExceptionRequests(
  query: any,
  user: any,
) {
  const linkedStaff =
    await this.getMyStaffProfile(user);

  const page = Math.max(
    Number(query.page || 1),
    1,
  );

  const limit = Math.min(
    Math.max(Number(query.limit || 20), 1),
    100,
  );

  const qb =
    this.attendanceExceptionRepo
      .createQueryBuilder('request')
      .where(
        'request.staffId = :staffId',
        {
          staffId: Number(
            linkedStaff.id,
          ),
        },
      );

  if (query.status) {
    if (
      !Object.values(
        StaffAttendanceExceptionStatus,
      ).includes(query.status)
    ) {
      throw new BadRequestException(
        'Invalid exception request status',
      );
    }

    qb.andWhere(
      'request.status = :status',
      {
        status: query.status,
      },
    );
  }

  if (query.punchType) {
    const punchType =
      this.parseAttendanceExceptionPunchType(
        query.punchType,
      );

    qb.andWhere(
      'request.punchType = :punchType',
      {
        punchType,
      },
    );
  }

  if (query.dateFrom) {
    qb.andWhere(
      'request.attendanceDate >= :dateFrom',
      {
        dateFrom:
          this.parseAttendanceOverrideDate(
            query.dateFrom,
          ),
      },
    );
  }

  if (query.dateTo) {
    qb.andWhere(
      'request.attendanceDate <= :dateTo',
      {
        dateTo:
          this.parseAttendanceOverrideDate(
            query.dateTo,
          ),
      },
    );
  }

  qb.orderBy('request.createdAt', 'DESC')
    .skip((page - 1) * limit)
    .take(limit);

  const [data, total] =
    await qb.getManyAndCount();

  return {
    data,
    total,
    page,
    limit,
    totalPages:
      Math.ceil(total / limit) || 1,
  };
}

async listAttendanceExceptionRequests(
  query: any,
) {
  const page = Math.max(
    Number(query.page || 1),
    1,
  );

  const limit = Math.min(
    Math.max(Number(query.limit || 20), 1),
    100,
  );

  const qb =
    this.attendanceExceptionRepo
      .createQueryBuilder('request');

  if (query.staffId) {
    const staffId = Number(query.staffId);

    if (
      !Number.isInteger(staffId) ||
      staffId <= 0
    ) {
      throw new BadRequestException(
        'Invalid staff filter',
      );
    }

    qb.andWhere(
      'request.staffId = :staffId',
      {
        staffId,
      },
    );
  }

  if (query.status) {
    if (
      !Object.values(
        StaffAttendanceExceptionStatus,
      ).includes(query.status)
    ) {
      throw new BadRequestException(
        'Invalid exception request status',
      );
    }

    qb.andWhere(
      'request.status = :status',
      {
        status: query.status,
      },
    );
  }

  if (query.punchType) {
    const punchType =
      this.parseAttendanceExceptionPunchType(
        query.punchType,
      );

    qb.andWhere(
      'request.punchType = :punchType',
      {
        punchType,
      },
    );
  }

  if (query.attendanceDate) {
    qb.andWhere(
      'request.attendanceDate = :attendanceDate',
      {
        attendanceDate:
          this.parseAttendanceOverrideDate(
            query.attendanceDate,
          ),
      },
    );
  }

  if (query.dateFrom) {
    qb.andWhere(
      'request.attendanceDate >= :dateFrom',
      {
        dateFrom:
          this.parseAttendanceOverrideDate(
            query.dateFrom,
          ),
      },
    );
  }

  if (query.dateTo) {
    qb.andWhere(
      'request.attendanceDate <= :dateTo',
      {
        dateTo:
          this.parseAttendanceOverrideDate(
            query.dateTo,
          ),
      },
    );
  }

  if (query.search) {
    qb.andWhere(
      `(
        LOWER(COALESCE(request.staffName, ''))
        LIKE LOWER(:search)
        OR LOWER(COALESCE(request.employeeCode, ''))
        LIKE LOWER(:search)
        OR LOWER(COALESCE(request.employeeReason, ''))
        LIKE LOWER(:search)
      )`,
      {
        search: `%${String(
          query.search,
        ).trim()}%`,
      },
    );
  }

  qb.orderBy(
    `CASE
      WHEN request.status = 'PENDING' THEN 0
      ELSE 1
    END`,
    'ASC',
  )
    .addOrderBy(
      'request.createdAt',
      'DESC',
    )
    .skip((page - 1) * limit)
    .take(limit);

  const [data, total] =
    await qb.getManyAndCount();

  return {
    data,
    total,
    page,
    limit,
    totalPages:
      Math.ceil(total / limit) || 1,
  };
}

async getAttendanceExceptionRequest(
  id: number,
) {
  const request =
    await this.attendanceExceptionRepo.findOne({
      where: {
        id: Number(id),
      },
    });

  if (!request) {
    throw new NotFoundException(
      'Attendance exception request not found',
    );
  }

  return request;
}

async cancelMyAttendanceExceptionRequest(
  id: number,
  user: any,
) {
  const linkedStaff =
    await this.getMyStaffProfile(user);

  const request =
    await this.attendanceExceptionRepo.findOne({
      where: {
        id: Number(id),
        staffId: Number(linkedStaff.id),
      },
    });

  if (!request) {
    throw new NotFoundException(
      'Attendance exception request not found',
    );
  }

  if (
    request.status !==
    StaffAttendanceExceptionStatus.PENDING
  ) {
    throw new BadRequestException(
      'Only a pending exception request can be cancelled',
    );
  }

  request.status =
    StaffAttendanceExceptionStatus.CANCELLED;

  return this.attendanceExceptionRepo.save(
    request,
  );
}

async reviewAttendanceExceptionRequest(
  id: number,
  body: any,
  user: any,
) {
  const requestedStatus = String(
    body.status || '',
  ).trim();

  if (
    requestedStatus !==
      StaffAttendanceExceptionStatus.APPROVED &&
    requestedStatus !==
      StaffAttendanceExceptionStatus.REJECTED
  ) {
    throw new BadRequestException(
      'Status must be APPROVED or REJECTED',
    );
  }

  const reviewerId = Number(user?.id);

  if (
    !Number.isInteger(reviewerId) ||
    reviewerId <= 0
  ) {
    throw new BadRequestException(
      'Valid reviewer is required',
    );
  }

  const approvalRemarks = String(
    body.approvalRemarks || '',
  ).trim();

  return this.attendanceExceptionRepo.manager.transaction(
    async (manager) => {
      const exceptionRepository =
        manager.getRepository(
          StaffAttendanceException,
        );

      const attendanceRepository =
        manager.getRepository(
          StaffAttendance,
        );

      const request =
        await exceptionRepository.findOne({
          where: {
            id: Number(id),
          },
          lock: {
            mode: 'pessimistic_write',
          },
        });

      if (!request) {
        throw new NotFoundException(
          'Attendance exception request not found',
        );
      }

      if (
        request.status !==
        StaffAttendanceExceptionStatus.PENDING
      ) {
        throw new BadRequestException(
          'This attendance exception request has already been reviewed',
        );
      }

      request.reviewedBy = reviewerId;
      request.reviewedByName =
        user?.name || '';
      request.reviewedAt = new Date();
      request.approvalRemarks =
        approvalRemarks;

      if (
        requestedStatus ===
        StaffAttendanceExceptionStatus.REJECTED
      ) {
        request.status =
          StaffAttendanceExceptionStatus.REJECTED;

        return exceptionRepository.save(
          request,
        );
      }

      let attendance =
        await attendanceRepository.findOne({
          where: {
            staffId: request.staffId,
            attendanceDate:
              request.attendanceDate,
          },
          lock: {
            mode: 'pessimistic_write',
          },
        });

      if (
        request.punchType ===
        StaffAttendanceExceptionPunchType.PUNCH_IN
      ) {
        if (attendance?.punchInTime) {
          throw new BadRequestException(
            'Punch in attendance has already been recorded for this employee',
          );
        }

        if (!attendance) {
          attendance =
            attendanceRepository.create({
              staffId: request.staffId,
              staffName:
                request.staffName || '',
              employeeCode:
                request.employeeCode || '',
              attendanceDate:
                request.attendanceDate,
            });
        }

        attendance.punchInTime =
          new Date(request.attemptedAt);

        attendance.punchInLatitude =
          request.latitude || '';

        attendance.punchInLongitude =
          request.longitude || '';

        attendance.punchInGpsAddress =
          request.gpsAddress || '';

        attendance.punchInPhotoUrl =
          request.photoUrl || '';

        attendance.status =
          'PRESENT' as any;

        attendance.remarks =
          approvalRemarks
            ? `Attendance exception approved: ${approvalRemarks}`
            : 'Attendance exception approved';

        attendance.createdBy =
          reviewerId;

        attendance.createdByName =
          user?.name || '';
      } else {
        if (
          !attendance ||
          !attendance.punchInTime
        ) {
          throw new BadRequestException(
            'Punch in attendance must exist before approving a punch out exception',
          );
        }

        if (attendance.punchOutTime) {
          throw new BadRequestException(
            'Punch out attendance has already been recorded for this employee',
          );
        }

        const attemptedPunchOutTime =
          new Date(request.attemptedAt);

        if (
          attemptedPunchOutTime.getTime() <=
          new Date(
            attendance.punchInTime,
          ).getTime()
        ) {
          throw new BadRequestException(
            'Punch out attempt time must be after punch in time',
          );
        }

        attendance.punchOutTime =
          attemptedPunchOutTime;

        attendance.punchOutLatitude =
          request.latitude || '';

        attendance.punchOutLongitude =
          request.longitude || '';

        attendance.punchOutGpsAddress =
          request.gpsAddress || '';

        attendance.punchOutPhotoUrl =
          request.photoUrl || '';

        attendance.workingHours =
          this.calculateWorkingHours(
            attendance.punchInTime,
            attendance.punchOutTime,
          );

        attendance.remarks =
          approvalRemarks
            ? `Attendance exception approved: ${approvalRemarks}`
            : attendance.remarks ||
              'Attendance exception approved';

        if (
          attendance.workingHours > 0 &&
          attendance.workingHours < 4
        ) {
          attendance.status =
            'HALF_DAY' as any;
        }
      }

      const savedAttendance =
        await attendanceRepository.save(
          attendance,
        );

      request.status =
        StaffAttendanceExceptionStatus.APPROVED;

      request.createdAttendanceId =
        savedAttendance.id;

      return exceptionRepository.save(
        request,
      );
    },
  );
}

async getTodaysBirthdays() {
  /*
   * Resolve today's calendar date explicitly in IST.
   *
   * Do not use:
   * new Date().toISOString().slice(0, 10)
   *
   * because that uses UTC and can be one day behind
   * during the first 5 hours 30 minutes of an IST day.
   */
  const now = new Date();

  const istParts =
    new Intl.DateTimeFormat(
      'en-CA',
      {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      },
    ).formatToParts(now);

  const part = (type: string) =>
    istParts.find(
      (item) =>
        item.type === type,
    )?.value || '';

  const year =
    part('year');

  const month =
    part('month');

  const day =
    part('day');

  const today =
    `${year}-${month}-${day}`;

  const birthdays =
    await this.staffRepo
      .createQueryBuilder('staff')
      .where(
        'staff."isHidden" = false',
      )
      .andWhere(
        'staff."isActive" = true',
      )
      .andWhere(
        'staff."birthdayReminderEnabled" = true',
      )
      .andWhere(
        'staff."dateOfBirth" IS NOT NULL',
      )
      .andWhere(
        `
        EXTRACT(
          MONTH FROM staff."dateOfBirth"
        ) = :month
        `,
        {
          month:
            Number(month),
        },
      )
      .andWhere(
        `
        EXTRACT(
          DAY FROM staff."dateOfBirth"
        ) = :day
        `,
        {
          day:
            Number(day),
        },
      )
      .orderBy(
        'staff."fullName"',
        'ASC',
      )
      .getMany();

  return {
    date: today,

    birthdays:
      birthdays.map(
        (staff) => ({
          id:
            staff.id,

          fullName:
            staff.fullName,

          designation:
            staff.designation || '',

          department:
            staff.department || '',

          staffRole:
            staff.staffRole || '',

          photoUrl:
            staff.photoUrl || '',

          birthdayRemarks:
            staff.birthdayRemarks || '',
        }),
      ),
  };
}
}