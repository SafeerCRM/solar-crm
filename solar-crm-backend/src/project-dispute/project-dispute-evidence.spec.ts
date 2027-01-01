import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';

import { ProjectDisputeService } from './project-dispute.service';
import { UserRole } from '../users/user.entity';

import {
  ProjectDisputeStatus,
  ProjectDisputeHistoryAction,
} from './project-dispute.enums';

describe('Project dispute confidentiality and evidence', () => {
  let service: any;
  let manager: any;
  let qb: any;
  let dispute: any;
  let legalCase: any;
  let documentRepository: any;

  const actor = (role: UserRole) => ({
    id: 101,
    name: 'Test Employee',
    roles: [role],
  });

  const currentUser = actor(UserRole.PAYMENT_MANAGER);

  const file = {
    originalname: 'payment-proof.pdf',
    mimetype: 'application/pdf',
    buffer: Buffer.from('%PDF-test'),
  };

  const validBody = () => ({
    title: 'Payment proof',
    category: 'PAYMENT_PROOF',
    remarks: 'Customer payment evidence',
  });

  beforeEach(() => {
    dispute = {
      id: 1,
      projectId: 10,
      legalCaseId: 20,
      status: ProjectDisputeStatus.OPEN,
    };

    legalCase = {
      id: 20,
      isArchived: false,
      isConfidential: false,
    };

    qb = {
      innerJoin: jest.fn().mockReturnThis(),
      leftJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orWhere: jest.fn().mockReturnThis(),
      setLock: jest.fn().mockReturnThis(),
      getOne: jest.fn(async () => dispute),
    };

    documentRepository = {
      save: jest.fn(async (value) => ({
        ...value,
        id: 50,
        createdAt: new Date(),
      })),
    };

    manager = {
      getRepository: jest.fn((entity) => {
        switch (entity.name) {
          case 'ProjectDispute':
            return {
              createQueryBuilder: jest.fn(() => qb),
            };

          case 'LegalCase':
            return {
              findOne: jest.fn(async () => legalCase),
            };

          case 'LegalCaseDocument':
            return documentRepository;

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

    service.getActor =
      jest.fn().mockResolvedValue(currentUser);

    service.addHistory =
      jest.fn().mockResolvedValue(undefined);

    service.legalService = {
      uploadCaseDocument: jest.fn(
        async (
          caseId,
          uploadedFile,
          body,
          user,
          persistDocument,
        ) => {
          return persistDocument(manager, {
            caseId,
            title: body.title,
            category: body.category,
            remarks: body.remarks,
            fileName: uploadedFile.originalname,
            mimeType: uploadedFile.mimetype,
            fileSize: String(
              uploadedFile.buffer.length,
            ),
            filePath: 'private/test.pdf',
          });
        },
      ),
    };
  });

  describe('Confidentiality query construction', () => {
    it('always excludes hidden projects', () => {
      service.buildAccessibleDisputeQuery(
        manager,
        actor(UserRole.OWNER),
      );

      expect(qb.where).toHaveBeenCalledWith(
        'project.isHidden = false',
      );
    });

    it('allows Owner access without confidentiality restriction', () => {
      service.buildAccessibleDisputeQuery(
        manager,
        actor(UserRole.OWNER),
      );

      expect(qb.andWhere)
        .not.toHaveBeenCalled();
    });

    it.each([
      UserRole.PAYMENT_MANAGER,
      UserRole.ACCOUNT_MANAGER,
      UserRole.PROJECT_MANAGER,
    ])(
      'restricts confidential cases for %s',
      (role) => {
        service.buildAccessibleDisputeQuery(
          manager,
          actor(role),
        );

        expect(qb.andWhere)
          .toHaveBeenCalledWith(
            'legal.isConfidential = false',
          );

        expect(qb.andWhere)
          .toHaveBeenCalledTimes(1);
      },
    );

    it.each([
      UserRole.PROJECT_EXECUTIVE,
      UserRole.PAYMENT_COLLECTION_EXECUTIVE,
    ])(
      'applies ownership and confidentiality for %s',
      (role) => {
        service.buildAccessibleDisputeQuery(
          manager,
          actor(role),
        );

        expect(qb.andWhere)
          .toHaveBeenCalledWith(
            'project.projectOwnerId = :actorId',
            { actorId: 101 },
          );

        expect(qb.andWhere)
          .toHaveBeenCalledWith(
            'legal.isConfidential = false',
          );
      },
    );

    it('allows confidential cases only for assigned Legal Advisor', () => {
      service.buildAccessibleDisputeQuery(
        manager,
        actor(UserRole.LEGAL_ADVISOR),
      );

      const brackets = qb.andWhere.mock.calls[0][0];

      const sub = {
        where: jest.fn().mockReturnThis(),
        orWhere: jest.fn().mockReturnThis(),
      };

      brackets.whereFactory(sub);

      expect(sub.where).toHaveBeenCalledWith(
        'legal.isConfidential = false',
      );

      expect(sub.orWhere).toHaveBeenCalledWith(
        'legal.assignedAdvisorId = :confidentialAdvisorId',
        { confidentialAdvisorId: 101 },
      );
    });
  });

  describe('Evidence upload workflow', () => {
    const upload = (body = validBody()) =>
      service.uploadDisputeEvidence(
        1,
        file,
        body,
        currentUser,
      );

    it('saves evidence metadata and audit history', async () => {
      const result = await upload();

      expect(result.document.id).toBe(50);
      expect(result.document.uploadedBy).toBe(101);

      expect(documentRepository.save)
        .toHaveBeenCalledTimes(1);

      expect(service.addHistory)
        .toHaveBeenCalledWith(
          manager,
          dispute,
          currentUser,
          ProjectDisputeHistoryAction.EVIDENCE_UPLOADED,
          expect.objectContaining({
            metadata: expect.objectContaining({
              documentId: 50,
              legalCaseId: 20,
              category: 'PAYMENT_PROOF',
            }),
          }),
        );
    });

    it('does not expose private storage path', async () => {
      const result = await upload();

      expect(result.document)
        .not.toHaveProperty('filePath');
    });

    it('revalidates actor before persistence', async () => {
      await upload();

      expect(service.getActor)
        .toHaveBeenCalledTimes(2);
    });

    it('locks dispute and Legal case before persistence', async () => {
      await upload();

      expect(qb.setLock)
        .toHaveBeenCalledWith(
          'pessimistic_write',
          undefined,
          ['dispute', 'legal'],
        );
    });

    it('rejects invalid evidence category', async () => {
      await expect(
        upload({
          ...validBody(),
          category: 'INVALID',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(service.legalService.uploadCaseDocument)
        .not.toHaveBeenCalled();
    });

    it('rejects blank evidence title', async () => {
      await expect(
        upload({
          ...validBody(),
          title: ' ',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(documentRepository.save)
        .not.toHaveBeenCalled();
    });

    it('rejects excessive evidence remarks', async () => {
      await expect(
        upload({
          ...validBody(),
          remarks: 'x'.repeat(5001),
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it.each([
      ProjectDisputeStatus.RESOLVED,
      ProjectDisputeStatus.WITHDRAWN,
    ])(
      'rejects upload to %s dispute',
      async (status) => {
        dispute.status = status;

        await expect(upload())
          .rejects.toThrow(ConflictException);

        expect(service.legalService.uploadCaseDocument)
          .not.toHaveBeenCalled();
      },
    );

    it('rejects dispute closed during upload', async () => {
      qb.getOne
        .mockResolvedValueOnce({ ...dispute })
        .mockResolvedValueOnce({
          ...dispute,
          status: ProjectDisputeStatus.RESOLVED,
        });

      await expect(upload())
        .rejects.toThrow(ConflictException);

      expect(documentRepository.save)
        .not.toHaveBeenCalled();
    });

    it('rejects actor access revoked during upload', async () => {
      service.getActor
        .mockResolvedValueOnce(currentUser)
        .mockRejectedValueOnce(
          new ForbiddenException('Access revoked'),
        );

      await expect(upload())
        .rejects.toThrow(ForbiddenException);

      expect(documentRepository.save)
        .not.toHaveBeenCalled();
    });

    it('rejects unavailable linked Legal case', async () => {
      legalCase = null;

      await expect(upload())
        .rejects.toThrow(ConflictException);

      expect(documentRepository.save)
        .not.toHaveBeenCalled();
    });

    it('propagates evidence metadata persistence failure', async () => {
      const error = new Error('Document save failed');

      documentRepository.save
        .mockRejectedValueOnce(error);

      await expect(upload()).rejects.toBe(error);

      expect(service.addHistory)
        .not.toHaveBeenCalled();
    });

    it.each([
      '40001',
      '40P01',
      '55P03',
    ])(
      'maps delegated transaction error %s to conflict',
      async (code) => {
        service.legalService.uploadCaseDocument
          .mockRejectedValueOnce({
            driverError: { code },
          });

        await expect(upload())
          .rejects.toThrow(ConflictException);

        expect(service.legalService.uploadCaseDocument)
          .toHaveBeenCalledTimes(1);
      },
    );

    it('propagates history failure to transaction caller', async () => {
      const error = new Error('History save failed');

      service.addHistory
        .mockRejectedValueOnce(error);

      await expect(upload()).rejects.toBe(error);
    });
  });
});
