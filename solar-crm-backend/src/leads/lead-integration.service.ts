import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';

import {
  createHash,
  timingSafeEqual,
} from 'crypto';

import { DataSource } from 'typeorm';

import {
  Lead,
  LeadPotential,
  LeadStatus,
} from './lead.entity';

import { LeadCategory } from './lead-category.entity';

import { LeadsService } from './leads.service';

import {
  LeadIntegrationReceipt,
  LeadIntegrationReceiptStatus,
} from './lead-integration-receipt.entity';

@Injectable()
export class LeadIntegrationService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly leadsService: LeadsService,
  ) {}

  private authenticate(
    categoryCode: string,
    suppliedKey: unknown,
  ) {
    if (
      !/^[A-Z][A-Z0-9_]{0,79}$/.test(
        categoryCode,
      ) ||
      typeof suppliedKey !== 'string' ||
      suppliedKey.length > 512
    ) {
      throw new UnauthorizedException(
        'Invalid integration credentials',
      );
    }

    let configuredKeys: Record<string, unknown>;

    try {
      configuredKeys = JSON.parse(
        process.env.LEAD_INTEGRATION_KEYS || '{}',
      );
    } catch {
      throw new UnauthorizedException(
        'Integration is unavailable',
      );
    }

    if (
      !configuredKeys ||
      typeof configuredKeys !== 'object' ||
      Array.isArray(configuredKeys) ||
      !Object.prototype.hasOwnProperty.call(
        configuredKeys,
        categoryCode,
      )
    ) {
      throw new UnauthorizedException(
        'Invalid integration credentials',
      );
    }

    const expectedKey =
      configuredKeys[categoryCode];

    if (
      typeof expectedKey !== 'string' ||
      expectedKey.length < 32
    ) {
      throw new UnauthorizedException(
        'Invalid integration credentials',
      );
    }

    const expectedHash = createHash('sha256')
      .update(expectedKey)
      .digest();

    const suppliedHash = createHash('sha256')
      .update(suppliedKey)
      .digest();

    if (
      !timingSafeEqual(
        expectedHash,
        suppliedHash,
      )
    ) {
      throw new UnauthorizedException(
        'Invalid integration credentials',
      );
    }
  }

  private optionalText(
    value: unknown,
    label: string,
    maxLength: number,
  ): string | null {
    if (
      value === undefined ||
      value === null ||
      value === ''
    ) {
      return null;
    }

    if (typeof value !== 'string') {
      throw new BadRequestException(
        `${label} must be text`,
      );
    }

    const normalized = value.trim();

    if (
      normalized.length > maxLength
    ) {
      throw new BadRequestException(
        `${label} is too long`,
      );
    }

    return normalized || null;
  }

  private normalizePhone(
    value: unknown,
  ): string {
    const raw = String(
      value ?? '',
    ).trim();

    const digits = raw.replace(/\D/g, '');

    const valid =
      /^\+?[0-9\s()-]+$/.test(raw) &&
      (
        digits.length === 10 ||
        (
          digits.length === 12 &&
          digits.startsWith('91')
        ) ||
        (
          digits.length === 11 &&
          digits.startsWith('0')
        )
      );

    if (!valid) {
      throw new BadRequestException(
        'Valid customer phone is required',
      );
    }

    return digits.slice(-10);
  }

  private getSourceDate(
    value: unknown,
  ): Date | null {
    if (
      value === undefined ||
      value === null ||
      value === ''
    ) {
      return null;
    }

    if (
      typeof value !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T/.test(value) ||
      !/(Z|[+-]\d{2}:\d{2})$/.test(value)
    ) {
      throw new BadRequestException(
        'sourceCreatedAt must be an ISO datetime with timezone',
      );
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      throw new BadRequestException(
        'Invalid sourceCreatedAt',
      );
    }

    return date;
  }

  async receiveLead(
    requestedCategory: string,
    suppliedKey: unknown,
    body: Record<string, any>,
  ) {
    const categoryCode = String(
      requestedCategory || '',
    ).trim().toUpperCase();

    this.authenticate(
      categoryCode,
      suppliedKey,
    );

    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body)
    ) {
      throw new BadRequestException(
        'Valid lead payload is required',
      );
    }

    const provider = (
      this.optionalText(
        body.provider,
        'Provider',
        80,
      ) || ''
    ).toUpperCase();

    if (
      !/^[A-Z][A-Z0-9_]{0,79}$/.test(
        provider,
      )
    ) {
      throw new BadRequestException(
        'Valid provider is required',
      );
    }

    const externalLeadId =
      this.optionalText(
        body.externalLeadId,
        'External lead ID',
        255,
      );

    if (!externalLeadId) {
      throw new BadRequestException(
        'External lead ID is required',
      );
    }

    const phone = this.normalizePhone(
      body.phone,
    );

    const name =
      this.optionalText(
        body.name,
        'Customer name',
        255,
      ) || 'External Lead';

    const email = this.optionalText(
      body.email,
      'Email',
      255,
    );

    const city = this.optionalText(
      body.city,
      'City',
      255,
    );

    const state = this.optionalText(
      body.state,
      'State',
      255,
    );

    const address = this.optionalText(
      body.address,
      'Address',
      1000,
    );

    const remarks = this.optionalText(
      body.remarks,
      'Remarks',
      2000,
    );

    const metadata = {
      provider,
      externalLeadId,

      campaignId: this.optionalText(
        body.campaignId,
        'Campaign ID',
        255,
      ),

      campaignName: this.optionalText(
        body.campaignName,
        'Campaign name',
        255,
      ),

      formId: this.optionalText(
        body.formId,
        'Form ID',
        255,
      ),

      qualificationStatus:
        this.optionalText(
          body.qualificationStatus,
          'Qualification status',
          100,
        ),

      sourceCreatedAt:
        this.getSourceDate(
          body.sourceCreatedAt,
        ),
    };

    return this.dataSource.transaction(
      async (manager) => {
        // Serialise repeated deliveries of the
        // same external lead.
        await manager.query(
          `SELECT pg_advisory_xact_lock(
            hashtext($1),
            hashtext($2)
          )`,
          [
            'CRM_EXTERNAL_LEAD_ID',
            JSON.stringify([
              categoryCode,
              provider,
              externalLeadId,
            ]),
          ],
        );

        // Preserve the existing phone-first
        // category locking order.
        await manager.query(
          `SELECT pg_advisory_xact_lock(
            hashtext($1),
            hashtext($2)
          )`,
          [
            'CRM_LEAD_PHONE',
            phone,
          ],
        );

        const category = await manager
          .getRepository(LeadCategory)
          .findOne({
            where: {
              code: categoryCode,
            },
            lock: {
              mode: 'pessimistic_write',
            },
          });

        if (
          !category ||
          !category.isActive ||
          !category.allowApiIntegration
        ) {
          throw new ForbiddenException(
            'API integration is disabled for this category',
          );
        }

        const receipts = manager
          .getRepository(
            LeadIntegrationReceipt,
          );

        const previous = await receipts
          .findOne({
            where: {
              categoryId: category.id,
              provider,
              externalLeadId,
            },
          });

        if (previous) {
          return {
            status: previous.status,
            receiptId: previous.id,
            categoryCode,
            idempotentReplay: true,
          };
        }

        const existingLead = await manager
          .getRepository(Lead)
          .createQueryBuilder('lead')
          .where(
            `RIGHT(
              REGEXP_REPLACE(
                COALESCE(lead.phone, ''),
                '[^0-9]',
                '',
                'g'
              ),
              10
            ) = :phone`,
            { phone },
          )
          .orderBy('lead.id', 'ASC')
          .getOne();

        let leadId: number | null = null;
        let storageId: number | null = null;

        let status =
          LeadIntegrationReceiptStatus.ACCEPTED;

        if (existingLead) {
          leadId = existingLead.id;

          status =
            LeadIntegrationReceiptStatus
              .DUPLICATE_LEAD;

        } else {
          const storageRows =
            await manager.query(
              `SELECT id
               FROM lead_storage
               WHERE "isConverted" = false
                 AND RIGHT(
                   REGEXP_REPLACE(
                     COALESCE(phone, ''),
                     '[^0-9]',
                     '',
                     'g'
                   ),
                   10
                 ) = $1
               ORDER BY id
               LIMIT 1`,
              [phone],
            );

          if (storageRows.length) {
            storageId = Number(
              storageRows[0].id,
            );

            status =
              LeadIntegrationReceiptStatus
                .DUPLICATE_STORAGE;

          } else {
            const lead =
              await this.leadsService
                .createLeadWithDuplicateProtection(
                  {
                    name,
                    phone,
                    email: email || undefined,
                    city: city || undefined,
                    state: state || undefined,
                    address: address || undefined,
                    remarks: remarks || undefined,

                    source: category.code,

                    createdByName:
                      `External Integration: ${provider}`,

                    status: LeadStatus.NEW,

                    potential:
                      LeadPotential.MEDIUM,

                    potentialPercentage: 15,
                  },
                  undefined,
                  undefined,
                  manager,
                  {
                    categoryId: category.id,
                    entryMode: 'API',
                    preserveExplicitAssignment: false,
                  },
                );

            leadId = lead.id;
          }
        }

        const receipt = await receipts.save(
          receipts.create({
            categoryId: category.id,

            ...metadata,

            leadId,
            storageId,
            status,
          }),
        );

        return {
          status,
          receiptId: receipt.id,
          categoryCode,
          idempotentReplay: false,
        };
      },
    );
  }
}
