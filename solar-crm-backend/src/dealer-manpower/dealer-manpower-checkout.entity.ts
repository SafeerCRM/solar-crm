import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum DealerManpowerCheckoutStatus {
  PENDING = 'PENDING',
  PAID = 'PAID',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
  CANCELLED = 'CANCELLED',
}

@Entity('dealer_manpower_checkout')
export class DealerManpowerCheckout {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'integer' })
  dealerId: number;

  @Column({ type: 'integer' })
  serviceId: number;

  @Column({ type: 'uuid' })
  clientRequestId: string;

  @Column({ type: 'varchar', length: 150 })
  serviceNameSnapshot: string;

  @Column({ type: 'integer' })
  vacancies: number;

  @Column({
    type: 'numeric',
    precision: 12,
    scale: 2,
  })
  hiringChargePerCandidate: number;

  @Column({
    type: 'numeric',
    precision: 12,
    scale: 2,
  })
  totalHiringCharge: number;

  @Column({ type: 'jsonb' })
  requirementPayload: Record<string, any>;

  @Column({
    type: 'varchar',
    length: 30,
    default: DealerManpowerCheckoutStatus.PENDING,
  })
  status: DealerManpowerCheckoutStatus;

  @Column({ type: 'integer', nullable: true })
  createdRequirementId: number | null;

  @Column({
    type: 'varchar',
    length: 20,
    nullable: true,
  })
  merchantTxnNo: string | null;

  @Column({
    type: 'varchar',
    length: 30,
    nullable: true,
  })
  paymentMode: string | null;

  @Column({ type: 'text', nullable: true })
  paymentReference: string | null;

  @Column({
    type: 'numeric',
    precision: 12,
    scale: 2,
    nullable: true,
  })
  paidAmount: number | null;

  @Column({ type: 'timestamptz', nullable: true })
  paidAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  completedAt: Date | null;

  @Column({ type: 'int', nullable: true })
  paymentRecordedBy: number | null;

  @Column({ type: 'text', nullable: true })
  paymentRecordedByName: string | null;

  @Column({ type: 'text', nullable: true })
  paymentRemarks: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
