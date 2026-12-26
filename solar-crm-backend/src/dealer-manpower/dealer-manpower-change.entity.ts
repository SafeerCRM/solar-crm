import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export enum DealerManpowerChangeType {
  REQUIREMENT_UPDATED = 'REQUIREMENT_UPDATED',
  HR_ASSIGNED = 'HR_ASSIGNED',
  HR_REASSIGNED = 'HR_REASSIGNED',
  HR_UNASSIGNED = 'HR_UNASSIGNED',
}

@Entity('dealer_manpower_change')
@Index(['requirementId', 'createdAt'])
export class DealerManpowerChange {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  requirementId: number;

  @Column({ type: 'varchar', length: 40 })
  changeType: DealerManpowerChangeType;

  @Column({ type: 'jsonb', nullable: true })
  previousValues: Record<string, any> | null;

  @Column({ type: 'jsonb', nullable: true })
  newValues: Record<string, any> | null;

  @Column({ type: 'int' })
  actorId: number;

  @Column({ type: 'text', nullable: true })
  actorName: string | null;

  @Column({ type: 'text', nullable: true })
  remarks: string | null;

  @CreateDateColumn()
  createdAt: Date;
}
