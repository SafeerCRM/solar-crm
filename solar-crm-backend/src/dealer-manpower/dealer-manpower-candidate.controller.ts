import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Query,
  Body,
  Req,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

import {
  DealerManpowerCandidateService,
} from './dealer-manpower-candidate.service';

@Controller('dealer-manpower/requirements/:requirementId')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OWNER', 'HR_MANAGER', 'TRADING_HEAD')
export class DealerManpowerCandidateController {
  constructor(
    private readonly service: DealerManpowerCandidateService,
  ) {}

  @Get('candidate-options')
  candidateOptions(
    @Param('requirementId', ParseIntPipe) requirementId: number,
    @Query('search') search: string,
    @Req() req: any,
  ) {
    return this.service.candidateOptions(
      requirementId,
      search,
      req.user,
    );
  }

  @Get('candidates')
  listCandidates(
    @Param('requirementId', ParseIntPipe) requirementId: number,
  ) {
    return this.service.listCandidates(requirementId);
  }

  @Post('candidates')
  linkCandidate(
    @Param('requirementId', ParseIntPipe) requirementId: number,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.service.linkCandidate(
      requirementId,
      body,
      req.user,
    );
  }

  @Post('candidates/create')
  createAndLinkCandidate(
    @Param('requirementId', ParseIntPipe) requirementId: number,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.service.createAndLinkCandidate(
      requirementId,
      body,
      req.user,
    );
  }

  @Get('candidates/:mappingId/history')
  candidateHistory(
    @Param('requirementId', ParseIntPipe) requirementId: number,
    @Param('mappingId', ParseIntPipe) mappingId: number,
  ) {
    return this.service.candidateHistory(
      requirementId,
      mappingId,
    );
  }

  @Patch('candidates/:mappingId/stage')
  updateStage(
    @Param('requirementId', ParseIntPipe) requirementId: number,
    @Param('mappingId', ParseIntPipe) mappingId: number,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.service.updateStage(
      requirementId,
      mappingId,
      body,
      req.user,
    );
  }
}
