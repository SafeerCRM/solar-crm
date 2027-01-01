import {
  BadRequestException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';

import { UserRole } from '../users/user.entity';
import { ProjectDispute } from './project-dispute.entity';
import { ProjectDisputeService } from './project-dispute.service';

import {
  ProjectDisputeStatus,
  ProjectDisputeHistoryAction,
} from './project-dispute.enums';

describe('Project dispute status lifecycle', () => {
  let service: any;
  let manager: any;
  let repository: any;
  let dispute: any;

  beforeEach(() => {
    dispute = {
      id: 1,
      projectId: 10,
      legalCaseId: 20,
      status: ProjectDisputeStatus.OPEN,
      outstandingAmountAtOpening: '100000.00',
      disputedAmount: '100000.00',
      closedAt: null,
      closedBy: null,
      closureRemarks: null,
    };

    repository = {
      save: jest.fn(async (value) => value),
    };

    manager = {
      getRepository: jest.fn(() => repository),
    };

    service = new ProjectDisputeService(
      {} as any,
      {} as any,
    );

    service.runDisputeTransaction = jest.fn(
      async (callback) => callback(manager),
    );

    service.getActor = jest.fn().mockResolvedValue({
      id: 101,
      name: 'Test Manager',
      roles: [UserRole.OWNER],
    });

    service.getAccessibleDisputeForUpdate =
      jest.fn().mockResolvedValue(dispute);

    service.addHistory = jest.fn().mockResolvedValue({});
  });

  const update = (
    status: ProjectDisputeStatus,
    remarks = 'Customer dispute reviewed',
  ) =>
    service.updateDisputeStatus(
      1,
      { status, remarks },
      { id: 101 },
    );

  it.each([
    UserRole.OWNER,
    UserRole.PAYMENT_MANAGER,
    UserRole.ACCOUNT_MANAGER,
  ])('allows %s to resolve with outstanding payment', async (role) => {
    service.getActor.mockResolvedValue({
      id: 101,
      name: 'Test Manager',
      roles: [role],
    });

    const result = await update(
      ProjectDisputeStatus.RESOLVED,
    );

    expect(result.isDisputed).toBe(false);
    expect(result.dispute.status)
      .toBe(ProjectDisputeStatus.RESOLVED);

    expect(result.dispute.closedBy).toBe(101);
    expect(result.dispute.closedAt).toBeInstanceOf(Date);
    expect(result.dispute.closureRemarks)
      .toBe('Customer dispute reviewed');

    expect(result.dispute.legalCaseId).toBe(20);
    expect(result.dispute.disputedAmount)
      .toBe('100000.00');

    expect(manager.getRepository)
      .toHaveBeenCalledTimes(1);

    expect(manager.getRepository)
      .toHaveBeenCalledWith(ProjectDispute);
  });

  it('allows withdrawal without payment conditions', async () => {
    const result = await update(
      ProjectDisputeStatus.WITHDRAWN,
    );

    expect(result.isDisputed).toBe(false);
    expect(result.dispute.closedBy).toBe(101);
    expect(result.dispute.status)
      .toBe(ProjectDisputeStatus.WITHDRAWN);
  });

  it.each([
    UserRole.PROJECT_MANAGER,
    UserRole.LEGAL_ADVISOR,
    UserRole.PROJECT_EXECUTIVE,
    UserRole.PAYMENT_COLLECTION_EXECUTIVE,
  ])('prevents %s from closing disputes', async (role) => {
    service.getActor.mockResolvedValue({
      id: 101,
      name: 'Test User',
      roles: [role],
    });

    await expect(
      update(ProjectDisputeStatus.RESOLVED),
    ).rejects.toThrow(ForbiddenException);

    expect(repository.save).not.toHaveBeenCalled();
  });

  it.each([
    UserRole.PROJECT_MANAGER,
    UserRole.LEGAL_ADVISOR,
  ])('allows %s to update progress', async (role) => {
    service.getActor.mockResolvedValue({
      id: 101,
      name: 'Test User',
      roles: [role],
    });

    const result = await update(
      ProjectDisputeStatus.UNDER_DISCUSSION,
    );

    expect(result.isDisputed).toBe(true);
    expect(result.dispute.closedAt).toBeNull();
    expect(result.dispute.status)
      .toBe(ProjectDisputeStatus.UNDER_DISCUSSION);
  });

  it('records closure history', async () => {
    await update(ProjectDisputeStatus.RESOLVED);

    expect(service.addHistory).toHaveBeenCalledWith(
      manager,
      dispute,
      expect.objectContaining({ id: 101 }),
      ProjectDisputeHistoryAction.RESOLVED,
      expect.objectContaining({
        previousStatus: ProjectDisputeStatus.OPEN,
        newStatus: ProjectDisputeStatus.RESOLVED,
        remarks: 'Customer dispute reviewed',
      }),
    );
  });

  it('rejects closure without remarks', async () => {
    await expect(
      update(ProjectDisputeStatus.RESOLVED, '   '),
    ).rejects.toThrow(BadRequestException);

    expect(repository.save).not.toHaveBeenCalled();
  });

  it('rejects invalid status', async () => {
    await expect(
      update('INVALID' as ProjectDisputeStatus),
    ).rejects.toThrow(BadRequestException);

    expect(repository.save).not.toHaveBeenCalled();
  });

  it('rejects duplicate status updates', async () => {
    await expect(
      update(ProjectDisputeStatus.OPEN),
    ).rejects.toThrow(BadRequestException);

    expect(repository.save).not.toHaveBeenCalled();
  });

  it('rejects changes to already closed disputes', async () => {
    service.getAccessibleDisputeForUpdate
      .mockRejectedValueOnce(
        new ConflictException('Dispute already closed'),
      );

    await expect(
      update(ProjectDisputeStatus.UNDER_DISCUSSION),
    ).rejects.toThrow(ConflictException);

    expect(repository.save).not.toHaveBeenCalled();
  });
});
