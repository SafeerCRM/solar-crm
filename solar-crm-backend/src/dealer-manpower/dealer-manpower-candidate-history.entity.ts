import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

import {
  ManpowerCandidateStage,
} from './dealer-manpower-candidate.entity';

@Entity('dealer_manpower_candidate_history')
@Index(['mappingId', 'createdAt'])
export class DealerManpowerCandidateHistory {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  mappingId: number;

  @Column({ type: 'varchar', length: 40, nullable: true })
  previousStage: ManpowerCandidateStage | null;

  @Column({ type: 'varchar', length: 40 })
  newStage: ManpowerCandidateStage;

  @Column({ type: 'text', nullable: true })
  remarks: string | null;

  @Column({ type: 'varchar', length: 30, default: 'CRM' })
  actorType: string;

  @Column({ type: 'int', nullable: true })
  actorId: number | null;

  @Column({ type: 'text', nullable: true })
  actorName: string | null;

  @CreateDateColumn()
  createdAt: Date;
}
