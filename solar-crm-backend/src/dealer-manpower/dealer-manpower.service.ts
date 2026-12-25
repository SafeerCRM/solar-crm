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

  async createRequirement(body: any, user: any) {
    const dealerId = this.positiveInteger(
      body.dealerId,
      'dealer',
    );

    await this.getActiveDealer(dealerId);

    const designation = this.limitedText(
      body.designation,
      'Designation',
    );

    if (!designation) {
      throw new BadRequestException(
        'Designation is required',
      );
    }

    const employmentModel = String(
      body.employmentModel || '',
    ).trim().toUpperCase();

    if (
      !Object.values(DealerManpowerModel).includes(
        employmentModel as DealerManpowerModel,
      )
    ) {
      throw new BadRequestException(
        'Invalid employment model',
      );
    }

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

      const item = await repo.save(
        repo.create({
          dealerId,
          designation,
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
          internalRemarks: this.text(body.internalRemarks),
          status: Status.PENDING,
          source: DealerManpowerRequirementSource.CRM,
          createdBy: user?.id || null,
          createdByName: user?.name || null,
          isHidden: false,
        }),
      );

      await history.save(
        history.create({
          requirementId: item.id,
          previousStatus: null,
          newStatus: Status.PENDING,
          actorType: 'CRM',
          actorId: user?.id || null,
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

    const dealerMap = new Map(
      dealers.map((dealer) => [dealer.id, dealer]),
    );

    return {
      data: items.map((item) => ({
        ...item,
        dealer: dealerMap.get(item.dealerId) || null,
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

    return { ...item, dealer, history };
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
}
