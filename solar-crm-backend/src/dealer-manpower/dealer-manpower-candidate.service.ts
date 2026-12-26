import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';

import { DataSource, EntityManager } from 'typeorm';

import {
  RecruitmentCandidate,
  RecruitmentStage,
} from '../staff/recruitment-candidate.entity';

import {
  DealerManpowerRequirement,
  DealerManpowerRequirementStatus as RequirementStatus,
} from './dealer-manpower-requirement.entity';

import {
  DealerManpowerCandidate,
  ManpowerCandidateStage as Stage,
} from './dealer-manpower-candidate.entity';

import {
  DealerManpowerCandidateHistory,
} from './dealer-manpower-candidate-history.entity';

const TRANSITIONS: Partial<Record<Stage, Stage[]>> = {
  [Stage.LINKED]: [
    Stage.SCREENING,
    Stage.REJECTED,
    Stage.WITHDRAWN,
    Stage.ON_HOLD,
  ],
  [Stage.SCREENING]: [
    Stage.INTERVIEW_SCHEDULED,
    Stage.REJECTED,
    Stage.WITHDRAWN,
    Stage.ON_HOLD,
  ],
  [Stage.INTERVIEW_SCHEDULED]: [
    Stage.INTERVIEW_COMPLETED,
    Stage.REJECTED,
    Stage.WITHDRAWN,
    Stage.ON_HOLD,
  ],
  [Stage.INTERVIEW_COMPLETED]: [
    Stage.SHORTLISTED,
    Stage.REJECTED,
    Stage.WITHDRAWN,
    Stage.ON_HOLD,
  ],
  [Stage.SHORTLISTED]: [
    Stage.DEALER_REVIEW,
    Stage.REJECTED,
    Stage.WITHDRAWN,
    Stage.ON_HOLD,
  ],
  [Stage.DEALER_REVIEW]: [
    Stage.DEALER_APPROVED,
    Stage.DEALER_REJECTED,
    Stage.WITHDRAWN,
    Stage.ON_HOLD,
  ],
  [Stage.DEALER_APPROVED]: [
    Stage.OFFER_SENT,
    Stage.WITHDRAWN,
    Stage.ON_HOLD,
  ],
  [Stage.OFFER_SENT]: [
    Stage.OFFER_ACCEPTED,
    Stage.OFFER_REJECTED,
    Stage.WITHDRAWN,
    Stage.ON_HOLD,
  ],
  [Stage.OFFER_ACCEPTED]: [
    Stage.READY_TO_JOIN,
    Stage.WITHDRAWN,
    Stage.ON_HOLD,
  ],
  [Stage.READY_TO_JOIN]: [
    Stage.WITHDRAWN,
    Stage.ON_HOLD,
  ],
};

const CANDIDATE_FIELDS = [
  'c.id',
  'c.candidateName',
  'c.recruitmentPurpose',
  'c.mobile',
  'c.appliedRole',
  'c.department',
  'c.branchName',
  'c.expectedSalary',
  'c.experience',
  'c.noticePeriod',
  'c.stage',
  'c.isActive',
  'c.isHidden',
];

@Injectable()
export class DealerManpowerCandidateService {
  constructor(
    private readonly dataSource: DataSource,
  ) {}

  private actorId(user: any): number {
    const roles = Array.isArray(user?.roles)
      ? user.roles
      : [];

    if (!roles.some((role: string) =>
      ['OWNER', 'HR_MANAGER', 'TRADING_HEAD'].includes(role)
    )) {
      throw new ForbiddenException(
        'Not authorised to manage manpower candidates',
      );
    }

    const id = Number(user?.id);

    if (!Number.isInteger(id) || id <= 0) {
      throw new ForbiddenException('Invalid authenticated user');
    }

    return id;
  }

  private remarks(value: any): string | null {
    if (value == null) return null;

    if (typeof value !== 'string') {
      throw new BadRequestException('Remarks must be text');
    }

    return value.trim() || null;
  }

  private async requirement(
    manager: EntityManager,
    id: number,
    write = false,
  ) {
    const item = await manager
      .getRepository(DealerManpowerRequirement)
      .findOne({
        where: { id, isHidden: false },
        ...(write
          ? { lock: { mode: 'pessimistic_write' as const } }
          : {}),
      });

    if (!item) {
      throw new NotFoundException(
        'Manpower requirement not found',
      );
    }

    return item;
  }

  private ensureRecruiting(
    requirement: DealerManpowerRequirement,
  ) {
    if (![
      RequirementStatus.RECRUITING,
      RequirementStatus.PARTIALLY_FILLED,
    ].includes(requirement.status)) {
      throw new BadRequestException(
        'Candidate management requires an active recruiting requirement',
      );
    }
  }

  async candidateOptions(
    requirementId: number,
    search: string | undefined,
    user: any,
  ) {
    this.actorId(user);

    const requirement = await this.requirement(
      this.dataSource.manager,
      requirementId,
    );

    this.ensureRecruiting(requirement);

    const qb = this.dataSource
      .getRepository(RecruitmentCandidate)
      .createQueryBuilder('c')
      .select(CANDIDATE_FIELDS)
      .where('c.isHidden = false')
      .andWhere('c.isActive = true')
      .andWhere('c.stage NOT IN (:...excluded)', {
        excluded: [
          RecruitmentStage.JOINED,
          RecruitmentStage.REJECTED,
        ],
      })
      .andWhere(
        `NOT EXISTS (
          SELECT 1
          FROM dealer_manpower_candidate m
          WHERE m."candidateId" = c.id
          AND m."requirementId" = :requirementId
        )`,
        { requirementId },
      );

    if (search?.trim()) {
      qb.andWhere(
        `(c.candidateName ILIKE :search
          OR c.mobile ILIKE :search
          OR c.appliedRole ILIKE :search
          OR c.department ILIKE :search)`,
        { search: `%${search.trim()}%` },
      );
    }

    return qb
      .orderBy('c.createdAt', 'DESC')
      .addOrderBy('c.id', 'DESC')
      .take(50)
      .getMany();
  }

  async listCandidates(requirementId: number) {
    await this.requirement(
      this.dataSource.manager,
      requirementId,
    );

    const mappings = await this.dataSource
      .getRepository(DealerManpowerCandidate)
      .find({
        where: { requirementId },
        order: { createdAt: 'DESC', id: 'DESC' },
      });

    if (!mappings.length) return [];

    const ids = [...new Set(
      mappings.map((item) => item.candidateId),
    )];

    const candidates = await this.dataSource
      .getRepository(RecruitmentCandidate)
      .createQueryBuilder('c')
      .select(CANDIDATE_FIELDS)
      .where('c.id IN (:...ids)', { ids })
      .getMany();

    const candidateMap = new Map(
      candidates.map((item) => [item.id, item]),
    );

    return mappings.map((item) => ({
      ...item,
      candidate: candidateMap.get(item.candidateId) || null,
    }));
  }

  async linkCandidate(
    requirementId: number,
    body: any,
    user: any,
  ) {
    const actorId = this.actorId(user);
    const candidateId = Number(body?.candidateId);
    const remarks = this.remarks(body?.remarks);

    if (!Number.isInteger(candidateId) || candidateId <= 0) {
      throw new BadRequestException('Select a valid candidate');
    }

    return this.dataSource.transaction(async (manager) => {
      const requirement = await this.requirement(
        manager,
        requirementId,
        true,
      );

      this.ensureRecruiting(requirement);

      const candidate = await manager
        .getRepository(RecruitmentCandidate)
        .findOne({
          where: { id: candidateId },
          lock: { mode: 'pessimistic_write' },
        });

      if (
        !candidate ||
        candidate.isHidden ||
        !candidate.isActive ||
        [
          RecruitmentStage.JOINED,
          RecruitmentStage.REJECTED,
        ].includes(candidate.stage)
      ) {
        throw new BadRequestException(
          'Candidate is not available for recruitment',
        );
      }

      const repo = manager.getRepository(
        DealerManpowerCandidate,
      );

      const historyRepo = manager.getRepository(
        DealerManpowerCandidateHistory,
      );

      const existing = await repo.findOne({
        where: { requirementId, candidateId },
      });

      if (existing) {
        throw new ConflictException(
          'Candidate is already linked to this requirement',
        );
      }

      const item = await repo.save(repo.create({
        requirementId,
        candidateId,
        stage: Stage.LINKED,
        internalRemarks: remarks,
        createdBy: actorId,
        createdByName: user?.name || null,
      }));

      await historyRepo.save(historyRepo.create({
        mappingId: item.id,
        previousStage: null,
        newStage: Stage.LINKED,
        remarks,
        actorType: 'CRM',
        actorId,
        actorName: user?.name || null,
      }));

      return item;
    });
  }


  async createAndLinkCandidate(
    requirementId: number,
    body: any,
    user: any,
  ) {
    const actorId = this.actorId(user);

    const candidateName = this.remarks(body?.candidateName);

    if (!candidateName || candidateName.length > 150) {
      throw new BadRequestException(
        'Enter a valid candidate name',
      );
    }

    const rawMobile = this.remarks(body?.mobile) || '';

    let mobile = rawMobile.replace(/[\s()+-]/g, '');

    if (/^91\d{10}$/.test(mobile)) {
      mobile = mobile.slice(2);
    }

    if (!/^[6-9]\d{9}$/.test(mobile)) {
      throw new BadRequestException(
        'Enter a valid 10-digit Indian mobile number',
      );
    }

    const email = this.remarks(body?.email);

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new BadRequestException('Invalid email address');
    }

    const rawSalary = body?.expectedSalary;

    const expectedSalary =
      rawSalary == null || rawSalary === ''
        ? 0
        : Number(rawSalary);

    if (
      !Number.isFinite(expectedSalary) ||
      expectedSalary < 0 ||
      expectedSalary > 9999999999.99 ||
      Math.abs(
        expectedSalary * 100 -
        Math.round(expectedSalary * 100)
      ) > 0.0001
    ) {
      throw new BadRequestException(
        'Enter a valid expected salary',
      );
    }

    const remarks = this.remarks(body?.remarks);

    return this.dataSource.transaction(async (manager) => {
      const requirement = await this.requirement(
        manager,
        requirementId,
        true,
      );

      this.ensureRecruiting(requirement);

      const candidateRepo = manager.getRepository(
        RecruitmentCandidate,
      );

      // Serialize manpower candidate creation for this mobile.
      await manager.query(
        'SELECT pg_advisory_xact_lock(hashtext($1))',
        [`dealer-manpower-mobile:${mobile}`],
      );

      const existing = await candidateRepo
        .createQueryBuilder('c')
        .where(
          `RIGHT(
            regexp_replace(
              COALESCE(c.mobile, ''),
              '[^0-9]',
              '',
              'g'
            ),
            10
          ) = :mobile`,
          { mobile },
        )
        .orWhere(
          `RIGHT(
            regexp_replace(
              COALESCE(c.alternateMobile, ''),
              '[^0-9]',
              '',
              'g'
            ),
            10
          ) = :mobile`,
          { mobile },
        )
        .getOne();

      if (existing) {
        throw new ConflictException(
          'A recruitment profile already exists for this mobile number. Search existing candidates or ask HR to review the existing profile.',
        );
      }

      const candidate = await candidateRepo.save(
        candidateRepo.create({
          candidateName,
          mobile,
          email: email || '',
          appliedRole: requirement.designation,
          department: requirement.department || '',
          source: 'DEALER_MANPOWER',
          recruitmentPurpose: 'DEALER_MANPOWER',
          expectedSalary,
          experience: this.remarks(body?.experience) || '',
          noticePeriod: this.remarks(body?.noticePeriod) || '',
          stage: RecruitmentStage.APPLIED,
          remarks: remarks || '',
          isActive: true,
          isHidden: false,
          createdBy: actorId,
          createdByName: user?.name || '',
        }),
      );

      const mappingRepo = manager.getRepository(
        DealerManpowerCandidate,
      );

      const mapping = await mappingRepo.save(
        mappingRepo.create({
          requirementId,
          candidateId: candidate.id,
          stage: Stage.LINKED,
          internalRemarks: remarks,
          createdBy: actorId,
          createdByName: user?.name || null,
        }),
      );

      const historyRepo = manager.getRepository(
        DealerManpowerCandidateHistory,
      );

      await historyRepo.save(
        historyRepo.create({
          mappingId: mapping.id,
          previousStage: null,
          newStage: Stage.LINKED,
          remarks: remarks || 'Candidate created and linked',
          actorType: 'CRM',
          actorId,
          actorName: user?.name || null,
        }),
      );

      return {
        ...mapping,
        candidate: {
          id: candidate.id,
          candidateName: candidate.candidateName,
          mobile: candidate.mobile,
          appliedRole: candidate.appliedRole,
          recruitmentPurpose: candidate.recruitmentPurpose,
          stage: candidate.stage,
        },
      };
    });
  }

  async candidateHistory(
    requirementId: number,
    mappingId: number,
  ) {
    await this.requirement(
      this.dataSource.manager,
      requirementId,
    );

    const item = await this.dataSource
      .getRepository(DealerManpowerCandidate)
      .findOne({
        where: { id: mappingId, requirementId },
      });

    if (!item) {
      throw new NotFoundException(
        'Manpower candidate not found',
      );
    }

    return this.dataSource
      .getRepository(DealerManpowerCandidateHistory)
      .find({
        where: { mappingId },
        order: { createdAt: 'DESC', id: 'DESC' },
      });
  }

  async updateStage(
    requirementId: number,
    mappingId: number,
    body: any,
    user: any,
  ) {
    const actorId = this.actorId(user);

    const nextStage = String(
      body?.stage || '',
    ).trim().toUpperCase() as Stage;

    const remarks = this.remarks(body?.remarks);

    if (!Object.values(Stage).includes(nextStage)) {
      throw new BadRequestException('Invalid candidate stage');
    }

    return this.dataSource.transaction(async (manager) => {
      const requirement = await this.requirement(
        manager,
        requirementId,
        true,
      );

      this.ensureRecruiting(requirement);

      const repo = manager.getRepository(
        DealerManpowerCandidate,
      );

      const historyRepo = manager.getRepository(
        DealerManpowerCandidateHistory,
      );

      const item = await repo.findOne({
        where: { id: mappingId, requirementId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!item) {
        throw new NotFoundException(
          'Manpower candidate not found',
        );
      }

      if (item.stage === nextStage) return item;

      let allowed = TRANSITIONS[item.stage] || [];

      if (item.stage === Stage.ON_HOLD) {
        const previous = await historyRepo.findOne({
          where: {
            mappingId,
            newStage: Stage.ON_HOLD,
          },
          order: { id: 'DESC' },
        });

        allowed = [
          ...(previous?.previousStage
            ? [previous.previousStage]
            : []),
          Stage.WITHDRAWN,
          Stage.REJECTED,
        ];
      }

      if (!allowed.includes(nextStage)) {
        throw new BadRequestException(
          `Cannot move candidate from ${item.stage} to ${nextStage}`,
        );
      }

      if ([
        Stage.DEALER_APPROVED,
        Stage.DEALER_REJECTED,
        Stage.OFFER_REJECTED,
        Stage.REJECTED,
        Stage.WITHDRAWN,
        Stage.ON_HOLD,
      ].includes(nextStage) && !remarks) {
        throw new BadRequestException(
          'Remarks are required for this stage',
        );
      }

      const candidate = await manager
        .getRepository(RecruitmentCandidate)
        .findOne({
          where: { id: item.candidateId },
          lock: { mode: 'pessimistic_write' },
        });

      const isClosing = [
        Stage.WITHDRAWN,
        Stage.REJECTED,
        Stage.DEALER_REJECTED,
        Stage.OFFER_REJECTED,
        Stage.ON_HOLD,
      ].includes(nextStage);

      if (!isClosing && (
        !candidate ||
        candidate.isHidden ||
        !candidate.isActive ||
        [
          RecruitmentStage.JOINED,
          RecruitmentStage.REJECTED,
        ].includes(candidate.stage)
      )) {
        throw new BadRequestException(
          'Candidate is no longer available for recruitment',
        );
      }

      const previousStage = item.stage;

      item.stage = nextStage;
      item.updatedBy = actorId;

      await repo.save(item);

      await historyRepo.save(historyRepo.create({
        mappingId,
        previousStage,
        newStage: nextStage,
        remarks,
        actorType: 'CRM',
        actorId,
        actorName: user?.name || null,
      }));

      return item;
    });
  }
}
