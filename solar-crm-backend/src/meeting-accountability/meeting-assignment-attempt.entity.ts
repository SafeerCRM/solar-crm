import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Unique,
} from 'typeorm';

export enum MeetingAssignmentResponseStatus {
  PENDING = 'PENDING',
  ACCEPTED = 'ACCEPTED',
  REJECTED = 'REJECTED',
  TIMED_OUT = 'TIMED_OUT',
  NOTIFICATION_FAILED = 'NOTIFICATION_FAILED',
  SUPERSEDED = 'SUPERSEDED',
  CANCELLED = 'CANCELLED',
}

export enum MeetingRejectionReviewStatus {
  NOT_REQUIRED = 'NOT_REQUIRED',
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

export enum MeetingAssignmentActivityStatus {
  NOT_REQUIRED = 'NOT_REQUIRED',
  PENDING = 'PENDING',
  COMPLETED = 'COMPLETED',
  MISSED = 'MISSED',
  CANCELLED = 'CANCELLED',
}

@Entity('meeting_assignment_attempt')
@Unique(['assignmentCycleId', 'attemptNumber'])
@Unique(['assignmentCycleId', 'managerUserId'])
@Index(['meetingGroupId', 'createdAt'])
@Index(['managerUserId', 'responseStatus'])
@Index(['responseStatus', 'responseDeadlineAt'])
@Index(['activityStatus', 'activityDeadlineAt'])
@Index(['rejectionReviewStatus', 'createdAt'])
@Index(['whatsappMessageId'], { unique: true })
@Index('uq_meeting_assignment_current', ['meetingGroupId'], {
  unique: true,
  where: '"isCurrentAssignment" = true',
})
@Index(
  ['rejectionReasonPromptMessageId'],
  { unique: true },
)
@Index(
  ['rejectionReasonMessageId'],
  { unique: true },
)
@Index(
  ['rejectionRequestMessageId'],
  { unique: true },
)
@Index(
  ['responseWhatsappMessageId'],
  { unique: true },
)
export class MeetingAssignmentAttempt {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'integer' })
  meetingId: number;

  @Column({ type: 'integer' })
  meetingGroupId: number;

  @Column({ type: 'uuid' })
  assignmentCycleId: string;

  @Column({ type: 'integer' })
  attemptNumber: number;

  @Column({ type: 'varchar', length: 150 })
  cityKey: string;

  @Column({ type: 'varchar', length: 50 })
  cityResolutionSource: string;

  @Column({ type: 'integer' })
  managerUserId: number;

  @Column({ type: 'integer', nullable: true })
  managerStaffId: number | null;

  @Column({ type: 'varchar', length: 255 })
  managerName: string;

  @Column({ type: 'varchar', length: 20 })
  managerPhone: string;

  @Column({ type: 'integer' })
  priorityAtAssignment: number;

  @Column({ type: 'jsonb' })
  priorityQueueSnapshot: Array<{
    managerUserId: number;
    priority: number;
  }>;

  @Column({ type: 'jsonb' })
  settingsSnapshot: Record<string, any>;

  @Column({ type: 'boolean', default: false })
  isLastManager: boolean;

  @Column({ type: 'boolean', default: true })
  isCurrentAssignment: boolean;

  @Column({ type: 'boolean', default: false })
  isForcedRetention: boolean;

  @Column({ type: 'integer', nullable: true })
  previousAttemptId: number | null;

  @Column({ type: 'varchar', length: 80 })
  assignmentSource: string;

  @Column({ type: 'integer', nullable: true })
  assignedBy: number | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  assignedByName: string | null;

  @Column({ type: 'timestamptz' })
  assignedAt: Date;

  @Column({
    type: 'varchar',
    length: 30,
    default: MeetingAssignmentResponseStatus.PENDING,
  })
  responseStatus: MeetingAssignmentResponseStatus;

  @Column({ type: 'timestamptz', nullable: true })
  responseDeadlineAt: Date | null;

  @Column({
  type: 'timestamptz',
  nullable: true,
})
originalResponseDeadlineAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  respondedAt: Date | null;

  @Column({
  type: 'timestamptz',
  nullable: true,
})
responseProcessedAt: Date | null;

@Column({
  type: 'text',
  nullable: true,
})
responseWhatsappMessageId: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  responseSource: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  acceptedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  rejectedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  timedOutAt: Date | null;

  @Column({ type: 'text', nullable: true })
  rejectionReason: string | null;

  @Column({
  type: 'timestamptz',
  nullable: true,
})
rejectionReasonRequestedAt: Date | null;

@Column({
  type: 'text',
  nullable: true,
})
rejectionRequestMessageId: string | null;

@Column({
  type: 'text',
  nullable: true,
})
rejectionPromptFailureReason: string | null;

@Column({
  type: 'timestamptz',
  nullable: true,
})
rejectionPromptLastAttemptAt: Date | null;

@Column({
  type: 'integer',
  nullable: true,
})
rejectionReasonPromptLogId: number | null;

@Column({
  type: 'text',
  nullable: true,
})
rejectionReasonPromptMessageId: string | null;

@Column({
  type: 'text',
  nullable: true,
})
rejectionReasonMessageId: string | null;

  @Column({
    type: 'varchar',
    length: 30,
    default: MeetingRejectionReviewStatus.NOT_REQUIRED,
  })
  rejectionReviewStatus: MeetingRejectionReviewStatus;

  @Column({ type: 'integer', nullable: true })
  reviewedBy: number | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  reviewedByName: string | null;

  @Column({ type: 'text', nullable: true })
  reviewRemarks: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  reviewedAt: Date | null;

  @Column({ type: 'integer', nullable: true })
  whatsappLogId: number | null;

  @Column({ type: 'text', nullable: true })
  whatsappMessageId: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  whatsappSentAt: Date | null;

  @Column({
  type: 'timestamptz',
  nullable: true,
})
whatsappDeliveredAt: Date | null;

@Column({
  type: 'timestamptz',
  nullable: true,
})
rejectionPromptDeliveredAt: Date | null;

@Column({
  type: 'timestamptz',
  nullable: true,
})
deliveryDeadlineVerifiedAt: Date | null;

@Column({
  type: 'timestamptz',
  nullable: true,
})
notificationFailedAt: Date | null;

@Column({
  type: 'text',
  nullable: true,
})
notificationFailureReason: string | null;

@Column({
  type: 'timestamptz',
  nullable: true,
})
notificationLastAttemptAt: Date | null;

@Column({
  type: 'timestamptz',
  nullable: true,
})
notificationFailureEscalatedAt: Date | null;

  @Column({
    type: 'varchar',
    length: 30,
    default: MeetingAssignmentActivityStatus.NOT_REQUIRED,
  })
  activityStatus: MeetingAssignmentActivityStatus;

  @Column({ type: 'timestamptz', nullable: true })
  activityDeadlineAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  firstActivityAt: Date | null;

  @Column({ type: 'varchar', length: 80, nullable: true })
  firstActivityType: string | null;

  @Column({ type: 'integer', nullable: true })
  firstActivityBy: number | null;

  @Column({ type: 'varchar', length: 80, nullable: true })
  firstActivityReferenceType: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  firstActivityReferenceId: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  closedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  closeReason: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}