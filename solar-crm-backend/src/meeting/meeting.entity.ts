import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Lead } from '../leads/lead.entity';

export enum MeetingStatus {
  SCHEDULED = 'SCHEDULED',
  COMPLETED = 'COMPLETED',
  RESCHEDULED = 'RESCHEDULED',
  CANCELLED = 'CANCELLED',
  ON_HOLD = 'ON_HOLD',
  NO_SHOW = 'NO_SHOW',
  CNR = 'CNR',
  CONVERTED_TO_PROJECT = 'CONVERTED_TO_PROJECT',
}

export enum MeetingType {
  SITE_VISIT = 'SITE_VISIT',
  OFFICE_MEETING = 'OFFICE_MEETING',
  PHONE_DISCUSSION = 'PHONE_DISCUSSION',
  VIDEO_MEETING = 'VIDEO_MEETING',
}

export enum MeetingCategory {
  COMPANY_MEETING = 'COMPANY_MEETING',
  SELF_MEETING = 'SELF_MEETING',
  SOLARMITER = 'SOLARMITER',
}

@Entity('meetings')
export class Meeting {

  @Column({ type: 'integer', nullable: true })
  locationServiceId: number | null;

  @Column({ type: 'integer', nullable: true })
  locationPlaceId: number | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  locationCityKey: string | null;


  @PrimaryGeneratedColumn()
  id: number;

  @Column({ nullable: true })
  meetingGroupId?: number;

  @Column({ nullable: true })
  leadId?: number;

  @Column({ type: 'integer', nullable: true })
solarStoreId: number | null;

@Column({ type: 'text', nullable: true })
solarStoreName: string | null;

  @Column({ nullable: true })
  followupId?: number;

  @Column()
  customerName: string;

  @Column()
  mobile: string;

  @ManyToOne(() => Lead, { nullable: true })
  @JoinColumn({ name: 'leadId' })
  lead?: Lead;

  @Column({ type: 'text', nullable: true })
  address?: string;

  @Column({ type: 'timestamp' })
  scheduledAt: Date;

  @Column({ nullable: true })
  assignedTo?: number;

  @Column({ type: 'text', nullable: true })
  assignedToName?: string;

  @Column({
    type: 'enum',
    enum: MeetingType,
    default: MeetingType.SITE_VISIT,
  })
  meetingType: MeetingType;

  @Column({
    type: 'enum',
    enum: MeetingCategory,
    default: MeetingCategory.COMPANY_MEETING,
  })
  meetingCategory: MeetingCategory;

    @Column({
    type: 'enum',
    enum: MeetingStatus,
    default: MeetingStatus.SCHEDULED,
  })
  status: MeetingStatus;

  @Column({ type: 'integer', nullable: true })
  meetingRating: number | null;

  @Column({ type: 'integer', nullable: true })
  meetingRatedBy: number | null;

  @Column({ type: 'timestamp', nullable: true })
  meetingRatedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @Column({ type: 'text', nullable: true })
  reason?: string;

  @Column({ type: 'text', nullable: true })
  outcome?: string;

  @Column({ type: 'text', nullable: true })
  nextAction?: string;

  @Column({ type: 'text', nullable: true })
  managerRemarks?: string;

  @Column({ type: 'text', nullable: true })
  siteObservation?: string;

  @Column({ type: 'decimal', precision: 10, scale: 7, nullable: true })
  gpsLatitude?: number;

  @Column({ type: 'decimal', precision: 10, scale: 7, nullable: true })
  gpsLongitude?: number;

  @Column({ type: 'text', nullable: true })
  gpsAddress?: string;

  @Column({ type: 'text', nullable: true })
gpsPhotoUrl?: string;

@Column({ type: 'text', nullable: true })
audioUrl?: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
panelGivenToCustomerKw?: number;

@Column({ type: 'text', nullable: true })
panelOffered?: string;

@Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
inverterCapacityKw?: number;

@Column({ type: 'text', nullable: true })
inverterOffered?: string;

@Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
structureKw?: number;

@Column({ type: 'text', nullable: true })
structureOffered?: string;

@Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
proposedSystemKw?: number;

    @Column({ type: 'float', nullable: true })
  electricityBill?: number;

  @Column({ nullable: true })
  meetingCount?: number;

  @Column({ default: false })
  convertToProject?: boolean;

  @Column({ nullable: true })
telecallerId: number;

@Column({ nullable: true })
telecallerName: string;

@Column({ nullable: true })
telecallerRole: string;

@Column({ nullable: true })
telecallingAssistantId: number;

@Column({ nullable: true })
telecallingAssistantName: string;

@Column({ nullable: true })
telecallingAssistantRole: string;

@Column({ nullable: true })
leadManagerId: number;

@Column({ nullable: true })
leadManagerName: string;

@Column({ nullable: true })
leadManagerRole: string;

@Column({ nullable: true })
meetingManagerId: number;

@Column({ nullable: true })
meetingManagerName: string;

@Column({ nullable: true })
meetingManagerRole: string;

  @Column({ nullable: true })
  createdBy?: number;

  @Column({ type: 'text', nullable: true })
  createdByName?: string;

  @Column({ nullable: true })
  updatedBy?: number;

  @Column({ type: 'text', nullable: true })
  updatedByName?: string;

  @Column({ type: 'text', nullable: true })
solarMiterName?: string;

@Column({ type: 'text', nullable: true })
solarMiterPhone?: string;

@Column({ type: 'float', nullable: true })
solarMiterPayout?: number;

@Column({ type: 'text', nullable: true })
solarMiterAadharFrontUrl?: string;

@Column({ type: 'text', nullable: true })
solarMiterAadharBackUrl?: string;

@Column({ type: 'text', nullable: true })
solarMiterBankProofUrl?: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}