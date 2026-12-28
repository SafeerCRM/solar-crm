import { DealerManpowerPaymentSettings } from './dealer-manpower-payment-settings.entity';
import {
  DealerManpowerCheckout,
  DealerManpowerCheckoutStatus as CheckoutStatus,
} from './dealer-manpower-checkout.entity';

import {
  IciciPaymentTransaction,
  IciciPaymentPurpose,
  IciciMerchantAccount,
  IciciPaymentTransactionStatus,
} from '../payment/icici-payment-transaction.entity';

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

  private checkoutVisible(item: DealerManpowerCheckout) {
    return {
      id: item.id,
      clientRequestId: item.clientRequestId,
      serviceId: item.serviceId,
      serviceName: item.serviceNameSnapshot,
      vacancies: item.vacancies,
      hiringChargePerCandidate: Number(
        item.hiringChargePerCandidate,
      ),
      totalHiringCharge: Number(item.totalHiringCharge),
      requirementDetails: item.requirementPayload,
      status: item.status,
      createdRequirementId: item.createdRequirementId,
      paidAmount: item.paidAmount == null
        ? null
        : Number(item.paidAmount),
      paidAt: item.paidAt,
      createdAt: item.createdAt,
    };
  }

  async createDealerRequirement(
    dealerId: number,
    body: any,
  ) {
    return this.createDealerCheckout(dealerId, body);
  }

  async createDealerCheckout(
    dealerId: number,
    body: any,
  ) {
    await this.getActiveDealer(dealerId);

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new BadRequestException('Invalid requirement details');
    }

    const requestId = body.clientRequestId;

    if (
      typeof requestId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)
    ) {
      throw new BadRequestException(
        'Valid client request reference is required',
      );
    }

    const clientRequestId = requestId.toLowerCase();

    const serviceId = this.positiveInteger(
      body.serviceId,
      'hiring service',
    );

    const vacancies = this.positiveInteger(
      body.vacancies ?? 1,
      'vacancies',
    );

    if (vacancies > 10000) {
      throw new BadRequestException(
        'Vacancies exceed permitted limit',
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

    const minimumSalary = this.salary(body.minimumSalary);
    const maximumSalary = this.salary(body.maximumSalary);

    if (
      minimumSalary !== null &&
      maximumSalary !== null &&
      minimumSalary > maximumSalary
    ) {
      throw new BadRequestException(
        'Minimum salary cannot exceed maximum salary',
      );
    }

    const workCity = this.limitedText(
      body.workCity,
      'Work city',
    );

    if (!workCity) {
      throw new BadRequestException('Work city is required');
    }

    const requirementPayload = {
      employmentType,
      workCity,
      workAddress: this.text(body.workAddress),
      experienceRequired: this.text(body.experienceRequired),
      qualificationRequired: this.text(body.qualificationRequired),
      jobDescription: this.text(body.jobDescription),
      minimumSalary,
      maximumSalary,
      expectedJoiningDate: this.date(body.expectedJoiningDate),
      dealerRemarks: this.text(body.dealerRemarks),
    };

    const expectedCharge = body.expectedHiringCharge;

    if (
      expectedCharge == null ||
      !['number', 'string'].includes(typeof expectedCharge) ||
      String(expectedCharge).trim() === '' ||
      !Number.isFinite(Number(expectedCharge)) ||
      Number(expectedCharge) <= 0
    ) {
      throw new BadRequestException(
        'Valid hiring charge confirmation is required',
      );
    }

    const expectedPaise = Math.round(
      Number(expectedCharge) * 100,
    );

    if (
      !Number.isSafeInteger(expectedPaise) ||
      Math.abs(Number(expectedCharge) * 100 - expectedPaise) > 0.001
    ) {
      throw new BadRequestException('Invalid hiring charge');
    }

    return this.dataSource.transaction(async manager => {
      const repo = manager.getRepository(DealerManpowerCheckout);

      await manager.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
        [`dealer-manpower:${dealerId}:${clientRequestId}`],
      );

      const existing = await repo.findOne({
        where: { dealerId, clientRequestId },
      });

      if (existing) {
        const samePayload = Object.keys(
          requirementPayload,
        ).every(key =>
          existing.requirementPayload[key] ===
          requirementPayload[key],
        );

        if (
          existing.serviceId !== serviceId ||
          existing.vacancies !== vacancies ||
          Math.round(
            Number(existing.hiringChargePerCandidate) * 100,
          ) !== expectedPaise ||
          !samePayload
        ) {
          throw new BadRequestException(
            'Request reference already used for another checkout',
          );
        }

        return this.checkoutVisible(existing);
      }

      const legacyRequirement = await manager
        .getRepository(DealerManpowerRequirement)
        .findOne({
          where: { dealerId, clientRequestId },
        });

      if (legacyRequirement) {
        throw new BadRequestException(
          'Request reference has already been used',
        );
      }

      const service = await manager
        .getRepository(DealerManpowerHiringService)
        .findOne({
          where: { id: serviceId, isActive: true },
          lock: { mode: 'pessimistic_read' },
        });

      if (!service) {
        throw new BadRequestException(
          'Selected hiring service is unavailable',
        );
      }

      const chargePaise = Math.round(
        Number(service.hiringCharge) * 100,
      );

      if (chargePaise !== expectedPaise) {
        throw new BadRequestException(
          'Hiring charge has changed. Please review the latest price.',
        );
      }

      const totalPaise = chargePaise * vacancies;

      if (
        !Number.isSafeInteger(chargePaise) ||
        chargePaise <= 0 ||
        !Number.isSafeInteger(totalPaise) ||
        totalPaise > 999999999999
      ) {
        throw new BadRequestException(
          'Invalid total hiring charge',
        );
      }

      const item = await repo.save(
        repo.create({
          dealerId,
          serviceId,
          clientRequestId,
          serviceNameSnapshot: service.name,
          vacancies,
          hiringChargePerCandidate: chargePaise / 100,
          totalHiringCharge: totalPaise / 100,
          requirementPayload,
          status: CheckoutStatus.PENDING,
        }),
      );

      return this.checkoutVisible(item);
    });
  }

  async getDealerCheckout(
    dealerId: number,
    checkoutId: number,
  ) {
    await this.getActiveDealer(dealerId);

    const item = await this.dataSource
      .getRepository(DealerManpowerCheckout)
      .findOne({
        where: { id: checkoutId, dealerId },
      });

    if (!item) {
      throw new NotFoundException('Hiring checkout not found');
    }

    return this.checkoutVisible(item);
  }

  async listDealerCheckouts(dealerId: number) {
    await this.getActiveDealer(dealerId);

    const items = await this.dataSource
      .getRepository(DealerManpowerCheckout)
      .find({
        where: { dealerId },
        order: { id: 'DESC' },
        take: 100,
      });

    return items.map(item => this.checkoutVisible(item));
  }

  async getPaymentSettings() {
    const settings = await this.dataSource
      .getRepository(DealerManpowerPaymentSettings)
      .findOneBy({ id: 1 });

    return {
      onlinePaymentEnabled: true,
      allowOfflinePayments:
        settings?.allowOfflinePayments === true,
      advancePaymentRequired: true,
      advancePaymentPercentage: 100,
      merchantAccount: 'TRADING',
      updatedAt: settings?.updatedAt || null,
    };
  }

  async updatePaymentSettings(body: any, user: any) {
    const roles = Array.isArray(user?.roles)
      ? user.roles
      : [user?.role];

    if (!roles.includes('OWNER')) {
      throw new BadRequestException(
        'Only OWNER can change manpower payment settings',
      );
    }

    if (typeof body?.allowOfflinePayments !== 'boolean') {
      throw new BadRequestException(
        'Valid offline payment setting is required',
      );
    }

    const userId = Number(user?.id || user?.sub);

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new BadRequestException(
        'Valid authorised user is required',
      );
    }

    await this.dataSource.transaction(async manager => {
      const repo = manager.getRepository(
        DealerManpowerPaymentSettings,
      );

      const settings = await repo.findOne({
        where: { id: 1 },
        lock: { mode: 'pessimistic_write' },
      });

      if (!settings) {
        throw new BadRequestException(
          'Manpower payment settings are not configured',
        );
      }

      settings.allowOfflinePayments =
        body.allowOfflinePayments;

      settings.updatedBy = userId;

      await repo.save(settings);
    });

    return this.getPaymentSettings();
  }

  async finalizePaidDealerCheckout(transactionId: number) {
    return this.dataSource.transaction(async manager => {
      const transaction = await manager
        .getRepository(IciciPaymentTransaction)
        .findOne({
          where: { id: transactionId },
        });

      if (
        !transaction ||
        transaction.status !== IciciPaymentTransactionStatus.SUCCESS ||
        transaction.purpose !== IciciPaymentPurpose.DEALER_MANPOWER ||
        transaction.merchantAccount !== IciciMerchantAccount.TRADING ||
        transaction.gatewayMetadata?.businessSettlementType !==
          'DEALER_MANPOWER' ||
        transaction.currencyCode !== '356' ||
        !transaction.dealerId ||
        !transaction.merchantTxnNo
      ) {
        throw new BadRequestException(
          'Verified manpower payment is required',
        );
      }

      const checkoutRepo = manager.getRepository(
        DealerManpowerCheckout,
      );

      const checkout = await checkoutRepo.findOne({
        where: {
          id: transaction.referenceId,
          dealerId: transaction.dealerId,
        },
        lock: { mode: 'pessimistic_write' },
      });

      if (!checkout) {
        throw new NotFoundException(
          'Manpower checkout not found for payment',
        );
      }

      const amount = Number(transaction.amount);
      const payable = Number(checkout.totalHiringCharge);

      if (
        !Number.isFinite(amount) ||
        !Number.isFinite(payable) ||
        amount <= 0 ||
        Math.round(amount * 100) !== Math.round(payable * 100)
      ) {
        throw new BadRequestException(
          'Manpower payment amount mismatch',
        );
      }

      if (checkout.status === CheckoutStatus.COMPLETED) {
        if (
          checkout.createdRequirementId &&
          checkout.merchantTxnNo === transaction.merchantTxnNo
        ) {
          return {
            requirementId: checkout.createdRequirementId,
            alreadyCompleted: true,
          };
        }

        throw new BadRequestException(
          'Checkout already completed by another payment',
        );
      }

      const dealer = await manager
        .getRepository(Dealer)
        .findOne({
          where: { id: checkout.dealerId },
        });

      if (!dealer) {
        throw new NotFoundException('Payment dealer not found');
      }

      const repo = manager.getRepository(
        DealerManpowerRequirement,
      );

      const history = manager.getRepository(
        DealerManpowerRequirementHistory,
      );

      const details = checkout.requirementPayload;

      const item = await repo.save(
        repo.create({
          dealerId: checkout.dealerId,
          clientRequestId: checkout.clientRequestId,
          serviceId: checkout.serviceId,
          serviceNameSnapshot: checkout.serviceNameSnapshot,
          designation: checkout.serviceNameSnapshot,
          vacancies: checkout.vacancies,
          hiringChargePerCandidate: Number(
            checkout.hiringChargePerCandidate,
          ),
          totalHiringCharge: payable,
          employmentModel: DealerManpowerModel.RECRUITMENT,
          employmentType: details.employmentType,
          workCity: details.workCity,
          workAddress: details.workAddress,
          experienceRequired: details.experienceRequired,
          qualificationRequired: details.qualificationRequired,
          jobDescription: details.jobDescription,
          minimumSalary: details.minimumSalary,
          maximumSalary: details.maximumSalary,
          expectedJoiningDate: details.expectedJoiningDate,
          dealerRemarks: details.dealerRemarks,
          internalRemarks: null,
          status: Status.PENDING,
          source: DealerManpowerRequirementSource.DEALER_PORTAL,
          createdBy: null,
          createdByName: dealer.dealerName,
          isHidden: false,
        }),
      );

      await history.save(
        history.create({
          requirementId: item.id,
          previousStatus: null,
          newStatus: Status.PENDING,
          actorType: 'SYSTEM',
          actorId: null,
          actorName: 'ICICI Payment',
          remarks: 'Requirement created after verified advance payment',
        }),
      );

      checkout.status = CheckoutStatus.COMPLETED;
      checkout.createdRequirementId = item.id;
      checkout.merchantTxnNo = transaction.merchantTxnNo;
      checkout.paymentMode = 'ONLINE';
      checkout.paymentReference = transaction.merchantTxnNo;
      checkout.paidAmount = amount;
      checkout.paidAt = transaction.paidAt || new Date();
      checkout.completedAt = new Date();

      await checkoutRepo.save(checkout);

      return {
        requirementId: item.id,
        alreadyCompleted: false,
      };
    });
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
    if (portalDealerId !== undefined) {
      throw new BadRequestException(
        'Complete online advance payment to raise a hiring request',
      );
    }

    if (
      !Array.isArray(user?.roles) ||
      !user.roles.includes('OWNER')
    ) {
      throw new BadRequestException(
        'Only OWNER can record offline manpower payments',
      );
    }

    const actorId = this.positiveInteger(
      user?.id || user?.sub,
      'user',
    );

    const dealerId = this.positiveInteger(
      body.dealerId,
      'dealer',
    );

    const serviceId = this.positiveInteger(
      body.serviceId,
      'hiring service',
    );

    const clientRequestId = String(
      body.clientRequestId || '',
    ).trim().toLowerCase();

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
        clientRequestId,
      )
    ) {
      throw new BadRequestException(
        'Valid request reference is required',
      );
    }

    const paymentMode = String(
      body.paymentMode || '',
    ).trim().toUpperCase();

    if (
      ![
        'CASH',
        'UPI',
        'BANK_TRANSFER',
        'CHEQUE',
      ].includes(paymentMode)
    ) {
      throw new BadRequestException(
        'Select a valid offline payment mode',
      );
    }

    const paymentReference = this.text(
      body.paymentReference,
    );

    if (
      !paymentReference ||
      paymentReference.length > 200
    ) {
      throw new BadRequestException(
        'Valid payment or receipt reference is required',
      );
    }

    const paidAmountText = String(
      body.paidAmount ?? '',
    ).trim();

    if (
      !/^\d{1,10}(\.\d{1,2})?$/.test(
        paidAmountText,
      )
    ) {
      throw new BadRequestException(
        'Valid advance payment amount is required',
      );
    }

    const paidPaise = Math.round(
      Number(paidAmountText) * 100,
    );

    const vacancies = this.positiveInteger(
      body.vacancies ?? 1,
      'vacancies',
    );

    if (vacancies > 10000) {
      throw new BadRequestException(
        'Vacancies exceed permitted limit',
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

    const details = {
      department: this.limitedText(
        body.department,
        'Department',
      ),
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
      jobDescription: this.text(
        body.jobDescription,
      ),
      minimumSalary,
      maximumSalary,
      expectedJoiningDate: this.date(
        body.expectedJoiningDate,
      ),
      dealerRemarks: this.text(
        body.dealerRemarks,
      ),
    };

    if (!details.workCity) {
      throw new BadRequestException(
        'Work city is required',
      );
    }

    try {
      return await this.dataSource.transaction(
        async manager => {
          const settings = await manager
            .getRepository(
              DealerManpowerPaymentSettings,
            )
            .findOne({
              where: { id: 1 },
              lock: { mode: 'pessimistic_read' },
            });

          if (!settings?.allowOfflinePayments) {
            throw new BadRequestException(
              'Only online advance payment through ICICI is allowed',
            );
          }

          const dealer = await manager
            .getRepository(Dealer)
            .findOne({
              where: {
                id: dealerId,
                isHidden: false,
              },
              lock: { mode: 'pessimistic_read' },
            });

          if (
            !dealer ||
            String(dealer.status) !== 'ACTIVE'
          ) {
            throw new NotFoundException(
              'Active dealer not found',
            );
          }

          const repo = manager.getRepository(
            DealerManpowerRequirement,
          );

          const checkoutRepo = manager.getRepository(
            DealerManpowerCheckout,
          );

          const history = manager.getRepository(
            DealerManpowerRequirementHistory,
          );

          await manager.query(
            'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
            [
              `dealer-manpower:${dealerId}:${clientRequestId}`,
            ],
          );

          const existingCheckout =
            await checkoutRepo.findOne({
              where: {
                dealerId,
                clientRequestId,
              },
            });

          const existingRequirement =
            await repo.findOne({
              where: {
                dealerId,
                clientRequestId,
              },
            });

          if (
            existingCheckout ||
            existingRequirement
          ) {
            throw new BadRequestException(
              'Request reference already used. Refresh existing requests before retrying.',
            );
          }

          const hiringService = await manager
            .getRepository(
              DealerManpowerHiringService,
            )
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
            expectedCharge === null ||
            expectedCharge === undefined ||
            String(expectedCharge).trim() === '' ||
            !Number.isFinite(Number(expectedCharge)) ||
            Math.abs(
              Number(expectedCharge) * 100 -
              chargePaise
            ) > 0.001
          ) {
            throw new BadRequestException(
              'Hiring charge has changed. Review the latest price.',
            );
          }

          const totalPaise =
            chargePaise * vacancies;

          if (
            !Number.isSafeInteger(chargePaise) ||
            chargePaise <= 0 ||
            !Number.isSafeInteger(totalPaise) ||
            totalPaise > 999999999999
          ) {
            throw new BadRequestException(
              'Invalid total hiring charge',
            );
          }

          if (paidPaise !== totalPaise) {
            throw new BadRequestException(
              'Full advance payment is required',
            );
          }

          const hiringChargePerCandidate =
            chargePaise / 100;

          const totalHiringCharge =
            totalPaise / 100;

          const now = new Date();

          const item = await repo.save(
            repo.create({
              ...details,
              dealerId,
              clientRequestId,
              serviceId,
              serviceNameSnapshot: hiringService.name,
              designation: hiringService.name,
              vacancies,
              hiringChargePerCandidate,
              totalHiringCharge,
              employmentModel:
                DealerManpowerModel.RECRUITMENT,
              internalRemarks: this.text(
                body.internalRemarks,
              ),
              status: Status.PENDING,
              source:
                DealerManpowerRequirementSource.CRM,
              createdBy: actorId,
              createdByName: user?.name || null,
              isHidden: false,
            }),
          );

          await checkoutRepo.save(
            checkoutRepo.create({
              dealerId,
              serviceId,
              clientRequestId,
              serviceNameSnapshot: hiringService.name,
              vacancies,
              hiringChargePerCandidate,
              totalHiringCharge,
              requirementPayload: details,
              status: CheckoutStatus.COMPLETED,
              createdRequirementId: item.id,
              merchantTxnNo: null,
              paymentMode,
              paymentReference,
              paidAmount: paidPaise / 100,
              paidAt: now,
              completedAt: now,
              paymentRecordedBy: actorId,
              paymentRecordedByName:
                user?.name || null,
              paymentRemarks: this.text(
                body.paymentRemarks,
              ),
            }),
          );

          await history.save(
            history.create({
              requirementId: item.id,
              previousStatus: null,
              newStatus: Status.PENDING,
              actorType: 'CRM',
              actorId,
              actorName: user?.name || null,
              remarks:
                'Requirement created after OWNER-confirmed offline advance payment',
            }),
          );

          return item;
        },
      );
    } catch (error: any) {
      if (
        error?.code === '23505' ||
        error?.driverError?.code === '23505'
      ) {
        throw new BadRequestException(
          'Payment reference or request reference has already been recorded',
        );
      }

      throw error;
    }
  }

  private crmPaymentDetails(
    payment: DealerManpowerCheckout,
  ) {
    return {
      checkoutId: payment.id,
      status: payment.status,
      paidAmount: Number(payment.paidAmount),
      paymentMode: payment.paymentMode,
      paymentReference: payment.paymentReference,
      paidAt: payment.paidAt,
      paymentRecordedByName:
        payment.paymentRecordedByName,
      paymentRemarks: payment.paymentRemarks,
    };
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

    const requirementIds = items.map(item => item.id);

    const payments = requirementIds.length
      ? await this.dataSource
          .getRepository(DealerManpowerCheckout)
          .createQueryBuilder('checkout')
          .where(
            'checkout.createdRequirementId IN (:...requirementIds)',
            { requirementIds },
          )
          .andWhere('checkout.status = :status', {
            status: CheckoutStatus.COMPLETED,
          })
          .getMany()
      : [];

    const paymentMap = new Map(
      payments.map(payment => [
        payment.createdRequirementId,
        this.crmPaymentDetails(payment),
      ]),
    );

    const dealerMap = new Map(
      dealers.map((dealer) => [dealer.id, dealer]),
    );

    return {
      data: items.map((item) => ({
        ...item,
        dealer: dealerMap.get(item.dealerId) || null,
        payment: paymentMap.get(item.id) || null,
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

    const payment = await this.dataSource
      .getRepository(DealerManpowerCheckout)
      .findOne({
        where: {
          createdRequirementId: item.id,
          status: CheckoutStatus.COMPLETED,
        },
      });

    return {
      ...item,
      payment: payment
        ? this.crmPaymentDetails(payment)
        : null,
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
      [
        Status.REJECTED,
        Status.CANCELLED,
        Status.ON_HOLD,
        Status.FILLED,
      ]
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
        Status.FILLED,
        Status.ON_HOLD,
        Status.CANCELLED,
      ],
      [Status.RECRUITING]: [
        Status.FILLED,
        Status.ON_HOLD,
        Status.CANCELLED,
      ],
      [Status.PARTIALLY_FILLED]: [
        Status.FILLED,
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

      if (
        nextStatus === Status.FILLED &&
        item.serviceId != null
      ) {
        const payment = await manager
          .getRepository(DealerManpowerCheckout)
          .findOne({
            where: {
              createdRequirementId: item.id,
              status: CheckoutStatus.COMPLETED,
            },
          });

        if (
          !payment ||
          Number(payment.paidAmount) <= 0 ||
          Math.round(Number(payment.paidAmount) * 100) !==
            Math.round(Number(item.totalHiringCharge) * 100)
        ) {
          throw new BadRequestException(
            'Verified advance payment is required before fulfilling this hiring service',
          );
        }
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
