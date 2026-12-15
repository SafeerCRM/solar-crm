import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('staff_inspection_incentive')
@Index(['projectId'], { unique: true })
@Index(['staffId', 'earnedAt'])
@Index(['userId', 'earnedAt'])
@Index(['staffId', 'settlementStatus', 'earnedAt'])
@Index(['payrollId'])
export class StaffInspectionIncentive {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  projectId: number;

  @Column({ type: 'int' })
  inspectionId: number;

  @Column({ type: 'int' })
  staffId: number;

  @Column({ type: 'int' })
  userId: number;

  @Column({ type: 'int' })
  policyId: number;

  @Column({ type: 'boolean', default: false })
  qualifiedAsInspectionManager: boolean;

  @Column({ type: 'boolean', default: false })
  qualifiedAsProjectOwner: boolean;

  @Column({
    type: 'decimal',
    precision: 12,
    scale: 2,
  })
  amount: number;

  @Column({
    type: 'timestamptz',
  })
  earnedAt: Date;

  @CreateDateColumn({
    type: 'timestamptz',
  })
  createdAt: Date;

  @Column({
    type: 'varchar',
    length: 20,
    default: 'EARNED',
  })
  settlementStatus: string;

  @Column({
    type: 'int',
    nullable: true,
  })
  payrollId: number | null;

  @Column({
    type: 'timestamptz',
    nullable: true,
  })
  reservedAt: Date | null;

  @Column({
    type: 'timestamptz',
    nullable: true,
  })
  paidAt: Date | null;

  @Column({
    type: 'int',
    nullable: true,
  })
  paidBy: number | null;

}
