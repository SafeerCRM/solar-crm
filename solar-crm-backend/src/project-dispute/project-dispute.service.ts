import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';

import {
  DataSource,
  EntityManager,
  Brackets,
} from 'typeorm';

import { LegalCase } from '../legal/legal-case.entity';


import { Project } from '../project/project.entity';
import { User, UserRole } from '../users/user.entity';

import { LegalService } from '../legal/legal.service';
import { LegalCaseDocument } from '../legal/legal-case-document.entity';

import {
  LegalCaseDirection,
  LegalCasePriority,
} from '../legal/legal-case.entity';

import {
  LegalCaseParty,
  LegalPartyType,
  LegalPartyRole,
} from '../legal/legal-case-party.entity';

import { ProjectDispute } from './project-dispute.entity';
import { ProjectDisputeHistory } from './project-dispute-history.entity';

import {
  ProjectDisputeStatus,
  ProjectDisputeReason,
  ProjectDisputeSource,
  ProjectDisputeHistoryAction,
} from './project-dispute.enums';

const VIEW_ROLES = [
  UserRole.OWNER,
  UserRole.PAYMENT_MANAGER,
  UserRole.ACCOUNT_MANAGER,
  UserRole.PROJECT_MANAGER,
  UserRole.PAYMENT_COLLECTION_EXECUTIVE,
  UserRole.PROJECT_EXECUTIVE,
  UserRole.LEGAL_ADVISOR,
];

const CREATE_ROLES = [
  UserRole.OWNER,
  UserRole.PAYMENT_MANAGER,
  UserRole.ACCOUNT_MANAGER,
  UserRole.PROJECT_MANAGER,
  UserRole.PAYMENT_COLLECTION_EXECUTIVE,
  UserRole.PROJECT_EXECUTIVE,
];

const GLOBAL_PROJECT_ROLES = [
  UserRole.OWNER,
  UserRole.PAYMENT_MANAGER,
  UserRole.ACCOUNT_MANAGER,
  UserRole.PROJECT_MANAGER,
];

interface DisputeActor {
  id: number;
  name: string;
  roles: UserRole[];
}

export interface ProjectFinancialSnapshot {
  projectValue: string;
  collectedAmount: string;
  outstandingAmount: string;
  receiptBackedCollectedAmount: string;
  recordedReceiptAmount: string;
}

@Injectable()
export class ProjectDisputeService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly legalService: LegalService,
  ) {}

  private async runDisputeTransaction<T>(
    isolationOrCallback:
      | 'READ COMMITTED'
      | 'REPEATABLE READ'
      | 'SERIALIZABLE'
      | ((manager: EntityManager) => Promise<T>),
    callback?: (manager: EntityManager) => Promise<T>,
  ): Promise<T> {
    try {
      if (typeof isolationOrCallback === 'function') {
        return await this.dataSource.transaction(
          isolationOrCallback,
        );
      }

      if (!callback) {
        throw new Error(
          'Transaction callback is required',
        );
      }

      return await this.dataSource.transaction(
        isolationOrCallback,
        callback,
      );
    } catch (error) {
      this.rethrowDisputeTransactionError(error);
    }
  }

  private rethrowDisputeTransactionError(
    error: unknown,
  ): never {
    const code =
      (error as any)?.driverError?.code ??
      (error as any)?.code;

    if (
      ['40001', '40P01', '55P03'].includes(code)
    ) {
      throw new ConflictException(
        'The dispute or related financial records are being updated. Refresh the records and retry the operation.',
      );
    }

    throw error;
  }

  private async getActor(
    manager: EntityManager,
    currentUser: any,
    allowedRoles: UserRole[],
  ): Promise<DisputeActor> {
    const id = Number(
      currentUser?.id ??
      currentUser?.userId ??
      currentUser?.sub,
    );

    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new ForbiddenException(
        'Invalid authenticated user',
      );
    }

    const user = await manager.getRepository(User).findOne({
      where: {
        id,
        isHidden: false,
      },
    });

    if (
      !user ||
      !Array.isArray(user.roles) ||
      !allowedRoles.some((role) => user.roles.includes(role))
    ) {
      throw new ForbiddenException(
        'You do not have permission to perform this action',
      );
    }

    return {
      id: user.id,
      name: String(user.name || '').trim() || `User #${user.id}`,
      roles: user.roles,
    };
  }

  private hasAnyRole(
    actor: DisputeActor,
    roles: UserRole[],
  ): boolean {
    return roles.some((role) => actor.roles.includes(role));
  }

  private validateId(
    value: unknown,
    label: string,
  ): number {
    const id = Number(value);

    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new BadRequestException(`Invalid ${label}`);
    }

    return id;
  }

  private requiredText(
    value: unknown,
    label: string,
    maxLength = 5000,
  ): string {
    if (typeof value !== 'string') {
      throw new BadRequestException(`${label} is required`);
    }

    const text = value.trim();

    if (!text || text.length > maxLength) {
      throw new BadRequestException(
        `${label} must contain between 1 and ${maxLength} characters`,
      );
    }

    return text;
  }

  private moneyToCents(
    value: unknown,
    label: string,
  ): bigint {
    if (
      typeof value !== 'number' &&
      typeof value !== 'string'
    ) {
      throw new BadRequestException(`Invalid ${label}`);
    }

    const text = String(value).trim();

    if (!/^\d{1,14}(\.\d{1,2})?$/.test(text)) {
      throw new BadRequestException(
        `${label} must be a non-negative monetary amount with up to two decimal places`,
      );
    }

    const [whole, fraction = ''] = text.split('.');

    return (
      BigInt(whole) * BigInt(100) +
      BigInt(fraction.padEnd(2, '0'))
    );
  }

  private centsToMoney(value: bigint): string {
    const whole = value / BigInt(100);
    const fraction = value % BigInt(100);

    return `${whole}.${String(fraction).padStart(2, '0')}`;
  }

  private async getProject(
    manager: EntityManager,
    projectId: number,
    lock = false,
  ): Promise<Project> {
    const qb = manager
      .getRepository(Project)
      .createQueryBuilder('project')
      .where('project.id = :projectId', { projectId })
      .andWhere('project.isHidden = false');

    if (lock) {
      qb.setLock('pessimistic_write');
    }

    const project = await qb.getOne();

    if (!project) {
      throw new NotFoundException('Project not found');
    }

    return project;
  }

  private assertProjectAccess(
    project: Project,
    actor: DisputeActor,
    allowLegalAdvisor = false,
  ): void {
    if (this.hasAnyRole(actor, GLOBAL_PROJECT_ROLES)) {
      return;
    }

    if (
      allowLegalAdvisor &&
      actor.roles.includes(UserRole.LEGAL_ADVISOR)
    ) {
      return;
    }

    if (Number(project.projectOwnerId) === actor.id) {
      return;
    }

    throw new ForbiddenException(
      'You do not have dispute access to this project',
    );
  }

  private async getFinancialSnapshot(
    manager: EntityManager,
    projectId: number,
  ): Promise<ProjectFinancialSnapshot> {
    const rows = await manager.query(
      `
      WITH financial AS (
        SELECT
          GREATEST(
            COALESCE(
              NULLIF(p."finalCost", 0),
              NULLIF(p."netAmount", 0),
              NULLIF(p."projectCost", 0),
              0
            ),
            0
          ) AS project_value,

          GREATEST(
            COALESCE((
              SELECT SUM(i."paidAmount")
              FROM public.project_payment_installments i
              WHERE i."projectId" = p.id
                AND i."isHidden" = false
                AND i."approvalStatus" = 'APPROVED'
            ), 0),
            0
          ) AS collected_amount,

          COALESCE((
            SELECT SUM(
              LEAST(
                GREATEST(
                  COALESCE(i."paidAmount", 0),
                  0
                ),
                GREATEST(
                  COALESCE((
                    SELECT SUM(r."receivedAmount")
                    FROM public.project_payment_receipts r
                    WHERE r."installmentId" = i.id
                      AND r."projectId" = p.id
                      AND r."isHidden" = false
                      AND r."approvalStatus"
                        IN ('APPROVED', 'PENDING')
                  ), 0),
                  0
                )
              )
            )
            FROM public.project_payment_installments i
            WHERE i."projectId" = p.id
              AND i."isHidden" = false
              AND i."approvalStatus" = 'APPROVED'
          ), 0) AS receipt_backed_collected_amount,

          GREATEST(
            COALESCE((
              SELECT SUM(r."receivedAmount")
              FROM public.project_payment_receipts r
              WHERE r."projectId" = p.id
                AND r."isHidden" = false
                AND r."approvalStatus"
                  IN ('APPROVED', 'PENDING')
            ), 0),
            0
          ) AS recorded_receipt_amount

        FROM public.project p
        WHERE p.id = $1
          AND p."isHidden" = false
      )
      SELECT
        project_value::numeric(16,2)::text
          AS "projectValue",

        collected_amount::numeric(16,2)::text
          AS "collectedAmount",

        receipt_backed_collected_amount
          ::numeric(16,2)::text
          AS "receiptBackedCollectedAmount",

        recorded_receipt_amount
          ::numeric(16,2)::text
          AS "recordedReceiptAmount",

        GREATEST(
          project_value - collected_amount,
          0
        )::numeric(16,2)::text
          AS "outstandingAmount"

      FROM financial
      `,
      [projectId],
    );

    if (!rows.length) {
      throw new NotFoundException('Project not found');
    }

    return rows[0];
  }

  private async findActiveDispute(
    manager: EntityManager,
    projectId: number,
  ): Promise<ProjectDispute | null> {
    return manager
      .getRepository(ProjectDispute)
      .createQueryBuilder('dispute')
      .where('dispute.projectId = :projectId', { projectId })
      .andWhere('dispute.status NOT IN (:...statuses)', {
        statuses: [
          ProjectDisputeStatus.RESOLVED,
          ProjectDisputeStatus.WITHDRAWN,
        ],
      })
      .getOne();
  }

  private async addHistory(
    manager: EntityManager,
    dispute: ProjectDispute,
    actor: DisputeActor,
    action: ProjectDisputeHistoryAction,
    options: {
      previousStatus?: ProjectDisputeStatus | null;
      newStatus?: ProjectDisputeStatus | null;
      remarks?: string | null;
      metadata?: Record<string, unknown> | null;
    } = {},
  ): Promise<void> {
    const repository = manager.getRepository(
      ProjectDisputeHistory,
    );

    await repository.save(
      repository.create({
        disputeId: dispute.id,
        action,
        previousStatus: options.previousStatus ?? null,
        newStatus: options.newStatus ?? null,
        remarks: options.remarks ?? null,
        metadata: options.metadata ?? null,
        performedBy: actor.id,
        performedByName: actor.name,
      }),
    );
  }

  async getProjectDisputeSummary(
    rawProjectId: number,
    currentUser: any,
  ) {
    const projectId = this.validateId(
      rawProjectId,
      'project ID',
    );

    return this.runDisputeTransaction(
      'REPEATABLE READ',
      async (manager) => {
        const actor = await this.getActor(
          manager,
          currentUser,
          VIEW_ROLES,
        );

        const project = await this.getProject(
          manager,
          projectId,
        );

        const activeDispute = await this.findActiveDispute(
          manager,
          projectId,
        );

        const linkedLegalCase = activeDispute
          ? await manager.getRepository(LegalCase).findOne({
              where: { id: activeDispute.legalCaseId },
            })
          : null;

        const canAccessDisputeDetails =
          !activeDispute ||
          (
            Boolean(linkedLegalCase) &&
            (
              actor.roles.includes(UserRole.OWNER) ||
              !linkedLegalCase?.isConfidential ||
              (
                actor.roles.includes(UserRole.LEGAL_ADVISOR) &&
                linkedLegalCase?.assignedAdvisorId === actor.id
              )
            )
          );

        this.assertProjectAccess(
          project,
          actor,
          Boolean(activeDispute) && canAccessDisputeDetails,
        );

        const financial = await this.getFinancialSnapshot(
          manager,
          projectId,
        );

        const outstanding = this.moneyToCents(
          financial.outstandingAmount,
          'outstanding amount',
        );

        const recordedDisputed = activeDispute
          ? this.moneyToCents(
              activeDispute.disputedAmount,
              'disputed amount',
            )
          : BigInt(0);

        const effectiveDisputed =
          recordedDisputed > outstanding
            ? outstanding
            : recordedDisputed;

        const regularOutstanding =
          outstanding - effectiveDisputed;

        const canCreate =
          this.hasAnyRole(actor, CREATE_ROLES) &&
          (
            this.hasAnyRole(actor, GLOBAL_PROJECT_ROLES) ||
            Number(project.projectOwnerId) === actor.id
          );

        return {
          projectId,
          customerName: project.customerName,
          projectSerial: project.projectSerial,

          ...financial,

          isDisputed: Boolean(activeDispute),

          disputeDetailsRestricted:
            Boolean(activeDispute) && !canAccessDisputeDetails,

          activeDispute: activeDispute && canAccessDisputeDetails
            ? {
                id: activeDispute.id,
                disputeNumber: activeDispute.disputeNumber,
                status: activeDispute.status,
                disputedAmount: activeDispute.disputedAmount,
                createdAt: activeDispute.createdAt,
              }
            : null,

          effectiveDisputedOutstanding:
            this.centsToMoney(effectiveDisputed),

          regularOutstanding:
            this.centsToMoney(regularOutstanding),

          canMarkDisputed:
            canCreate &&
            !activeDispute,
        };
      },
    );
  }

  async createDispute(
    rawProjectId: number,
    body: any,
    currentUser: any,
  ) {
    const projectId = this.validateId(
      rawProjectId,
      'project ID',
    );

    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body)
    ) {
      throw new BadRequestException(
        'A valid dispute request is required',
      );
    }

    const allowedFields = [
      'reason',
      'source',
      'remarks',
    ];

    if (
      Object.keys(body).some(
        (field) => !allowedFields.includes(field),
      )
    ) {
      throw new BadRequestException(
        'Invalid dispute request fields',
      );
    }

    if (
      !Object.values(ProjectDisputeReason).includes(body.reason)
    ) {
      throw new BadRequestException('Invalid dispute reason');
    }

    if (
      !Object.values(ProjectDisputeSource).includes(body.source)
    ) {
      throw new BadRequestException('Invalid dispute source');
    }

    const remarks = this.requiredText(
      body.remarks,
      'Dispute remarks',
    );

    try {
      return await this.runDisputeTransaction(
        async (manager) => {
          const actor = await this.getActor(
            manager,
            currentUser,
            CREATE_ROLES,
          );

          const project = await this.getProject(
            manager,
            projectId,
            true,
          );

          this.assertProjectAccess(project, actor);

          const existing = await this.findActiveDispute(
            manager,
            projectId,
          );

          if (existing) {
            throw new ConflictException(
              'This project already has an active dispute',
            );
          }

          const financial = await this.getFinancialSnapshot(
            manager,
            projectId,
          );

          const disputedAmount =
            financial.outstandingAmount;

          const sequence = await manager.query(
            `
            SELECT nextval(
              'public.project_dispute_id_seq'
            )::text AS id
            `,
          );

          const disputeId = Number(sequence[0]?.id);

          if (
            !Number.isSafeInteger(disputeId) ||
            disputeId <= 0
          ) {
            throw new BadRequestException(
              'Unable to generate dispute ID',
            );
          }

          const year = new Intl.DateTimeFormat('en-IN', {
            year: 'numeric',
            timeZone: 'Asia/Kolkata',
          }).format(new Date());

          const disputeNumber =
            `DSP-${year}-${String(disputeId).padStart(6, '0')}`;

          const customerName =
            String(project.customerName || '').trim() ||
            `Project #${projectId}`;

          const description = [
            'Automatically generated payment dispute referral.',
            'This is an internal draft, not a filed legal proceeding.',
            `Dispute number: ${disputeNumber}`,
            `Project ID: ${projectId}`,
            `Project serial: ${project.projectSerial || '-'}`,
            `Customer: ${customerName}`,
            `Branch: ${project.branchName || '-'}`,
            `Project value: INR ${financial.projectValue}`,
            `Collected amount: INR ${financial.collectedAmount}`,
            `Outstanding amount: INR ${financial.outstandingAmount}`,
            `Reason: ${body.reason}`,
            `Reported by: ${actor.name}`,
            `Source: ${body.source}`,
            `Remarks: ${remarks}`,
          ].join('\n');

          const legalCase = await this.legalService.createCase(
            {
              title: `Payment Dispute - ${customerName}`.slice(0, 255),
              caseType: 'Payment Dispute',
              direction: LegalCaseDirection.FILED_BY_COMPANY,
              priority: LegalCasePriority.MEDIUM,
              projectId,
              assignedAdvisorId: null,
              description,
              remarks,
              isConfidential: false,
            },
            {
              id: actor.id,
              roles: actor.roles,
            },
            manager,
          );

          const partyRepository = manager.getRepository(
            LegalCaseParty,
          );

          await partyRepository.save(
            partyRepository.create({
              caseId: legalCase.id,
              partyType: LegalPartyType.CUSTOMER,
              partyRole: LegalPartyRole.RESPONDENT,
              partyName: customerName.slice(0, 255),
              phone: project.customerPhone || null,
              isPrimaryParty: true,
            }),
          );

          const repository = manager.getRepository(
            ProjectDispute,
          );

          const dispute = await repository.save(
            repository.create({
              id: disputeId,
              projectId,
              legalCaseId: legalCase.id,
              disputeNumber,
              status: ProjectDisputeStatus.OPEN,
              reason: body.reason,
              source: body.source,
              initialRemarks: remarks,
              projectValueAtOpening: financial.projectValue,
              collectedAmountAtOpening: financial.collectedAmount,
              outstandingAmountAtOpening: financial.outstandingAmount,
              initialDisputedAmount: disputedAmount,
              disputedAmount,
              createdBy: actor.id,
              createdByName: actor.name,
              updatedBy: actor.id,
            }),
          );

          await this.addHistory(
            manager,
            dispute,
            actor,
            ProjectDisputeHistoryAction.CREATED,
            {
              newStatus: ProjectDisputeStatus.OPEN,
              remarks,
              metadata: {
                ...financial,
                disputedAmount,
                source: body.source,
                reason: body.reason,
              },
            },
          );

          await this.addHistory(
            manager,
            dispute,
            actor,
            ProjectDisputeHistoryAction.LEGAL_CASE_CREATED,
            {
              remarks: 'Draft legal case automatically created',
              metadata: {
                legalCaseId: legalCase.id,
                legalCaseNumber: legalCase.caseNumber,
              },
            },
          );

          return {
            message: 'Project marked as disputed successfully',
            dispute,
            legalCase: {
              id: legalCase.id,
              caseNumber: legalCase.caseNumber,
              status: legalCase.status,
            },
          };
        },
      );
    } catch (error) {
      const dbError = (error as any)?.driverError;

      if (
        dbError?.code === '23505' &&
        dbError?.constraint === 'uq_project_dispute_active'
      ) {
        throw new ConflictException(
          'This project already has an active dispute',
        );
      }

      throw error;
    }
  }

  private buildAccessibleDisputeQuery(
    manager: EntityManager,
    actor: DisputeActor,
  ) {
    const qb = manager
      .getRepository(ProjectDispute)
      .createQueryBuilder('dispute')
      .innerJoin(
        Project,
        'project',
        'project.id = dispute.projectId',
      )
      .innerJoin(
        LegalCase,
        'legal',
        'legal.id = dispute.legalCaseId',
      )
      .leftJoin(
        User,
        'advisor',
        'advisor.id = legal.assignedAdvisorId',
      )
      .where('project.isHidden = false');

    if (
      !this.hasAnyRole(actor, GLOBAL_PROJECT_ROLES) &&
      !actor.roles.includes(UserRole.LEGAL_ADVISOR)
    ) {
      qb.andWhere(
        'project.projectOwnerId = :actorId',
        { actorId: actor.id },
      );
    }

    if (!actor.roles.includes(UserRole.OWNER)) {
      if (actor.roles.includes(UserRole.LEGAL_ADVISOR)) {
        qb.andWhere(
          new Brackets((sub) => {
            sub
              .where('legal.isConfidential = false')
              .orWhere(
                'legal.assignedAdvisorId = :confidentialAdvisorId',
                { confidentialAdvisorId: actor.id },
              );
          }),
        );
      } else {
        qb.andWhere('legal.isConfidential = false');
      }
    }

    return qb;
  }

  private projectValueExpression(): string {
    return `
      GREATEST(
        COALESCE(
          NULLIF(project."finalCost", 0),
          NULLIF(project."netAmount", 0),
          NULLIF(project."projectCost", 0),
          0
        ),
        0
      )
    `;
  }

  private projectCollectedExpression(): string {
    return `
      GREATEST(
        COALESCE((
          SELECT SUM(payment."paidAmount")
          FROM public.project_payment_installments payment
          WHERE payment."projectId" = project.id
            AND payment."isHidden" = false
            AND payment."approvalStatus" = 'APPROVED'
        ), 0),
        0
      )
    `;
  }

  private projectOutstandingExpression(): string {
    return `
      GREATEST(
        (${this.projectValueExpression()}) -
        (${this.projectCollectedExpression()}),
        0
      )
    `;
  }

  private effectiveDisputedExpression(): string {
    return `
      CASE
        WHEN dispute.status IN ('RESOLVED', 'WITHDRAWN')
          THEN 0
        ELSE LEAST(
          dispute."disputedAmount",
          (${this.projectOutstandingExpression()})
        )
      END
    `;
  }

  private selectDisputeDisplay(qb: any) {
    return qb
      .select('dispute.*')
      .addSelect('project.customerName', 'customerName')
      .addSelect('project.customerPhone', 'customerPhone')
      .addSelect('project.projectSerial', 'projectSerial')
      .addSelect('project.branchName', 'branchName')
      .addSelect('project.city', 'city')
      .addSelect('project.projectOwnerId', 'projectOwnerId')
      .addSelect('project.projectOwnerName', 'projectOwnerName')
      .addSelect('project.status', 'projectStatus')
      .addSelect('legal.caseNumber', 'legalCaseNumber')
      .addSelect('legal.status', 'legalCaseStatus')
      .addSelect('legal.assignedAdvisorId', 'assignedAdvisorId')
      .addSelect('legal.isArchived', 'legalCaseArchived')
      .addSelect('advisor.name', 'assignedAdvisorName')
      .addSelect(
        this.projectValueExpression(),
        'currentProjectValue',
      )
      .addSelect(
        this.projectCollectedExpression(),
        'currentCollectedAmount',
      )
      .addSelect(
        this.projectOutstandingExpression(),
        'currentOutstandingAmount',
      )
      .addSelect(
        this.effectiveDisputedExpression(),
        'effectiveDisputedOutstanding',
      )
      .addSelect(
        `
        (${this.projectOutstandingExpression()}) -
        (${this.effectiveDisputedExpression()})
        `,
        'regularOutstanding',
      )
      .addSelect(
        `
        GREATEST(
          FLOOR(
            EXTRACT(EPOCH FROM (
              COALESCE(dispute."closedAt", NOW())
              - dispute."createdAt"
            )) / 86400
          ),
          0
        )::integer
        `,
        'daysOpen',
      );
  }

  private getPermissions(actor: DisputeActor) {
    const canResolve = this.hasAnyRole(actor, [
      UserRole.OWNER,
      UserRole.PAYMENT_MANAGER,
      UserRole.ACCOUNT_MANAGER,
    ]);

    const canUpdateStatus =
      canResolve ||
      actor.roles.includes(UserRole.PROJECT_MANAGER) ||
      actor.roles.includes(UserRole.LEGAL_ADVISOR);

    return {
      canAddRemarks: true,
      canUpdateStatus,
      canResolve,
    };
  }

  async listDisputes(query: any, currentUser: any) {
    return this.runDisputeTransaction(
      'REPEATABLE READ',
      (manager) =>
        this.listDisputesWithManager(
          manager,
          query,
          currentUser,
        ),
    );
  }

  private async listDisputesWithManager(
    manager: EntityManager,
    query: any,
    currentUser: any,
  ) {
        const actor = await this.getActor(
          manager,
          currentUser,
          VIEW_ROLES,
        );

        const page = this.validateId(
          query.page ?? 1,
          'page',
        );

        const limit = Math.min(
          this.validateId(query.limit ?? 25, 'limit'),
          100,
        );

        const scope = query.scope ?? 'ACTIVE';

        if (
          !['ACTIVE', 'RESOLVED', 'WITHDRAWN', 'ALL']
            .includes(scope)
        ) {
          throw new BadRequestException(
            'Invalid dispute scope',
          );
        }

        const qb = this.buildAccessibleDisputeQuery(
          manager,
          actor,
        );

        if (scope === 'ACTIVE') {
          qb.andWhere(
            "dispute.status NOT IN ('RESOLVED', 'WITHDRAWN')",
          );
        } else if (scope !== 'ALL') {
          qb.andWhere('dispute.status = :scope', {
            scope,
          });
        }

        if (query.status) {
          if (
            !Object.values(ProjectDisputeStatus)
              .includes(query.status)
          ) {
            throw new BadRequestException(
              'Invalid dispute status',
            );
          }

          qb.andWhere('dispute.status = :status', {
            status: query.status,
          });
        }

        if (query.reason) {
          if (
            !Object.values(ProjectDisputeReason)
              .includes(query.reason)
          ) {
            throw new BadRequestException(
              'Invalid dispute reason',
            );
          }

          qb.andWhere('dispute.reason = :reason', {
            reason: query.reason,
          });
        }

        if (query.source) {
          if (
            !Object.values(ProjectDisputeSource)
              .includes(query.source)
          ) {
            throw new BadRequestException(
              'Invalid dispute source',
            );
          }

          qb.andWhere('dispute.source = :source', {
            source: query.source,
          });
        }

        if (query.search) {
          const search = this.requiredText(
            query.search,
            'Search',
            255,
          );

          qb.andWhere(
            new Brackets((sub) => {
              sub
                .where('project.customerName ILIKE :search')
                .orWhere('project.customerPhone ILIKE :search')
                .orWhere('project.projectSerial ILIKE :search')
                .orWhere('CAST(project.id AS TEXT) ILIKE :search')
                .orWhere('dispute.disputeNumber ILIKE :search')
                .orWhere('legal.caseNumber ILIKE :search');
            }),
            { search: `%${search}%` },
          );
        }

        if (query.branch) {
          qb.andWhere('project.branchName ILIKE :branch', {
            branch: this.requiredText(
              query.branch,
              'Branch',
              255,
            ),
          });
        }

        if (query.city) {
          qb.andWhere('project.city ILIKE :city', {
            city: this.requiredText(
              query.city,
              'City',
              255,
            ),
          });
        }

        if (query.projectId) {
          qb.andWhere('dispute.projectId = :projectId', {
            projectId: this.validateId(
              query.projectId,
              'project ID',
            ),
          });
        }

        if (query.projectOwnerId) {
          qb.andWhere(
            'project.projectOwnerId = :projectOwnerId',
            {
              projectOwnerId: this.validateId(
                query.projectOwnerId,
                'project owner ID',
              ),
            },
          );
        }

        if (query.advisorId === 'UNASSIGNED') {
          qb.andWhere('legal.assignedAdvisorId IS NULL');
        } else if (query.advisorId) {
          qb.andWhere(
            'legal.assignedAdvisorId = :advisorId',
            {
              advisorId: this.validateId(
                query.advisorId,
                'advisor ID',
              ),
            },
          );
        }

        const validateDate = (
          value: unknown,
          label: string,
        ): string => {
          if (
            typeof value !== 'string' ||
            !/^\d{4}-\d{2}-\d{2}$/.test(value)
          ) {
            throw new BadRequestException(
              `${label} must use YYYY-MM-DD format`,
            );
          }

          const date = new Date(`${value}T00:00:00Z`);

          if (
            Number.isNaN(date.getTime()) ||
            date.toISOString().slice(0, 10) !== value
          ) {
            throw new BadRequestException(
              `Invalid ${label}`,
            );
          }

          return value;
        };

        if (query.fromDate) {
          qb.andWhere(
            `(dispute."createdAt" AT TIME ZONE
              'Asia/Kolkata')::date >= CAST(:fromDate AS date)`,
            {
              fromDate: validateDate(
                query.fromDate,
                'From date',
              ),
            },
          );
        }

        if (query.toDate) {
          qb.andWhere(
            `(dispute."createdAt" AT TIME ZONE
              'Asia/Kolkata')::date <= CAST(:toDate AS date)`,
            {
              toDate: validateDate(
                query.toDate,
                'To date',
              ),
            },
          );
        }

        if (
          query.fromDate &&
          query.toDate &&
          query.fromDate > query.toDate
        ) {
          throw new BadRequestException(
            'From date cannot be after To date',
          );
        }

        const total = await qb.clone().getCount();

        const summary = await qb
          .clone()
          .select('COUNT(*)::integer', 'totalDisputes')
          .addSelect(
            'COUNT(DISTINCT dispute."projectId")::integer',
            'uniqueProjects',
          )
          .addSelect(
            `COUNT(*) FILTER (
              WHERE dispute.status NOT IN (
                'RESOLVED', 'WITHDRAWN'
              )
            )::integer`,
            'activeDisputes',
          )
          .addSelect(
            `COUNT(*) FILTER (
              WHERE dispute.status = 'RESOLVED'
            )::integer`,
            'resolvedDisputes',
          )
          .addSelect(
            `COUNT(*) FILTER (
              WHERE dispute.status = 'WITHDRAWN'
            )::integer`,
            'withdrawnDisputes',
          )
          .addSelect(
            `COALESCE(SUM(
              ${this.effectiveDisputedExpression()}
            ), 0)::numeric(18,2)::text`,
            'totalDisputedOutstanding',
          )
          .getRawOne();

        const statusCounts = await qb
          .clone()
          .select('dispute.status', 'status')
          .addSelect('COUNT(*)::integer', 'count')
          .groupBy('dispute.status')
          .getRawMany();

        const data = await this.selectDisputeDisplay(
          qb.clone(),
        )
          .orderBy('dispute.createdAt', 'DESC')
          .addOrderBy('dispute.id', 'DESC')
          .offset((page - 1) * limit)
          .limit(limit)
          .getRawMany();

        return {
          data,
          summary,
          statusCounts,
          permissions: this.getPermissions(actor),
          pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
          },
        };
  }

  async getDisputeDetails(
    rawDisputeId: number,
    currentUser: any,
  ) {
    const disputeId = this.validateId(
      rawDisputeId,
      'dispute ID',
    );

    return this.runDisputeTransaction(
      'REPEATABLE READ',
      async (manager) => {
        const actor = await this.getActor(
          manager,
          currentUser,
          VIEW_ROLES,
        );

        const qb = this.buildAccessibleDisputeQuery(
          manager,
          actor,
        ).andWhere('dispute.id = :disputeId', {
          disputeId,
        });

        const dispute = await this.selectDisputeDisplay(qb)
          .getRawOne();

        if (!dispute) {
          throw new NotFoundException(
            'Dispute not found or access denied',
          );
        }

        const history = await manager
          .getRepository(ProjectDisputeHistory)
          .find({
            where: { disputeId },
            order: {
              createdAt: 'DESC',
              id: 'DESC',
            },
          });



        const isClosed = [
          ProjectDisputeStatus.RESOLVED,
          ProjectDisputeStatus.WITHDRAWN,
        ].includes(dispute.status);

        return {
          dispute,
          history,
          isClosed,
          permissions: {
            ...this.getPermissions(actor),
            canAddRemarks: !isClosed,
            canUpdateStatus:
              !isClosed &&
              this.getPermissions(actor).canUpdateStatus,
            canResolve:
              !isClosed &&
              this.getPermissions(actor).canResolve,
          },
        };
      },
    );
  }

  private async getAccessibleDisputeForUpdate(
    manager: EntityManager,
    disputeId: number,
    actor: DisputeActor,
  ): Promise<ProjectDispute> {
    const dispute = await this.buildAccessibleDisputeQuery(
      manager,
      actor,
    )
      .andWhere('dispute.id = :disputeId', {
        disputeId,
      })
      .setLock(
        'pessimistic_write',
        undefined,
        ['dispute', 'legal'],
      )
      .getOne();

    if (!dispute) {
      throw new NotFoundException(
        'Dispute not found or access denied',
      );
    }

    if (
      [
        ProjectDisputeStatus.RESOLVED,
        ProjectDisputeStatus.WITHDRAWN,
      ].includes(dispute.status)
    ) {
      throw new ConflictException(
        'This dispute has already been closed',
      );
    }

    return dispute;
  }

  async updateDisputeStatus(
    rawDisputeId: number,
    body: any,
    currentUser: any,
  ) {
    const disputeId = this.validateId(
      rawDisputeId,
      'dispute ID',
    );

    const status = body?.status as ProjectDisputeStatus;

    if (!Object.values(ProjectDisputeStatus).includes(status)) {
      throw new BadRequestException(
        'Invalid dispute status',
      );
    }

    const remarks = this.requiredText(
      body?.remarks,
      'Status update remarks',
    );

    const isClosing =
      status === ProjectDisputeStatus.RESOLVED ||
      status === ProjectDisputeStatus.WITHDRAWN;

    return this.runDisputeTransaction(
      async (manager) => {
        const actor = await this.getActor(
          manager,
          currentUser,
          VIEW_ROLES,
        );

        const permissions = this.getPermissions(actor);

        if (isClosing && !permissions.canResolve) {
          throw new ForbiddenException(
            'You are not authorised to close this dispute',
          );
        }

        if (!isClosing && !permissions.canUpdateStatus) {
          throw new ForbiddenException(
            'You are not authorised to update dispute status',
          );
        }

        const dispute =
          await this.getAccessibleDisputeForUpdate(
            manager,
            disputeId,
            actor,
          );

        if (dispute.status === status) {
          throw new BadRequestException(
            'Dispute already has this status',
          );
        }

        const previousStatus = dispute.status;

        dispute.status = status;
        dispute.updatedBy = actor.id;

        if (isClosing) {
          dispute.closedBy = actor.id;
          dispute.closedAt = new Date();
          dispute.closureRemarks = remarks;
        }

        const saved = await manager
          .getRepository(ProjectDispute)
          .save(dispute);

        const action =
          status === ProjectDisputeStatus.RESOLVED
            ? ProjectDisputeHistoryAction.RESOLVED
            : status === ProjectDisputeStatus.WITHDRAWN
              ? ProjectDisputeHistoryAction.WITHDRAWN
              : ProjectDisputeHistoryAction.STATUS_CHANGED;

        await this.addHistory(
          manager,
          saved,
          actor,
          action,
          {
            previousStatus,
            newStatus: status,
            remarks,
          },
        );

        return {
          message: isClosing
            ? 'Dispute closed successfully'
            : 'Dispute status updated successfully',
          dispute: saved,
          isDisputed: !isClosing,
        };
      },
    );
  }

  async addDisputeRemarks(
    rawDisputeId: number,
    body: any,
    currentUser: any,
  ) {
    const disputeId = this.validateId(
      rawDisputeId,
      'dispute ID',
    );

    const remarks = this.requiredText(
      body?.remarks,
      'Remarks',
    );

    return this.runDisputeTransaction(
      async (manager) => {
        const actor = await this.getActor(
          manager,
          currentUser,
          VIEW_ROLES,
        );

        const dispute =
          await this.getAccessibleDisputeForUpdate(
            manager,
            disputeId,
            actor,
          );

        await this.addHistory(
          manager,
          dispute,
          actor,
          ProjectDisputeHistoryAction.REMARK_ADDED,
          {
            remarks,
            previousStatus: dispute.status,
            newStatus: dispute.status,
          },
        );

        dispute.updatedBy = actor.id;

        await manager
          .getRepository(ProjectDispute)
          .save(dispute);

        return {
          message: 'Dispute remarks added successfully',
        };
      },
    );
  }



  private async getDisputeLegalContext(
    rawDisputeId: number,
    currentUser: any,
    allowedRoles: UserRole[],
    requireActive = false,
  ) {
    const disputeId = this.validateId(
      rawDisputeId,
      'dispute ID',
    );

    return this.runDisputeTransaction(
      'REPEATABLE READ',
      async (manager) => {
        const actor = await this.getActor(
          manager,
          currentUser,
          allowedRoles,
        );

        const dispute = await this
          .buildAccessibleDisputeQuery(manager, actor)
          .andWhere('dispute.id = :disputeId', {
            disputeId,
          })
          .getOne();

        if (!dispute) {
          throw new NotFoundException(
            'Dispute not found',
          );
        }

        if (
          requireActive &&
          [
            ProjectDisputeStatus.RESOLVED,
            ProjectDisputeStatus.WITHDRAWN,
          ].includes(dispute.status)
        ) {
          throw new ConflictException(
            'This dispute has already been closed',
          );
        }

        return {
          dispute,
          actor,
          legalUser: {
            id: actor.id,
            userId: actor.id,
            roles: actor.roles,
            name: actor.name,
          },
        };
      },
    );
  }

  async getLinkedLegalCase(
    rawDisputeId: number,
    currentUser: any,
  ) {
    const context = await this.getDisputeLegalContext(
      rawDisputeId,
      currentUser,
      [
        UserRole.OWNER,
        UserRole.PAYMENT_MANAGER,
        UserRole.ACCOUNT_MANAGER,
        UserRole.PROJECT_MANAGER,
        UserRole.LEGAL_ADVISOR,
      ],
    );

    const caseId = context.dispute.legalCaseId;
    const user = context.legalUser;

    const [legalCase, parties, hearings] =
      await Promise.all([
        this.legalService.getCase(caseId, user),
        this.legalService.listCaseParties(caseId, user),
        this.legalService.listCaseHearings(caseId, user),
      ]);

    return {
      disputeId: context.dispute.id,
      legalCase,
      parties,
      hearings,
    };
  }

  async listDisputeEvidence(
    rawDisputeId: number,
    currentUser: any,
  ) {
    const context = await this.getDisputeLegalContext(
      rawDisputeId,
      currentUser,
      [
        UserRole.OWNER,
        UserRole.PAYMENT_MANAGER,
        UserRole.ACCOUNT_MANAGER,
        UserRole.PROJECT_MANAGER,
        UserRole.LEGAL_ADVISOR,
      ],
    );

    return this.legalService.listCaseDocuments(
      context.dispute.legalCaseId,
      context.legalUser,
    );
  }

  async getDisputeEvidenceUrl(
    rawDisputeId: number,
    rawDocumentId: number,
    currentUser: any,
    download = false,
  ) {
    const documentId = this.validateId(
      rawDocumentId,
      'document ID',
    );

    const context = await this.getDisputeLegalContext(
      rawDisputeId,
      currentUser,
      [
        UserRole.OWNER,
        UserRole.PAYMENT_MANAGER,
        UserRole.ACCOUNT_MANAGER,
        UserRole.PROJECT_MANAGER,
        UserRole.LEGAL_ADVISOR,
      ],
    );

    return this.legalService.getCaseDocumentUrl(
      context.dispute.legalCaseId,
      documentId,
      context.legalUser,
      download,
    );
  }

  async uploadDisputeEvidence(
    rawDisputeId: number,
    file: any,
    body: any,
    currentUser: any,
  ) {
    const context = await this.getDisputeLegalContext(
      rawDisputeId,
      currentUser,
      VIEW_ROLES,
      true,
    );

    const title = this.requiredText(
      body?.title,
      'Evidence title',
      255,
    );

    const category = this.requiredText(
      body?.category,
      'Evidence category',
      100,
    );

    const allowedCategories = [
      'PAYMENT_PROOF',
      'AGREEMENT',
      'CUSTOMER_CORRESPONDENCE',
      'SETTLEMENT_DOCUMENT',
      'LEGAL_NOTICE',
      'INSTALLATION_PROOF',
      'OTHER',
    ];

    if (!allowedCategories.includes(category)) {
      throw new BadRequestException(
        'Invalid evidence category',
      );
    }

    if (
      body?.remarks !== undefined &&
      body?.remarks !== null &&
      (
        typeof body.remarks !== 'string' ||
        body.remarks.length > 5000
      )
    ) {
      throw new BadRequestException(
        'Evidence remarks must be text up to 5000 characters',
      );
    }

    const document =
      await this.legalService.uploadCaseDocument(
        context.dispute.legalCaseId,
        file,
        {
          title,
          category,
          remarks: body?.remarks,
        },
        context.legalUser,
        async (manager, pendingDocument) => {
          const actor = await this.getActor(
            manager,
            currentUser,
            VIEW_ROLES,
          );

          const dispute =
            await this.getAccessibleDisputeForUpdate(
              manager,
              context.dispute.id,
              actor,
            );

          if (
            dispute.legalCaseId !==
            pendingDocument.caseId
          ) {
            throw new ConflictException(
              'Dispute legal case linkage has changed',
            );
          }

          const legalCase = await manager
            .getRepository(LegalCase)
            .findOne({
              where: {
                id: dispute.legalCaseId,
                isArchived: false,
              },
            });

          if (!legalCase) {
            throw new ConflictException(
              'Linked legal case is unavailable',
            );
          }

          const repository = manager.getRepository(
            LegalCaseDocument,
          );

          pendingDocument.uploadedBy = actor.id;

          const savedDocument =
            await repository.save(pendingDocument);

          await this.addHistory(
            manager,
            dispute,
            actor,
            ProjectDisputeHistoryAction.EVIDENCE_UPLOADED,
            {
              previousStatus: dispute.status,
              newStatus: dispute.status,
              remarks: 'Evidence document uploaded',
              metadata: {
                documentId: savedDocument.id,
                legalCaseId: dispute.legalCaseId,
                title: savedDocument.title,
                category: savedDocument.category,
                fileName: savedDocument.fileName,
                mimeType: savedDocument.mimeType,
                fileSize: savedDocument.fileSize,
              },
            },
          );

          return savedDocument;
        },
      ).catch((error) =>
        this.rethrowDisputeTransactionError(error),
      );

    return {
      message: 'Evidence uploaded successfully',
      document: {
        id: document.id,
        title: document.title,
        category: document.category,
        fileName: document.fileName,
        mimeType: document.mimeType,
        fileSize: document.fileSize,
        uploadedBy: document.uploadedBy,
        createdAt: document.createdAt,
      },
    };
  }



  async getFilterOptions(
    query: any,
    currentUser: any,
  ) {
    const type = query?.type;

    if (
      ![
        'ADVISOR',
        'PROJECT_OWNER',
        'BRANCH',
        'CITY',
      ].includes(type)
    ) {
      throw new BadRequestException(
        'Invalid filter option type',
      );
    }

    if (
      query?.search !== undefined &&
      (
        typeof query.search !== 'string' ||
        query.search.length > 100
      )
    ) {
      throw new BadRequestException(
        'Invalid filter search',
      );
    }

    const search = (query?.search ?? '').trim();

    return this.runDisputeTransaction(
      'REPEATABLE READ',
      async (manager) => {
        const actor = await this.getActor(
          manager,
          currentUser,
          VIEW_ROLES,
        );

        const qb = this.buildAccessibleDisputeQuery(
          manager,
          actor,
        );

        let idExpression: string;
        let nameExpression: string;

        switch (type) {
          case 'ADVISOR':
            idExpression = 'advisor.id';
            nameExpression = 'advisor.name';
            break;

          case 'PROJECT_OWNER':
            idExpression = 'project."projectOwnerId"';
            nameExpression = 'project."projectOwnerName"';
            break;

          case 'BRANCH':
            idExpression = 'project."branchName"';
            nameExpression = 'project."branchName"';
            break;

          default:
            idExpression = 'project.city';
            nameExpression = 'project.city';
            break;
        }

        qb.select(idExpression, 'id')
          .addSelect(nameExpression, 'name')
          .distinct(true)
          .andWhere(`${idExpression} IS NOT NULL`)
          .andWhere(
            `NULLIF(TRIM(${nameExpression}), '') IS NOT NULL`,
          );

        if (search) {
          qb.andWhere(
            `POSITION(
              LOWER(:filterSearch)
              IN LOWER(${nameExpression})
            ) > 0`,
            {
              filterSearch: search,
            },
          );
        }

        const items = await qb
          .orderBy(nameExpression, 'ASC')
          .addOrderBy(idExpression, 'ASC')
          .limit(50)
          .getRawMany();

        let hasUnassignedAdvisor = false;

        if (type === 'ADVISOR') {
          const unassignedCount = await this
            .buildAccessibleDisputeQuery(manager, actor)
            .andWhere(
              'legal."assignedAdvisorId" IS NULL',
            )
            .getCount();

          hasUnassignedAdvisor = unassignedCount > 0;
        }

        return {
          items,
          hasUnassignedAdvisor,
        };
      },
    );
  }

  async exportDisputesCsv(
    query: any,
    currentUser: any,
  ) {
    return this.runDisputeTransaction(
      'REPEATABLE READ',
      async (manager) => {
    await this.getActor(
      manager,
      currentUser,
      [
        UserRole.OWNER,
        UserRole.PAYMENT_MANAGER,
        UserRole.ACCOUNT_MANAGER,
        UserRole.PROJECT_MANAGER,
      ],
    );

    const firstPage = await this.listDisputesWithManager(
      manager,
      {
        ...query,
        page: 1,
        limit: 100,
      },
      currentUser,
    );

    const totalPages = Math.max(
      Number(firstPage.pagination.totalPages || 1),
      1,
    );

    if (totalPages > 100) {
      throw new BadRequestException(
        'Export exceeds 10,000 records. Apply additional filters before exporting.',
      );
    }

    const records: any[] = [...firstPage.data];

    for (let page = 2; page <= totalPages; page++) {
      const result = await this.listDisputesWithManager(
        manager,
        {
          ...query,
          page,
          limit: 100,
        },
        currentUser,
      );

      records.push(...result.data);
    }

    const uniqueRecords = Array.from(
      new Map(
        records.map((record) => [
          record.id,
          record,
        ]),
      ).values(),
    );

    const escapeCsvCell = (value: unknown): string => {
      let text =
        value === null || value === undefined
          ? ''
          : value instanceof Date
            ? value.toISOString()
            : String(value);

      if (/^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(text)) {
        text = "'" + text;
      }

      return `"${text.replace(/"/g, '""')}"`;
    };

    const headers = [
      'Dispute Number',
      'Project ID',
      'Project Serial',
      'Customer Name',
      'Contact Number',
      'Branch',
      'City',
      'Project Owner',
      'Dispute Status',
      'Dispute Reason',
      'Reported From',
      'Current Project Value',
      'Current Collected Amount',
      'Current Outstanding Amount',
      'Recorded Disputed Amount',
      'Effective Disputed Outstanding',
      'Regular Outstanding',
      'Legal Case Number',
      'Legal Case Status',
      'Assigned Legal Advisor',
      'Days Open',
      'Reported By',
      'Reported At',
      'Closed At',
    ];

    const csvRows = [
      headers.map(escapeCsvCell).join(','),

      ...uniqueRecords.map((record) =>
        [
          record.disputeNumber,
          record.projectId,
          record.projectSerial,
          record.customerName,
          record.customerPhone,
          record.branchName,
          record.city,
          record.projectOwnerName,
          record.status,
          record.reason,
          record.source,
          record.currentProjectValue,
          record.currentCollectedAmount,
          record.currentOutstandingAmount,
          record.disputedAmount,
          record.effectiveDisputedOutstanding,
          record.regularOutstanding,
          record.legalCaseNumber,
          record.legalCaseStatus,
          record.assignedAdvisorName || 'Unassigned',
          record.daysOpen,
          record.createdByName,
          record.createdAt,
          record.closedAt,
        ]
          .map(escapeCsvCell)
          .join(','),
      ),
    ];

    return {
      totalDisputes: uniqueRecords.length,
      csvContent: '\uFEFF' + csvRows.join('\r\n'),
    };
      },
    );
  }


}
