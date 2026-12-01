import {
  Body,
  Controller,
  Post,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';

import {
  StaffDeviceTokenService,
} from './staff-device-token.service';

@Controller('push-notification/staff')
@UseGuards(JwtAuthGuard)
export class StaffDeviceTokenController {
  constructor(
    private readonly staffDeviceTokenService:
      StaffDeviceTokenService,
  ) {}

  @Post('register')
  async register(
    @CurrentUser() user: any,
    @Body()
    body: {
      fcmToken?: string;
      platform?: string;
      deviceId?: string | null;
    },
  ) {
    return this.staffDeviceTokenService.register(
      Number(user.id),
      body,
    );
  }

  @Post('unregister')
  async unregister(
    @CurrentUser() user: any,
    @Body()
    body: {
      fcmToken?: string;
    },
  ) {
    return this.staffDeviceTokenService.unregister(
      Number(user.id),
      body,
    );
  }
}