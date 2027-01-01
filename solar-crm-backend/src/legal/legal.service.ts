
import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Brackets, DataSource, EntityManager } from 'typeorm';
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'crypto';
import { Project } from '../project/project.entity';
import { LegalCaseDocument } from './legal-case-document.entity';
import {
  LegalCase,
  LegalCaseDirection,
  LegalCasePriority,
  LegalCaseStatus,
} from './legal-case.entity';

import {
  LegalCaseParty,
  LegalPartyType,
  LegalPartyRole,
} from './legal-case-party.entity';

import { User, UserRole } from '../users/user.entity';
import {
  LegalCaseHearing,
  LegalHearingStatus,
} from './legal-case-hearing.entity';

@Injectable()
export class LegalService {
  constructor(
    @InjectRepository(LegalCase)
    private readonly caseRepository: Repository<LegalCase>,

    @InjectRepository(LegalCaseParty)
    private readonly partyRepository: Repository<LegalCaseParty>,

    @InjectRepository(LegalCaseHearing)
    private readonly hearingRepository: Repository<LegalCaseHearing>,

    @InjectRepository(LegalCaseDocument)
    private readonly documentRepository: Repository<LegalCaseDocument>,

    @InjectRepository(User)
    private readonly userRepository: Repository<User>,

    @InjectRepository(Project)
  private readonly projectRepository: Repository<Project>,

  private readonly dataSource: DataSource,
  ) {}

  private canAccessLegalCase(
  legalCase: LegalCase,
  user: any,
): boolean {
  if (!legalCase.isConfidential) {
    return true;
  }

  const rolesValue = user?.roles ?? user?.role;

  const roles = Array.isArray(rolesValue)
    ? rolesValue
    : typeof rolesValue === 'string'
      ? rolesValue.split(',').map((role) => role.trim())
      : [];

  if (roles.includes(UserRole.OWNER)) {
    return true;
  }

  const userId = Number(
    user?.userId ?? user?.sub ?? user?.id,
  );

  return (
    roles.includes(UserRole.LEGAL_ADVISOR) &&
    Number.isSafeInteger(userId) &&
    userId > 0 &&
    legalCase.assignedAdvisorId !== null &&
    legalCase.assignedAdvisorId === userId
  );
}

private assertLegalCaseAccess(
  legalCase: LegalCase,
  user: any,
): void {
  if (!this.canAccessLegalCase(legalCase, user)) {
    throw new ForbiddenException(
      'You do not have access to this legal case',
    );
  }
}

  async createCase(
    body: any,
    user: any,
    transactionManager?: EntityManager,
  ) {
    if (
  !body ||
  typeof body !== 'object' ||
  Array.isArray(body)
) {
  throw new BadRequestException(
    'A valid legal case request body is required',
  );
}

if (
  typeof body.title !== 'string' ||
  typeof body.caseType !== 'string'
) {
  throw new BadRequestException(
    'Case title and case type must be text',
  );
}

const title = body.title.trim();
const caseType = body.caseType.trim();

if (body.isConfidential === true) {
  const roles = user?.roles ?? [];

  if (!roles.includes(UserRole.OWNER)) {
    throw new ForbiddenException(
      'Only OWNER can create confidential legal cases',
    );
  }
}

    const validateOptionalText = (
  value: unknown,
  fieldName: string,
  maxLength: number,
): string | null => {
  if (value === undefined || value === null || value === '') {
    return null;
  }

  if (typeof value !== 'string') {
    throw new BadRequestException(
      `${fieldName} must be text`,
    );
  }

  const trimmed = value.trim();

  if (!trimmed) return null;

  if (trimmed.length > maxLength) {
    throw new BadRequestException(
      `${fieldName} cannot exceed ${maxLength} characters`,
    );
  }

  return trimmed;
};

if (title.length > 255) {
  throw new BadRequestException(
    'Case title cannot exceed 255 characters',
  );
}

if (caseType.length > 100) {
  throw new BadRequestException(
    'Case type cannot exceed 100 characters',
  );
}

const courtOrAuthority = validateOptionalText(
  body.courtOrAuthority,
  'Court or authority',
  255,
);

const externalCaseNumber = validateOptionalText(
  body.externalCaseNumber,
  'External case number',
  150,
);

    if (!title || !caseType) {
      throw new BadRequestException(
        'Case title and case type are required',
      );
    }

    if (
      !Object.values(LegalCaseDirection).includes(body.direction)
    ) {
      throw new BadRequestException('Invalid case direction');
    }

    const advisorId =
      body.assignedAdvisorId === undefined ||
      body.assignedAdvisorId === null ||
      body.assignedAdvisorId === ''
        ? null
        : Number(body.assignedAdvisorId);

    if (advisorId !== null) {
      if (!Number.isInteger(advisorId) || advisorId <= 0) {
        throw new BadRequestException('Invalid advisor ID');
      }

      const advisor = await (transactionManager?.getRepository(User) ?? this.userRepository).findOne({
        where: { id: advisorId, isHidden: false },
      });

      if (
        !advisor ||
        !advisor.roles?.includes(UserRole.LEGAL_ADVISOR)
      ) {
        throw new BadRequestException(
          'Assigned user must be an active Legal Advisor',
        );
      }
    }

    const projectId =
      body.projectId === undefined ||
      body.projectId === null ||
      body.projectId === ''
        ? null
        : Number(body.projectId);

    if (
      projectId !== null &&
      (!Number.isInteger(projectId) || projectId <= 0)
    ) {
      throw new BadRequestException('Invalid project ID');
    }

    if (projectId !== null) {
  const projectExists = await (transactionManager?.getRepository(Project) ?? this.projectRepository).exist({
    where: { id: projectId },
  });

  if (!projectExists) {
    throw new BadRequestException(
      'Selected project does not exist',
    );
  }
}

    const status = LegalCaseStatus.DRAFT;

    const priority =
  body.priority === undefined ||
  body.priority === null ||
  body.priority === ''
    ? LegalCasePriority.MEDIUM
    : body.priority;

if (
  !Object.values(LegalCasePriority).includes(priority)
) {
  throw new BadRequestException(
    'Invalid legal case priority',
  );
}

    const isConfidential = body.isConfidential === true;

    const validateDate = (
  value: unknown,
  fieldName: string,
): string | null => {
  if (value === undefined || value === null || value === '') {
    return null;
  }

  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    throw new BadRequestException(
      `${fieldName} must be in YYYY-MM-DD format`,
    );
  }

  const parsed = new Date(`${value}T00:00:00.000Z`);

  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== value
  ) {
    throw new BadRequestException(
      `${fieldName} is not a valid date`,
    );
  }

  return value;
};

const filingNumber = validateOptionalText(
  body.filingNumber,
  'Filing number',
  100,
);

const firNumber = validateOptionalText(
  body.firNumber,
  'FIR number',
  100,
);

const cnrNumber = validateOptionalText(
  body.cnrNumber,
  'CNR number',
  16,
);

const actName = validateOptionalText(
  body.actName,
  'Act name',
  255,
);

const actSection = validateOptionalText(
  body.actSection,
  'Act section',
  150,
);

const filingDate = validateDate(
  body.filingDate,
  'Filing date',
);

const nextHearingDate = validateDate(
  body.nextHearingDate,
  'Next hearing date',
);


const persistCase = async (manager: EntityManager) => {
  const sequenceResult: Array<{ id: string }> =
    await manager.query(
      `SELECT nextval('public.legal_case_id_seq')::text AS id`,
    );

  const caseId = Number(sequenceResult[0]?.id);

  if (!Number.isSafeInteger(caseId) || caseId <= 0) {
    throw new BadRequestException(
      'Unable to generate legal case ID',
    );
  }

  const caseNumber = `LEG-${new Date().getFullYear()}-${String(
    caseId,
  ).padStart(6, '0')}`;


const insertedCases: LegalCase[] = await manager.query(
  `
  INSERT INTO public.legal_case (
    id,
    "caseNumber",
    title,
    description,
    direction,
    "caseType",
    status,
    priority,
    "projectId",
    "assignedAdvisorId",
    "courtOrAuthority",
    "externalCaseNumber",
    "filingDate",
    "nextHearingDate",
    remarks,
    "isConfidential",
    "createdBy",
    "updatedBy",
    "filingNumber",
    "firNumber",
    "cnrNumber",
    "actName",
    "actSection"
  )
  VALUES (
    $1, $2, $3, $4, $5, $6,
    $7, $8, $9, $10, $11, $12,
    $13, $14, $15, $16, $17, $18,
    $19, $20, $21, $22, $23
  )
  RETURNING *
  `,
  [
    caseId,
    caseNumber,
    title,
    body.description
      ? String(body.description).trim()
      : null,
    body.direction,
    caseType,
    status,
    priority,
    projectId,
    advisorId,
    courtOrAuthority,
    externalCaseNumber,
    filingDate,
    nextHearingDate,
    body.remarks || null,
    isConfidential,
    user.id,
    user.id,
    filingNumber,
    firNumber,
    cnrNumber,
    actName,
    actSection,
  ],
);

return insertedCases[0];
};

return transactionManager
  ? persistCase(transactionManager)
  : this.dataSource.transaction(persistCase);

  }


async getCalendar(
    month: string,
    user: any,
    upcomingRange?: {
      startDate: string;
      endDate: string;
    },
  ) {
    if (
      typeof month !== 'string' ||
      !/^[1-9][0-9]{3}-(0[1-9]|1[0-2])$/.test(month)
    ) {
      throw new BadRequestException(
        'Month must use YYYY-MM format',
      );
    }

    const [year, monthNumber] = month.split('-').map(Number);

    const startDate =
      upcomingRange?.startDate ?? `${month}-01`;

    const endDate =
      upcomingRange?.endDate ??
      new Date(
        Date.UTC(year, monthNumber, 1),
      ).toISOString().slice(0, 10);

    const rolesValue = user?.roles ?? user?.role;

    const roles = Array.isArray(rolesValue)
      ? rolesValue
      : typeof rolesValue === 'string'
        ? rolesValue.split(',').map((role) => role.trim())
        : [];

    const userId = Number(
      user?.userId ?? user?.sub ?? user?.id,
    );

    const isOwner = roles.includes(UserRole.OWNER);

    const isAdvisor =
      roles.includes(UserRole.LEGAL_ADVISOR) &&
      Number.isSafeInteger(userId) &&
      userId > 0;

    const accessCondition = isOwner
      ? 'TRUE'
      : isAdvisor
        ? '(c."isConfidential" = false OR c."assignedAdvisorId" = $3)'
        : 'c."isConfidential" = false';

    const parameters: any[] = [startDate, endDate];

    if (!isOwner && isAdvisor) {
      parameters.push(userId);
    }

    const rows = await this.dataSource.query(
      `
      WITH accessible_cases AS (
        SELECT
          c.id,
          c."caseNumber",
          c.title,
          c."caseType",
          c.status,
          c.priority,
          c."courtOrAuthority",
          c."assignedAdvisorId",
          c."isConfidential",
          c."nextHearingDate"
        FROM public.legal_case c
        WHERE c."isArchived" = false
          AND ${accessCondition}
          ${
            upcomingRange
              ? `AND c.status::text NOT IN (
                  'SETTLED', 'WITHDRAWN', 'CLOSED'
                )`
              : ''
          }
      ),
      calendar_events AS (
        SELECT
          c.id AS "caseId",
          h."hearingDate" AS "eventDate",
          h.id AS "hearingId",
          h.status::text AS "hearingStatus",
          COALESCE(
            h."courtOrAuthority",
            c."courtOrAuthority"
          ) AS "eventCourt",
          'HEARING'::text AS source,
          1 AS "sourcePriority"
        FROM accessible_cases c
        INNER JOIN public.legal_case_hearing h
          ON h."caseId" = c.id
        WHERE h."hearingDate" >= $1::date
          AND h."hearingDate" < $2::date


        UNION ALL

        SELECT
          c.id,
          c."nextHearingDate",
          NULL::integer,
          'SCHEDULED'::text,
          c."courtOrAuthority",
          'NEXT_HEARING'::text,
          2
        FROM accessible_cases c
        WHERE c."nextHearingDate" >= $1::date
          AND c."nextHearingDate" < $2::date
          AND NOT EXISTS (
            SELECT 1
            FROM public.legal_case_hearing h
            WHERE h."caseId" = c.id
              AND h."hearingDate" = c."nextHearingDate"
          )

      ),
      unique_events AS (
        SELECT DISTINCT ON ("caseId", "eventDate")
          *
        FROM calendar_events
        ORDER BY
          "caseId",
          "eventDate",
          "sourcePriority",
          "hearingId" DESC NULLS LAST
      )
      SELECT
        e."caseId",
        e."eventDate"::text AS date,
        e."hearingId",
        e."hearingStatus",
        e.source,
        e."eventCourt" AS "courtOrAuthority",
        c."caseNumber",
        c.title,
        c."caseType",
        c.status AS "caseStatus",
        c.priority,
        c."assignedAdvisorId",
        c."isConfidential"
      FROM unique_events e
      INNER JOIN accessible_cases c
        ON c.id = e."caseId"
      ${
        upcomingRange
          ? `WHERE e."hearingStatus" = 'SCHEDULED'`
          : ''
      }
      ORDER BY e."eventDate", c."caseNumber"
      `,
      parameters,
    );

    const counts: Record<string, number> = {};

    for (const row of rows) {
      counts[row.date] = (counts[row.date] ?? 0) + 1;
    }

    return {
      month,
      startDate,
      endDateExclusive: endDate,
      totalEvents: rows.length,
      counts,
      events: rows,
    };
  }

  async getUpcomingHearings(days: any, user: any) {
    const requestedDays =
      days === undefined ? '7' : days;

    if (
      typeof requestedDays !== 'string' ||
      !['1', '7', '30'].includes(requestedDays)
    ) {
      throw new BadRequestException(
        'Days must be 1, 7 or 30',
      );
    }

    const numberOfDays = Number(requestedDays);

    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());

    const part = (type: string) =>
      parts.find((item) => item.type === type)?.value ?? '';

    const startDate =
      `${part('year')}-${part('month')}-${part('day')}`;

    const end = new Date(
      `${startDate}T00:00:00.000Z`,
    );

    end.setUTCDate(
      end.getUTCDate() + numberOfDays,
    );

    const endDate = end.toISOString().slice(0, 10);

    const result = await this.getCalendar(
      startDate.slice(0, 7),
      user,
      { startDate, endDate },
    );

    return {
      days: numberOfDays,
      startDate,
      endDateExclusive: endDate,
      totalEvents: result.totalEvents,
      counts: result.counts,
      events: result.events,
    };
  }

  async lookupLegalAdvisors(search: any) {
    if (
      search !== undefined &&
      (typeof search !== 'string' || search.length > 100)
    ) {
      throw new BadRequestException(
        'Invalid advisor search',
      );
    }

    const term = (search ?? '').trim();

    const qb = this.userRepository
      .createQueryBuilder('advisor')
      .select('advisor.id', 'id')
      .addSelect('advisor.name', 'name')
      .where('advisor.isHidden = false')
      .andWhere(
        ":advisorRole = ANY(string_to_array(advisor.roles, ','))",
        {
          advisorRole: UserRole.LEGAL_ADVISOR,
        },
      );

    if (term) {
      const escaped = term.replace(/[\\%_]/g, '\\$&');

      qb.andWhere(
        "advisor.name ILIKE :search ESCAPE '\\'",
        {
          search: `%${escaped}%`,
        },
      );
    }

    const advisors = await qb
      .orderBy('advisor.name', 'ASC')
      .addOrderBy('advisor.id', 'ASC')
      .limit(30)
      .getRawMany();

    return {
      items: advisors.map((advisor) => ({
        id: Number(advisor.id),
        name: advisor.name,
      })),
    };
  }

  async lookupLegalProjects(search: any) {
    if (
      search !== undefined &&
      (typeof search !== 'string' || search.length > 100)
    ) {
      throw new BadRequestException(
        'Invalid project search',
      );
    }

    const term = (search ?? '').trim();

    if (term.length < 2) {
      return { items: [] };
    }

    const escaped = term.replace(/[\\%_]/g, '\\$&');

    const qb = this.projectRepository
      .createQueryBuilder('project')
      .select([
        'project.id',
        'project.projectSerial',
        'project.customerName',
        'project.customerPhone',
        'project.city',
        'project.branchName',
        'project.status',
        'project.projectWorkState',
        'project.isHidden',
        'project.cancelledAt',
      ])
      .where(
        new Brackets((sub) => {
          sub.where(
            "project.customerName ILIKE :search ESCAPE '\\'",
          )
          .orWhere(
            "project.customerPhone ILIKE :search ESCAPE '\\'",
          )
          .orWhere(
            "project.projectSerial ILIKE :search ESCAPE '\\'",
          )
          .orWhere(
            "project.city ILIKE :search ESCAPE '\\'",
          )
          .orWhere(
            "project.branchName ILIKE :search ESCAPE '\\'",
          );

          if (
            /^\d+$/.test(term) &&
            Number.isSafeInteger(Number(term)) &&
            Number(term) > 0 &&
            Number(term) <= 2147483647
          ) {
            sub.orWhere('project.id = :projectId', {
              projectId: Number(term),
            });
          }
        }),
      )
      .setParameter('search', `%${escaped}%`)
      .orderBy('project.id', 'DESC')
      .take(30);

    const projects = await qb.getMany();

    return {
      items: projects.map((project) => {
        const phone = String(
          project.customerPhone ?? '',
        ).replace(/\D/g, '');

        return {
          id: project.id,
          projectSerial: project.projectSerial,
          customerName: project.customerName,
          maskedPhone:
            phone.length >= 4
              ? `******${phone.slice(-4)}`
              : null,
          city: project.city,
          branchName: project.branchName,
          status: project.status,
          projectWorkState: project.projectWorkState,
          isHidden: project.isHidden,
          isCancelled: Boolean(project.cancelledAt),
        };
      }),
    };
  }

  private async enrichLegalCaseDisplay(
    cases: LegalCase[],
  ) {
    if (!cases.length) return [];

    const advisorIds = [
      ...new Set(
        cases
          .map((item) => item.assignedAdvisorId)
          .filter((id): id is number => id != null),
      ),
    ];

    const projectIds = [
      ...new Set(
        cases
          .map((item) => item.projectId)
          .filter((id): id is number => id != null),
      ),
    ];

    const [advisors, projects] = await Promise.all([
      advisorIds.length
        ? this.userRepository
            .createQueryBuilder('advisor')
            .select(['advisor.id', 'advisor.name'])
            .where('advisor.id IN (:...advisorIds)', {
              advisorIds,
            })
            .getMany()
        : Promise.resolve([]),

      projectIds.length
        ? this.projectRepository
            .createQueryBuilder('project')
            .select([
              'project.id',
              'project.customerName',
              'project.projectSerial',
              'project.status',
              'project.isHidden',
              'project.cancelledAt',
            ])
            .where('project.id IN (:...projectIds)', {
              projectIds,
            })
            .getMany()
        : Promise.resolve([]),
    ]);

    const advisorMap = new Map(
      advisors.map((advisor) => [advisor.id, advisor]),
    );

    const projectMap = new Map(
      projects.map((project) => [project.id, project]),
    );

    return cases.map((legalCase) => {
      const advisor = legalCase.assignedAdvisorId != null
        ? advisorMap.get(legalCase.assignedAdvisorId)
        : undefined;

      const project = legalCase.projectId != null
        ? projectMap.get(legalCase.projectId)
        : undefined;

      return {
        ...legalCase,
        assignedAdvisorName: advisor?.name ?? null,
        projectCustomerName: project?.customerName ?? null,
        projectSerial: project?.projectSerial ?? null,
        linkedProjectStatus: project?.status ?? null,
        linkedProjectHidden: project?.isHidden ?? null,
        linkedProjectCancelled: project
          ? Boolean(project.cancelledAt)
          : null,
      };
    });
  }

  async listCases(query: any, user: any) {
  if (
    query.status &&
    !Object.values(LegalCaseStatus).includes(query.status)
  ) {
    throw new BadRequestException('Invalid legal case status');
  }

  if (
    query.direction &&
    !Object.values(LegalCaseDirection).includes(query.direction)
  ) {
    throw new BadRequestException('Invalid legal case direction');
  }

  if (query.projectId !== undefined) {
    const projectId = Number(query.projectId);

    if (!Number.isSafeInteger(projectId) || projectId <= 0) {
      throw new BadRequestException('Invalid project ID');
    }
  }

  const qb = this.caseRepository.createQueryBuilder('legal');



    if (query.status) {
      qb.andWhere('legal.status = :status', {
        status: query.status,
      });
    }

    if (query.direction) {
      qb.andWhere('legal.direction = :direction', {
        direction: query.direction,
      });
    }

    if (query.projectId) {
      qb.andWhere('legal.projectId = :projectId', {
        projectId: Number(query.projectId),
      });
    }

    const searchModes = [
      'GENERAL',
      'CASE_NUMBER',
      'PARTY_NAME',
      'CASE_TYPE',
      'COURT',
      'HEARING_DATE',
      'FILING_DATE',
      'FILING_NUMBER',
      'FIR_NUMBER',
      'CNR_NUMBER',
      'ACT_SECTION',
      'ADVOCATE',
    ];

    const searchBy = query.searchBy ?? 'GENERAL';

    if (
      typeof searchBy !== 'string' ||
      !searchModes.includes(searchBy)
    ) {
      throw new BadRequestException('Invalid legal search category');
    }

    if (query.search !== undefined) {
      if (
        typeof query.search !== 'string' ||
        query.search.length > 100
      ) {
        throw new BadRequestException(
          'Search must be text and cannot exceed 100 characters',
        );
      }

      const search = query.search.trim();

      if (search) {
        if (
          searchBy === 'HEARING_DATE' ||
          searchBy === 'FILING_DATE'
        ) {
          const parsed = new Date(
            `${search}T00:00:00.000Z`,
          );

          if (
            !/^\d{4}-\d{2}-\d{2}$/.test(search) ||
            Number.isNaN(parsed.getTime()) ||
            parsed.toISOString().slice(0, 10) !== search
          ) {
            throw new BadRequestException(
              'Search date must be a valid YYYY-MM-DD date',
            );
          }

          if (searchBy === 'FILING_DATE') {
            qb.andWhere(
              'legal.filingDate = :searchDate',
              { searchDate: search },
            );
          } else {
            qb.andWhere(
              new Brackets((sub) => {
                sub
                  .where(
                    'legal.nextHearingDate = :searchDate',
                  )
                  .orWhere(
                    `EXISTS (
                      SELECT 1
                      FROM public.legal_case_hearing h
                      WHERE h."caseId" = legal.id
                        AND h."hearingDate" = :searchDate
                    )`,
                  );
              }),
              { searchDate: search },
            );
          }
        } else {
          const escapedSearch = search.replace(
            /[\\%_]/g,
            '\\$&',
          );

          const params = {
            search: `%${escapedSearch}%`,
          };

          switch (searchBy) {
            case 'CASE_NUMBER':
              qb.andWhere(
                new Brackets((sub) => {
                  sub
                    .where(
                      "legal.caseNumber ILIKE :search ESCAPE '\\'",
                    )
                    .orWhere(
                      "legal.externalCaseNumber ILIKE :search ESCAPE '\\'",
                    );
                }),
                params,
              );
              break;

            case 'PARTY_NAME':
              qb.andWhere(
                `EXISTS (
                  SELECT 1
                  FROM public.legal_case_party p
                  WHERE p."caseId" = legal.id
                    AND p."partyName" ILIKE :search ESCAPE '\\'
                )`,
                params,
              );
              break;

            case 'FILING_NUMBER':
              qb.andWhere(
                "legal.filingNumber ILIKE :search ESCAPE '\\'",
                params,
              );
              break;

            case 'FIR_NUMBER':
              qb.andWhere(
                "legal.firNumber ILIKE :search ESCAPE '\\'",
                params,
              );
              break;

            case 'CNR_NUMBER':
              qb.andWhere(
                "legal.cnrNumber ILIKE :search ESCAPE '\\'",
                params,
              );
              break;

            case 'ACT_SECTION':
              qb.andWhere(
                new Brackets((sub) => {
                  sub
                    .where(
                      "legal.actName ILIKE :search ESCAPE '\\'",
                    )
                    .orWhere(
                      "legal.actSection ILIKE :search ESCAPE '\\'",
                    );
                }),
                params,
              );
              break;

            case 'ADVOCATE':
              qb.andWhere(
                `EXISTS (
                  SELECT 1
                  FROM public."user" advisor
                  WHERE advisor.id = legal."assignedAdvisorId"
                    AND advisor.name ILIKE :search ESCAPE '\\'
                )`,
                params,
              );
              break;

            case 'CASE_TYPE':
              qb.andWhere(
                "legal.caseType ILIKE :search ESCAPE '\\'",
                params,
              );
              break;

            case 'COURT':
              qb.andWhere(
                new Brackets((sub) => {
                  sub
                    .where(
                      "legal.courtOrAuthority ILIKE :search ESCAPE '\\'",
                    )
                    .orWhere(
                      `EXISTS (
                        SELECT 1
                        FROM public.legal_case_hearing h
                        WHERE h."caseId" = legal.id
                          AND h."courtOrAuthority" ILIKE :search ESCAPE '\\'
                      )`,
                    );
                }),
                params,
              );
              break;

            default:
              qb.andWhere(
                new Brackets((sub) => {
                  sub
                    .where(
                      "legal.title ILIKE :search ESCAPE '\\'",
                    )
                    .orWhere(
                      "legal.caseNumber ILIKE :search ESCAPE '\\'",
                    )
                    .orWhere(
                      "legal.externalCaseNumber ILIKE :search ESCAPE '\\'",
                    );
                }),
                params,
              );
          }
        }
      }
    }

    qb.andWhere('legal.isArchived = false');

const rolesValue = user?.roles ?? user?.role;

const roles = Array.isArray(rolesValue)
  ? rolesValue
  : typeof rolesValue === 'string'
    ? rolesValue.split(',').map((role) => role.trim())
    : [];

const userId = Number(
  user?.userId ?? user?.sub ?? user?.id,
);

if (!roles.includes(UserRole.OWNER)) {
  if (
    roles.includes(UserRole.LEGAL_ADVISOR) &&
    Number.isSafeInteger(userId) &&
    userId > 0
  ) {
    qb.andWhere(
      new Brackets((sub) => {
        sub
          .where('legal.isConfidential = false')
          .orWhere(
            '(legal.isConfidential = true AND legal.assignedAdvisorId = :currentUserId)',
            { currentUserId: userId },
          );
      }),
    );
  } else {
    qb.andWhere('legal.isConfidential = false');
  }
}

if (
  query.scope !== undefined &&
  !['ALL', 'MY_CASES'].includes(query.scope)
) {
  throw new BadRequestException('Invalid legal case scope');
}

if (query.scope === 'MY_CASES') {
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    throw new ForbiddenException('Invalid authenticated user');
  }

  if (roles.includes(UserRole.LEGAL_ADVISOR)) {
    qb.andWhere(
      new Brackets((sub) => {
        sub
          .where('legal.createdBy = :myCaseUserId')
          .orWhere('legal.assignedAdvisorId = :myCaseUserId');
      }),
      { myCaseUserId: userId },
    );
  } else {
    qb.andWhere(
      'legal.createdBy = :myCaseUserId',
      { myCaseUserId: userId },
    );
  }
}

qb.orderBy('legal.createdAt', 'DESC');

    const parsePagination = (
  value: unknown,
  fallback: number,
  fieldName: string,
): number => {
  if (value === undefined || value === '') {
    return fallback;
  }

  if (
    typeof value !== 'string' ||
    !/^[1-9]\d*$/.test(value)
  ) {
    throw new BadRequestException(
      `${fieldName} must be a positive integer`,
    );
  }

  const parsed = Number(value);

  if (!Number.isSafeInteger(parsed)) {
    throw new BadRequestException(
      `Invalid ${fieldName}`,
    );
  }

  return parsed;
};

const page = parsePagination(query.page, 1, 'Page');

const limit = Math.min(
  100,
  parsePagination(query.limit, 20, 'Limit'),
);

    const [data, total] = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      data: await this.enrichLegalCaseDisplay(data),
      total,
      page,
      limit,
    };
  }

  async updateCase(id: number, body: any, user: any) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new BadRequestException('A valid legal case request body is required');
  }

  const allowedFields = [
    'title',
    'description',
    'direction',
    'caseType',
    'status',
    'priority',
    'projectId',
    'assignedAdvisorId',
    'courtOrAuthority',
    'externalCaseNumber',
    'filingNumber',
    'firNumber',
    'cnrNumber',
    'actName',
    'actSection',
    'filingDate',
    'remarks',
    'isConfidential',
  ];

  const providedFields = Object.keys(body);

  if (
    providedFields.length === 0 ||
    providedFields.some((field) => !allowedFields.includes(field))
  ) {
    throw new BadRequestException(
      'No valid editable legal case fields provided',
    );
  }

  const optionalText = (
    value: unknown,
    fieldName: string,
    maxLength?: number,
  ): string | null => {
    if (value === null || value === '') return null;

    if (typeof value !== 'string') {
      throw new BadRequestException(`${fieldName} must be text`);
    }

    const trimmed = value.trim();

    if (maxLength && trimmed.length > maxLength) {
      throw new BadRequestException(
        `${fieldName} cannot exceed ${maxLength} characters`,
      );
    }

    return trimmed || null;
  };

  const validateDate = (
    value: unknown,
    fieldName: string,
  ): string | null => {
    if (value === null || value === '') return null;

    if (
      typeof value !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
      throw new BadRequestException(
        `${fieldName} must use YYYY-MM-DD format`,
      );
    }

    const parsed = new Date(`${value}T00:00:00.000Z`);

    if (
      Number.isNaN(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== value
    ) {
      throw new BadRequestException(`${fieldName} is not a valid date`);
    }

    return value;
  };

  const changes: Partial<LegalCase> = {};

  if (body.title !== undefined) {
    const title = optionalText(body.title, 'Case title', 255);
    if (!title) {
      throw new BadRequestException('Case title is required');
    }
    changes.title = title;
  }

  if (body.caseType !== undefined) {
    const caseType = optionalText(body.caseType, 'Case type', 100);
    if (!caseType) {
      throw new BadRequestException('Case type is required');
    }
    changes.caseType = caseType;
  }

  if (body.description !== undefined) {
    changes.description = optionalText(body.description, 'Description');
  }

  if (body.courtOrAuthority !== undefined) {
    changes.courtOrAuthority = optionalText(
      body.courtOrAuthority,
      'Court or authority',
      255,
    );
  }

  if (body.externalCaseNumber !== undefined) {
    changes.externalCaseNumber = optionalText(
      body.externalCaseNumber,
      'External case number',
      150,
    );
  }

    if (body.filingNumber !== undefined) {
    changes.filingNumber = optionalText(
      body.filingNumber,
      'Filing number',
      100,
    );
  }

  if (body.firNumber !== undefined) {
    changes.firNumber = optionalText(
      body.firNumber,
      'FIR number',
      100,
    );
  }

  if (body.cnrNumber !== undefined) {
    changes.cnrNumber = optionalText(
      body.cnrNumber,
      'CNR number',
      16,
    );
  }

  if (body.actName !== undefined) {
    changes.actName = optionalText(
      body.actName,
      'Act name',
      255,
    );
  }

  if (body.actSection !== undefined) {
    changes.actSection = optionalText(
      body.actSection,
      'Act section',
      150,
    );
  }

  if (body.remarks !== undefined) {
    changes.remarks = optionalText(body.remarks, 'Remarks');
  }

  if (body.filingDate !== undefined) {
    changes.filingDate = validateDate(body.filingDate, 'Filing date');
  }

  if (body.direction !== undefined) {
    if (!Object.values(LegalCaseDirection).includes(body.direction)) {
      throw new BadRequestException('Invalid case direction');
    }
    changes.direction = body.direction;
  }

  if (body.status !== undefined) {
    if (!Object.values(LegalCaseStatus).includes(body.status)) {
      throw new BadRequestException('Invalid legal case status');
    }
    changes.status = body.status;
  }

  if (body.priority !== undefined) {
    if (!Object.values(LegalCasePriority).includes(body.priority)) {
      throw new BadRequestException('Invalid legal case priority');
    }
    changes.priority = body.priority;
  }

  if (body.isConfidential !== undefined) {
  const rolesValue = user?.roles ?? user?.role;

  const roles = Array.isArray(rolesValue)
    ? rolesValue
    : typeof rolesValue === 'string'
      ? rolesValue.split(',').map((role) => role.trim())
      : [];

  if (!roles.includes(UserRole.OWNER)) {
    throw new ForbiddenException(
      'Only OWNER can change legal case confidentiality',
    );
  }

  if (typeof body.isConfidential !== 'boolean') {
    throw new BadRequestException(
      'Confidentiality must be true or false',
    );
  }

  changes.isConfidential = body.isConfidential;
}

  if (body.projectId !== undefined) {
    const projectId =
      body.projectId === null || body.projectId === ''
        ? null
        : Number(body.projectId);

    if (
      projectId !== null &&
      (!Number.isSafeInteger(projectId) || projectId <= 0)
    ) {
      throw new BadRequestException('Invalid project ID');
    }

    if (projectId !== null) {
      const exists = await this.projectRepository.exist({
        where: { id: projectId },
      });

      if (!exists) {
        throw new BadRequestException('Selected project does not exist');
      }
    }

    changes.projectId = projectId;
  }

  if (body.assignedAdvisorId !== undefined) {
    const advisorId =
      body.assignedAdvisorId === null || body.assignedAdvisorId === ''
        ? null
        : Number(body.assignedAdvisorId);

    if (
      advisorId !== null &&
      (!Number.isSafeInteger(advisorId) || advisorId <= 0)
    ) {
      throw new BadRequestException('Invalid advisor ID');
    }

    if (advisorId !== null) {
      const advisor = await this.userRepository.findOne({
        where: { id: advisorId, isHidden: false },
      });

      if (
        !advisor ||
        !advisor.roles?.includes(UserRole.LEGAL_ADVISOR)
      ) {
        throw new BadRequestException(
          'Assigned user must be an active Legal Advisor',
        );
      }
    }

    changes.assignedAdvisorId = advisorId;
  }

  const updatedBy = Number(user?.userId ?? user?.sub ?? user?.id);

  return this.dataSource.transaction(async (manager) => {
    const repo = manager.getRepository(LegalCase);

    const legalCase = await repo
      .createQueryBuilder('legal')
      .setLock('pessimistic_write')
      .where('legal.id = :id', { id })
      .andWhere('legal.isArchived = false')
      .getOne();

   if (!legalCase) {
  throw new NotFoundException('Legal case not found');
}

if (!this.canAccessLegalCase(legalCase, user)) {
  throw new NotFoundException('Legal case not found');
}

const rolesValue = user?.roles ?? user?.role;

const roles = Array.isArray(rolesValue)
  ? rolesValue
  : typeof rolesValue === 'string'
    ? rolesValue.split(',').map((role) => role.trim())
    : [];

if (
  !roles.includes(UserRole.OWNER) &&
  body.assignedAdvisorId !== undefined &&
  (
    legalCase.isConfidential ||
    changes.isConfidential === true
  )
) {
  throw new ForbiddenException(
    'Only OWNER can reassign a confidential legal case',
  );
}

if (
  changes.projectId !== undefined &&
  changes.projectId !== legalCase.projectId
) {
  const linkedDisputes = await manager.query(
    `
    SELECT id
    FROM public.project_dispute
    WHERE "legalCaseId" = $1
    LIMIT 1
    `,
    [legalCase.id],
  );

  if (linkedDisputes.length > 0) {
    throw new BadRequestException(
      'The project linked to a dispute-generated legal case cannot be changed',
    );
  }
}

Object.assign(legalCase, changes);

    if (Number.isSafeInteger(updatedBy) && updatedBy > 0) {
      legalCase.updatedBy = updatedBy;
    }

    return repo.save(legalCase);
  });
}

 async getCase(id: number, user: any) {
  const legalCase = await this.caseRepository.findOne({
    where: { id, isArchived: false },
  });

  if (!legalCase) {
    throw new NotFoundException('Legal case not found');
  }

  if (!this.canAccessLegalCase(legalCase, user)) {
    throw new NotFoundException('Legal case not found');
  }

  const [result] =
    await this.enrichLegalCaseDisplay([legalCase]);

  return result;
}

   async addCaseParty(caseId: number, body: any, user: any) {
  await this.getCase(caseId, user);

    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body)
    ) {
      throw new BadRequestException(
        'A valid legal party request body is required',
      );
    }

    if (
      !Object.values(LegalPartyType).includes(body.partyType)
    ) {
      throw new BadRequestException('Invalid party type');
    }

    if (
      !Object.values(LegalPartyRole).includes(body.partyRole)
    ) {
      throw new BadRequestException('Invalid party role');
    }

    if (
      typeof body.partyName !== 'string' ||
      !body.partyName.trim() ||
      body.partyName.trim().length > 255
    ) {
      throw new BadRequestException(
        'Party name is required and cannot exceed 255 characters',
      );
    }

    const optionalText = (
      value: unknown,
      fieldName: string,
      maxLength?: number,
    ): string | null => {
      if (value === undefined || value === null || value === '') {
        return null;
      }

      if (typeof value !== 'string') {
        throw new BadRequestException(
          `${fieldName} must be text`,
        );
      }

      const trimmed = value.trim();

      if (maxLength && trimmed.length > maxLength) {
        throw new BadRequestException(
          `${fieldName} cannot exceed ${maxLength} characters`,
        );
      }

      return trimmed || null;
    };

    const linkedRecordId =
      body.linkedRecordId === undefined ||
      body.linkedRecordId === null ||
      body.linkedRecordId === ''
        ? null
        : Number(body.linkedRecordId);

    if (
      linkedRecordId !== null &&
      (!Number.isSafeInteger(linkedRecordId) ||
        linkedRecordId <= 0)
    ) {
      throw new BadRequestException(
        'Linked record ID must be a positive integer',
      );
    }

    if (
      body.isPrimaryParty !== undefined &&
      typeof body.isPrimaryParty !== 'boolean'
    ) {
      throw new BadRequestException(
        'Primary party must be true or false',
      );
    }

    const party = this.partyRepository.create({
      caseId,
      partyType: body.partyType,
      partyRole: body.partyRole,
      partyName: body.partyName.trim(),
      linkedRecordId,
      phone: optionalText(body.phone, 'Phone', 30),
      email: optionalText(body.email, 'Email', 255),
      address: optionalText(body.address, 'Address'),
      remarks: optionalText(body.remarks, 'Remarks'),
      isPrimaryParty: body.isPrimaryParty === true,
    });

    return this.partyRepository.save(party);
  }

  async listCaseParties(caseId: number, user: any) {
  await this.getCase(caseId, user);

    return this.partyRepository.find({
      where: { caseId },
      order: {
        isPrimaryParty: 'DESC',
        id: 'ASC',
      },
    });
  }

    async addCaseHearing(caseId: number, body: any, user: any) {
    await this.getCase(caseId, user);

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new BadRequestException('A valid hearing request body is required');
    }

    const validateDate = (
      value: unknown,
      fieldName: string,
      required = false,
    ): string | null => {
      if (value === undefined || value === null || value === '') {
        if (required) {
          throw new BadRequestException(`${fieldName} is required`);
        }
        return null;
      }

      if (typeof value !== 'string' ||
          !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        throw new BadRequestException(
          `${fieldName} must use YYYY-MM-DD format`,
        );
      }

      const date = new Date(`${value}T00:00:00.000Z`);

      if (
        Number.isNaN(date.getTime()) ||
        date.toISOString().slice(0, 10) !== value
      ) {
        throw new BadRequestException(`${fieldName} is not a valid date`);
      }

      return value;
    };

    const optionalText = (
      value: unknown,
      fieldName: string,
      maxLength?: number,
    ): string | null => {
      if (value === undefined || value === null || value === '') {
        return null;
      }

      if (typeof value !== 'string') {
        throw new BadRequestException(`${fieldName} must be text`);
      }

      const trimmed = value.trim();

      if (maxLength && trimmed.length > maxLength) {
        throw new BadRequestException(
          `${fieldName} cannot exceed ${maxLength} characters`,
        );
      }

      return trimmed || null;
    };

    const hearingDate = validateDate(
      body.hearingDate,
      'Hearing date',
      true,
    )!;

    const nextHearingDate = validateDate(
      body.nextHearingDate,
      'Next hearing date',
    );

    const status = body.status ?? LegalHearingStatus.SCHEDULED;

    if (!Object.values(LegalHearingStatus).includes(status)) {
      throw new BadRequestException('Invalid hearing status');
    }

    if (
      nextHearingDate &&
      nextHearingDate < hearingDate
    ) {
      throw new BadRequestException(
        'Next hearing date cannot be earlier than hearing date',
      );
    }

    const createdBy = Number(user?.userId ?? user?.sub ?? user?.id);

    const hearing = this.hearingRepository.create({
      caseId,
      hearingDate,
      courtOrAuthority: optionalText(
        body.courtOrAuthority,
        'Court or authority',
        255,
      ),
      status,
      outcome: optionalText(body.outcome, 'Outcome'),
      proceedingsNotes: optionalText(
        body.proceedingsNotes,
        'Proceedings notes',
      ),
      nextHearingDate,
      remarks: optionalText(body.remarks, 'Remarks'),
      createdBy:
        Number.isSafeInteger(createdBy) && createdBy > 0
          ? createdBy
          : null,
      updatedBy: null,
    });

        return this.dataSource.transaction(async (manager) => {
      const caseRepo = manager.getRepository(LegalCase);
      const hearingRepo = manager.getRepository(LegalCaseHearing);

      // Lock the parent case to prevent concurrent hearing
      // submissions from updating its next date inconsistently.
      const legalCase = await caseRepo
        .createQueryBuilder('legalCase')
        .setLock('pessimistic_write')
        .where('legalCase.id = :caseId', { caseId })
        .andWhere('legalCase.isArchived = false')
        .getOne();

      if (!legalCase) {
  throw new NotFoundException('Legal case not found');
}

if (!this.canAccessLegalCase(legalCase, user)) {
  throw new NotFoundException('Legal case not found');
}

const savedHearing = await hearingRepo.save(hearing);

      let candidateDate: string | null = null;

      if (status === LegalHearingStatus.SCHEDULED) {
        candidateDate = hearingDate;
      } else if (
        status === LegalHearingStatus.COMPLETED ||
        status === LegalHearingStatus.ADJOURNED ||
        status === LegalHearingStatus.POSTPONED
      ) {
        candidateDate = nextHearingDate;
      }

      if (candidateDate) {
        // Date-only comparison avoids timezone conversion issues.
        const today = new Date().toLocaleDateString('en-CA', {
          timeZone: 'Asia/Kolkata',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        });

        const currentDate = legalCase.nextHearingDate;

        if (
          candidateDate >= today &&
          (!currentDate ||
            currentDate < today ||
            candidateDate > currentDate)
        ) {
          legalCase.nextHearingDate = candidateDate;

          const updatedBy = Number(
            user?.userId ?? user?.sub ?? user?.id,
          );

          legalCase.updatedBy =
            Number.isSafeInteger(updatedBy) && updatedBy > 0
              ? updatedBy
              : null;

          await caseRepo.save(legalCase);
        }
      }

      return savedHearing;
    });
  }

  async listCaseHearings(caseId: number, user: any) {
    await this.getCase(caseId, user);

    return this.hearingRepository.find({
      where: { caseId },
      order: {
        hearingDate: 'DESC',
        id: 'DESC',
      },
    });
  }

    async updateCaseHearing(
    caseId: number,
    hearingId: number,
    body: any,
    user: any,
  ) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new BadRequestException('A valid hearing request body is required');
    }

    const validateDate = (
      value: unknown,
      fieldName: string,
    ): string | null => {
      if (value === undefined || value === null || value === '') {
        return null;
      }

      if (
        typeof value !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value)
      ) {
        throw new BadRequestException(
          `${fieldName} must use YYYY-MM-DD format`,
        );
      }

      const date = new Date(`${value}T00:00:00.000Z`);

      if (
        Number.isNaN(date.getTime()) ||
        date.toISOString().slice(0, 10) !== value
      ) {
        throw new BadRequestException(`${fieldName} is not a valid date`);
      }

      return value;
    };

    const optionalText = (
      value: unknown,
      fieldName: string,
      maxLength?: number,
    ): string | null => {
      if (value === undefined || value === null || value === '') {
        return null;
      }

      if (typeof value !== 'string') {
        throw new BadRequestException(`${fieldName} must be text`);
      }

      const trimmed = value.trim();

      if (maxLength && trimmed.length > maxLength) {
        throw new BadRequestException(
          `${fieldName} cannot exceed ${maxLength} characters`,
        );
      }

      return trimmed || null;
    };

    return this.dataSource.transaction(async (manager) => {
      const caseRepo = manager.getRepository(LegalCase);
      const hearingRepo = manager.getRepository(LegalCaseHearing);

      const legalCase = await caseRepo
        .createQueryBuilder('legalCase')
        .setLock('pessimistic_write')
        .where('legalCase.id = :caseId', { caseId })
        .andWhere('legalCase.isArchived = false')
        .getOne();

      if (!legalCase) {
  throw new NotFoundException('Legal case not found');
}

if (!this.canAccessLegalCase(legalCase, user)) {
  throw new NotFoundException('Legal case not found');
}

const hearing = await hearingRepo.findOne({
  where: { id: hearingId, caseId },
});

      if (!hearing) {
        throw new NotFoundException('Legal hearing not found');
      }

      if (body.hearingDate !== undefined) {
        const date = validateDate(body.hearingDate, 'Hearing date');

        if (!date) {
          throw new BadRequestException('Hearing date is required');
        }

        hearing.hearingDate = date;
      }

      if (body.nextHearingDate !== undefined) {
        hearing.nextHearingDate = validateDate(
          body.nextHearingDate,
          'Next hearing date',
        );
      }

      if (body.status !== undefined) {
        if (!Object.values(LegalHearingStatus).includes(body.status)) {
          throw new BadRequestException('Invalid hearing status');
        }

        hearing.status = body.status;
      }

      if (
        hearing.nextHearingDate &&
        hearing.nextHearingDate < hearing.hearingDate
      ) {
        throw new BadRequestException(
          'Next hearing date cannot be earlier than hearing date',
        );
      }

      if (body.courtOrAuthority !== undefined) {
        hearing.courtOrAuthority = optionalText(
          body.courtOrAuthority,
          'Court or authority',
          255,
        );
      }

      if (body.outcome !== undefined) {
        hearing.outcome = optionalText(body.outcome, 'Outcome');
      }

      if (body.proceedingsNotes !== undefined) {
        hearing.proceedingsNotes = optionalText(
          body.proceedingsNotes,
          'Proceedings notes',
        );
      }

      if (body.remarks !== undefined) {
        hearing.remarks = optionalText(body.remarks, 'Remarks');
      }

      const updatedBy = Number(
        user?.userId ?? user?.sub ?? user?.id,
      );

      hearing.updatedBy =
        Number.isSafeInteger(updatedBy) && updatedBy > 0
          ? updatedBy
          : null;

      const savedHearing = await hearingRepo.save(hearing);

      const hearings = await hearingRepo.find({
        where: { caseId },
      });

      const today = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());

      const upcomingDates: string[] = [];

      for (const item of hearings) {
        let candidate: string | null = null;

        if (item.status === LegalHearingStatus.SCHEDULED) {
          candidate = item.hearingDate;
        } else if (
          item.status === LegalHearingStatus.COMPLETED ||
          item.status === LegalHearingStatus.ADJOURNED ||
          item.status === LegalHearingStatus.POSTPONED
        ) {
          candidate = item.nextHearingDate;
        }

        if (candidate && candidate >= today) {
          upcomingDates.push(candidate);
        }
      }

      upcomingDates.sort();

      const calculatedDate = upcomingDates[0] ?? null;

      if (legalCase.nextHearingDate !== calculatedDate) {
        legalCase.nextHearingDate = calculatedDate;
        legalCase.updatedBy = hearing.updatedBy;

        await caseRepo.save(legalCase);
      }

      return savedHearing;
    });
  }


async uploadCaseDocument(
  caseId: number,
  file: any,
  body: any,
  user: any,
  persistDocument?: (
    manager: EntityManager,
    document: LegalCaseDocument,
  ) => Promise<LegalCaseDocument>,
) {
  await this.getCase(caseId, user);

  if (!file?.buffer || !Buffer.isBuffer(file.buffer)) {
    throw new BadRequestException('Document file is required');
  }

  const title = body?.title;
  const category = body?.category;
  const remarks = body?.remarks;

  if (
    typeof title !== 'string' ||
    !title.trim() ||
    title.trim().length > 255
  ) {
    throw new BadRequestException(
      'Document title is required (maximum 255 characters)',
    );
  }

  if (
    typeof category !== 'string' ||
    !category.trim() ||
    category.trim().length > 100
  ) {
    throw new BadRequestException(
      'Document category is required (maximum 100 characters)',
    );
  }

  if (
    remarks !== undefined &&
    remarks !== null &&
    typeof remarks !== 'string'
  ) {
    throw new BadRequestException('Remarks must be text');
  }

  const mimeType = String(file.mimetype || '').toLowerCase();

  const extensions: Record<string, string> = {
    'application/pdf': 'pdf',
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  };

  const extension = extensions[mimeType];

  if (!extension) {
    throw new BadRequestException(
      'Only PDF, JPG, PNG and WEBP files are allowed',
    );
  }

  const buffer: Buffer = file.buffer;
  const fileSize = buffer.length;

  if (
    fileSize === 0 ||
    fileSize > 25 * 1024 * 1024
  ) {
    throw new BadRequestException(
      'Document must be between 1 byte and 25 MB',
    );
  }

  const validSignature =
    mimeType === 'application/pdf'
      ? buffer.subarray(0, 5).toString('ascii') === '%PDF-'
      : mimeType === 'image/jpeg'
        ? buffer.length >= 3 &&
          buffer[0] === 0xff &&
          buffer[1] === 0xd8 &&
          buffer[2] === 0xff
        : mimeType === 'image/png'
          ? buffer.subarray(0, 8).equals(
              Buffer.from('89504e470d0a1a0a', 'hex'),
            )
          : buffer.length >= 12 &&
            buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
            buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  if (!validSignature) {
    throw new BadRequestException(
      'File content does not match its declared type',
    );
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceKey) {
    throw new BadRequestException(
      'Supabase storage is not configured',
    );
  }

  const supabase = createClient(supabaseUrl, serviceKey);
  const bucket = 'legal-case-documents';

  const filePath =
    `cases/${caseId}/${Date.now()}-${randomUUID()}.${extension}`;

  const upload = await supabase.storage
    .from(bucket)
    .upload(filePath, buffer, {
      contentType: mimeType,
      upsert: false,
    });

  if (upload.error) {
    throw new BadRequestException(
      'Legal document upload failed',
    );
  }

  try {
    // Recheck access before saving metadata.
    await this.getCase(caseId, user);

    const userId = Number(
      user?.userId ?? user?.id ?? user?.sub,
    );

    const document = this.documentRepository.create({
      caseId,
      title: title.trim(),
      category: category.trim(),
      remarks:
        typeof remarks === 'string'
          ? remarks.trim() || null
          : null,
      fileName: String(file.originalname || 'document').slice(0, 255),
      filePath,
      mimeType,
      fileSize: String(fileSize),
      uploadedBy:
        Number.isSafeInteger(userId) && userId > 0
          ? userId
          : null,
      isHidden: false,
    });

    if (persistDocument) {
      return await this.dataSource.transaction(
        (manager) =>
          persistDocument(manager, document),
      );
    }

    return await this.documentRepository.save(document);
  } catch (error) {
    await supabase.storage
      .from(bucket)
      .remove([filePath]);

    throw error;
  }
}


async listCaseDocuments(
  caseId: number,
  user: any,
) {
  // Enforce the parent case's confidentiality rules.
  await this.getCase(caseId, user);

  return this.documentRepository.find({
    where: {
      caseId,
      isHidden: false,
    },
    select: [
      'id',
      'caseId',
      'title',
      'category',
      'remarks',
      'fileName',
      'mimeType',
      'fileSize',
      'uploadedBy',
      'createdAt',
    ],
    order: {
      createdAt: 'DESC',
      id: 'DESC',
    },
  });
}


async getCaseDocumentUrl(
  caseId: number,
  documentId: number,
  user: any,
  download = false,
) {
  // Verify access to the parent legal case.
  await this.getCase(caseId, user);

  const document = await this.documentRepository.findOne({
    where: {
      id: documentId,
      caseId,
      isHidden: false,
    },
  });

  if (!document) {
    throw new NotFoundException(
      'Legal document not found',
    );
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceKey) {
    throw new BadRequestException(
      'Supabase storage is not configured',
    );
  }

  const supabase = createClient(
    supabaseUrl,
    serviceKey,
  );

  const { data, error } = await supabase.storage
    .from('legal-case-documents')
    .createSignedUrl(
      document.filePath,
      60,
      download
        ? { download: document.fileName }
        : undefined,
    );

  if (error || !data?.signedUrl) {
    throw new BadRequestException(
      'Unable to access legal document',
    );
  }

  return {
    url: data.signedUrl,
    expiresIn: 60,
    fileName: document.fileName,
    mimeType: document.mimeType,
  };
}


async hideCaseDocument(
  caseId: number,
  documentId: number,
  user: any,
) {
  await this.getCase(caseId, user);

  const document = await this.documentRepository.findOne({
    where: {
      id: documentId,
      caseId,
      isHidden: false,
    },
  });

  if (!document) {
    throw new NotFoundException(
      'Legal document not found',
    );
  }

  const userId = Number(
    user?.userId ?? user?.id ?? user?.sub,
  );

  document.isHidden = true;
  document.hiddenAt = new Date();
  document.hiddenBy =
    Number.isSafeInteger(userId) && userId > 0
      ? userId
      : null;
  document.hiddenReason = null;

  await this.documentRepository.save(document);

  return {
    success: true,
    message: 'Legal document hidden successfully',
    documentId,
  };
}


}
