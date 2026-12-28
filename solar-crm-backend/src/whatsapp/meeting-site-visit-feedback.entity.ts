import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Unique,
  Index,
} from 'typeorm';

export enum SiteVisitFeedbackStatus {
  PENDING = 'PENDING',
  SATISFIED = 'SATISFIED',
  NOT_SATISFIED_REASON_PENDING = 'NOT_SATISFIED_REASON_PENDING',
  NOT_SATISFIED = 'NOT_SATISFIED',
}

export enum SiteVisitFeedbackRequestStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  SENT = 'SENT',
  FAILED = 'FAILED',
  SKIPPED = 'SKIPPED',
}

@Entity('meeting_site_visit_feedback')
@Unique('uq_msvf_meeting', ['meetingId'])
@Unique('uq_msvf_completion_source', [
  'meetingGroupId',
  'sourceMeetingId',
])
@Index('idx_msvf_meeting_group', [
  'meetingGroupId',
  'completedAt',
])
@Index('idx_msvf_manager', [
  'meetingManagerId',
  'completedAt',
])
@Index('idx_msvf_feedback_status', [
  'feedbackStatus',
  'completedAt',
])
@Index('idx_msvf_recipient', [
  'recipientPhone',
  'feedbackStatus',
])
export class MeetingSiteVisitFeedback {
  @PrimaryGeneratedColumn('identity')
  id: number;

  @Column({ type: 'integer' })
  meetingId: number;

  @Column({ type: 'integer' })
  meetingGroupId: number;

  @Column({ type: 'integer' })
  sourceMeetingId: number;

  @Column({ type: 'text', nullable: true })
  recipientName: string | null;

  @Column({ type: 'text', nullable: true })
  recipientPhone: string | null;

  @Column({ type: 'integer' })
  meetingManagerId: number;

  @Column({ type: 'text', nullable: true })
  meetingManagerName: string | null;

  @Column({ type: 'integer' })
  completedBy: number;

  @Column({ type: 'text', nullable: true })
  completedByName: string | null;

  @Column({ type: 'timestamptz' })
  completedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  scheduledAt: Date | null;

  @Column({
    type: 'text',
    default: SiteVisitFeedbackStatus.PENDING,
  })
  feedbackStatus: SiteVisitFeedbackStatus;

  @Column({
    type: 'text',
    default: SiteVisitFeedbackRequestStatus.PENDING,
  })
  requestStatus: SiteVisitFeedbackRequestStatus;

  @Column({ type: 'text', nullable: true })
  feedbackReason: string | null;

  @Column({ type: 'text', nullable: true, unique: true })
  requestMessageId: string | null;

  @Column({ type: 'text', nullable: true, unique: true })
  responseMessageId: string | null;

  @Column({ type: 'text', nullable: true, unique: true })
  reasonRequestMessageId: string | null;

  @Column({ type: 'text', nullable: true, unique: true })
  reasonMessageId: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  requestedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  respondedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  reasonRequestedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  reasonReceivedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  errorMessage: string | null;

  @Column({ type: 'text', nullable: true })
  reasonErrorMessage: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
