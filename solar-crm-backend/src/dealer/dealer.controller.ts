import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { DealerService } from './dealer.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { FileInterceptor } from '@nestjs/platform-express';

@Controller('dealer')
export class DealerController {
  constructor(private readonly dealerService: DealerService) {}

  @Get('health')
  healthCheck() {
    return this.dealerService.healthCheck();
  }

    @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'TRADING_MANAGER', 'TRADING_HEAD', 'MARKETING_HEAD', 'MEETING_MANAGER',)
  @Post()
  createDealer(@Body() body: any, @CurrentUser() user: any) {
    return this.dealerService.createDealer(body, user);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'TRADING_MANAGER', 'TRADING_HEAD', 'MARKETING_HEAD', 'MEETING_MANAGER', 'STOCK_MANAGER', 'ACCOUNT_MANAGER')
  @Get()
  listDealers(@Query() query: any) {
    return this.dealerService.listDealers(query);
  }

    @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'TRADING_MANAGER', 'TRADING_HEAD', 'MARKETING_HEAD', 'MEETING_MANAGER', 'CUSTOMER_MANAGER', 'STOCK_MANAGER')
  @Get('complaints')
  listInternalDealerComplaints(@Query() query: any) {
    return this.dealerService.listInternalDealerComplaints(query);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'TRADING_MANAGER', 'TRADING_HEAD', 'MARKETING_HEAD', 'MEETING_MANAGER', 'CUSTOMER_MANAGER', 'STOCK_MANAGER')
  @Patch('complaints/:id')
  updateInternalDealerComplaint(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: any,
    @CurrentUser() user: any,
  ) {
    return this.dealerService.updateInternalDealerComplaint(id, body, user);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OWNER', 'ACCOUNT_MANAGER', 'TRADING_MANAGER', 'TRADING_HEAD', 'MARKETING_HEAD')
@Get('company-bank-details')
listCompanyBankDetails(@Query() query: any) {
  return this.dealerService.listCompanyBankDetails(query);
}

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD',
  'MARKETING_HEAD',
)
@Post('company-bank-detail')
saveCompanyBankDetail(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.dealerService.saveCompanyBankDetail(
    body,
    user,
  );
}

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD',
  'MARKETING_HEAD',
)
@Patch('company-bank-detail/:id/activate')
activateCompanyBankDetail(
  @Param('id', ParseIntPipe) id: number,
  @CurrentUser() user: any,
) {
  return this.dealerService.activateCompanyBankDetail(
    id,
    user,
  );
}

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD',
  'MARKETING_HEAD',
)
@Patch('company-bank-detail/:id/deactivate')
deactivateCompanyBankDetail(
  @Param('id', ParseIntPipe) id: number,
  @CurrentUser() user: any,
) {
  return this.dealerService.deactivateCompanyBankDetail(
    id,
    user,
  );
}

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OWNER', 'ACCOUNT_MANAGER', 'TRADING_MANAGER', 'TRADING_HEAD', 'MARKETING_HEAD')
@Get('portal-company-setting')
getPortalCompanySetting() {
  return this.dealerService.getPortalCompanySetting();
}

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OWNER', 'ACCOUNT_MANAGER', 'TRADING_MANAGER', 'TRADING_HEAD', 'MARKETING_HEAD')
@Post('portal-company-setting')
savePortalCompanySetting(@Body() body: any) {
  return this.dealerService.savePortalCompanySetting(body);
}

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OWNER', 'ACCOUNT_MANAGER', 'TRADING_MANAGER', 'TRADING_HEAD', 'MARKETING_HEAD')
@Get('delivery-setting')
getDealerDeliverySetting() {
  return this.dealerService.getDealerDeliverySetting();
}

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OWNER', 'ACCOUNT_MANAGER', 'TRADING_MANAGER', 'TRADING_HEAD', 'MARKETING_HEAD')
@Post('delivery-setting')
saveDealerDeliverySetting(@Body() body: any) {
  return this.dealerService.saveDealerDeliverySetting(body);
}

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'TRADING_MANAGER',
  'MEETING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
)
@Patch('dealer-order/:id/delivery')
updateDealerOrderDelivery(
  @Param('id', ParseIntPipe) id: number,
  @Body() body: any,
) {
  return this.dealerService.updateDealerOrderDelivery(id, body);
}

@UseGuards(
  JwtAuthGuard,
  RolesGuard,
)
@Roles('OWNER')
@Post('announcements')
createDealerAnnouncement(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.dealerService
    .createDealerAnnouncement(
      body,
      user,
    );
}

@UseGuards(
  JwtAuthGuard,
  RolesGuard,
)
@Roles('OWNER', 'TRADING_HEAD', 'MARKETING_HEAD')
@Get('announcements')
listDealerAnnouncements(
  @Query() query: any,
) {
  return this.dealerService
    .listDealerAnnouncements(
      query,
    );
}

@UseGuards(
  JwtAuthGuard,
  RolesGuard,
)
@Roles('OWNER')
@Patch('announcements/:id')
updateDealerAnnouncement(
  @Param(
    'id',
    ParseIntPipe,
  )
  id: number,
  @Body() body: any,
) {
  return this.dealerService
    .updateDealerAnnouncement(
      id,
      body,
    );
}

@UseGuards(
  JwtAuthGuard,
  RolesGuard,
)
@Roles('OWNER')
@Patch('announcements/:id/hide')
hideDealerAnnouncement(
  @Param(
    'id',
    ParseIntPipe,
  )
  id: number,
) {
  return this.dealerService
    .hideDealerAnnouncement(
      id,
    );
}


@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OWNER', 'ACCOUNT_MANAGER', 'TRADING_MANAGER', 'TRADING_HEAD', 'MARKETING_HEAD')
@Get('kits')
listDealerKits(@Query() query: any) {
  return this.dealerService.listDealerKits(query);
}

@UseGuards(
  JwtAuthGuard,
  RolesGuard,
)
@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
)
@Post('kits/image/upload')
@UseInterceptors(
  FileInterceptor('file'),
)
uploadDealerKitImage(
  @UploadedFile()
  file: any,
) {
  return this.dealerService
    .uploadDealerKitImage(
      file,
    );
}

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OWNER', 'ACCOUNT_MANAGER', 'TRADING_MANAGER', 'TRADING_HEAD', 'MARKETING_HEAD')
@Post('kits')
saveDealerKit(@Body() body: any, @CurrentUser() user: any) {
  return this.dealerService.saveDealerKit(body, user);
}

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OWNER', 'ACCOUNT_MANAGER', 'TRADING_MANAGER', 'TRADING_HEAD', 'MARKETING_HEAD')
@Patch('kits/:id/hide')
hideDealerKit(
  @Param('id', ParseIntPipe) id: number,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.dealerService.hideDealerKit(id, body, user);
}

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OWNER', 'ACCOUNT_MANAGER', 'TRADING_MANAGER', 'TRADING_HEAD', 'MARKETING_HEAD')
@Patch('kits/:id/restore')
restoreDealerKit(@Param('id', ParseIntPipe) id: number) {
  return this.dealerService.restoreDealerKit(id);
}

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OWNER', 'ACCOUNT_MANAGER', 'TRADING_MANAGER', 'TRADING_HEAD', 'MARKETING_HEAD')
@Patch('kits/:id/availability')
toggleDealerKitAvailability(
  @Param('id', ParseIntPipe) id: number,
  @Body() body: any,
) {
  return this.dealerService.toggleDealerKitAvailability(id, body);
}

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OWNER')
@Post('portal-policies/upload')
@UseInterceptors(FileInterceptor('file'))
uploadPortalPolicyPdf(
  @UploadedFile() file: any,
  @CurrentUser() user: any,
) {
  return this.dealerService.uploadPortalPolicyPdf(file, user);
}

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OWNER')
@Post('portal-assets/upload')
@UseInterceptors(FileInterceptor('file'))
uploadPortalAssetImage(
  @UploadedFile() file: any,
  @CurrentUser() user: any,
) {
  return this.dealerService.uploadPortalAssetImage(file, user);
}

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OWNER')
@Get('portal-policies')
listPortalPolicies(@Query() query: any) {
  return this.dealerService.listPortalPolicies(query);
}

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OWNER')
@Post('portal-policies')
savePortalPolicy(@Body() body: any, @CurrentUser() user: any) {
  return this.dealerService.savePortalPolicy(body, user);
}

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OWNER')
@Patch('portal-policies/:id/hide')
hidePortalPolicy(
  @Param('id', ParseIntPipe) id: number,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.dealerService.hidePortalPolicy(id, body, user);
}

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OWNER')
@Patch('portal-policies/:id/restore')
restorePortalPolicy(@Param('id', ParseIntPipe) id: number) {
  return this.dealerService.restorePortalPolicy(id);
}

  @UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OWNER', 'TRADING_MANAGER', 'TRADING_HEAD', 'MARKETING_HEAD')
@Patch(':id/portal-password')
updateDealerPortalPassword(
  @Param('id', ParseIntPipe) id: number,
  @Body() body: any,
) {
  return this.dealerService.updateDealerPortalPassword(id, body);
}

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'TRADING_MANAGER', 'TRADING_HEAD', 'MARKETING_HEAD','MEETING_MANAGER', 'STOCK_MANAGER', 'ACCOUNT_MANAGER')
  @Get(':id')
  getDealer(@Param('id', ParseIntPipe) id: number) {
    return this.dealerService.getDealer(id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'TRADING_MANAGER', 'TRADING_HEAD', 'MARKETING_HEAD', 'MEETING_MANAGER',)
  @Patch(':id')
  updateDealer(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: any,
    @CurrentUser() user: any,
  ) {
    return this.dealerService.updateDealer(id, body, user);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'TRADING_MANAGER', 'TRADING_HEAD', 'MARKETING_HEAD', 'MEETING_MANAGER',)
  @Patch(':id/hide')
  hideDealer(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: any,
    @CurrentUser() user: any,
  ) {
    return this.dealerService.hideDealer(id, body, user);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'TRADING_MANAGER', 'TRADING_HEAD', 'MARKETING_HEAD', 'MEETING_MANAGER',)
  @Patch(':id/restore')
  restoreDealer(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: any,
    @CurrentUser() user: any,
  ) {
    return this.dealerService.restoreDealer(id, body, user);
  }

    @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'TRADING_MANAGER', 'TRADING_HEAD', 'MARKETING_HEAD', 'ACCOUNT_MANAGER')
  @Post('bank-details')
  createBankDetail(@Body() body: any, @CurrentUser() user: any) {
    return this.dealerService.createBankDetail(body, user);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'TRADING_MANAGER', 'TRADING_HEAD', 'MARKETING_HEAD', 'ACCOUNT_MANAGER')
  @Get('bank-details')
  listBankDetails() {
    return this.dealerService.listBankDetails();
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'TRADING_MANAGER', 'TRADING_HEAD', 'MARKETING_HEAD', 'ACCOUNT_MANAGER')
  @Patch('bank-details/:id')
  updateBankDetail(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: any,
    @CurrentUser() user: any,
  ) {
    return this.dealerService.updateBankDetail(id, body, user);
  }

    @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'STOCK_MANAGER', 'TRADING_MANAGER', 'MEETING_MANAGER','TRADING_HEAD', 'MARKETING_HEAD', 'ACCOUNT_MANAGER')
  @Get('orders')
  listInternalDealerOrders(@Query() query: any) {
    return this.dealerService.listInternalDealerOrders(query);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'STOCK_MANAGER', 'TRADING_MANAGER', 'MEETING_MANAGER', 'TRADING_HEAD', 'MARKETING_HEAD', 'ACCOUNT_MANAGER')
  @Get('orders/:id')
  getInternalDealerOrderDetail(@Param('id', ParseIntPipe) id: number) {
    return this.dealerService.getInternalDealerOrderDetail(id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'ACCOUNT_MANAGER', 'MEETING_MANAGER', 'TRADING_MANAGER', 'TRADING_HEAD', 'MARKETING_HEAD')
  @Get('payments')
  listInternalDealerPayments(@Query() query: any) {
    return this.dealerService.listInternalDealerPayments(query);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'STOCK_MANAGER', 'TRADING_MANAGER', 'MEETING_MANAGER', 'TRADING_HEAD', 'MARKETING_HEAD', 'ACCOUNT_MANAGER')
  @Patch('orders/:id/status')
  updateOrderStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: any,
    @CurrentUser() user: any,
  ) {
    return this.dealerService.updateDealerOrderStatus(id, body, user);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'STOCK_MANAGER', 'TRADING_MANAGER', 'MEETING_MANAGER', 'TRADING_HEAD', 'MARKETING_HEAD')
  @Patch('orders/:id/items/:itemId')
  updateOrderItem(
    @Param('id', ParseIntPipe) id: number,
    @Param('itemId', ParseIntPipe) itemId: number,
    @Body() body: any,
    @CurrentUser() user: any,
  ) {
    return this.dealerService.updateDealerOrderItem(id, itemId, body, user);
  }

    @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'ACCOUNT_MANAGER', 'TRADING_MANAGER', 'MEETING_MANAGER', 'TRADING_HEAD', 'MARKETING_HEAD')
  @Patch('payments/:id/approve')
  approvePayment(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: any,
    @CurrentUser() user: any,
  ) {
    return this.dealerService.approveDealerPayment(id, body, user);
  }

    @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'ACCOUNT_MANAGER', 'TRADING_MANAGER', 'MEETING_MANAGER', 'TRADING_HEAD', 'MARKETING_HEAD')
  @Post('orders/:id/final-invoice')
  generateFinalInvoice(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: any,
  ) {
    return this.dealerService.generateDealerFinalInvoice(id, user);
  }
}