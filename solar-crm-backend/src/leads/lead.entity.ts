import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';
import { CallLog } from '../telecalling/call-log.entity';
import { FollowUp } from '../followup/follow-up.entity';

export enum LeadPotential {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
}

export enum LeadStatus {
  NEW = 'NEW',
  CONTACTED = 'CONTACTED',
  INTERESTED = 'INTERESTED',
  NOT_INTERESTED = 'NOT_INTERESTED',
  SITE_VISIT = 'SITE_VISIT',
  QUOTATION = 'QUOTATION',
  NEGOTIATION = 'NEGOTIATION',
  WON = 'WON',
  LOST = 'LOST',
}

@Entity()
export class Lead {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  name: string;

  @Column()
  phone: string;

  @Column({
  type: 'enum',
  enum: LeadPotential,
  default: LeadPotential.MEDIUM,
})
potential: LeadPotential;

  @Column({ nullable: true })
  alternatePhone: string;

  @Column({ nullable: true })
  email: string;

  @Column({ nullable: true })
  address: string;

  @Column({ nullable: true })
  city: string;

  @Column({ nullable: true })
  state: string;

  @Column({ nullable: true })
  zone: string;

  @Column({ nullable: true })
  region: string;

    @Column({ default: false })
  isArchived: boolean;

  @Column({ nullable: true })
  source: string;

  @Column({ type: 'integer', nullable: true })
  categoryId: number | null;


  @Column({
    type: 'enum',
    enum: LeadStatus,
    default: LeadStatus.NEW,
  })
  status: LeadStatus;

  @Column({ nullable: true })
  assignedTo: number;

    @Column({ nullable: true })
  createdBy: number;

  @Column({ nullable: true })
  createdByName: string;

  @Column({ type: 'integer', nullable: true })
solarStoreId: number | null;

@Column({ type: 'text', nullable: true })
solarStoreName: string | null;

  @Column({ nullable: true })
  originTelecallerId: number;

  @Column({ nullable: true })
  originTelecallerName: string;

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

  @Column({ nullable: true, type: 'text' })
  remarks: string;

  @Column({ type: 'timestamp', nullable: true })
  nextFollowUpDate: Date;

    @Column({ type: 'int', nullable: true, default: 15 })
  potentialPercentage: number;

  @Column({ type: 'integer', nullable: true })
  leadRating: number | null;

  @Column({ type: 'integer', nullable: true })
  leadRatedBy: number | null;

  @Column({ type: 'timestamp', nullable: true })
  leadRatedAt: Date | null;

    @Column({ type: 'float', nullable: true })
  electricityBill?: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => CallLog, (callLog) => callLog.lead)
  callLogs: CallLog[];

  @OneToMany(() => FollowUp, (followUp) => followUp.lead)
  followUps: FollowUp[];
}