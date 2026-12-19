import {
  Injectable,
  ForbiddenException,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { User, UserRole } from '../users/user.entity';

import {
  SolarMitraAction,
  SolarMitraUserPermission,
} from './solar-mitra-user-permission.entity';

const CONFIGURABLE_SOLAR_MITRA_ROLES = new Set<string>([
  'TELECALLING_MANAGER',
  'TELECALLING_ASSISTANT',
  'LEAD_MANAGER',
  'LEAD_EXECUTIVE',
  'MARKETING_HEAD',
  'MEETING_MANAGER',
  'MEETING_ASSISTANT',
  'PROJECT_MANAGER',
  'PROJECT_EXECUTIVE',
  'TELECALLER',
  'LOAN_MANAGER',
  'SUBSIDY_MANAGER',
  'ELECTRICITY_MANAGER',
  'PAYMENT_COLLECTION_EXECUTIVE',
  'PAYMENT_MANAGER',
  'ACCOUNT_MANAGER',
  'STOCK_MANAGER',
  'MAINTENANCE_MANAGER',
  'INSPECTION_MANAGER',
  'CUSTOMER_MANAGER',
  'HR_MANAGER',
  'TRADING_MANAGER',
  'OFFICE_ASSISTANT',
  'TRADING_HEAD',
  'SOLAR_FRANCHISE',
  'PROJECT_CONTRACTOR',
  'FRANCHISE_MANAGER',
  'FRANCHISE_HEAD',
  'SOLAR_STORE',
  'SOLAR_MITRA_ASSISTANT',
]);

@Injectable()
export class SolarMitraPermissionService {
  constructor(
    @InjectRepository(SolarMitraUserPermission)
    private readonly permissionRepository:
      Repository<SolarMitraUserPermission>,

    @InjectRepository(User)
    private readonly userRepository:
      Repository<User>,
  ) {}

  private getRoles(user: any): UserRole[] {
    return Array.isArray(user?.roles)
      ? user.roles
      : [];
  }

  private isOwner(user: any): boolean {
    return this.getRoles(user).includes(
      UserRole.OWNER,
    );
  }

  private isConfigurableUser(user: any): boolean {
    return (
      !this.isOwner(user) &&
      this.getRoles(user).some(
        (role) => CONFIGURABLE_SOLAR_MITRA_ROLES.has(role),
      )
    );
  }

  private assertOwner(user: any): void {
    if (!this.isOwner(user)) {
      throw new ForbiddenException(
        'Only Owner can configure Solar Mitra permissions',
      );
    }
  }

  getDefaultActions(user: any): SolarMitraAction[] {
    const roles = this.getRoles(user);

    if (!roles.length) {
      return [];
    }

    if (this.isOwner(user)) {
      return Object.values(SolarMitraAction);
    }

    const isSolarMitraOnly =
      roles.includes(UserRole.SOLAR_MITRA) &&
      roles.every(
        (role) => role === UserRole.SOLAR_MITRA,
      );

    const actions: SolarMitraAction[] = [
      SolarMitraAction.EDIT_DETAILS,
      SolarMitraAction.UPDATE_SHOP_STATUS,
      SolarMitraAction.UPLOAD_POSTER_PHOTO,
    ];

    if (isSolarMitraOnly) {
      return actions;
    }

    actions.push(
      SolarMitraAction.UPDATE_STATUS,
      SolarMitraAction.UPDATE_LOGIN,
    );

    const isFranchiseHead =
      roles.includes(UserRole.FRANCHISE_HEAD);

    const isMarketingHead =
      roles.includes(UserRole.MARKETING_HEAD);

    if (isFranchiseHead || isMarketingHead) {
      actions.push(
        SolarMitraAction.UPDATE_INTEREST,
        SolarMitraAction.UPDATE_APPROVAL,
        SolarMitraAction.UPDATE_PRINTING,
        SolarMitraAction.VERIFY_POSTER,
        SolarMitraAction.ASSIGN_MANAGER,
        SolarMitraAction.UPDATE_PAYOUT_OVERRIDE,
      );
    }

    if (isFranchiseHead) {
      actions.push(
        SolarMitraAction.UPDATE_COLLECTION,
      );
    }

    return actions;
  }

  async getEffectivePermissions(user: any) {
    const defaultActions =
      this.getDefaultActions(user);

    const configuration = this.isOwner(user)
      ? null
      : await this.permissionRepository.findOne({
          where: {
            userId: Number(user.id),
          },
        });

    const disabledActions =
      configuration?.disabledActions || [];

    return {
      userId: Number(user.id),
      defaultActions,
      disabledActions,
      allowedActions: defaultActions.filter(
        (action) => !disabledActions.includes(action),
      ),
      isCustomized: disabledActions.length > 0,
      updatedByName:
        configuration?.updatedByName || null,
      updatedAt:
        configuration?.updatedAt || null,
    };
  }

  async assertActionAllowed(
    user: any,
    action: SolarMitraAction,
  ): Promise<void> {
    if (this.isOwner(user)) {
      return;
    }

    const permissions =
      await this.getEffectivePermissions(user);

    if (!permissions.allowedActions.includes(action)) {
      throw new ForbiddenException(
        'You do not have permission to perform this Solar Mitra action',
      );
    }
  }

  async getConfigurableUsers(owner: any) {
    this.assertOwner(owner);

    const users = await this.userRepository.find({
      where: {
        isHidden: false,
      },
      select: [
        'id',
        'name',
        'roles',
      ],
      order: {
        name: 'ASC',
      },
    });

    const configurations =
      await this.permissionRepository.find();

    const configurationMap = new Map(
      configurations.map(
        (item) => [item.userId, item],
      ),
    );

    return users
      .filter((user) => {
        const roles = this.getRoles(user);

        return (
          this.isConfigurableUser(user) &&
          this.getDefaultActions(user).length > 0
        );
      })
      .map((user) => {
        const configuration =
          configurationMap.get(user.id);

        return {
          id: user.id,
          name: user.name,
          roles: user.roles,
          defaultActions:
            this.getDefaultActions(user),
          disabledActions:
            configuration?.disabledActions || [],
          isCustomized:
            (configuration?.disabledActions || [])
              .length > 0,
          updatedByName:
            configuration?.updatedByName || null,
          updatedAt:
            configuration?.updatedAt || null,
        };
      });
  }

  async saveUserPermissions(
    userId: number,
    disabledActions: unknown,
    owner: any,
  ) {
    this.assertOwner(owner);

    const user = await this.userRepository.findOne({
      where: {
        id: userId,
        isHidden: false,
      },
      select: [
        'id',
        'name',
        'roles',
      ],
    });

    if (!user) {
      throw new NotFoundException(
        'Active CRM user not found',
      );
    }

    const roles = this.getRoles(user);

    if (
      !this.isConfigurableUser(user)
    ) {
      throw new BadRequestException(
        'Permissions cannot be configured for this user',
      );
    }

    if (!Array.isArray(disabledActions)) {
      throw new BadRequestException(
        'Disabled actions must be an array',
      );
    }

    const defaultActions =
      this.getDefaultActions(user);

    if (
      disabledActions.some(
        (action) => !defaultActions.includes(action),
      )
    ) {
      throw new BadRequestException(
        'Invalid action for the selected user',
      );
    }

    const uniqueActions = [
      ...new Set<SolarMitraAction>(
        disabledActions,
      ),
    ];

    await this.permissionRepository.upsert(
      {
        userId,
        disabledActions: uniqueActions,
        updatedBy: Number(owner.id),
        updatedByName:
          String(owner.name || '').trim() || null,
        updatedAt: new Date(),
      },
      ['userId'],
    );

    return this.getEffectivePermissions(user);
  }
}
