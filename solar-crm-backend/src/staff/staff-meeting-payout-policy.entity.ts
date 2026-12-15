import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export enum MeetingPayoutProjectMilestone {
  CREATED = 'CREATED',
  APPROVED = 'APPROVED',
  PAYMENT_THRESHOLD = 'PAYMENT_THRESHOLD',
  INSTALLATION_COMPLETED = 'INSTALLATION_COMPLETED',
  GENERATION_STARTED = 'GENERATION_STARTED',
  PROJECT_COMPLETED = 'PROJECT_COMPLETED',
  FULL_PAYMENT_COMPLETED = 'FULL_PAYMENT_COMPLETED',
  PROJECT_AND_PAYMENT_COMPLETED =
    'PROJECT_AND_PAYMENT_COMPLETED',
}

export enum MeetingPayoutSalaryMode {
  PAYOUT_ONLY = 'PAYOUT_ONLY',
  FIXED_BASIC_PLUS_PAYOUT = 'FIXED_BASIC_PLUS_PAYOUT',
  EXISTING_SALARY_PLUS_PAYOUT =
    'EXISTING_SALARY_PLUS_PAYOUT',
}

export enum MeetingPayoutMonthBasis {
  COMPLETION_MONTH = 'COMPLETION_MONTH',
  VERIFICATION_MONTH = 'VERIFICATION_MONTH',
}

export type MeetingPayoutCategory = {
  id: string;
  name: string;
  minimumProjects: number;
  maximumProjects: number | null;
  amountPerMeeting: number;
  amountPerProject: number;
  maximumPayableMeetings: number | null;
  isEnabled: boolean;
};

@Entity('staff_meeting_payout_policy')
@Index(['effectiveMonth'], { unique: true })
export class StaffMeetingPayoutPolicy {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'boolean', default: false })
  isEnabled: boolean;

  @Column({ type: 'date' })
  effectiveMonth: string;

  @Column({ type: 'integer', default: 1 })
  minimumQualifyingProjects: number;

  @Column({
    type: 'varchar',
    length: 50,
    default: MeetingPayoutProjectMilestone.PAYMENT_THRESHOLD,
  })
  projectMilestone: MeetingPayoutProjectMilestone;

  @Column({
    type: 'decimal',
    precision: 8,
    scale: 4,
    default: 20,
  })
  minimumPaymentPercentage: number;

  @Column({
    type: 'jsonb',
    default: () => "'[\"INTERESTED\"]'::jsonb",
  })
  eligibleVerificationStatuses: string[];

  @Column({
    type: 'varchar',
    length: 40,
    default: MeetingPayoutSalaryMode.PAYOUT_ONLY,
  })
  salaryMode: MeetingPayoutSalaryMode;

  @Column({
    type: 'varchar',
    length: 30,
    default: MeetingPayoutMonthBasis.COMPLETION_MONTH,
  })
  meetingMonthBasis: MeetingPayoutMonthBasis;

  @Column({
    type: 'jsonb',
    default: () => "'[]'::jsonb",
  })
  categories: MeetingPayoutCategory[];

  @Column({ type: 'integer', nullable: true })
  createdBy: number | null;

  @Column({
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  createdByName: string | null;

  @Column({ type: 'text', nullable: true })
  remarks: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
