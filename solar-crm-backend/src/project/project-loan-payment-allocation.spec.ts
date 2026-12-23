import { ProjectService } from './project.service';

describe('Project loan payment allocation', () => {
  let service: any;
  let installment: any;
  let receiptRepository: any;
  let installmentRepository: any;
  let ledgerRepository: any;
  let project: any;

  const accountManager = {
    id: 101,
    name: 'Test Account Manager',
    roles: ['ACCOUNT_MANAGER'],
  };

  const owner = {
    id: 102,
    name: 'Test Owner',
    roles: ['OWNER'],
  };

  const paymentManager = {
    id: 103,
    name: 'Test Payment Manager',
    roles: ['PAYMENT_MANAGER'],
  };

  beforeEach(() => {
    installment = {
      id: 1,
      projectId: 10,
      amount: 200000,
      paidAmount: 0,
      pendingAmount: 200000,
      status: 'PENDING',
      approvalStatus: 'PENDING',
      isHidden: false,
      label: 'FIRST',
    };

    project = {
      id: 10,
      projectType: 'LOAN',
      customerName: 'Test Customer',
      marginMoney: 40000,
      loanAmount: 160000,
    };

    const queryBuilder: any = {
      setLock: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn(async () => installment),
    };

    installmentRepository = {
      createQueryBuilder: jest.fn(() => queryBuilder),
      save: jest.fn(async (value) => value),
    };

    receiptRepository = {
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => ({
        ...value,
        id: 501,
      })),
    };

    ledgerRepository = {
      findOne: jest.fn(async () => null),
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => value),
    };

    const projectRepository = {
      findOne: jest.fn(async () => project),
    };

    const manager = {
      getRepository: jest.fn((entity) => {
        switch (entity.name) {
          case 'ProjectPaymentInstallment':
            return installmentRepository;
          case 'ProjectPaymentReceipt':
            return receiptRepository;
          case 'ProjectPartyLedger':
            return ledgerRepository;
          case 'Project':
            return projectRepository;
          default:
            throw new Error(
              `Unexpected repository: ${entity.name}`,
            );
        }
      }),
    };

    service = Object.create(ProjectService.prototype);

    service.dataSource = {
      transaction: jest.fn(
        async (callback) => callback(manager),
      ),
    };

    service.syncSolarMitraPayoutEligibility =
      jest.fn().mockResolvedValue(undefined);

    service.sendCustomerPaymentReceivedWhatsapp =
      jest.fn().mockResolvedValue(undefined);

    service.projectStaffNotificationService = {
      notifyProjectUsers:
        jest.fn().mockResolvedValue(undefined),
    };
  });

  const payment = (
    receivedAmount: number,
    marginMoneyReceived: any,
    loanAmountReceived: any,
  ) => ({
    receivedAmount,
    marginMoneyReceived,
    loanAmountReceived,
    paymentMode: 'BANK_TRANSFER',
  });

  it('accepts margin-only payment', async () => {
    await service.receivePaymentInstallment(
      1,
      payment(15000, 15000, 0),
      accountManager,
    );

    expect(receiptRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        receivedAmount: 15000,
        marginMoneyReceived: 15000,
        loanAmountReceived: 0,
      }),
    );
  });

  it('accepts loan-only payment', async () => {
    await service.receivePaymentInstallment(
      1,
      payment(15000, 0, 15000),
      accountManager,
    );

    expect(receiptRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        marginMoneyReceived: 0,
        loanAmountReceived: 15000,
      }),
    );
  });

  it('accepts combined payment as one receipt', async () => {
    const result = await service.receivePaymentInstallment(
      1,
      payment(15000, 4000, 11000),
      accountManager,
    );

    expect(receiptRepository.save).toHaveBeenCalledTimes(1);

    expect(receiptRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        receivedAmount: 15000,
        marginMoneyReceived: 4000,
        loanAmountReceived: 11000,
        approvalStatus: 'APPROVED',
      }),
    );

    expect(result.paidAmount).toBe(15000);
    expect(result.pendingAmount).toBe(185000);

    expect(ledgerRepository.save).toHaveBeenCalledTimes(1);

    expect(ledgerRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 15000,
        sourceId: 1,
      }),
    );

    expect(
      service.sendCustomerPaymentReceivedWhatsapp,
    ).toHaveBeenCalledTimes(1);
  });

  it('accepts valid decimal allocations', async () => {
    await service.receivePaymentInstallment(
      1,
      payment(15000.75, 4000.25, 11000.50),
      owner,
    );

    expect(receiptRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        marginMoneyReceived: 4000.25,
        loanAmountReceived: 11000.50,
      }),
    );
  });

  it.each([
    [15000, 4000, 10000],
    [15000, -1000, 16000],
    [15000, 4000.001, 10999.999],
    [15000, null, 15000],
    [15000, undefined, 15000],
    [15000, 0, 0],
  ])(
    'rejects invalid allocation: %s / %s / %s',
    async (total, margin, loan) => {
      await expect(
        service.receivePaymentInstallment(
          1,
          payment(total as number, margin, loan),
          accountManager,
        ),
      ).rejects.toThrow();

      expect(receiptRepository.save).not.toHaveBeenCalled();
      expect(installmentRepository.save).not.toHaveBeenCalled();
      expect(ledgerRepository.save).not.toHaveBeenCalled();
    },
  );

  it.each([accountManager, owner])(
    'requires allocation for authorised loan payment entry',
    async (user) => {
      await expect(
        service.receivePaymentInstallment(
          1,
          { receivedAmount: 15000 },
          user,
        ),
      ).rejects.toThrow(
        'Payment allocation is required for loan projects',
      );

      expect(receiptRepository.save).not.toHaveBeenCalled();
    },
  );

  it('rejects allocation by unauthorised role', async () => {
    await expect(
      service.receivePaymentInstallment(
        1,
        payment(15000, 4000, 11000),
        paymentManager,
      ),
    ).rejects.toThrow();

    expect(receiptRepository.save).not.toHaveBeenCalled();
  });

  it('preserves existing payment manager workflow', async () => {
    await service.receivePaymentInstallment(
      1,
      { receivedAmount: 15000 },
      paymentManager,
    );

    expect(receiptRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        marginMoneyReceived: null,
        loanAmountReceived: null,
      }),
    );
  });

  it('preserves normal cash project payments', async () => {
    project.projectType = 'CASH';

    await service.receivePaymentInstallment(
      1,
      { receivedAmount: 15000 },
      accountManager,
    );

    expect(receiptRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        receivedAmount: 15000,
        marginMoneyReceived: null,
        loanAmountReceived: null,
      }),
    );
  });

  it('rejects allocation on cash projects', async () => {
    project.projectType = 'CASH';

    await expect(
      service.receivePaymentInstallment(
        1,
        payment(15000, 4000, 11000),
        accountManager,
      ),
    ).rejects.toThrow();

    expect(receiptRepository.save).not.toHaveBeenCalled();
  });

  it('rejects payment exceeding installment balance', async () => {
    installment.paidAmount = 190000;
    installment.pendingAmount = 10000;

    await expect(
      service.receivePaymentInstallment(
        1,
        payment(15000, 4000, 11000),
        accountManager,
      ),
    ).rejects.toThrow();

    expect(receiptRepository.save).not.toHaveBeenCalled();
  });

  it('rejects payment against hidden installment', async () => {
    installment.isHidden = true;

    await expect(
      service.receivePaymentInstallment(
        1,
        payment(15000, 4000, 11000),
        accountManager,
      ),
    ).rejects.toThrow();

    expect(receiptRepository.save).not.toHaveBeenCalled();
  });

  it('rejects payment against cancelled installment', async () => {
    installment.status = 'CANCELLED';

    await expect(
      service.receivePaymentInstallment(
        1,
        payment(15000, 4000, 11000),
        accountManager,
      ),
    ).rejects.toThrow();

    expect(receiptRepository.save).not.toHaveBeenCalled();
  });

  it('updates cumulative ledger without duplicating payment', async () => {
    installment.paidAmount = 20000;
    installment.pendingAmount = 180000;

    ledgerRepository.findOne.mockResolvedValue({
      id: 901,
      amount: 20000,
    });

    await service.receivePaymentInstallment(
      1,
      payment(15000, 4000, 11000),
      accountManager,
    );

    expect(ledgerRepository.create).not.toHaveBeenCalled();

    expect(ledgerRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 901,
        amount: 35000,
      }),
    );

    expect(receiptRepository.save).toHaveBeenCalledTimes(1);
  });
});
