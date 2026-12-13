import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Unique,
  Index,
} from 'typeorm';

@Entity('meeting_city_alias')
@Unique(['aliasKey'])
@Index(['cityKey', 'isActive'])
export class MeetingCityAlias {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 150 })
  cityKey: string;

  @Column({ type: 'varchar', length: 255 })
  aliasName: string;

  @Column({ type: 'varchar', length: 255 })
  aliasKey: string;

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