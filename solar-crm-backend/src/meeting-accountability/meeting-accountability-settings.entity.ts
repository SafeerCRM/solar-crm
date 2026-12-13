import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('meeting_accountability_settings')
export class MeetingAccountabilitySettings {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'boolean', default: false })
  isEnabled: boolean;

  @Column({ type: 'boolean', default: false })
  autoAssignmentEnabled: boolean;

  @Column({ type: 'boolean', default: false })
  whatsappResponseEnabled: boolean;

  @Column({ type: 'varchar', length: 50, default: 'Asia/Kolkata' })
  timezone: string;

  @Column({ type: 'varchar', length: 5, default: '09:00' })
  workingStartTime: string;

  @Column({ type: 'varchar', length: 5, default: '19:00' })
  workingEndTime: string;

  @Column({
    type: 'jsonb',
    default: () => "'[0,1,2,3,4,5,6]'::jsonb",
  })
  workingDays: number[];

  @Column({ type: 'integer', default: 30 })
  responseDeadlineMinutes: number;

  @Column({
  type: 'boolean',
  default: false,
})
notificationFailureEscalationEnabled: boolean;

@Column({
  type: 'integer',
  default: 30,
})
notificationFailureEscalationMinutes: number;

  @Column({ type: 'varchar', length: 5, default: '19:00' })
  activityDeadlineTime: string;

  @Column({ type: 'boolean', default: false })
  responseTimeoutPenaltyEnabled: boolean;

  @Column({
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
  })
  responseTimeoutPenaltyAmount: string;

  @Column({ type: 'boolean', default: false })
  invalidRejectionPenaltyEnabled: boolean;

  @Column({
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
  })
  invalidRejectionPenaltyAmount: string;

  @Column({ type: 'boolean', default: false })
  inactivityPenaltyEnabled: boolean;

  @Column({
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
  })
  inactivityPenaltyAmount: string;

  @Column({ type: 'boolean', default: false })
  payrollIntegrationEnabled: boolean;

  @Column({
  type: 'integer',
  nullable: true,
})
responseTimeoutStaffPenaltyRuleId: number | null;

@Column({
  type: 'integer',
  nullable: true,
})
invalidRejectionStaffPenaltyRuleId: number | null;

@Column({
  type: 'integer',
  nullable: true,
})
inactivityStaffPenaltyRuleId: number | null;

  @Column({ type: 'boolean', default: false })
  performanceRatingEnabled: boolean;

  @Column({
    type: 'decimal',
    precision: 5,
    scale: 2,
    default: 30,
  })
  meetingWeight: string;

  @Column({
    type: 'decimal',
    precision: 5,
    scale: 2,
    default: 70,
  })
  orderWeight: string;

  @Column({
    type: 'varchar',
    length: 80,
    default: 'COMPLETED_VS_ASSIGNED',
  })
  meetingCalculationMode: string;

  @Column({
    type: 'varchar',
    length: 80,
    default: 'ORDERS_VS_COMPLETED_MEETINGS',
  })
  orderCalculationMode: string;

  @Column({ type: 'integer', default: 0 })
  monthlyMeetingTarget: number;

  @Column({ type: 'integer', default: 0 })
  monthlyOrderTarget: number;

  @Column({
    type: 'varchar',
    length: 50,
    default: 'CREATED',
  })
  orderQualificationMode: string;

  @Column({
    type: 'decimal',
    precision: 5,
    scale: 2,
    default: 20,
  })
  orderPaymentThresholdPercentage: string;

  @Column({
    type: 'varchar',
    length: 50,
    default: 'CURRENT_MONTH',
  })
  ratingPeriod: string;

  @Column({ type: 'integer', nullable: true })
  updatedBy: number | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  updatedByName: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}