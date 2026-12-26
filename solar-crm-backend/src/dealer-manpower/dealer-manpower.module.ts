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

@Module({
  imports: [
    TypeOrmModule.forFeature([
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
    DealerManpowerController,
    DealerManpowerCandidateController,
  ],
  providers: [
    DealerManpowerService,
    DealerManpowerCandidateService,
  ],
  exports: [DealerManpowerService],
})
export class DealerManpowerModule {}
