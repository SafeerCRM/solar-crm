import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Unique,
} from 'typeorm';

export enum ManpowerCandidateStage {
  LINKED = 'LINKED',
  SCREENING = 'SCREENING',
  INTERVIEW_SCHEDULED = 'INTERVIEW_SCHEDULED',
  INTERVIEW_COMPLETED = 'INTERVIEW_COMPLETED',
  SHORTLISTED = 'SHORTLISTED',
  DEALER_REVIEW = 'DEALER_REVIEW',
  DEALER_APPROVED = 'DEALER_APPROVED',
  DEALER_REJECTED = 'DEALER_REJECTED',
  OFFER_SENT = 'OFFER_SENT',
  OFFER_ACCEPTED = 'OFFER_ACCEPTED',
  OFFER_REJECTED = 'OFFER_REJECTED',
  READY_TO_JOIN = 'READY_TO_JOIN',
  REJECTED = 'REJECTED',
  WITHDRAWN = 'WITHDRAWN',
  ON_HOLD = 'ON_HOLD',
}

@Entity('dealer_manpower_candidate')
@Unique(['requirementId', 'candidateId'])
@Index(['requirementId', 'stage'])
@Index(['candidateId'])
export class DealerManpowerCandidate {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  requirementId: number;

  @Column({ type: 'int' })
  candidateId: number;

  @Column({
    type: 'varchar',
    length: 40,
    default: ManpowerCandidateStage.LINKED,
  })
  stage: ManpowerCandidateStage;

  @Column({ type: 'text', nullable: true })
  internalRemarks: string | null;

  @Column({ type: 'int' })
  createdBy: number;

  @Column({ type: 'text', nullable: true })
  createdByName: string | null;

  @Column({ type: 'int', nullable: true })
  updatedBy: number | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
