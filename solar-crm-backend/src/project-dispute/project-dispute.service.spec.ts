import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';

import { ProjectDisputeService } from './project-dispute.service';

import {
  ProjectDisputeResolutionType,
} from './project-dispute.enums';

describe('ProjectDisputeService', () => {
  let service: any;
  let manager: any;
  let transaction: jest.Mock;

  const snapshot = (
    projectValue: string,
    collectedAmount: string,
    outstandingAmount: string,
    receiptBackedCollectedAmount: string,
    recordedReceiptAmount = receiptBackedCollectedAmount,
  ) => ({
    projectValue,
    collectedAmount,
    outstandingAmount,
    receiptBackedCollectedAmount,
    recordedReceiptAmount,
  });

  const opening = snapshot(
    '300000.00',
    '200000.00',
    '100000.00',
    '200000.00',
  );

  const resolutionInput = (
    resolutionType: ProjectDisputeResolutionType,
    settlement: string,
    concession = '0.00',
  ) => ({
    resolutionType,
    settlementCents: service.moneyToCents(
      settlement,
      'settlement',
    ),
    concessionCents: service.moneyToCents(
      concession,
      'concession',
    ),
  });

  beforeEach(() => {
    manager = {
      query: jest.fn(),
      getRepository: jest.fn(),
    };

    transaction = jest.fn(
      async (...args: any[]) => {
        const callback = args[args.length - 1];
        return callback(manager);
      },
    );

    service = Object.create(
      ProjectDisputeService.prototype,
    );

    service.dataSource = {
      transaction,
    };

    service.legalService = {
      createCase: jest.fn(),
      uploadCaseDocument: jest.fn(),
    };
  });

  describe('Financial precision', () => {
    it.each([
      ['0', '0'],
      ['0.01', '1'],
      ['1.25', '125'],
      ['100000.00', '10000000'],
      ['99999999999999.99', '9999999999999999'],
    ])(
      'converts %s into exact integer cents',
      (amount, expected) => {
        expect(
          service.moneyToCents(amount, 'amount'),
        ).toBe(BigInt(expected));
      },
    );

    it.each([
      '-1',
      '1.001',
      'abc',
      'NaN',
      'Infinity',
      '1e5',
      '100000000000000.00',
    ])(
      'rejects invalid monetary amount %s',
      (amount) => {
        expect(() =>
          service.moneyToCents(amount, 'amount'),
        ).toThrow(BadRequestException);
      },
    );

    it('converts cents back into exact money', () => {
      expect(
        service.centsToMoney(BigInt(1234567)),
      ).toBe('12345.67');
    });

    it('preserves fractional rupees', () => {
      expect(
        service.centsToMoney(BigInt(1)),
      ).toBe('0.01');
    });
  });

  describe('Transaction conflict handling', () => {
    it.each([
      '40001',
      '40P01',
      '55P03',
    ])(
      'maps database error %s to ConflictException',
      async (code) => {
        transaction.mockRejectedValueOnce({
          driverError: { code },
        });

        await expect(
          service.runDisputeTransaction(
            async () => true,
          ),
        ).rejects.toBeInstanceOf(ConflictException);

        expect(transaction).toHaveBeenCalledTimes(1);
      },
    );

    it('handles a direct PostgreSQL error code', async () => {
      transaction.mockRejectedValueOnce({
        code: '40001',
      });

      await expect(
        service.runDisputeTransaction(
          async () => true,
        ),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('preserves existing access errors', async () => {
      const error = new ForbiddenException(
        'Access denied',
      );

      transaction.mockRejectedValueOnce(error);

      await expect(
        service.runDisputeTransaction(
          async () => true,
        ),
      ).rejects.toBe(error);
    });

    it('preserves unexpected database errors', async () => {
      const error = {
        driverError: { code: '23503' },
      };

      transaction.mockRejectedValueOnce(error);

      await expect(
        service.runDisputeTransaction(
          async () => true,
        ),
      ).rejects.toBe(error);
    });

    it('preserves SERIALIZABLE isolation', async () => {
      const callback = jest.fn(
        async () => 'success',
      );

      await expect(
        service.runDisputeTransaction(
          'SERIALIZABLE',
          callback,
        ),
      ).resolves.toBe('success');

      expect(transaction).toHaveBeenCalledWith(
        'SERIALIZABLE',
        callback,
      );

      expect(callback).toHaveBeenCalledWith(manager);
    });

    it('supports ordinary transaction callbacks', async () => {
      await expect(
        service.runDisputeTransaction(
          async () => 'success',
        ),
      ).resolves.toBe('success');
    });
  });
});
