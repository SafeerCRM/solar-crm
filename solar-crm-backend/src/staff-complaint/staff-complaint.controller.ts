import {
  Body,
  Controller,
  Get,
  Param,
  Req,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { StaffComplaintService } from './staff-complaint.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import {
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';

import { FileInterceptor } from '@nestjs/platform-express';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('staff-complaints')
export class StaffComplaintController {
  constructor(
    private readonly staffComplaintService: StaffComplaintService,
  ) {}

  @Post()
  create(@Body() body: any, @CurrentUser() user: any) {
    return this.staffComplaintService.create(body, user);
  }

  @Get('follow-ups')
getFollowUpsByType(
  @Query('type') type: string,
  @CurrentUser() user: any,
) {
  return this.staffComplaintService.getFollowUpsByType(type, user);
}

@Get('by-date')
findByDate(
  @Query('date') date: string,
  @CurrentUser() user: any,
) {
  return this.staffComplaintService.findByDate(date, user);
}

  @Get()
  findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('priority') priority?: string,
    @Query('department') department?: string,
@Query('staffName') staffName?: string,
@Query('followUpDate') followUpDate?: string,
    @Query('feedbackStatus') feedbackStatus?: string,
    @CurrentUser() user?: any,
  ) {
    return this.staffComplaintService.findAll(
      {
        page: Number(page || 1),
        limit: Number(limit || 20),
        search: search || '',
        status: status || '',
        priority: priority || '',
        department: department || '',
staffName: staffName || '',
followUpDate: followUpDate || '',
        feedbackStatus: feedbackStatus || '',
      },
      user,
    );
  }

  @Patch(':id')
updateComplaint(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.staffComplaintService.updateComplaint(
    Number(id),
    body,
    user,
  );
}

@Post('audio/upload')
@UseInterceptors(FileInterceptor('file'))
uploadAudio(@UploadedFile() file: any) {
  return this.staffComplaintService.uploadAudio(file);
}

@Get('follow-up-summary')
getFollowUpSummary(
  @Req() req: any,
) {
  return this.staffComplaintService.getFollowUpSummary(
    req.user,
  );
}

@Roles('OWNER')
@Get('hidden')
findHidden(
  @CurrentUser() user: any,
) {
  return this.staffComplaintService.findHidden(
    user,
  );
}

@Roles('OWNER')
@Patch(':id/restore')
restore(
  @Param('id') id: string,
  @CurrentUser() user: any,
) {
  return this.staffComplaintService.restore(
    Number(id),
    user,
  );
}

  @Roles('OWNER')
  @Patch(':id/status')
  updateStatus(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() user: any,
  ) {
    return this.staffComplaintService.updateStatus(
      Number(id),
      body,
      user,
    );
  }

  @Roles('OWNER')
  @Patch(':id/hide')
  hide(@Param('id') id: string, @CurrentUser() user: any) {
    return this.staffComplaintService.hide(Number(id), user);
  }
}