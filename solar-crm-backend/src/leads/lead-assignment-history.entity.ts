import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

export enum LeadAssignmentType {
  AUTOMATIC = 'AUTOMATIC',
  MANUAL = 'MANUAL',
  BULK = 'BULK',
  CATEGORY_TRANSFER = 'CATEGORY_TRANSFER',
  FOLLOWUP_ASSIGNMENT = 'FOLLOWUP_ASSIGNMENT',
  STORAGE_CONVERSION = 'STORAGE_CONVERSION',
  SELF_ASSIGNMENT = 'SELF_ASSIGNMENT',
  INITIAL_ASSIGNMENT = 'INITIAL_ASSIGNMENT',
  UNASSIGNMENT = 'UNASSIGNMENT',
}

@Entity('lead_assignment_history')
export class LeadAssignmentHistory {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id: string;

  @Column({ type: 'integer' })
  leadId: number;

  @Column({
    type: 'integer',
    nullable: true,
  })
  categoryId: number | null;

  @Column({
    type: 'integer',
    nullable: true,
  })
  fromUserId: number | null;

  @Column({
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  fromUserName: string | null;

  @Column({
    type: 'integer',
    nullable: true,
  })
  toUserId: number | null;

  @Column({
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  toUserName: string | null;

  @Column({
    type: 'varchar',
    length: 50,
  })
  assignmentType: LeadAssignmentType;

  @Column({
    type: 'integer',
    nullable: true,
  })
  performedBy: number | null;

  @Column({
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  performedByName: string | null;

  @Column({
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  operationKey: string | null;

  @Column({
    type: 'integer',
    default: 0,
  })
  transferredFollowupCount: number;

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
