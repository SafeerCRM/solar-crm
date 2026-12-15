import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('staff_inspection_incentive_policy')
@Index(['effectiveFrom'], { unique: true })
export class StaffInspectionIncentivePolicy {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({
    type: 'boolean',
    default: false,
  })
  isEnabled: boolean;

  @Column({
    type: 'decimal',
    precision: 12,
    scale: 2,
  })
  amountPerInspection: number;

  @Column({
    type: 'timestamptz',
  })
  effectiveFrom: Date;

  @Column({
    type: 'int',
    nullable: true,
  })
  createdBy: number | null;

  @Column({
    type: 'varchar',
    nullable: true,
  })
  createdByName: string | null;

  @Column({
    type: 'text',
    nullable: true,
  })
  remarks: string | null;

  @CreateDateColumn({
    type: 'timestamptz',
  })
  createdAt: Date;
}