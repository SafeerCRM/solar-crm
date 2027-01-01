import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';

import { ProjectDisputeService } from './project-dispute.service';
import { UserRole } from '../users/user.entity';

import {
  ProjectDisputeStatus,
  ProjectDisputeReason,
  ProjectDisputeSource,
  ProjectDisputeHistoryAction,
} from './project-dispute.enums';

describe('Project dispute access and creation', () => {
  let service: any;
  let manager: any;
  let userRepository: any;
  let disputeRepository: any;
  let partyRepository: any;
  let project: any;
  let financial: any;
  let databaseUser: any;

  const actor = (role: UserRole, id = 101) => ({
    id,
    name: 'Test Employee',
    roles: [role],
  });

  const validBody = () => ({
    reason: ProjectDisputeReason.PAYMENT_REFUSAL,
    source: ProjectDisputeSource.PAYMENT_COLLECTION,
    remarks: 'Customer disputes outstanding payment',
  });

  const viewRoles = [
    UserRole.OWNER,
    UserRole.PAYMENT_MANAGER,
    UserRole.ACCOUNT_MANAGER,
    UserRole.PROJECT_MANAGER,
    UserRole.PAYMENT_COLLECTION_EXECUTIVE,
    UserRole.PROJECT_EXECUTIVE,
    UserRole.LEGAL_ADVISOR,
  ];

  beforeEach(() => {
    databaseUser = actor(UserRole.PAYMENT_MANAGER);

    project = {
      id: 10,
      projectOwnerId: 101,
      customerName: 'Test Customer',
      customerPhone: '9000000000',
      projectSerial: 'TEST-001',
      branchName: 'KOTA',
      status: 'COMPLETED',
    };

    financial = {
      projectValue: '300000.00',
      collectedAmount: '200000.00',
      outstandingAmount: '100000.00',
      receiptBackedCollectedAmount: '200000.00',
      recordedReceiptAmount: '200000.00',
    };

    userRepository = {
      findOne: jest.fn(async () => databaseUser),
    };

    disputeRepository = {
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => value),
    };

    partyRepository = {
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => ({
        ...value,
        id: 50,
      })),
    };

    manager = {
      query: jest.fn().mockResolvedValue([
        { id: '1' },
      ]),

      getRepository: jest.fn((entity) => {
        switch (entity.name) {
          case 'User':
            return userRepository;

          case 'ProjectDispute':
            return disputeRepository;

          case 'LegalCaseParty':
            return partyRepository;

          default:
            throw new Error(
              'Unexpected repository: ' + entity.name,
            );
        }
      }),
    };

    service = Object.create(
      ProjectDisputeService.prototype,
    );

    service.dataSource = {
      transaction: jest.fn(
        async (...args: any[]) => {
          const callback = args[args.length - 1];
          return callback(manager);
        },
      ),
    };

    service.legalService = {
      createCase: jest.fn().mockResolvedValue({
        id: 20,
        caseNumber: 'LEG-TEST-000001',
        status: 'DRAFT',
      }),
    };

    service.getProject =
      jest.fn(async () => project);

    service.getFinancialSnapshot =
      jest.fn(async () => financial);

    service.findActiveDispute =
      jest.fn().mockResolvedValue(null);

    service.addHistory =
      jest.fn().mockResolvedValue(undefined);
  });

  describe('Authenticated actor validation', () => {
    it.each(viewRoles)(
      'accepts authorised database role %s',
      async (role) => {
        databaseUser = actor(role);

        const result = await service.getActor(
          manager,
          { id: 101 },
          viewRoles,
        );

        expect(result.roles).toEqual([role]);

        expect(userRepository.findOne)
          .toHaveBeenCalledWith({
            where: {
              id: 101,
              isHidden: false,
            },
          });
      },
    );

    it('rejects unauthorised database role', async () => {
      databaseUser = actor(UserRole.TELECALLER);

      await expect(
        service.getActor(
          manager,
          { id: 101 },
          viewRoles,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('does not trust forged Owner role in token', async () => {
      databaseUser = actor(UserRole.TELECALLER);

      await expect(
        service.getActor(
          manager,
          {
            id: 101,
            roles: [UserRole.OWNER],
          },
          viewRoles,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rejects missing or hidden database user', async () => {
      databaseUser = null;

      await expect(
        service.getActor(
          manager,
          { id: 101 },
          viewRoles,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it.each([
      undefined,
      null,
      0,
      -1,
      'invalid',
      1.5,
    ])(
      'rejects invalid authenticated ID %s',
      async (id) => {
        await expect(
          service.getActor(
            manager,
            { id },
            viewRoles,
          ),
        ).rejects.toThrow(ForbiddenException);

        expect(userRepository.findOne)
          .not.toHaveBeenCalled();
      },
    );
  });

  describe('Project ownership restrictions', () => {
    it.each([
      UserRole.OWNER,
      UserRole.PAYMENT_MANAGER,
      UserRole.ACCOUNT_MANAGER,
      UserRole.PROJECT_MANAGER,
    ])(
      'allows global project access for %s',
      (role) => {
        expect(() =>
          service.assertProjectAccess(
            project,
            actor(role, 999),
          ),
        ).not.toThrow();
      },
    );

    it.each([
      UserRole.PAYMENT_COLLECTION_EXECUTIVE,
      UserRole.PROJECT_EXECUTIVE,
    ])(
      'allows assigned project access for %s',
      (role) => {
        expect(() =>
          service.assertProjectAccess(
            project,
            actor(role),
          ),
        ).not.toThrow();
      },
    );

    it.each([
      UserRole.PAYMENT_COLLECTION_EXECUTIVE,
      UserRole.PROJECT_EXECUTIVE,
    ])(
      'rejects unassigned project access for %s',
      (role) => {
        expect(() =>
          service.assertProjectAccess(
            project,
            actor(role, 999),
          ),
        ).toThrow(ForbiddenException);
      },
    );

    it('allows Legal Advisor access when explicitly permitted', () => {
      expect(() =>
        service.assertProjectAccess(
          project,
          actor(UserRole.LEGAL_ADVISOR, 999),
          true,
        ),
      ).not.toThrow();
    });

    it('rejects unassigned Legal Advisor access without permission', () => {
      expect(() =>
        service.assertProjectAccess(
          project,
          actor(UserRole.LEGAL_ADVISOR, 999),
          false,
        ),
      ).toThrow(ForbiddenException);
    });
  });

  describe('Role permission matrix', () => {
    it.each([
      [UserRole.OWNER, true, true],
      [UserRole.PAYMENT_MANAGER, true, true],
      [UserRole.ACCOUNT_MANAGER, true, true],
      [UserRole.PROJECT_MANAGER, true, false],
      [UserRole.PAYMENT_COLLECTION_EXECUTIVE, false, false],
      [UserRole.PROJECT_EXECUTIVE, false, false],
      [UserRole.LEGAL_ADVISOR, true, false],
    ] as const)(
      'returns correct permissions for %s',
      (role, canUpdateStatus, canResolve) => {
        expect(
          service.getPermissions(actor(role)),
        ).toEqual({
          canAddRemarks: true,
          canUpdateStatus,
          canResolve,
        });
      },
    );
  });

  describe('Dispute creation workflow', () => {
    const create = (body = validBody()) =>
      service.createDispute(
        10,
        body,
        { id: 101 },
      );

    const expectNoWrites = () => {
      expect(service.legalService.createCase)
        .not.toHaveBeenCalled();

      expect(partyRepository.save)
        .not.toHaveBeenCalled();

      expect(disputeRepository.save)
        .not.toHaveBeenCalled();

      expect(service.addHistory)
        .not.toHaveBeenCalled();
    };

    it('creates dispute and linked draft Legal case', async () => {
      const result = await create();

      expect(result.dispute).toEqual(
        expect.objectContaining({
          id: 1,
          projectId: 10,
          legalCaseId: 20,
          status: ProjectDisputeStatus.OPEN,
          disputedAmount: '100000.00',
          initialDisputedAmount: '100000.00',
          outstandingAmountAtOpening: '100000.00',
          createdBy: 101,
        }),
      );

      expect(result.legalCase.status).toBe('DRAFT');

      expect(service.legalService.createCase)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            projectId: 10,
            caseType: 'Payment Dispute',
            direction: 'FILED_BY_COMPANY',
            assignedAdvisorId: null,
            isConfidential: false,
          }),
          expect.objectContaining({
            id: 101,
          }),
          manager,
        );

      expect(service.getProject)
        .toHaveBeenCalledWith(manager, 10, true);
    });

    it('creates the customer as primary Legal case party', async () => {
      await create();

      expect(partyRepository.create)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            caseId: 20,
            partyType: 'CUSTOMER',
            partyRole: 'RESPONDENT',
            partyName: 'Test Customer',
            phone: '9000000000',
            isPrimaryParty: true,
          }),
        );

      expect(partyRepository.save)
        .toHaveBeenCalledTimes(1);
    });

    it('records creation and Legal case history', async () => {
      const result = await create();

      expect(service.addHistory)
        .toHaveBeenCalledTimes(2);

      expect(service.addHistory)
        .toHaveBeenNthCalledWith(
          1,
          manager,
          result.dispute,
          expect.objectContaining({ id: 101 }),
          ProjectDisputeHistoryAction.CREATED,
          expect.objectContaining({
            newStatus: ProjectDisputeStatus.OPEN,
            metadata: expect.objectContaining({
              ...financial,
              disputedAmount: '100000.00',
            }),
          }),
        );

      expect(service.addHistory)
        .toHaveBeenNthCalledWith(
          2,
          manager,
          result.dispute,
          expect.objectContaining({ id: 101 }),
          ProjectDisputeHistoryAction.LEGAL_CASE_CREATED,
          expect.any(Object),
        );
    });

    it('preserves original project and financial records', async () => {
      const originalProject = { ...project };
      const originalFinancial = { ...financial };

      await create();

      expect(project).toEqual(originalProject);
      expect(financial).toEqual(originalFinancial);

      expect(manager.getRepository)
        .toHaveBeenCalledTimes(3);
    });

    it('rejects duplicate active dispute', async () => {
      service.findActiveDispute
        .mockResolvedValueOnce({ id: 99 });

      await expect(create())
        .rejects.toThrow(ConflictException);

      expectNoWrites();
    });

    it('allows disputes on fully paid projects', async () => {
      service.getFinancialSnapshot.mockResolvedValueOnce({
        ...financial,
        collectedAmount: financial.projectValue,
        outstandingAmount: '0.00',
      });

      const result = await create();

      expect(result.dispute.status)
        .toBe(ProjectDisputeStatus.OPEN);

      expect(result.dispute.disputedAmount)
        .toBe('0.00');
    });

    it('rejects obsolete financial request fields', async () => {
      await expect(
        create({
          ...validBody(),
          disputedAmount: '1000.00',
        } as any),
      ).rejects.toThrow(BadRequestException);

      expectNoWrites();
    });

    it('rejects blank remarks', async () => {
      await expect(
        create({
          ...validBody(),
          remarks: '   ',
        }),
      ).rejects.toThrow(BadRequestException);

      expectNoWrites();
    });

    it('rejects invalid dispute reason', async () => {
      await expect(
        create({
          ...validBody(),
          reason: 'INVALID',
        } as any),
      ).rejects.toThrow(BadRequestException);

      expectNoWrites();
    });

    it('rejects invalid dispute source', async () => {
      await expect(
        create({
          ...validBody(),
          source: 'INVALID',
        } as any),
      ).rejects.toThrow(BadRequestException);

      expectNoWrites();
    });

    it('rejects unexpected request fields', async () => {
      await expect(
        create({
          ...validBody(),
          status: 'RESOLVED',
        } as any),
      ).rejects.toThrow(BadRequestException);

      expectNoWrites();
    });

    it('rejects Legal Advisor dispute creation', async () => {
      databaseUser = actor(UserRole.LEGAL_ADVISOR);

      await expect(create())
        .rejects.toThrow(ForbiddenException);

      expectNoWrites();
    });

    it('rejects unassigned executive dispute creation', async () => {
      databaseUser = actor(
        UserRole.PROJECT_EXECUTIVE,
      );

      project.projectOwnerId = 999;

      await expect(create())
        .rejects.toThrow(ForbiddenException);

      expectNoWrites();
    });

    it('allows assigned executive dispute creation', async () => {
      databaseUser = actor(
        UserRole.PAYMENT_COLLECTION_EXECUTIVE,
      );

      const result = await create();

      expect(result.dispute.status)
        .toBe(ProjectDisputeStatus.OPEN);
    });

    it('rejects missing project', async () => {
      service.getProject.mockRejectedValueOnce(
        new NotFoundException('Project not found'),
      );

      await expect(create())
        .rejects.toThrow(NotFoundException);

      expectNoWrites();
    });

    it('maps active dispute unique constraint violation', async () => {
      disputeRepository.save.mockRejectedValueOnce({
        driverError: {
          code: '23505',
          constraint: 'uq_project_dispute_active',
        },
      });

      await expect(create())
        .rejects.toThrow(ConflictException);

      expect(service.addHistory)
        .not.toHaveBeenCalled();
    });

    it('stops persistence when Legal case creation fails', async () => {
      const error = new Error(
        'Legal case creation failed',
      );

      service.legalService.createCase
        .mockRejectedValueOnce(error);

      await expect(create()).rejects.toBe(error);

      expect(partyRepository.save)
        .not.toHaveBeenCalled();

      expect(disputeRepository.save)
        .not.toHaveBeenCalled();

      expect(service.addHistory)
        .not.toHaveBeenCalled();
    });
  });
});
