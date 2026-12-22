import {
  Controller,
  Get,
  Query,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

import {
  LeadCategoryAnalyticsService,
} from './lead-category-analytics.service';

@Controller('lead-category-analytics')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OWNER')
export class LeadCategoryAnalyticsController {
  constructor(
    private readonly analyticsService:
      LeadCategoryAnalyticsService,
  ) {}

  @Get()
  getReport(
    @Query() query: Record<string, any>,
  ) {
    return this.analyticsService.getReport(query);
  }
}
