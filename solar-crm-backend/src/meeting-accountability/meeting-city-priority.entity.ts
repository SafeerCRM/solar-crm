import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Unique,
  Index,
} from 'typeorm';

@Entity('meeting_city_priority')
@Unique(['cityKey', 'managerUserId'])
@Index(['cityKey', 'isActive', 'priority'])
export class MeetingCityPriority {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 150 })
  cityKey: string;

  @Column({ type: 'integer' })
  managerUserId: number;

  @Column({ type: 'integer' })
  priority: number;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'integer', nullable: true })
  updatedBy: number | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  updatedByName: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}