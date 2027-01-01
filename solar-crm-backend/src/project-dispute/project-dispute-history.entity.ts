import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

import {
  ProjectDisputeHistoryAction,
  ProjectDisputeStatus,
} from './project-dispute.enums';

@Entity('project_dispute_history')
@Index('idx_project_dispute_history_timeline', [
  'disputeId',
  'createdAt',
])
export class ProjectDisputeHistory {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  disputeId: number;

  @Column({ type: 'varchar', length: 50 })
  action: ProjectDisputeHistoryAction;

  @Column({
    type: 'varchar',
    length: 40,
    nullable: true,
  })
  previousStatus: ProjectDisputeStatus | null;

  @Column({
    type: 'varchar',
    length: 40,
    nullable: true,
  })
  newStatus: ProjectDisputeStatus | null;

  @Column({ type: 'text', nullable: true })
  remarks: string | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, unknown> | null;

  @Column({ type: 'int' })
  performedBy: number;

  @Column({ type: 'varchar', length: 255 })
  performedByName: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
