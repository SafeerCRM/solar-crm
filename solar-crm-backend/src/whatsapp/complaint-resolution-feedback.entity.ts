import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Unique,
} from 'typeorm';

export enum ComplaintFeedbackType {
  STAFF = 'STAFF',
  CUSTOMER = 'CUSTOMER',
  DEALER = 'DEALER',
}

export enum ComplaintFeedbackStatus {
  PENDING = 'PENDING',
  SATISFIED = 'SATISFIED',
  NOT_SATISFIED = 'NOT_SATISFIED',
}

export enum ComplaintFeedbackRequestStatus {
  PENDING = 'PENDING',
  SENT = 'SENT',
  FAILED = 'FAILED',
  SKIPPED = 'SKIPPED',
}

@Entity('complaint_resolution_feedback')
@Unique('uq_complaint_feedback_cycle', [
  'complaintType',
  'complaintId',
  'resolutionCycle',
])
export class ComplaintResolutionFeedback {
  @PrimaryGeneratedColumn('identity')
  id: number;

  @Column({ type: 'text' })
  complaintType: ComplaintFeedbackType;

  @Column({ type: 'integer' })
  complaintId: number;

  @Column({ type: 'integer', nullable: true })
  recipientId: number | null;

  @Column({ type: 'text', nullable: true })
  recipientPhone: string | null;

  @Column({ type: 'text', nullable: true })
  recipientName: string | null;

  @Column({ type: 'integer', default: 1 })
  resolutionCycle: number;

  @Column({
    type: 'text',
    default: ComplaintFeedbackStatus.PENDING,
  })
  feedbackStatus: ComplaintFeedbackStatus;

  @Column({
    type: 'text',
    default: ComplaintFeedbackRequestStatus.PENDING,
  })
  requestStatus: ComplaintFeedbackRequestStatus;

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

  @Column({ type: 'integer', nullable: true })
  resolvedBy: number | null;

  @Column({ type: 'text', nullable: true })
  resolvedByName: string | null;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  resolvedAt: Date;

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

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
