import { Module } from '@nestjs/common';
import { ProjectDisputeController } from './project-dispute.controller';
import { ProjectDisputeService } from './project-dispute.service';
import { TypeOrmModule } from '@nestjs/typeorm';

import { ProjectDispute } from './project-dispute.entity';
import { ProjectDisputeHistory } from './project-dispute-history.entity';

import { Project } from '../project/project.entity';
import { ProjectPaymentInstallment } from '../project/project-payment-installment.entity';
import { User } from '../users/user.entity';
import { LegalCase } from '../legal/legal-case.entity';
import { LegalCaseParty } from '../legal/legal-case-party.entity';
import { LegalModule } from '../legal/legal.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ProjectDispute,
      ProjectDisputeHistory,
      Project,
      ProjectPaymentInstallment,
      User,
      LegalCase,
      LegalCaseParty,
    ]),
    LegalModule,
  ],
  controllers: [ProjectDisputeController],
  providers: [ProjectDisputeService],
  exports: [ProjectDisputeService],
})
export class ProjectDisputeModule {}
