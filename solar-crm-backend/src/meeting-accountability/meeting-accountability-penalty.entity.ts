import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Unique,
} from 'typeorm';

export enum MeetingAccountabilityPenaltyType {
  RESPONSE_TIMEOUT = 'RESPONSE_TIMEOUT',
  INVALID_REJECTION = 'INVALID_REJECTION',
  NO_DAILY_ACTIVITY = 'NO_DAILY_ACTIVITY',
}

export enum MeetingAccountabilityPenaltyStatus {
  PENDING_LINKAGE = 'PENDING_LINKAGE',
  LINKED = 'LINKED',
  WAIVED = 'WAIVED',
  CANCELLED = 'CANCELLED',
}

@Entity('meeting_accountability_penalty')
@Unique(['attemptId', 'penaltyType'])
@Index(['meetingGroupId', 'createdAt'])
@Index(['managerUserId', 'incidentDate'])
@Index(['managerStaffId', 'incidentDate'])
@Index(['status', 'createdAt'])
@Index(['penaltyType', 'incidentDate'])
@Index(['staffPenaltyId'], { unique: true })
export class MeetingAccountabilityPenalty {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'integer' })
  meetingId: number;

  @Column({ type: 'integer' })
  meetingGroupId: number;

  @Column({ type: 'uuid' })
  assignmentCycleId: string;

  @Column({ type: 'integer' })
  attemptId: number;

  @Column({ type: 'integer' })
  managerUserId: number;

  @Column({ type: 'integer', nullable: true })
  managerStaffId: number | null;

  @Column({ type: 'varchar', length: 255 })
  managerName: string;

  @Column({ type: 'varchar', length: 150 })
  cityKey: string;

  @Column({ type: 'varchar', length: 50 })
  penaltyType: MeetingAccountabilityPenaltyType;

  @Column({
    type: 'varchar',
    length: 30,
    default: MeetingAccountabilityPenaltyStatus.PENDING_LINKAGE,
  })
  status: MeetingAccountabilityPenaltyStatus;

  @Column({
    type: 'decimal',
    precision: 12,
    scale: 2,
  })
  originalAmount: string;

  @Column({
    type: 'decimal',
    precision: 12,
    scale: 2,
  })
  effectiveAmount: string;

  @Column({ type: 'date' })
  incidentDate: string;

  @Column({ type: 'varchar', length: 7 })
  payrollMonth: string;

  @Column({ type: 'timestamptz' })
  incidentAt: Date;

  @Column({ type: 'text' })
  reason: string;

  @Column({ type: 'jsonb', nullable: true })
  evidenceSnapshot: Record<string, any> | null;

  @Column({ type: 'integer', nullable: true })
  staffPenaltyRuleId: number | null;

  @Column({ type: 'integer', nullable: true })
  staffPenaltyId: number | null;

  @Column({ type: 'timestamptz', nullable: true })
  linkedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  linkageError: string | null;

  @Column({ type: 'integer', nullable: true })
  adjustedBy: number | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  adjustedByName: string | null;

  @Column({ type: 'text', nullable: true })
  adjustmentReason: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  adjustedAt: Date | null;

  @Column({ type: 'integer', nullable: true })
  waivedBy: number | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  waivedByName: string | null;

  @Column({ type: 'text', nullable: true })
  waiverReason: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  waivedAt: Date | null;

  @Column({ type: 'integer', nullable: true })
  cancelledBy: number | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  cancelledByName: string | null;

  @Column({ type: 'text', nullable: true })
  cancellationReason: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  cancelledAt: Date | null;

  @Column({ type: 'integer', nullable: true })
  createdBy: number | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  createdByName: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}