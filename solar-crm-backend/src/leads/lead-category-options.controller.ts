import {
  Controller,
  Req,
  Get,
  Param,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { LeadCategory } from './lead-category.entity';
import { LeadsService } from './leads.service';

@Controller('lead-category-options')
@UseGuards(JwtAuthGuard)
export class LeadCategoryOptionsController {
  constructor(
    @InjectRepository(LeadCategory)
    private readonly categoryRepository:
      Repository<LeadCategory>,

    private readonly leadsService: LeadsService,
  ) {}

  @Get('tabs')
  async getCategoryTabs(@Req() req: any) {
    return this.leadsService.getCategoryTabs(
      req.user,
    );
  }

  @Get('telecalling')
  async getTelecallingCategoryOptions() {
    return this.categoryRepository.findOne({
      where: {
        code: 'TELECALLING',
      },
      select: {
        id: true,
        code: true,
        name: true,
        isActive: true,
        autoAssignmentEnabled: true,
      },
    });
  }

  @Get('import')
  @UseGuards(RolesGuard)
  @Roles('OWNER')
  async getImportCategories() {
    return this.categoryRepository.find({
      where: {
        isActive: true,
        allowManualImport: true,
      },
      select: {
        id: true,
        code: true,
        name: true,
        displayOrder: true,
        autoAssignmentEnabled: true,
      },
      order: {
        displayOrder: 'ASC',
        id: 'ASC',
      },
    });
  }

  @Get(':categoryId/managers')
  async getAssignableManagers(
    @Param('categoryId', ParseIntPipe)
    categoryId: number,
  ) {
    return this.leadsService
      .getAssignableCategoryManagers(
        categoryId,
      );
  }

  @Get('manual')
  async getManualCategories() {
    return this.categoryRepository.find({
      where: {
        isActive: true,
        allowManualCreation: true,
      },
      select: {
        id: true,
        code: true,
        name: true,
        displayOrder: true,
        autoAssignmentEnabled: true,
      },
      order: {
        displayOrder: 'ASC',
        id: 'ASC',
      },
    });
  }
}
