import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export enum MeetingAssignmentHistoryEvent {
  CITY_RESOLVED = 'CITY_RESOLVED',
  CITY_RESOLUTION_REQUIRED = 'CITY_RESOLUTION_REQUIRED',
  ASSIGNED = 'ASSIGNED',
  WHATSAPP_SENT = 'WHATSAPP_SENT',
  WHATSAPP_FAILED = 'WHATSAPP_FAILED',
  ACCEPTED = 'ACCEPTED',
  REJECTION_REASON_REQUESTED = 'REJECTION_REASON_REQUESTED',
  REJECTED = 'REJECTED',
  RESPONSE_TIMED_OUT = 'RESPONSE_TIMED_OUT',
  REASSIGNED = 'REASSIGNED',
  FINAL_MANAGER_RETAINED = 'FINAL_MANAGER_RETAINED',
  REJECTION_REASON_APPROVED = 'REJECTION_REASON_APPROVED',
  REJECTION_REASON_REJECTED = 'REJECTION_REASON_REJECTED',
  REJECTION_REASON_PROMPT_SENT =
  'REJECTION_REASON_PROMPT_SENT',

REJECTION_REASON_PROMPT_FAILED =
  'REJECTION_REASON_PROMPT_FAILED',
  DELIVERY_DEADLINE_VERIFIED =
  'DELIVERY_DEADLINE_VERIFIED',
  NOTIFICATION_FAILURE_ESCALATED =
  'NOTIFICATION_FAILURE_ESCALATED',

NOTIFICATION_FAILURE_FORWARDED =
  'NOTIFICATION_FAILURE_FORWARDED',
  ACTIVITY_COMPLETED = 'ACTIVITY_COMPLETED',
  ACTIVITY_MISSED = 'ACTIVITY_MISSED',
  PENALTY_CREATED = 'PENALTY_CREATED',
  PENALTY_LINKED_TO_STAFF = 'PENALTY_LINKED_TO_STAFF',
  PENALTY_LINKAGE_FAILED = 'PENALTY_LINKAGE_FAILED',
  PENALTY_LINKAGE_RETRY_REQUESTED = 'PENALTY_LINKAGE_RETRY_REQUESTED',
PENALTY_LINKAGE_CONFIGURATION_UPDATED = 'PENALTY_LINKAGE_CONFIGURATION_UPDATED',
  PENALTY_WAIVED = 'PENALTY_WAIVED',
  PENALTY_ADJUSTED = 'PENALTY_ADJUSTED',
  MANUAL_OVERRIDE = 'MANUAL_OVERRIDE',
  SUPERSEDED = 'SUPERSEDED',
  CANCELLED = 'CANCELLED',
}

@Entity('meeting_assignment_history')
@Index(['meetingGroupId', 'createdAt'])
@Index(['attemptId', 'createdAt'])
@Index(['managerUserId', 'createdAt'])
@Index(['eventType', 'createdAt'])
export class MeetingAssignmentHistory {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'integer' })
  meetingId: number;

  @Column({ type: 'integer' })
  meetingGroupId: number;

  @Column({ type: 'uuid', nullable: true })
  assignmentCycleId: string | null;

  @Column({ type: 'integer', nullable: true })
  attemptId: number | null;

  @Column({ type: 'integer', nullable: true })
  managerUserId: number | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  managerName: string | null;

  @Column({ type: 'varchar', length: 80 })
  eventType: MeetingAssignmentHistoryEvent;

  @Column({ type: 'varchar', length: 50 })
  eventSource: string;

  @Column({ type: 'integer', nullable: true })
  performedBy: number | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  performedByName: string | null;

  @Column({ type: 'varchar', length: 80, nullable: true })
  previousStatus: string | null;

  @Column({ type: 'varchar', length: 80, nullable: true })
  newStatus: string | null;

  @Column({ type: 'text', nullable: true })
  remarks: string | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any> | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}