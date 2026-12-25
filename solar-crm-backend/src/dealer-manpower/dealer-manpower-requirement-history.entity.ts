import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

import {
  DealerManpowerRequirementStatus,
} from './dealer-manpower-requirement.entity';

@Entity('dealer_manpower_requirement_history')
@Index(['requirementId', 'createdAt'])
export class DealerManpowerRequirementHistory {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  requirementId: number;

  @Column({ type: 'varchar', length: 30, nullable: true })
  previousStatus: DealerManpowerRequirementStatus | null;

  @Column({ type: 'varchar', length: 30 })
  newStatus: DealerManpowerRequirementStatus;

  @Column({ type: 'text', nullable: true })
  remarks: string | null;

  @Column({ type: 'varchar', length: 30 })
  actorType: string;

  @Column({ type: 'int', nullable: true })
  actorId: number | null;

  @Column({ type: 'text', nullable: true })
  actorName: string | null;

  @CreateDateColumn()
  createdAt: Date;
}
