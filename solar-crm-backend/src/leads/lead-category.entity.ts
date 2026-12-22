import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('lead_category')
export class LeadCategory {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 80, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 150 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'integer', default: 0 })
  displayOrder: number;

  @Column({ default: true })
  isActive: boolean;

  @Column({ default: false })
  isSystem: boolean;

  @Column({ default: false })
  allowManualCreation: boolean;

  @Column({ default: false })
  allowManualImport: boolean;

  @Column({ default: false })
  allowCrmWorkflow: boolean;

  @Column({ default: false })
  allowApiIntegration: boolean;

  @Column({ default: false })
  autoAssignmentEnabled: boolean;

  @Column({ type: 'integer', nullable: true })
  lastAssignedManagerId: number | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
