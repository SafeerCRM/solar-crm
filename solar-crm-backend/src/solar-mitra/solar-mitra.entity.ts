import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum SolarMitraStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  BLOCKED = 'BLOCKED',
}

export enum SolarMitraInterestStatus {
  PENDING = 'PENDING',
  INTERESTED = 'INTERESTED',
  NOT_INTERESTED = 'NOT_INTERESTED',
}

export enum SolarMitraApprovalStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

export enum SolarMitraPrintingStatus {
  UNPRINTED = 'UNPRINTED',
  PRINTED = 'PRINTED',
}

export enum SolarMitraShopStatus {
  WITH_SHOP = 'WITH_SHOP',
  WITHOUT_SHOP = 'WITHOUT_SHOP',
  NOT_SET = 'NOT_SET',
}

export enum SolarMitraPosterVerificationStatus {
  NOT_ATTACHED = 'NOT_ATTACHED',
  PENDING_VERIFICATION = 'PENDING_VERIFICATION',
  ATTACHED = 'ATTACHED',
  REJECTED = 'REJECTED',
}

@Entity('solar_mitra')
export class SolarMitra {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'text' })
  name: string;

@Column({ type: 'text', nullable: true })
businessName: string;

@Column({
  type: 'text',
  default: SolarMitraShopStatus.NOT_SET,
})
shopStatus: SolarMitraShopStatus;

@Column({ type: 'text' })
primaryPhone: string;

  @Column({ type: 'text', nullable: true })
  secondaryPhone: string;

  @Column({ type: 'text', nullable: true })
  email: string;

  @Column({ type: 'text', nullable: true })
  address: string;

  @Column({ type: 'text', nullable: true })
  area: string;

  @Column({ type: 'text', nullable: true })
  city: string;

  @Column({ type: 'text', nullable: true })
  state: string;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 7,
    nullable: true,
  })
  gpsLatitude: number;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 7,
    nullable: true,
  })
  gpsLongitude: number;

  @Column({ type: 'text', nullable: true })
  gpsAddress: string;

  @Column({ type: 'text', nullable: true })
shopPhotoUrl: string;

  @Column({ type: 'text', nullable: true })
  bankAccountNumber: string;

  @Column({ type: 'text', nullable: true })
  bankIfscCode: string;

  @Column({ type: 'text', nullable: true })
  paymentQrCodeUrl: string;

  @Column({ type: 'text', nullable: true })
  qrPosterInstallationPhotoUrl: string;

  @Column({ type: 'text', nullable: true })
qrPosterInstallationPhotoUrl2: string;

@Column({
  type: 'text',
  default: SolarMitraInterestStatus.PENDING,
})
interestStatus: SolarMitraInterestStatus;

@Column({ type: 'timestamp', nullable: true })
interestUpdatedAt: Date;

@Column({ nullable: true })
interestUpdatedBy: number;

@Column({ type: 'text', nullable: true })
interestUpdatedByName: string;

@Column({ type: 'text', nullable: true })
interestReason: string | null;

/*
 * Solar Mitra approval is separate from
 * calling verification and account status.
 */

@Column({
  type: 'text',
  default: SolarMitraApprovalStatus.PENDING,
})
approvalStatus: SolarMitraApprovalStatus;

@Column({ type: 'text', nullable: true })
approvalReason: string | null;

@Column({ type: 'timestamp', nullable: true })
approvalUpdatedAt: Date | null;

@Column({ type: 'integer', nullable: true })
approvalUpdatedBy: number | null;

@Column({ type: 'text', nullable: true })
approvalUpdatedByName: string | null;

@Column({ type: 'timestamp', nullable: true })
approvalResubmittedAt: Date | null;

@Column({
  type: 'text',
  default: SolarMitraPrintingStatus.UNPRINTED,
})
printingStatus: SolarMitraPrintingStatus;

@Column({ type: 'timestamp', nullable: true })
printingUpdatedAt: Date;

@Column({ nullable: true })
printingUpdatedBy: number;

@Column({ type: 'text', nullable: true })
printingUpdatedByName: string;

/*
 * Independent printing tracking for the two
 * Solar Mitra PDF formats.
 *
 * Downloading a PDF does not automatically
 * mark the material as printed.
 */

@Column({
  type: 'text',
  default: SolarMitraPrintingStatus.UNPRINTED,
})
posterPrintingStatus: SolarMitraPrintingStatus;

@Column({ type: 'timestamp', nullable: true })
posterPrintingUpdatedAt: Date | null;

@Column({ type: 'integer', nullable: true })
posterPrintingUpdatedBy: number | null;

@Column({ type: 'text', nullable: true })
posterPrintingUpdatedByName: string | null;

@Column({
  type: 'text',
  default: SolarMitraPrintingStatus.UNPRINTED,
})
standeePrintingStatus: SolarMitraPrintingStatus;

@Column({ type: 'timestamp', nullable: true })
standeePrintingUpdatedAt: Date | null;

@Column({ type: 'integer', nullable: true })
standeePrintingUpdatedBy: number | null;

@Column({ type: 'text', nullable: true })
standeePrintingUpdatedByName: string | null;

@Column({
  type: 'text',
  default: 'NOT_MARKED',
})
collectionStatus:
  | 'COLLECTED'
  | 'NOT_COLLECTED'
  | 'NOT_MARKED';

@Column({ type: 'timestamp', nullable: true })
collectionUpdatedAt: Date | null;

@Column({ type: 'integer', nullable: true })
collectionUpdatedBy: number | null;

@Column({ type: 'text', nullable: true })
collectionUpdatedByName: string | null;

@Column({ type: 'integer', nullable: true })
collectionCollectorUserId: number | null;

@Column({ type: 'text', nullable: true })
collectionCollectorName: string | null;

@Column({ type: 'text', nullable: true })
collectionCollectorType:
  | 'CRM_USER'
  | 'MANUAL'
  | null;

@Column({
  type: 'text',
  default: SolarMitraPosterVerificationStatus.NOT_ATTACHED,
})
posterVerificationStatus: SolarMitraPosterVerificationStatus;

@Column({ type: 'timestamp', nullable: true })
posterVerifiedAt: Date | null;

@Column({ type: 'integer', nullable: true })
posterVerifiedBy: number | null;

@Column({ type: 'text', nullable: true })
posterVerifiedByName: string | null;

@Column({ type: 'text', nullable: true })
posterVerificationRemarks: string | null;

/*
 * CRM User account linked to this Solar Mitra profile.
 *
 * Authentication is handled through the normal CRM User system.
 * The linked user must have the SOLAR_MITRA role.
 */
@Index({ unique: true })
@Column({ nullable: true })
linkedUserId: number;

/*
 * Legacy field from the initially planned separate Solar Mitra portal.
 *
 * Kept temporarily for database compatibility.
 * New Solar Mitra authentication must not use this field.
 */
@Column({ type: 'text', nullable: true })
portalPassword: string;

  /*
   * Stable random token used in the Solar Mitra's public
   * referral QR/link.
   *
   * Never expose the database ID as the public referral identity.
   */
  @Index({ unique: true })
  @Column({ type: 'text', nullable: true })
  publicReferralToken: string;

  @Column({
    type: 'enum',
    enum: SolarMitraStatus,
    default: SolarMitraStatus.ACTIVE,
  })
  status: SolarMitraStatus;

  /*
   * Optional special payout agreement.
   *
   * When null, the current global Solar Mitra setting applies.
   */
  @Column({
    type: 'numeric',
    precision: 12,
    scale: 2,
    nullable: true,
  })
  payoutAmountOverride: number;

  @Column({
    type: 'numeric',
    precision: 5,
    scale: 2,
    nullable: true,
  })
  requiredPaymentPercentageOverride: number;

  /*
   * Internal CRM manager responsible for this Solar Mitra.
   * This is an employee attribution only.
   */
  @Column({ nullable: true })
  franchiseManagerId: number;

  @Column({ type: 'text', nullable: true })
  franchiseManagerName: string;

  @Column({ default: false })
  isHidden: boolean;

  @Column({ type: 'timestamp', nullable: true })
  hiddenAt: Date;

  @Column({ nullable: true })
  hiddenBy: number;

  @Column({ type: 'text', nullable: true })
  hiddenByName: string;

  @Column({ type: 'text', nullable: true })
  hiddenReason: string;

  @Column({ type: 'timestamp', nullable: true })
  restoredAt: Date;

  @Column({ nullable: true })
  restoredBy: number;

  @Column({ type: 'text', nullable: true })
  restoredByName: string;

  @Column({ type: 'text', nullable: true })
  restoreReason: string;

  @Column({ nullable: true })
  createdBy: number;

  @Column({ type: 'text', nullable: true })
  createdByName: string;

  @Column({ type: 'text', nullable: true })
createdByRole: string;

  @Column({ nullable: true })
  updatedBy: number;

  @Column({ type: 'text', nullable: true })
  updatedByName: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}