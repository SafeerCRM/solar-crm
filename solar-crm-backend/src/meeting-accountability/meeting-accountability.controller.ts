import { MeetingGeographyService } from './meeting-geography.service';

import {
  Body,
  Controller,
  Get,
  Post,
  Patch,
  Put,
  Delete,
  Param,
   Query,
  ParseIntPipe,
  Req,
  UseGuards,
} from '@nestjs/common';

import {
  JwtAuthGuard,
} from '../auth/jwt-auth.guard';

import {
  RolesGuard,
} from '../auth/roles.guard';

import {
  Roles,
} from '../auth/roles.decorator';

import {
  MeetingAccountabilitySettingsService,
} from './meeting-accountability-settings.service';

import {
  MeetingCityConfigurationService,
} from './meeting-city-configuration.service';

import {
  MeetingCityResolutionService,
} from './meeting-city-resolution.service';

import type {
  MeetingCityResolutionInput,
} from './meeting-city-resolution.service';

import {
  MeetingAssignmentService,
} from './meeting-assignment.service';

import {
  MeetingStaffPenaltyLinkageService,
} from './meeting-staff-penalty-linkage.service';

import {
  MeetingPerformanceReportService,
} from './meeting-performance-report.service';

import {
  MeetingAccountabilityDashboardService,
} from './meeting-accountability-dashboard.service';

import type {
  MeetingPerformancePeriodInput,
} from './meeting-performance-period.service';
import { UserRole } from 'src/users/user.entity';

@Controller('meeting-accountability')
@UseGuards(JwtAuthGuard, RolesGuard)
export class MeetingAccountabilityController {
  constructor(
    private readonly geographyService: MeetingGeographyService,

  private readonly settingsService:
    MeetingAccountabilitySettingsService,

  private readonly cityConfigurationService:
    MeetingCityConfigurationService,

  private readonly cityResolutionService:
    MeetingCityResolutionService,

    private readonly assignmentService:
  MeetingAssignmentService,

  private readonly staffPenaltyLinkageService:
  MeetingStaffPenaltyLinkageService,

  private readonly performanceReportService:
  MeetingPerformanceReportService,

  private readonly dashboardService:
  MeetingAccountabilityDashboardService,
) {}


  @Get('geography/mappings')
  @Roles(
    'OWNER',
    'MARKETING_HEAD',
    'MEETING_ASSISTANT',
  )
  async getGeographicalMappings() {
    return this.geographyService.getMappings();
  }

  @Put('geography/mappings')
  @Roles('OWNER')
  async saveGeographicalMapping(
    @Body() body: Record<string, any>,
    @Req() req: any,
  ) {
    return this.geographyService.saveMapping(
      body,
      req.user,
    );
  }

  @Get('geography/scheduling-locations')
  async getSchedulingLocations() {
    return this.geographyService
      .getSchedulingLocations();
  }

  @Get('settings')
  @Roles(
    'OWNER',
    'MARKETING_HEAD',
    'MEETING_ASSISTANT',
  )
  async getSettings() {
    return this.settingsService.getSettings();
  }

  @Patch('settings')
  @Roles('OWNER')
  async updateSettings(
    @Body() body: Record<string, any>,
    @Req() req: any,
  ) {
    return this.settingsService.updateSettings(
      body,
      req.user,
    );
  }

  @Get('city-configuration')
  @Roles(
    'OWNER',
    'MARKETING_HEAD',
    'MEETING_ASSISTANT',
  )
  async getCityConfiguration() {
    return this.cityConfigurationService
      .getConfiguration();
  }

  @Get('readiness')
  @Roles(
    'OWNER',
    'MARKETING_HEAD',
    'MEETING_ASSISTANT',
  )
  async getReadiness() {
    return this.cityConfigurationService
      .getReadiness();
  }

  @Put('city-priority')
  @Roles('OWNER')
  async saveCityPriority(
    @Body() body: Record<string, any>,
    @Req() req: any,
  ) {
    return this.cityConfigurationService
      .saveCityPriority(
        body,
        req.user,
      );
  }

  @Put('city-round-robin')
  @Roles('OWNER')
  async saveCityRoundRobin(
    @Body() body: Record<string, any>,
    @Req() req: any,
  ) {
    return this.cityConfigurationService
      .saveCityRoundRobin(
        body,
        req.user,
      );
  }

  @Put('city-alias')
  @Roles('OWNER')
  async saveCityAlias(
    @Body() body: Record<string, any>,
    @Req() req: any,
  ) {
    return this.cityConfigurationService
      .saveCityAlias(
        body,
        req.user,
      );
  }

  @Delete('city-alias/:id')
  @Roles('OWNER')
  async disableCityAlias(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: any,
  ) {
    return this.cityConfigurationService
      .disableCityAlias(
        id,
        req.user,
      );
  }

    @Post('resolve-city')
  @Roles(
    'OWNER',
    'MARKETING_HEAD',
    'MEETING_ASSISTANT',
  )
  async resolveCity(
    @Body() body: MeetingCityResolutionInput,
  ) {
    return this.cityResolutionService
      .resolveCity(body || {});
  }

    @Get('rejection-reviews/pending')
  @Roles(
    'OWNER',
    'MARKETING_HEAD',
    'MEETING_ASSISTANT',
  )
  async getPendingRejectionReviews(
    @Query() query: Record<string, any>,
  ) {
    return this.assignmentService
      .getPendingRejectionReviews(query);
  }

  @Patch('assignments/:id/review-rejection')
  @Roles(
    'OWNER',
    'MARKETING_HEAD',
    'MEETING_ASSISTANT',
  )
  async reviewRejectionReason(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: {
      decision: 'APPROVED' | 'REJECTED';
      remarks?: string;
    },
    @Req() req: any,
  ) {
    return this.assignmentService
      .reviewRejectionReason(
        id,
        body,
        req.user,
      );
  }

  @Get('staff-penalty-rules')
@Roles('OWNER')
async getAvailableStaffPenaltyRules() {
  return this.settingsService
    .getAvailableStaffPenaltyRules();
}

@Get('penalties/managers')
@Roles('OWNER')
async getPenaltyManagers() {
  return this.staffPenaltyLinkageService
    .getPenaltyManagers();
}

@Get('penalties')
@Roles('OWNER')
async getPenalties(
  @Query() query: Record<string, any>,
) {
  return this.staffPenaltyLinkageService
    .getPenalties(query);
}

@Patch('penalties/:id/modify')
@Roles('OWNER')
async modifyUnlinkedPenalty(
  @Param('id', ParseIntPipe)
  id: number,

  @Body()
  body: Record<string, any>,

  @Req()
  req: any,
) {
  return this.staffPenaltyLinkageService
    .modifyUnlinkedPenalty(
      id,
      body,
      req.user,
    );
}

@Patch('penalties/:id/recover-configuration')
@Roles('OWNER')
async recoverPenaltyConfiguration(
  @Param('id', ParseIntPipe)
  id: number,

  @Body()
  body: Record<string, any>,

  @Req()
  req: any,
) {
  return this.staffPenaltyLinkageService
    .recoverPenaltyConfiguration(
      id,
      body,
      req.user,
    );
}

@Post('penalties/:id/retry-linkage')
@Roles('OWNER')
async retryPenaltyLinkage(
  @Param('id', ParseIntPipe)
  id: number,

  @Req()
  req: any,
) {
  return this.staffPenaltyLinkageService
    .retryPenaltyLinkage(
      id,
      req.user,
    );
}

@Get('performance')
@Roles(
  UserRole.OWNER,
  UserRole.MARKETING_HEAD,
  UserRole.MEETING_ASSISTANT,
)
async getPerformanceReport(
  @Query() query: MeetingPerformancePeriodInput,
) {
  return this.performanceReportService
    .getPerformanceReport(query);
}

@Get('overview')
@Roles(
  UserRole.OWNER,
  UserRole.MARKETING_HEAD,
  UserRole.MEETING_ASSISTANT,
)
async getOverview(
  @Query() query: Record<string, any>,
) {
  return this.dashboardService
    .getOverview(query);
}

@Get('assignments')
@Roles(
  UserRole.OWNER,
  UserRole.MARKETING_HEAD,
  UserRole.MEETING_ASSISTANT,
)
async getAssignments(
  @Query() query: Record<string, any>,
  @Req() req: any,
) {
  return this.dashboardService
    .getAssignments(query, req.user);
}

@Get('unresolved-assignments')
@Roles(
  UserRole.OWNER,
  UserRole.MARKETING_HEAD,
  UserRole.MEETING_ASSISTANT,
)
async getUnresolvedAssignments(
  @Query() query: Record<string, any>,
) {
  return this.dashboardService
    .getUnresolvedAssignments(query);
}

@Get('assignments/history/:meetingGroupId')
@Roles(
  UserRole.OWNER,
  UserRole.MARKETING_HEAD,
  UserRole.MEETING_ASSISTANT,
)
async getAssignmentHistory(
  @Param('meetingGroupId', ParseIntPipe)
  meetingGroupId: number,

  @Query()
  query: Record<string, any>,
) {
  return this.dashboardService
    .getAssignmentHistory(
      meetingGroupId,
      query,
    );
}
}