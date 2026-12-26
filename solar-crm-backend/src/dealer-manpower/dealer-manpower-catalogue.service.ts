import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import {
  DealerManpowerHiringService,
} from './dealer-manpower-service.entity';

@Injectable()
export class DealerManpowerCatalogueService {
  constructor(
    @InjectRepository(DealerManpowerHiringService)
    private readonly repo: Repository<DealerManpowerHiringService>,
  ) {}

  private ownerId(user: any): number {
    if (
      !Array.isArray(user?.roles) ||
      !user.roles.includes('OWNER')
    ) {
      throw new ForbiddenException(
        'Only Owner can manage hiring services',
      );
    }

    const id = Number(user?.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new ForbiddenException('Invalid user');
    }

    return id;
  }

  private name(value: any): string {
    const name = String(value ?? '').trim();

    if (!name || name.length > 150) {
      throw new BadRequestException(
        'Valid service name is required',
      );
    }

    return name;
  }

  private charge(value: any): number {
    if (
      !['number', 'string'].includes(typeof value) ||
      String(value).trim() === ''
    ) {
      throw new BadRequestException(
        'Hiring charge is required',
      );
    }

    const amount = Number(value);

    if (
      !Number.isFinite(amount) ||
      amount < 0 ||
      amount > 9999999999.99 ||
      Math.abs(amount * 100 - Math.round(amount * 100)) > 0.001
    ) {
      throw new BadRequestException(
        'Invalid hiring charge',
      );
    }

    return Number(amount.toFixed(2));
  }

  private order(value: any): number {
    if (
      !['number', 'string'].includes(typeof value) ||
      String(value).trim() === ''
    ) {
      throw new BadRequestException(
        'Invalid display order',
      );
    }

    const order = Number(value);

    if (
      !Number.isSafeInteger(order) ||
      order < 0 ||
      order > 2147483647
    ) {
      throw new BadRequestException(
        'Invalid display order',
      );
    }

    return order;
  }

  private active(value: any): boolean {
    if (typeof value !== 'boolean') {
      throw new BadRequestException(
        'Invalid service activation status',
      );
    }

    return value;
  }

  private description(value: any): string | null {
    const description = String(value ?? '').trim();

    if (description.length > 5000) {
      throw new BadRequestException(
        'Service description is too long',
      );
    }

    return description || null;
  }

  async list(includeInactive = false) {
    return this.repo.find({
      where: includeInactive
        ? {}
        : { isActive: true },
      order: {
        displayOrder: 'ASC',
        name: 'ASC',
        id: 'ASC',
      },
    });
  }

  async create(body: any, user: any) {
    const actorId = this.ownerId(user);

    const service = this.repo.create({
      name: this.name(body.name),
      description: this.description(body.description),
      hiringCharge: this.charge(body.hiringCharge),

      displayOrder:
        body.displayOrder === undefined
          ? 0
          : this.order(body.displayOrder),

      isActive:
        body.isActive === undefined
          ? true
          : this.active(body.isActive),

      createdBy: actorId,
      updatedBy: actorId,
    });

    try {
      return await this.repo.save(service);
    } catch (error: any) {
      if (error?.code === '23505') {
        throw new ConflictException(
          'A hiring service with this name already exists',
        );
      }

      throw error;
    }
  }

  async update(id: number, body: any, user: any) {
    const actorId = this.ownerId(user);

    const allowed = [
      'name',
      'description',
      'hiringCharge',
      'displayOrder',
      'isActive',
    ];

    if (
      Object.keys(body || {}).some(
        key => !allowed.includes(key),
      )
    ) {
      throw new BadRequestException(
        'Unsupported hiring service field',
      );
    }

    try {
      return await this.repo.manager.transaction(
        async manager => {
          const repo = manager.getRepository(
            DealerManpowerHiringService,
          );

          const service = await repo.findOne({
            where: { id },
            lock: { mode: 'pessimistic_write' },
          });

          if (!service) {
            throw new NotFoundException(
              'Hiring service not found',
            );
          }

          if (body.name !== undefined) {
            service.name = this.name(body.name);
          }

          if (body.description !== undefined) {
            service.description =
              this.description(body.description);
          }

          if (body.hiringCharge !== undefined) {
            service.hiringCharge =
              this.charge(body.hiringCharge);
          }

          if (body.displayOrder !== undefined) {
            service.displayOrder =
              this.order(body.displayOrder);
          }

          if (body.isActive !== undefined) {
            service.isActive =
              this.active(body.isActive);
          }

          service.updatedBy = actorId;

          return repo.save(service);
        },
      );
    } catch (error: any) {
      if (error?.code === '23505') {
        throw new ConflictException(
          'A hiring service with this name already exists',
        );
      }

      throw error;
    }
  }
}
