import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('dealer_order_feedback')
export class DealerOrderFeedback {
  @PrimaryGeneratedColumn('identity')
  id: number;

  @Column({ type: 'integer', unique: true })
  orderId: number;

  @Column({ type: 'integer' })
  invoiceId: number;

  @Column({ type: 'integer' })
  dealerId: number;

  @Column({ type: 'text' })
  orderNumber: string;

  @Column({ type: 'text' })
  recipientName: string;

  @Column({ type: 'text' })
  recipientPhone: string;

  @Column({ type: 'text', default: 'PENDING' })
  feedbackStatus: string;

  @Column({ type: 'text', default: 'PENDING' })
  requestStatus: string;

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

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
