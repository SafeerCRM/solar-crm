import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum StaffPushDeliveryStatus {
  PENDING = 'PENDING',
  SENT = 'SENT',
  FAILED = 'FAILED',
  SKIPPED = 'SKIPPED',
}

@Entity('staff_push_delivery')
@Index(['deduplicationKey'], { unique: true })
@Index(['recipientUserId', 'createdAt'])
@Index(['eventType', 'referenceId'])
export class StaffPushDelivery {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 100 })
  eventType: string;

  @Column({ type: 'int' })
  referenceId: number;

  @Column({ type: 'int' })
  recipientUserId: number;

  @Column({ type: 'int' })
  deviceTokenId: number;

  @Column({ type: 'text' })
  occurrenceKey: string;

  @Column({ type: 'text' })
  deduplicationKey: string;

  @Column({
    type: 'varchar',
    length: 20,
    default: StaffPushDeliveryStatus.PENDING,
  })
  status: StaffPushDeliveryStatus;

  @Column({ type: 'text', nullable: true })
  firebaseMessageId: string | null;

  @Column({ type: 'text', nullable: true })
  errorMessage: string | null;

  @Column({
    type: 'timestamptz',
    nullable: true,
  })
  sentAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}