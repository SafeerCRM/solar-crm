import {
  DealerManpowerHiringService,
} from './dealer-manpower-service.entity';

import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';

import { Dealer } from '../dealer/dealer.entity';

import {
  DealerManpowerRequirement,
  DealerManpowerModel,
  DealerManpowerRequirementStatus as Status,
  DealerManpowerRequirementSource,
} from './dealer-manpower-requirement.entity';

import {
  DealerManpowerRequirementHistory,
} from './dealer-manpower-requirement-history.entity';


import { User, UserRole } from '../users/user.entity';

import {
  DealerManpowerChange,
  DealerManpowerChangeType,
} from './dealer-manpower-change.entity';

@Injectable()
export class DealerManpowerService {
  constructor(
    @InjectRepository(DealerManpowerRequirement)
    private readonly requirementRepo:
      Repository<DealerManpowerRequirement>,

    @InjectRepository(DealerManpowerRequirementHistory)
    private readonly historyRepo:
      Repository<DealerManpowerRequirementHistory>,

    @InjectRepository(Dealer)
    private readonly dealerRepo: Repository<Dealer>,

    private readonly dataSource: DataSource,
  ) {}

  private text(value: any): string | null {
    return String(value ?? '').trim() || null;
  }

  private positiveInteger(value: any, label: string): number {
    const number = Number(value);

    if (!Number.isSafeInteger(number) || number <= 0) {
      throw new BadRequestException(`Invalid ${label}`);
    }

    return number;
  }

  private salary(value: any): number | null {
    if (value === null || value === undefined || value === '') {
      return null;
    }

    const number = Number(value);

    if (
      !Number.isFinite(number) ||
      number < 0 ||
      number > 9999999999.99 ||
      Math.abs(number * 100 - Math.round(number * 100)) > 0.00001
    ) {
      throw new BadRequestException('Invalid salary amount');
    }

    return number;
  }

  private date(value: any): string | null {
    const date = this.text(value);

    if (!date) return null;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new BadRequestException('Invalid joining date');
    }

    const parsed = new Date(`${date}T00:00:00Z`);

    if (
      Number.isNaN(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== date
    ) {
      throw new BadRequestException('Invalid joining date');
    }

    return date;
  }

  private limitedText(
    value: any,
    label: string,
    max = 150,
  ): string | null {
    const text = this.text(value);

    if (text && text.length > max) {
      throw new BadRequestException(`${label} is too long`);
    }

    return text;
  }

  private async getActiveDealer(id: number) {
    const dealer = await this.dealerRepo.findOne({
      where: { id, isHidden: false },
    });

    if (!dealer || String(dealer.status) !== 'ACTIVE') {
      throw new NotFoundException('Active dealer not found');
    }

    return dealer;
  }

  async dealerOptions(search?: string) {
    const qb = this.dealerRepo
      .createQueryBuilder('d')
      .select([
        'd.id',
        'd.dealerName',
        'd.firmName',
        'd.city',
        'd.branchName',
      ])
      .where('d.isHidden = false')
      .andWhere('d.status = :status', {
        status: 'ACTIVE',
      });

    if (this.text(search)) {
      qb.andWhere(
        `(d.dealerName ILIKE :search
          OR d.firmName ILIKE :search
          OR d.city ILIKE :search
          OR d.phone ILIKE :search)`,
        { search: `%${String(search).trim()}%` },
      );
    }

    return qb
      .orderBy('d.dealerName', 'ASC')
      .take(100)
      .getMany();
  }


  private dealerVisibleRequirement(
    item: DealerManpowerRequirement,
  ) {
    return {
      id: item.id,
      serviceId: item.serviceId,
      serviceName: item.serviceNameSnapshot || item.designation,
      designation: item.designation,
      vacancies: item.vacancies,
      employmentType: item.employmentType,
      workCity: item.workCity,
      workAddress: item.workAddress,
      experienceRequired: item.experienceRequired,
      qualificationRequired: item.qualificationRequired,
      jobDescription: item.jobDescription,
      minimumSalary: item.minimumSalary,
      maximumSalary: item.maximumSalary,
      expectedJoiningDate: item.expectedJoiningDate,
      dealerRemarks: item.dealerRemarks,
      hiringChargePerCandidate: item.hiringChargePerCandidate,
      totalHiringCharge: item.totalHiringCharge,
      status: item.status,
      source: item.source,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  }

  async listDealerHiringServices(dealerId: number) {
    await this.getActiveDealer(dealerId);

    const services = await this.dataSource
      .getRepository(DealerManpowerHiringService)
      .find({
        where: { isActive: true },
        order: {
          displayOrder: 'ASC',
          name: 'ASC',
          id: 'ASC',
        },
      });

    return services.map(item => ({
      id: item.id,
      name: item.name,
      description: item.description,
      hiringCharge: item.hiringCharge,
    }));
  }

  async createDealerRequirement(
    dealerId: number,
    body: any,
  ) {
    const dealer = await this.getActiveDealer(dealerId);

    const item = await this.createRequirement(
      {
        clientRequestId: body.clientRequestId,
        serviceId: body.serviceId,
        expectedHiringCharge: body.expectedHiringCharge,
        vacancies: body.vacancies,
        employmentType: body.employmentType,
        workCity: body.workCity,
        workAddress: body.workAddress,
        experienceRequired: body.experienceRequired,
        qualificationRequired: body.qualificationRequired,
        jobDescription: body.jobDescription,
        minimumSalary: body.minimumSalary,
        maximumSalary: body.maximumSalary,
        expectedJoiningDate: body.expectedJoiningDate,
        dealerRemarks: body.dealerRemarks,
      },
      {
        name: dealer.dealerName,
      },
      dealerId,
    );

    return this.dealerVisibleRequirement(item);
  }

  async listDealerRequirements(
    dealerId: number,
    query: any,
  ) {
    await this.getActiveDealer(dealerId);

    const page = this.positiveInteger(
      query.page ?? 1,
      'page',
    );

    const limit = Math.min(
      50,
      this.positiveInteger(query.limit ?? 10, 'limit'),
    );

    if (page > 100000) {
      throw new BadRequestException('Invalid page');
    }

    const qb = this.dataSource
      .getRepository(DealerManpowerRequirement)
      .createQueryBuilder('r')
      .where('r.dealerId = :dealerId', { dealerId })
      .andWhere('r.isHidden = false')
      .andWhere('r.serviceId IS NOT NULL');

    if (query.status) {
      const status = String(query.status).toUpperCase();

      if (!Object.values(Status).includes(status as Status)) {
        throw new BadRequestException('Invalid status');
      }

      qb.andWhere('r.status = :status', { status });
    }

    const [items, total] = await qb
      .orderBy('r.createdAt', 'DESC')
      .addOrderBy('r.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      data: items.map(
        item => this.dealerVisibleRequirement(item),
      ),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async getDealerRequirement(
    dealerId: number,
    requirementId: number,
  ) {
    await this.getActiveDealer(dealerId);

    const item = await this.dataSource
      .getRepository(DealerManpowerRequirement)
      .findOne({
        where: {
          id: requirementId,
          dealerId,
          isHidden: false,
        },
      });

    if (!item || item.serviceId == null) {
      throw new NotFoundException(
        'Hiring request not found',
      );
    }

    return this.dealerVisibleRequirement(item);
  }

  async createRequirement(
    body: any,
    user: any,
    portalDealerId?: number,
  ) {
    const isDealerPortal = portalDealerId !== undefined;

    let clientRequestId: string | null = null;

    if (isDealerPortal) {
      const value = body.clientRequestId;

      if (
        typeof value !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
      ) {
        throw new BadRequestException(
          'Valid client request reference is required',
        );
      }

      clientRequestId = value.toLowerCase();
    }
    const dealerId = this.positiveInteger(
      isDealerPortal ? portalDealerId : body.dealerId,
      'dealer',
    );

    await this.getActiveDealer(dealerId);

    const serviceId = this.positiveInteger(
      body.serviceId,
      'hiring service',
    );

    const employmentModel =
      DealerManpowerModel.RECRUITMENT;

    const employmentType = String(
      body.employmentType || 'FULL_TIME',
    ).trim().toUpperCase();

    if (
      ![
        'FULL_TIME',
        'PART_TIME',
        'CONTRACT',
        'INTERN',
      ].includes(employmentType)
    ) {
      throw new BadRequestException(
        'Invalid employment type',
      );
    }

    const vacancies = this.positiveInteger(
      body.vacancies ?? 1,
      'vacancies',
    );

    if (vacancies > 10000) {
      throw new BadRequestException(
        'Vacancies exceed permitted limit',
      );
    }

    const minimumSalary = this.salary(
      body.minimumSalary,
    );

    const maximumSalary = this.salary(
      body.maximumSalary,
    );

    if (
      minimumSalary !== null &&
      maximumSalary !== null &&
      minimumSalary > maximumSalary
    ) {
      throw new BadRequestException(
        'Minimum salary cannot exceed maximum salary',
      );
    }

    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(
        DealerManpowerRequirement,
      );

      const history = manager.getRepository(
        DealerManpowerRequirementHistory,
      );

      if (clientRequestId) {
        await manager.query(
          'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
          [
            `dealer-manpower:${dealerId}:${clientRequestId}`,
          ],
        );

        const existing = await repo.findOne({
          where: {
            dealerId,
            clientRequestId,
          },
        });

        if (existing) {
          if (existing.isHidden) {
            throw new BadRequestException(
              'This request reference is no longer available',
            );
          }

          if (
            existing.serviceId !== serviceId ||
            existing.vacancies !== vacancies ||
            Math.abs(
              Number(existing.hiringChargePerCandidate) -
              Number(body.expectedHiringCharge)
            ) > 0.00001 ||
            !Number.isFinite(Number(body.expectedHiringCharge))
          ) {
            throw new BadRequestException(
              'Request reference already used for another hiring request',
            );
          }

          return existing;
        }
      }

      const hiringService = await manager
        .getRepository(DealerManpowerHiringService)
        .findOne({
          where: {
            id: serviceId,
            isActive: true,
          },
          lock: { mode: 'pessimistic_read' },
        });

      if (!hiringService) {
        throw new BadRequestException(
          'Selected hiring service is unavailable',
        );
      }

      const chargePaise = Math.round(
        Number(hiringService.hiringCharge) * 100,
      );

      const expectedCharge =
        body.expectedHiringCharge;

      if (
        expectedCharge === undefined ||
        expectedCharge === null ||
        !['number', 'string'].includes(typeof expectedCharge) ||
        String(expectedCharge).trim() === '' ||
        !Number.isFinite(Number(expectedCharge)) ||
        Math.abs(
          Number(expectedCharge) * 100 -
          chargePaise
        ) > 0.001
      ) {
        throw new BadRequestException(
          'Hiring charge has changed or was not confirmed. Please reopen the request form and review the latest price.',
        );
      }

      const totalPaise = chargePaise * vacancies;

      if (
        !Number.isSafeInteger(chargePaise) ||
        chargePaise < 0 ||
        !Number.isSafeInteger(totalPaise) ||
        totalPaise > 99999999999999
      ) {
        throw new BadRequestException(
          'Invalid total hiring charge',
        );
      }

      const hiringChargePerCandidate =
        chargePaise / 100;

      const totalHiringCharge =
        totalPaise / 100;

      const item = await repo.save(
        repo.create({
          dealerId,
          clientRequestId,
          serviceId: hiringService.id,
          serviceNameSnapshot: hiringService.name,
          designation: hiringService.name,
          hiringChargePerCandidate,
          totalHiringCharge,
          department: this.limitedText(
            body.department,
            'Department',
          ),
          vacancies,
          employmentModel:
            employmentModel as DealerManpowerModel,
          employmentType,
          workCity: this.limitedText(
            body.workCity,
            'Work city',
          ),
          workAddress: this.text(body.workAddress),
          experienceRequired: this.text(
            body.experienceRequired,
          ),
          qualificationRequired: this.text(
            body.qualificationRequired,
          ),
          jobDescription: this.text(body.jobDescription),
          minimumSalary,
          maximumSalary,
          expectedJoiningDate: this.date(
            body.expectedJoiningDate,
          ),
          dealerRemarks: this.text(body.dealerRemarks),
          internalRemarks: isDealerPortal
            ? null
            : this.text(body.internalRemarks),
          status: Status.PENDING,
          source: isDealerPortal
            ? DealerManpowerRequirementSource.DEALER_PORTAL
            : DealerManpowerRequirementSource.CRM,
          createdBy: isDealerPortal ? null : user?.id || null,
          createdByName: user?.name || null,
          isHidden: false,
        }),
      );

      await history.save(
        history.create({
          requirementId: item.id,
          previousStatus: null,
          newStatus: Status.PENDING,
          actorType: isDealerPortal ? 'DEALER_PORTAL' : 'CRM',
          actorId: isDealerPortal ? dealerId : user?.id || null,
          actorName: user?.name || null,
          remarks: 'Requirement created',
        }),
      );

      return item;
    });
  }

  async listRequirements(query: any) {
    const page = this.positiveInteger(
      query.page || 1,
      'page',
    );

    const limit = Math.min(
      this.positiveInteger(query.limit || 20, 'limit'),
      100,
    );

    const qb = this.requirementRepo
      .createQueryBuilder('r')
      .leftJoin(Dealer, 'd', 'd.id = r.dealerId')
      .where('r.isHidden = false');


    if (query.assignedHrUserId === 'UNASSIGNED') {
      qb.andWhere('r.assignedHrUserId IS NULL');
    } else if (query.assignedHrUserId) {
      qb.andWhere(
        'r.assignedHrUserId = :assignedHrUserId',
        {
          assignedHrUserId: this.positiveInteger(
            query.assignedHrUserId,
            'HR Manager',
          ),
        },
      );
    }

    if (query.dealerId) {
      qb.andWhere('r.dealerId = :dealerId', {
        dealerId: this.positiveInteger(
          query.dealerId,
          'dealer',
        ),
      });
    }

    if (query.status) {
      if (!Object.values(Status).includes(query.status)) {
        throw new BadRequestException('Invalid status');
      }

      qb.andWhere('r.status = :status', {
        status: query.status,
      });
    }

    if (query.employmentModel) {
      if (
        !Object.values(DealerManpowerModel).includes(
          query.employmentModel,
        )
      ) {
        throw new BadRequestException(
          'Invalid employment model',
        );
      }

      qb.andWhere(
        'r.employmentModel = :employmentModel',
        { employmentModel: query.employmentModel },
      );
    }

    if (this.text(query.search)) {
      qb.andWhere(
        `(r.designation ILIKE :search
          OR r.department ILIKE :search
          OR r.workCity ILIKE :search
          OR d.dealerName ILIKE :search
          OR d.firmName ILIKE :search)`,
        { search: `%${String(query.search).trim()}%` },
      );
    }

    const [items, total] = await qb
      .orderBy('r.createdAt', 'DESC')
      .addOrderBy('r.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    const dealerIds = [
      ...new Set(items.map((item) => item.dealerId)),
    ];

    const dealers = dealerIds.length
      ? await this.dealerRepo
          .createQueryBuilder('d')
          .select([
            'd.id',
            'd.dealerName',
            'd.firmName',
            'd.city',
          ])
          .where('d.id IN (:...dealerIds)', { dealerIds })
          .getMany()
      : [];


    const hrIds = [
      ...new Set(
        items
          .map((item) => item.assignedHrUserId)
          .filter((id): id is number => id != null),
      ),
    ];

    const hrManagers = hrIds.length
      ? await this.dataSource
          .getRepository(User)
          .createQueryBuilder('u')
          .select(['u.id', 'u.name', 'u.isHidden'])
          .where('u.id IN (:...hrIds)', { hrIds })
          .getMany()
      : [];

    const hrMap = new Map(
      hrManagers.map((hr) => [hr.id, hr]),
    );

    const dealerMap = new Map(
      dealers.map((dealer) => [dealer.id, dealer]),
    );

    return {
      data: items.map((item) => ({
        ...item,
        dealer: dealerMap.get(item.dealerId) || null,
        assignedHrManager:
          hrMap.get(item.assignedHrUserId ?? 0) || null,

      })),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  async getRequirement(id: number) {
    const item = await this.requirementRepo.findOne({
      where: { id, isHidden: false },
    });

    if (!item) {
      throw new NotFoundException(
        'Manpower requirement not found',
      );
    }

    const dealer = await this.dealerRepo.findOne({
      where: { id: item.dealerId },
      select: [
        'id',
        'dealerName',
        'firmName',
        'city',
        'branchName',
      ],
    });

    const history = await this.historyRepo.find({
      where: { requirementId: id },
      order: { createdAt: 'DESC', id: 'DESC' },
    });


    const assignedHrManager = item.assignedHrUserId
      ? await this.dataSource
          .getRepository(User)
          .findOne({
            where: { id: item.assignedHrUserId },
            select: ['id', 'name', 'isHidden'],
          })
      : null;

    const changeHistory = await this.dataSource
      .getRepository(DealerManpowerChange)
      .find({
        where: { requirementId: id },
        order: { createdAt: 'DESC', id: 'DESC' },
      });

    return {
      ...item,
      dealer,
      history,
      assignedHrManager,
      changeHistory,
    };

  }

  async updateStatus(id: number, body: any, user: any) {
    const nextStatus = String(
      body.status || '',
    ).trim().toUpperCase() as Status;

    const remarks = this.text(body.remarks);

    const roles: string[] = Array.isArray(user?.roles)
      ? user.roles
      : [];

    if (!roles.some((role) =>
      ['OWNER', 'HR_MANAGER', 'TRADING_HEAD'].includes(role)
    )) {
      throw new ForbiddenException(
        'Not authorised to update requirement status',
      );
    }

    if (!Object.values(Status).includes(nextStatus)) {
      throw new BadRequestException('Invalid status');
    }

    if (
      [Status.REJECTED, Status.CANCELLED, Status.ON_HOLD]
        .includes(nextStatus) &&
      !remarks
    ) {
      throw new BadRequestException(
        'Remarks are required for this status',
      );
    }

    const transitions: Partial<Record<Status, Status[]>> = {
      [Status.PENDING]: [
        Status.APPROVED,
        Status.REJECTED,
        Status.CANCELLED,
      ],
      [Status.APPROVED]: [
        Status.RECRUITING,
        Status.ON_HOLD,
        Status.CANCELLED,
      ],
      [Status.RECRUITING]: [
        Status.ON_HOLD,
        Status.CANCELLED,
      ],
      [Status.ON_HOLD]: [
        Status.RECRUITING,
        Status.CANCELLED,
      ],
    };

    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(
        DealerManpowerRequirement,
      );

      const history = manager.getRepository(
        DealerManpowerRequirementHistory,
      );

      const item = await repo.findOne({
        where: { id, isHidden: false },
        lock: { mode: 'pessimistic_write' },
      });

      if (!item) {
        throw new NotFoundException(
          'Manpower requirement not found',
        );
      }

      if (item.status === nextStatus) {
        return item;
      }

      if (
        !(transitions[item.status] || [])
          .includes(nextStatus)
      ) {
        throw new BadRequestException(
          `Cannot change ${item.status} to ${nextStatus}`,
        );
      }

      const previousStatus = item.status;

      item.status = nextStatus;
      item.statusRemarks = remarks;
      item.updatedBy = user?.id || null;

      if (nextStatus === Status.APPROVED) {
        item.approvedBy = user?.id || null;
        item.approvedAt = new Date();
      }

      await repo.save(item);

      await history.save(
        history.create({
          requirementId: item.id,
          previousStatus,
          newStatus: nextStatus,
          remarks,
          actorType: 'CRM',
          actorId: user?.id || null,
          actorName: user?.name || null,
        }),
      );

      return item;
    });
  }

  private ensureManagementAccess(user: any) {
    const roles = Array.isArray(user?.roles)
      ? user.roles
      : [];

    if (!roles.some((role: string) =>
      ['OWNER', 'HR_MANAGER', 'TRADING_HEAD'].includes(role)
    )) {
      throw new ForbiddenException(
        'Not authorised to manage manpower requirements',
      );
    }

    return this.positiveInteger(user?.id, 'authenticated user');
  }

  private ensureEditableStatus(status: Status) {
    if (![
      Status.PENDING,
      Status.APPROVED,
      Status.RECRUITING,
      Status.ON_HOLD,
    ].includes(status)) {
      throw new BadRequestException(
        `Requirement cannot be modified in ${status} status`,
      );
    }
  }

  async hrManagerOptions(search?: string) {
    const qb = this.dataSource
      .getRepository(User)
      .createQueryBuilder('u')
      .select(['u.id', 'u.name', 'u.servingCity'])
      .where('u.isHidden = false')
      .andWhere(
        ':role = ANY(string_to_array(u.roles, :separator))',
        {
          role: UserRole.HR_MANAGER,
          separator: ',',
        },
      );

    if (this.text(search)) {
      qb.andWhere(
        '(u.name ILIKE :search OR u.servingCity ILIKE :search)',
        { search: `%${String(search).trim()}%` },
      );
    }

    return qb
      .orderBy('u.name', 'ASC')
      .take(100)
      .getMany();
  }

  async assignHrManager(id: number, body: any, user: any) {
    const actorId = this.ensureManagementAccess(user);

    if (!Object.prototype.hasOwnProperty.call(
      body, 'assignedHrUserId'
    )) {
      throw new BadRequestException(
        'HR Manager selection is required',
      );
    }

    const nextHrId = body.assignedHrUserId === null
      ? null
      : this.positiveInteger(
          body.assignedHrUserId,
          'HR Manager',
        );

    const remarks = this.text(body.remarks);

    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(
        DealerManpowerRequirement,
      );

      const changeRepo = manager.getRepository(
        DealerManpowerChange,
      );

      const userRepo = manager.getRepository(User);

      const item = await repo.findOne({
        where: { id, isHidden: false },
        lock: { mode: 'pessimistic_write' },
      });

      if (!item) {
        throw new NotFoundException(
          'Manpower requirement not found',
        );
      }

      this.ensureEditableStatus(item.status);

      if (item.assignedHrUserId === nextHrId) {
        return item;
      }

      const previousHrId = item.assignedHrUserId;

      if (previousHrId && !remarks) {
        throw new BadRequestException(
          'Remarks are required for reassignment or unassignment',
        );
      }

      const previousHr = previousHrId
        ? await userRepo.findOne({
            where: { id: previousHrId },
            select: ['id', 'name'],
          })
        : null;

      const nextHr = nextHrId
        ? await userRepo.findOne({
            where: {
              id: nextHrId,
              isHidden: false,
            },
            select: ['id', 'name', 'roles'],
          })
        : null;

      if (
        nextHrId &&
        (
          !nextHr ||
          !nextHr.roles?.includes(UserRole.HR_MANAGER)
        )
      ) {
        throw new BadRequestException(
          'Selected user is not an active HR Manager',
        );
      }

      const changeType = nextHrId === null
        ? DealerManpowerChangeType.HR_UNASSIGNED
        : previousHrId
          ? DealerManpowerChangeType.HR_REASSIGNED
          : DealerManpowerChangeType.HR_ASSIGNED;

      item.assignedHrUserId = nextHrId;
      item.updatedBy = actorId;

      await repo.save(item);

      await changeRepo.save(
        changeRepo.create({
          requirementId: id,
          changeType,
          previousValues: {
            assignedHrUserId: previousHrId,
            assignedHrName: previousHr?.name || null,
          },
          newValues: {
            assignedHrUserId: nextHrId,
            assignedHrName: nextHr?.name || null,
          },
          actorId,
          actorName: user?.name || null,
          remarks,
        }),
      );

      return item;
    });
  }

  async updateRequirement(id: number, body: any, user: any) {
    const actorId = this.ensureManagementAccess(user);
    const remarks = this.text(body.remarks);

    const has = (key: string) =>
      Object.prototype.hasOwnProperty.call(body, key);

    const allowedFields = [
      'designation',
      'department',
      'vacancies',
      'employmentType',
      'workCity',
      'workAddress',
      'experienceRequired',
      'qualificationRequired',
      'jobDescription',
      'minimumSalary',
      'maximumSalary',
      'expectedJoiningDate',
      'dealerRemarks',
      'internalRemarks',
    ];

    const invalidFields = Object.keys(body).filter(
      (key) => !allowedFields.includes(key) && key !== 'remarks',
    );

    if (invalidFields.length) {
      throw new BadRequestException(
        `Unsupported update fields: ${invalidFields.join(', ')}`,
      );
    }

    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(
        DealerManpowerRequirement,
      );

      const changeRepo = manager.getRepository(
        DealerManpowerChange,
      );

      const item = await repo.findOne({
        where: { id, isHidden: false },
        lock: { mode: 'pessimistic_write' },
      });

      if (!item) {
        throw new NotFoundException(
          'Manpower requirement not found',
        );
      }

      this.ensureEditableStatus(item.status);

      if (item.serviceId !== null) {
        if (
          has('designation') &&
          String(body.designation ?? '').trim() !==
            item.designation
        ) {
          throw new BadRequestException(
            'Designation is locked for a priced hiring request',
          );
        }

        if (
          has('vacancies') &&
          Number(body.vacancies) !== Number(item.vacancies)
        ) {
          throw new BadRequestException(
            'Vacancies are locked for a priced hiring request',
          );
        }
      }


      const patch: Partial<DealerManpowerRequirement> = {};

      if (has('designation')) {
        const value = this.limitedText(
          body.designation, 'Designation',
        );

        if (!value) {
          throw new BadRequestException(
            'Designation is required',
          );
        }

        patch.designation = value;
      }

      if (has('department')) {
        patch.department = this.limitedText(
          body.department, 'Department',
        );
      }

      if (has('workCity')) {
        patch.workCity = this.limitedText(
          body.workCity, 'Work city',
        );
      }

      if (has('vacancies')) {
        const vacancies = this.positiveInteger(
          body.vacancies, 'vacancies',
        );

        if (vacancies > 10000) {
          throw new BadRequestException(
            'Vacancies exceed permitted limit',
          );
        }

        if (
          item.status !== Status.PENDING &&
          vacancies !== item.vacancies
        ) {
          throw new BadRequestException(
            'Vacancy count is locked after approval',
          );
        }

        patch.vacancies = vacancies;
      }

      if (has('employmentType')) {
        const value = String(
          body.employmentType || '',
        ).trim().toUpperCase();

        if (![
          'FULL_TIME',
          'PART_TIME',
          'CONTRACT',
          'INTERN',
        ].includes(value)) {
          throw new BadRequestException(
            'Invalid employment type',
          );
        }

        patch.employmentType = value;
      }

      const textFields = [
        'workAddress',
        'experienceRequired',
        'qualificationRequired',
        'jobDescription',
        'dealerRemarks',
        'internalRemarks',
      ] as const;

      for (const field of textFields) {
        if (has(field)) {
          patch[field] = this.text(body[field]);
        }
      }

      if (has('minimumSalary')) {
        patch.minimumSalary = this.salary(body.minimumSalary);
      }

      if (has('maximumSalary')) {
        patch.maximumSalary = this.salary(body.maximumSalary);
      }

      if (has('expectedJoiningDate')) {
        patch.expectedJoiningDate = this.date(
          body.expectedJoiningDate,
        );
      }

      const minimumSalary = has('minimumSalary')
        ? patch.minimumSalary
        : item.minimumSalary;

      const maximumSalary = has('maximumSalary')
        ? patch.maximumSalary
        : item.maximumSalary;

      if (
        minimumSalary != null &&
        maximumSalary != null &&
        Number(minimumSalary) > Number(maximumSalary)
      ) {
        throw new BadRequestException(
          'Minimum salary cannot exceed maximum salary',
        );
      }

      const previousValues: Record<string, any> = {};
      const newValues: Record<string, any> = {};

      for (const key of Object.keys(patch)) {
        let previous = (item as any)[key];
        const next = (patch as any)[key];

        if (
          ['minimumSalary', 'maximumSalary'].includes(key) &&
          previous != null
        ) {
          previous = Number(previous);
        }

        if (previous !== next) {
          previousValues[key] = previous;
          newValues[key] = next;
        }
      }

      if (!Object.keys(newValues).length) {
        return item;
      }

      if (item.status !== Status.PENDING && !remarks) {
        throw new BadRequestException(
          'Editing remarks are required after approval',
        );
      }

      Object.assign(item, patch);
      item.updatedBy = actorId;

      await repo.save(item);

      await changeRepo.save(
        changeRepo.create({
          requirementId: id,
          changeType:
            DealerManpowerChangeType.REQUIREMENT_UPDATED,
          previousValues,
          newValues,
          actorId,
          actorName: user?.name || null,
          remarks,
        }),
      );

      return item;
    });
  }

}
