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

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Dealer,
      DealerManpowerRequirement,
      DealerManpowerRequirementHistory,
    ]),
  ],
  controllers: [DealerManpowerController],
  providers: [DealerManpowerService],
  exports: [DealerManpowerService],
})
export class DealerManpowerModule {}
