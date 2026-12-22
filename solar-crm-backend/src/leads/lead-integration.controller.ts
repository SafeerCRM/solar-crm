import {
  Body,
  Controller,
  Headers,
  HttpCode,
  Param,
  Post,
} from '@nestjs/common';

import {
  LeadIntegrationService,
} from './lead-integration.service';

@Controller('lead-integrations')
export class LeadIntegrationController {
  constructor(
    private readonly integrationService:
      LeadIntegrationService,
  ) {}

  @Post(':categoryCode')
  @HttpCode(200)
  receiveLead(
    @Param('categoryCode')
    categoryCode: string,

    @Headers('x-lead-integration-key')
    integrationKey: string,

    @Body()
    body: Record<string, any>,
  ) {
    return this.integrationService.receiveLead(
      categoryCode,
      integrationKey,
      body,
    );
  }
}
