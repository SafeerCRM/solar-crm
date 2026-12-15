import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export enum MeetingVerificationStatus {
  INTERESTED = 'INTERESTED',
  NOT_INTERESTED = 'NOT_INTERESTED',
  FAKE = 'FAKE',
}

@Entity('meeting_verification')
@Index(['meetingGroupId', 'id'])
@Index(['managerUserId', 'verifiedAt'])
export class MeetingVerification {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'integer' })
  meetingId: number;

  @Column({ type: 'integer' })
  meetingGroupId: number;

  @Column({ type: 'integer' })
  managerUserId: number;

  @Column({
    type: 'varchar',
    length: 30,
  })
  status: MeetingVerificationStatus;

  @Column({ type: 'text', nullable: true })
  remarks: string | null;

  @Column({ type: 'integer' })
  verifiedBy: number;

  @Column({ type: 'varchar', length: 255 })
  verifiedByName: string;

  @Column({ type: 'timestamptz' })
  verifiedAt: Date;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
