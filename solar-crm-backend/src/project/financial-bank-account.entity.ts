import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('financial_bank_account')
@Index(['companyId', 'accountNumber'], { unique: true })
export class FinancialBankAccount {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  companyId: number;

  @Column({ type: 'text' })
  displayName: string;

  @Column({ type: 'text' })
  bankName: string;

  @Column({ type: 'text' })
  accountHolderName: string;

  @Column({ type: 'text' })
  accountNumber: string;

  @Column({ type: 'text', nullable: true })
  ifsc: string;

  @Column({ type: 'text', nullable: true })
  upiId: string;

  @Column({ type: 'int', nullable: true })
  sourceBankDetailId: number;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'text', nullable: true })
  remarks: string;

  @Column({ type: 'int', nullable: true })
  createdBy: number;

  @Column({ type: 'text', nullable: true })
  createdByName: string;

  @Column({ type: 'int', nullable: true })
  updatedBy: number;

  @Column({ type: 'text', nullable: true })
  updatedByName: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}