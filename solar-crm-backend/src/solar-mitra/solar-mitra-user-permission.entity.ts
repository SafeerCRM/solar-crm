import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum SolarMitraAction {
  EDIT_DETAILS = 'EDIT_DETAILS',
  UPDATE_STATUS = 'UPDATE_STATUS',
  UPDATE_INTEREST = 'UPDATE_INTEREST',
  UPDATE_APPROVAL = 'UPDATE_APPROVAL',
  UPDATE_SHOP_STATUS = 'UPDATE_SHOP_STATUS',
  UPDATE_PRINTING = 'UPDATE_PRINTING',
  UPDATE_COLLECTION = 'UPDATE_COLLECTION',
  VERIFY_POSTER = 'VERIFY_POSTER',
  UPLOAD_POSTER_PHOTO = 'UPLOAD_POSTER_PHOTO',
  ASSIGN_MANAGER = 'ASSIGN_MANAGER',
  UPDATE_PAYOUT_OVERRIDE = 'UPDATE_PAYOUT_OVERRIDE',
  UPDATE_LOGIN = 'UPDATE_LOGIN',
}

@Entity('solar_mitra_user_permission')
export class SolarMitraUserPermission {
  @PrimaryColumn({ type: 'integer' })
  userId: number;

  @Column({
    type: 'jsonb',
    default: () => "'[]'::jsonb",
  })
  disabledActions: SolarMitraAction[];

  @Column({
    type: 'integer',
    nullable: true,
  })
  updatedBy: number | null;

  @Column({
    type: 'text',
    nullable: true,
  })
  updatedByName: string | null;

  @CreateDateColumn({
    type: 'timestamptz',
  })
  createdAt: Date;

  @UpdateDateColumn({
    type: 'timestamptz',
  })
  updatedAt: Date;
}
