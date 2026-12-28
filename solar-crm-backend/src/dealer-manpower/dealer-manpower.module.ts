import { DealerManpowerPaymentSettings } from './dealer-manpower-payment-settings.entity';
import { DealerManpowerCheckout } from './dealer-manpower-checkout.entity';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Dealer } from '../dealer/dealer.entity';

import {
  DealerManpowerRequirement,
} from './dealer-manpower-requirement.entity';

import {
  DealerManpowerRequirementHistory,
} from './dealer-manpower-requirement-history.entity';

import {
  DealerManpowerService,
} from './dealer-manpower.service';

import {
  DealerManpowerController,
} from './dealer-manpower.controller';

import { User } from '../users/user.entity';
import { DealerManpowerChange } from './dealer-manpower-change.entity';


import { RecruitmentCandidate } from '../staff/recruitment-candidate.entity';
import { DealerManpowerCandidate } from './dealer-manpower-candidate.entity';
import { DealerManpowerCandidateHistory } from './dealer-manpower-candidate-history.entity';
import { DealerManpowerCandidateService } from './dealer-manpower-candidate.service';
import { DealerManpowerCandidateController } from './dealer-manpower-candidate.controller';

import { DealerManpowerHiringService } from './dealer-manpower-service.entity';
import { DealerManpowerCatalogueService } from './dealer-manpower-catalogue.service';
import { DealerManpowerCatalogueController } from './dealer-manpower-catalogue.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DealerManpowerCheckout,
      DealerManpowerPaymentSettings,
      DealerManpowerHiringService,
      RecruitmentCandidate,
      DealerManpowerCandidate,
      DealerManpowerCandidateHistory,
      User,
      DealerManpowerChange,
      Dealer,
      DealerManpowerRequirement,
      DealerManpowerRequirementHistory,
    ]),
  ],
  controllers: [
    DealerManpowerCatalogueController,
    DealerManpowerController,
    DealerManpowerCandidateController,
  ],
  providers: [
    DealerManpowerCatalogueService,
    DealerManpowerService,
    DealerManpowerCandidateService,
  ],
  exports: [DealerManpowerService, DealerManpowerCatalogueService],
})
export class DealerManpowerModule {}
