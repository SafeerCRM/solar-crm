import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { LeadCategory } from './lead-category.entity';

@Injectable()
export class LeadCategoryService {
  constructor(
    @InjectRepository(LeadCategory)
    private readonly categoryRepository: Repository<LeadCategory>,
  ) {}

  async findAll() {
    return this.categoryRepository.find({
      order: {
        displayOrder: 'ASC',
        id: 'ASC',
      },
    });
  }

  async findOne(id: number) {
    const category = await this.categoryRepository.findOne({
      where: { id },
    });

    if (!category) {
      throw new NotFoundException('Lead category not found');
    }

    return category;
  }

  private normalizeName(value: unknown): string {
    if (typeof value !== 'string') {
      throw new BadRequestException('Category name is required');
    }

    const name = value.trim();

    if (!name || name.length > 150) {
      throw new BadRequestException(
        'Category name must contain 1 to 150 characters',
      );
    }

    return name;
  }

  private normalizeCode(value: unknown): string {
    if (typeof value !== 'string') {
      throw new BadRequestException('Category code is required');
    }

    const code = value
      .trim()
      .toUpperCase()
      .replace(/\s+/g, '_');

    if (!/^[A-Z][A-Z0-9_]{0,79}$/.test(code)) {
      throw new BadRequestException('Invalid category code');
    }

    return code;
  }

  private getConfigChanges(
    body: Record<string, any>,
  ): Partial<LeadCategory> {
    const changes: Partial<LeadCategory> = {};

    const booleanFields = [
      'isActive',
      'allowManualCreation',
      'allowManualImport',
      'allowCrmWorkflow',
      'allowApiIntegration',
    ] as const;

    for (const field of booleanFields) {
      if (body[field] !== undefined) {
        if (typeof body[field] !== 'boolean') {
          throw new BadRequestException(
            `${field} must be a boolean`,
          );
        }

        changes[field] = body[field];
      }
    }

    if (body.displayOrder !== undefined) {
      const order = body.displayOrder;

      if (
        typeof order !== 'number' ||
        !Number.isInteger(order) ||
        order < 0 ||
        order > 1000000
      ) {
        throw new BadRequestException(
          'Invalid display order',
        );
      }

      changes.displayOrder = order;
    }

    if (body.description !== undefined) {
      if (
        body.description !== null &&
        typeof body.description !== 'string'
      ) {
        throw new BadRequestException(
          'Description must be text',
        );
      }

      const description =
        body.description?.trim() || null;

      if (description && description.length > 2000) {
        throw new BadRequestException(
          'Description is too long',
        );
      }

      changes.description = description;
    }

    return changes;
  }

  private async saveCategory(category: LeadCategory) {
    try {
      return await this.categoryRepository.save(category);
    } catch (error: any) {
      if (
        error?.code === '23505' ||
        error?.driverError?.code === '23505'
      ) {
        throw new ConflictException(
          'Lead category code already exists',
        );
      }

      throw error;
    }
  }

  async create(body: Record<string, any>) {
    const name = this.normalizeName(body.name);
    const code = this.normalizeCode(body.code ?? name);

    const existing = await this.categoryRepository.findOne({
      where: { code },
    });

    if (existing) {
      throw new ConflictException(
        'Lead category code already exists',
      );
    }

    const changes = this.getConfigChanges(body);

    const category = this.categoryRepository.create({
      ...changes,
      name,
      code,
      isSystem: false,
      autoAssignmentEnabled: false,
      lastAssignedManagerId: null,
    });

    return this.saveCategory(category);
  }

  async update(
    id: number,
    body: Record<string, any>,
  ) {
    const category = await this.findOne(id);

    if (
      body.code !== undefined &&
      body.code !== category.code
    ) {
      throw new BadRequestException(
        'Category code cannot be changed',
      );
    }

    const changes = this.getConfigChanges(body);

    if (body.name !== undefined) {
      changes.name = this.normalizeName(body.name);
    }

    if (category.isSystem) {
      const protectedFields = [
        'allowManualCreation',
        'allowManualImport',
        'allowCrmWorkflow',
        'allowApiIntegration',
      ] as const;

      for (const field of protectedFields) {
        if (
          changes[field] !== undefined &&
          changes[field] !== category[field]
        ) {
          throw new BadRequestException(
            `System category entry method cannot be changed: ${field}`,
          );
        }
      }
    }

    if (changes.isActive === false) {
      changes.autoAssignmentEnabled = false;
      changes.lastAssignedManagerId = null;
    }

    if (!Object.keys(changes).length) {
      return category;
    }

    await this.categoryRepository.update(id, changes);

    return this.findOne(id);
  }
}
