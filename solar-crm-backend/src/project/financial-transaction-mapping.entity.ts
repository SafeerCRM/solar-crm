import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Check,
} from 'typeorm';

@Entity('financial_transaction_mapping')
@Index(['sourceType', 'sourceId'], { unique: true })
@Index(['companyId', 'bankAccountId'])
@Index(['classification'])
@Check(
  `"classification" IN (
    'CASH',
    'COMPANY_ACCOUNT',
    'UNCLASSIFIED'
  )`,
)
@Check(
  `(
    "classification" = 'COMPANY_ACCOUNT'
    AND "companyId" IS NOT NULL
    AND "bankAccountId" IS NOT NULL
  ) OR (
    "classification" IN ('CASH', 'UNCLASSIFIED')
    AND "bankAccountId" IS NULL
  )`,
)
export class FinancialTransactionMapping {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'text' })
  sourceType: string;

  @Column({ type: 'int' })
  sourceId: number;

  @Column({ type: 'text' })
  classification: string;

  @Column({ type: 'int', nullable: true })
  companyId: number | null;

  @Column({ type: 'int', nullable: true })
  bankAccountId: number | null;

  @Column({ type: 'text', nullable: true })
  remarks: string | null;

  @Column({ type: 'int', nullable: true })
  mappedBy: number;

  @Column({ type: 'text', nullable: true })
  mappedByName: string;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  mappedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}