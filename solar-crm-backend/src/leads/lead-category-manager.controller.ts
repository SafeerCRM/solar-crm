import {
  Body,
  Req,
  Controller,
  Get,
  Patch,
  Post,
  Param,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

import {
  LeadCategoryManagerService,
} from './lead-category-manager.service';

@Controller('lead-category-managers')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OWNER')
export class LeadCategoryManagerController {
  constructor(
    private readonly managerService:
      LeadCategoryManagerService,
  ) {}

  @Get('available')
  getAvailableManagers() {
    return this.managerService.getAvailableManagers();
  }

  @Get(':categoryId')
  getCategoryManagers(
    @Param('categoryId', ParseIntPipe)
    categoryId: number,
  ) {
    return this.managerService.getCategoryManagers(
      categoryId,
    );
  }

  @Post(':categoryId/transfer-preview')
  previewCategoryTransfer(
    @Param('categoryId', ParseIntPipe)
    categoryId: number,

    @Body()
    body: Record<string, any>,
  ) {
    return this.managerService.previewCategoryTransfer(
      categoryId,
      body,
    );
  }

  @Patch(':categoryId')
  updateCategoryManagers(
    @Param('categoryId', ParseIntPipe)
    categoryId: number,

    @Body()
    body: Record<string, any>,

    @Req()
    req: any,
  ) {
    return this.managerService.updateCategoryManagers(
      categoryId,
      body,
      req.user,
    );
  }
}
