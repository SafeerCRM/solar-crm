import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('meeting_activity_event')
@Index(['meetingGroupId', 'managerUserId', 'activityAt'])
@Index(['processedAt', 'id'])
@Index(['eventKey'], { unique: true })
export class MeetingActivityEvent {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 100 })
  eventKey: string;

  @Column({ type: 'integer' })
  meetingId: number;

  @Column({ type: 'integer' })
  meetingGroupId: number;

  @Column({ type: 'integer' })
  managerUserId: number;

  @Column({ type: 'varchar', length: 255 })
  managerName: string;

  @Column({ type: 'varchar', length: 80 })
  activityType: string;

  @Column({ type: 'varchar', length: 80 })
  referenceType: string;

  @Column({ type: 'varchar', length: 100 })
  referenceId: string;

  @Column({ type: 'timestamptz' })
  activityAt: Date;

  @Column({ type: 'integer', nullable: true })
  assignmentAttemptId: number | null;

  @Column({ type: 'timestamptz', nullable: true })
  processedAt: Date | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  processingResult: string | null;

  @Column({ type: 'text', nullable: true })
  processingError: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}