import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Unique,
  Index,
} from 'typeorm';

export enum ContractorWhatsappResponseStatus {
  PENDING = 'PENDING',
  ACCEPTED = 'ACCEPTED',
  REJECTION_REASON_PENDING = 'REJECTION_REASON_PENDING',
  REJECTED = 'REJECTED',
}

export enum ContractorWhatsappRequestStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  SENT = 'SENT',
  FAILED = 'FAILED',
  SKIPPED = 'SKIPPED',
}

@Entity('project_contractor_whatsapp_confirmation')
@Unique('uq_pcwc_assignment_version', [
  'assignmentId',
  'confirmationVersion',
])
@Unique('uq_pcwc_request_message', ['requestMessageId'])
@Unique('uq_pcwc_response_message', ['responseMessageId'])
@Unique('uq_pcwc_reason_request_message', ['reasonRequestMessageId'])
@Unique('uq_pcwc_reason_message', ['reasonMessageId'])
@Unique('uq_pcwc_reminder_message', ['reminderMessageId'])
@Index('uq_pcwc_current_assignment', ['assignmentId'], {
  unique: true,
  where: '"isCurrent" = true',
})
@Index('idx_pcwc_project', ['projectId'])
@Index('idx_pcwc_contractor', ['contractorId'])
@Index(
  'idx_pcwc_recipient_response',
  ['recipientPhone', 'responseStatus', 'createdAt'],
)
@Index(
  'idx_pcwc_pending_reminder',
  ['reminderScheduledFor', 'reminderStatus'],
  {
    where:
      '"isCurrent" = true AND "responseStatus" = \'ACCEPTED\'',
  },
)
export class ProjectContractorWhatsappConfirmation {
  @PrimaryGeneratedColumn('identity')
  id: number;

  @Column({ type: 'integer' })
  assignmentId: number;

  @Column({ type: 'integer' })
  projectId: number;

  @Column({ type: 'integer' })
  contractorId: number;

  @Column({ type: 'integer', default: 1 })
  confirmationVersion: number;

  @Column({ type: 'boolean', default: true })
  isCurrent: boolean;

  @Column({ type: 'text', nullable: true })
  recipientPhone: string | null;

  @Column({ type: 'text', nullable: true })
  recipientName: string | null;

  @Column({
    type: 'jsonb',
    default: () => "'{}'::jsonb",
  })
  assignmentSnapshot: Record<string, unknown>;

  @Column({
    type: 'text',
    default: ContractorWhatsappResponseStatus.PENDING,
  })
  responseStatus: ContractorWhatsappResponseStatus;

  @Column({
    type: 'text',
    default: ContractorWhatsappRequestStatus.PENDING,
  })
  requestStatus: ContractorWhatsappRequestStatus;

  @Column({ type: 'text', nullable: true })
  rejectionReason: string | null;

  @Column({ type: 'text', nullable: true })
  requestMessageId: string | null;

  @Column({ type: 'text', nullable: true })
  responseMessageId: string | null;

  @Column({ type: 'text', nullable: true })
  reasonRequestMessageId: string | null;

  @Column({ type: 'text', nullable: true })
  reasonMessageId: string | null;

  @Column({ type: 'text', nullable: true })
  reminderMessageId: string | null;

  @Column({ type: 'timestamptz' })
  assignedAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  requestedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  respondedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  reasonRequestedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  reasonReceivedAt: Date | null;

  @Column({
    type: 'text',
    default: ContractorWhatsappRequestStatus.PENDING,
  })
  reminderStatus: ContractorWhatsappRequestStatus;

  @Column({ type: 'timestamptz', nullable: true })
  reminderScheduledFor: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  reminderSentAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  supersededAt: Date | null;

  @Column({ type: 'text', nullable: true })
  errorMessage: string | null;

  @Column({ type: 'text', nullable: true })
  reasonErrorMessage: string | null;

  @Column({ type: 'text', nullable: true })
  reminderErrorMessage: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
