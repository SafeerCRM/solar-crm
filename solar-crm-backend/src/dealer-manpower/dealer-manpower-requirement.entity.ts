import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum DealerManpowerModel {
  RECRUITMENT = 'RECRUITMENT',
  OUTSOURCING = 'OUTSOURCING',
}

export enum DealerManpowerRequirementStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  RECRUITING = 'RECRUITING',
  PARTIALLY_FILLED = 'PARTIALLY_FILLED',
  FILLED = 'FILLED',
  ON_HOLD = 'ON_HOLD',
  REJECTED = 'REJECTED',
  CANCELLED = 'CANCELLED',
}

export enum DealerManpowerRequirementSource {
  CRM = 'CRM',
  DEALER_PORTAL = 'DEALER_PORTAL',
}

@Entity('dealer_manpower_requirement')
@Index(['dealerId', 'status'])
export class DealerManpowerRequirement {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  dealerId: number;

  @Column({ type: 'int', nullable: true })
  serviceId: number | null;

  @Column({ type: 'uuid', nullable: true })
  clientRequestId: string | null;


  @Column({
    type: 'varchar',
    length: 150,
    nullable: true,
  })
  serviceNameSnapshot: string | null;

  @Column({
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
  })
  hiringChargePerCandidate: number | null;

  @Column({
    type: 'decimal',
    precision: 14,
    scale: 2,
    nullable: true,
  })
  totalHiringCharge: number | null;


  @Column({ type: 'varchar', length: 150 })
  designation: string;

  @Column({ type: 'varchar', length: 150, nullable: true })
  department: string | null;

  @Column({ type: 'int', default: 1 })
  vacancies: number;

  @Column({ type: 'varchar', length: 30 })
  employmentModel: DealerManpowerModel;

  @Column({ type: 'varchar', length: 30 })
  employmentType: string;

  @Column({ type: 'varchar', length: 150, nullable: true })
  workCity: string | null;

  @Column({ type: 'text', nullable: true })
  workAddress: string | null;

  @Column({ type: 'text', nullable: true })
  experienceRequired: string | null;

  @Column({ type: 'text', nullable: true })
  qualificationRequired: string | null;

  @Column({ type: 'text', nullable: true })
  jobDescription: string | null;

  @Column({
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
  })
  minimumSalary: number | null;

  @Column({
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
  })
  maximumSalary: number | null;

  @Column({ type: 'date', nullable: true })
  expectedJoiningDate: string | null;

  @Column({
    type: 'varchar',
    length: 30,
    default: DealerManpowerRequirementStatus.PENDING,
  })
  status: DealerManpowerRequirementStatus;

  @Column({
    type: 'varchar',
    length: 30,
    default: DealerManpowerRequirementSource.CRM,
  })
  source: DealerManpowerRequirementSource;

  @Column({ type: 'int', nullable: true })
  assignedHrUserId: number | null;

  @Column({ type: 'text', nullable: true })
  dealerRemarks: string | null;

  @Column({ type: 'text', nullable: true })
  internalRemarks: string | null;

  @Column({ type: 'int', nullable: true })
  createdBy: number | null;

  @Column({ type: 'text', nullable: true })
  createdByName: string | null;

  @Column({ type: 'int', nullable: true })
  approvedBy: number | null;

  @Column({ type: 'timestamptz', nullable: true })
  approvedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  statusRemarks: string | null;

  @Column({ type: 'int', nullable: true })
  updatedBy: number | null;

  @Column({ default: false })
  isHidden: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
