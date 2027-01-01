import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';

import type { Response } from 'express';

import { FileInterceptor } from '@nestjs/platform-express';

import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';

import {
  ProjectDisputeService,
} from './project-dispute.service';

const VIEW_ROLES = [
  'OWNER',
  'PAYMENT_MANAGER',
  'ACCOUNT_MANAGER',
  'PROJECT_MANAGER',
  'PAYMENT_COLLECTION_EXECUTIVE',
  'PROJECT_EXECUTIVE',
  'LEGAL_ADVISOR',
];

const CREATE_ROLES = [
  'OWNER',
  'PAYMENT_MANAGER',
  'ACCOUNT_MANAGER',
  'PROJECT_MANAGER',
  'PAYMENT_COLLECTION_EXECUTIVE',
  'PROJECT_EXECUTIVE',
];

const STATUS_ROLES = [
  'OWNER',
  'PAYMENT_MANAGER',
  'ACCOUNT_MANAGER',
  'PROJECT_MANAGER',
  'LEGAL_ADVISOR',
];

const LEGAL_READ_ROLES = [
  'OWNER',
  'PAYMENT_MANAGER',
  'ACCOUNT_MANAGER',
  'PROJECT_MANAGER',
  'LEGAL_ADVISOR',
];

@Controller('project-disputes')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ProjectDisputeController {
  constructor(
    private readonly disputeService: ProjectDisputeService,
  ) {}

  @Get()
  @Roles(...VIEW_ROLES)
  listDisputes(
    @Query() query: any,
    @CurrentUser() user: any,
  ) {
    return this.disputeService.listDisputes(query, user);
  }

  @Get('project/:projectId/summary')
  @Roles(...VIEW_ROLES)
  getProjectSummary(
    @Param('projectId', ParseIntPipe) projectId: number,
    @CurrentUser() user: any,
  ) {
    return this.disputeService.getProjectDisputeSummary(
      projectId,
      user,
    );
  }

  @Post('project/:projectId')
  @Roles(...CREATE_ROLES)
  createDispute(
    @Param('projectId', ParseIntPipe) projectId: number,
    @Body() body: any,
    @CurrentUser() user: any,
  ) {
    return this.disputeService.createDispute(
      projectId,
      body,
      user,
    );
  }

  @Get('filter-options')
  @Roles(...VIEW_ROLES)
  getFilterOptions(
    @Query() query: any,
    @CurrentUser() user: any,
  ) {
    return this.disputeService.getFilterOptions(
      query,
      user,
    );
  }

  @Get('export-csv')
  @Roles(
    'OWNER',
    'PAYMENT_MANAGER',
    'ACCOUNT_MANAGER',
    'PROJECT_MANAGER',
  )
  async exportCsv(
    @Query() query: any,
    @CurrentUser() user: any,
    @Res() res: Response,
  ) {
    const result =
      await this.disputeService.exportDisputesCsv(
        query,
        user,
      );

    const indiaDate = new Intl.DateTimeFormat(
      'en-CA',
      {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      },
    ).format(new Date());

    res.setHeader(
      'Content-Type',
      'text/csv; charset=utf-8',
    );

    res.setHeader(
      'Content-Disposition',
      `attachment; filename="disputed-projects-${indiaDate}.csv"`,
    );

    res.setHeader(
      'X-Total-Disputes',
      String(result.totalDisputes),
    );

    res.setHeader(
      'Cache-Control',
      'no-store',
    );

    return res.send(result.csvContent);
  }

  @Get(':id')
  @Roles(...VIEW_ROLES)
  getDispute(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: any,
  ) {
    return this.disputeService.getDisputeDetails(
      id,
      user,
    );
  }

  @Patch(':id/status')
  @Roles(...STATUS_ROLES)
  updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: any,
    @CurrentUser() user: any,
  ) {
    return this.disputeService.updateDisputeStatus(
      id,
      body,
      user,
    );
  }

  @Post(':id/remarks')
  @Roles(...VIEW_ROLES)
  addRemarks(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: any,
    @CurrentUser() user: any,
  ) {
    return this.disputeService.addDisputeRemarks(
      id,
      body,
      user,
    );
  }

  @Get(':id/legal-case')
  @Roles(...LEGAL_READ_ROLES)
  getLinkedLegalCase(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: any,
  ) {
    return this.disputeService.getLinkedLegalCase(
      id,
      user,
    );
  }

  @Get(':id/evidence')
  @Roles(...LEGAL_READ_ROLES)
  listEvidence(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: any,
  ) {
    return this.disputeService.listDisputeEvidence(
      id,
      user,
    );
  }

  @Get(':id/evidence/:documentId/url')
  @Roles(...LEGAL_READ_ROLES)
  getEvidenceUrl(
    @Param('id', ParseIntPipe) id: number,
    @Param('documentId', ParseIntPipe) documentId: number,
    @Query('download') download: string,
    @CurrentUser() user: any,
  ) {
    return this.disputeService.getDisputeEvidenceUrl(
      id,
      documentId,
      user,
      download === 'true',
    );
  }

  @Post(':id/evidence')
  @Roles(...VIEW_ROLES)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: 25 * 1024 * 1024,
      },
    }),
  )
  uploadEvidence(
    @Param('id', ParseIntPipe) id: number,
    @UploadedFile() file: any,
    @Body() body: any,
    @CurrentUser() user: any,
  ) {
    return this.disputeService.uploadDisputeEvidence(
      id,
      file,
      body,
      user,
    );
  }


}
