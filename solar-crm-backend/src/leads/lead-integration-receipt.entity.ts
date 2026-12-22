import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Unique,
} from 'typeorm';

export enum LeadIntegrationReceiptStatus {
  ACCEPTED = 'ACCEPTED',
  DUPLICATE_LEAD = 'DUPLICATE_LEAD',
  DUPLICATE_STORAGE = 'DUPLICATE_STORAGE',
}

@Entity('lead_integration_receipt')
@Unique([
  'categoryId',
  'provider',
  'externalLeadId',
])
export class LeadIntegrationReceipt {
  @PrimaryGeneratedColumn({
    type: 'bigint',
  })
  id: string;

  @Column({
    type: 'integer',
  })
  categoryId: number;

  @Column({
    type: 'varchar',
    length: 80,
  })
  provider: string;

  @Column({
    type: 'varchar',
    length: 255,
  })
  externalLeadId: string;

  @Column({
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  campaignId: string | null;

  @Column({
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  campaignName: string | null;

  @Column({
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  formId: string | null;

  @Column({
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  qualificationStatus: string | null;

  @Column({
    type: 'timestamptz',
    nullable: true,
  })
  sourceCreatedAt: Date | null;

  @Column({
    type: 'integer',
    nullable: true,
  })
  leadId: number | null;

  @Column({
    type: 'integer',
    nullable: true,
  })
  storageId: number | null;

  @Column({
    type: 'varchar',
    length: 40,
  })
  status: LeadIntegrationReceiptStatus;

  @CreateDateColumn({
    type: 'timestamptz',
  })
  createdAt: Date;
}
