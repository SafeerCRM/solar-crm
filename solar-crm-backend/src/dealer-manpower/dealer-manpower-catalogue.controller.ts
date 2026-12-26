import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Req,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

import {
  DealerManpowerCatalogueService,
} from './dealer-manpower-catalogue.service';

@Controller('dealer-manpower/services')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(
  'OWNER',
  'HR_MANAGER',
  'TRADING_HEAD',
  'TRADING_MANAGER',
)
export class DealerManpowerCatalogueController {
  constructor(
    private readonly service: DealerManpowerCatalogueService,
  ) {}

  @Get()
  list() {
    return this.service.list(false);
  }

  @Get('settings')
  @Roles('OWNER')
  settings() {
    return this.service.list(true);
  }

  @Post()
  @Roles('OWNER')
  create(
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.service.create(body, req.user);
  }

  @Patch(':id')
  @Roles('OWNER')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.service.update(id, body, req.user);
  }
}
