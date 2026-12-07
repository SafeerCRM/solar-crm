import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('financial_transaction_mapping_history')
@Index(['sourceType', 'sourceId'])
@Index(['mappingId'])
export class FinancialTransactionMappingHistory {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  mappingId: number;

  @Column({ type: 'text' })
  sourceType: string;

  @Column({ type: 'int' })
  sourceId: number;

  @Column({ type: 'text' })
  action: string;

  @Column({ type: 'text', nullable: true })
  previousClassification: string | null;

  @Column({ type: 'text' })
  newClassification: string;

  @Column({ type: 'int', nullable: true })
  previousCompanyId: number | null;

  @Column({ type: 'int', nullable: true })
  newCompanyId: number | null;

  @Column({ type: 'int', nullable: true })
  previousBankAccountId: number | null;

  @Column({ type: 'int', nullable: true })
  newBankAccountId: number | null;

  @Column({ type: 'text', nullable: true })
  remarks: string | null;

  @Column({ type: 'int', nullable: true })
  changedBy: number;

  @Column({ type: 'text', nullable: true })
  changedByName: string;

  @CreateDateColumn()
  createdAt: Date;
}