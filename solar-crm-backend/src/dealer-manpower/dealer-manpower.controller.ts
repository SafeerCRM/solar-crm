import {
  BadRequestException,
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  Req,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

import {
  DealerManpowerService,
} from './dealer-manpower.service';

@Controller('dealer-manpower')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(
  'OWNER',
  'HR_MANAGER',
  'TRADING_HEAD',
  'TRADING_MANAGER',
)
export class DealerManpowerController {
  constructor(
    private readonly service: DealerManpowerService,
  ) {}

  @Get('payment-settings')
  getPaymentSettings() {
    return this.service.getPaymentSettings();
  }

  @Patch('payment-settings')
  @Roles('OWNER')
  updatePaymentSettings(
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.service.updatePaymentSettings(
      body,
      req.user,
    );
  }

  @Get('dealer-options')
  dealerOptions(@Query('search') search?: string) {
    return this.service.dealerOptions(search);
  }

  @Get('requirements')
  listRequirements(@Query() query: any) {
    return this.service.listRequirements(query);
  }

  @Post('requirements')
  @Roles('OWNER')
  createRequirement(
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.service.createRequirement(
      body,
      req.user,
    );
  }

  @Get('requirements/:id')
  getRequirement(
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.service.getRequirement(id);
  }

  @Patch('requirements/:id/status')
  @Roles('OWNER', 'HR_MANAGER', 'TRADING_HEAD')
  updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.service.updateStatus(id, body, req.user);
  }

  @Get('hr-manager-options')
  hrManagerOptions(
    @Query('search') search?: string,
  ) {
    return this.service.hrManagerOptions(search);
  }

  @Patch('requirements/:id')
  @Roles('OWNER', 'HR_MANAGER', 'TRADING_HEAD')
  updateRequirement(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.service.updateRequirement(
      id, body, req.user,
    );
  }

  @Patch('requirements/:id/assignment')
  @Roles('OWNER', 'HR_MANAGER', 'TRADING_HEAD')
  assignHrManager(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.service.assignHrManager(
      id, body, req.user,
    );
  }

}
