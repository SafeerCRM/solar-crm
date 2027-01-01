import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

import {
  ProjectDisputeStatus,
  ProjectDisputeReason,
  ProjectDisputeSource,
} from './project-dispute.enums';

@Entity('project_dispute')
@Index('idx_project_dispute_project_created', [
  'projectId',
  'createdAt',
])
@Index('idx_project_dispute_status', ['status'])
@Index('uq_project_dispute_active', ['projectId'], {
  unique: true,
  where: `"status" NOT IN ('RESOLVED', 'WITHDRAWN')`,
})
export class ProjectDispute {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  projectId: number;

  @Index('uq_project_dispute_legal_case', {
    unique: true,
  })
  @Column({ type: 'int' })
  legalCaseId: number;

  @Column({ type: 'varchar', length: 40, unique: true })
  disputeNumber: string;

  @Column({
    type: 'varchar',
    length: 40,
    default: ProjectDisputeStatus.OPEN,
  })
  status: ProjectDisputeStatus;

  @Column({ type: 'varchar', length: 50 })
  reason: ProjectDisputeReason;

  @Column({ type: 'varchar', length: 40 })
  source: ProjectDisputeSource;

  @Column({ type: 'text' })
  initialRemarks: string;

  @Column({
    type: 'numeric',
    precision: 16,
    scale: 2,
  })
  projectValueAtOpening: string;

  @Column({
    type: 'numeric',
    precision: 16,
    scale: 2,
  })
  collectedAmountAtOpening: string;

  @Column({
    type: 'numeric',
    precision: 16,
    scale: 2,
  })
  outstandingAmountAtOpening: string;

  @Column({
    type: 'numeric',
    precision: 16,
    scale: 2,
  })
  initialDisputedAmount: string;

  @Column({
    type: 'numeric',
    precision: 16,
    scale: 2,
  })
  disputedAmount: string;

  @Column({ type: 'int' })
  createdBy: number;

  @Column({ type: 'varchar', length: 255 })
  createdByName: string;

  @Column({ type: 'int', nullable: true })
  updatedBy: number | null;

  @Column({ type: 'int', nullable: true })
  closedBy: number | null;

  @Column({ type: 'timestamptz', nullable: true })
  closedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  closureRemarks: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
