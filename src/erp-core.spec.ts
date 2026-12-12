import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { EntityStatus, InvoiceStatus, PurchaseStatus, RoleCode } from '@prisma/client';
import { RolesGuard } from './common/guards/roles.guard';
import { aggregateItemsByProduct, toMoney } from './common/utils/number.util';
import { validateEnv } from './config/env.validation';
import { AuthService } from './modules/auth/auth.service';
import { CustomersService } from './modules/customers/customers.service';
import { InvoicesService } from './modules/invoices/invoices.service';
import { ProductsService } from './modules/products/products.service';

describe('Aureum Mini-ERP Security & Accounting Core Tests', () => {
  it('1) should reject missing or weak JWT_SECRET at startup and accept strong secrets', () => {
    expect(() =>
      validateEnv({ DATABASE_URL: 'mysql://root:@127.0.0.1:3306/aureum_erp', JWT_SECRET: '' }),
    ).toThrow(/JWT_SECRET/);

    expect(() =>
      validateEnv({
        DATABASE_URL: 'mysql://root:@127.0.0.1:3306/aureum_erp',
        JWT_SECRET: 'aureum-erp-fallback-secret-key',
      }),
    ).toThrow(/weak|placeholder|short/i);

    const strongSecret = '9f8e7d6c5b4a39281726354453627180abcdef1234567890abcdef1234567890';
    const validated = validateEnv({
      DATABASE_URL: 'mysql://root:@127.0.0.1:3306/aureum_erp',
      JWT_SECRET: strongSecret,
      PORT: '3000',
    });
    expect(validated['JWT_SECRET']).toBe(strongSecret);
    expect(validated['PORT']).toBe(3000);
  });

  it('2) should round Decimal/float values safely and merge duplicate product lines', () => {
    expect(toMoney('1234.567')).toBe(1234.57);
    expect(toMoney(null)).toBe(0);

    const merged = aggregateItemsByProduct([
      { productId: 'p1', quantity: 2, unitCost: 100 },
      { productId: 'p2', quantity: 1, unitCost: 50 },
      { productId: 'p1', quantity: 3, unitCost: 110 },
    ]);

    expect(merged.get('p1')).toEqual({ quantity: 5, unitCost: 110 });
    expect(merged.get('p2')).toEqual({ quantity: 1, unitCost: 50 });
  });

  it('3) should enforce RBAC RolesGuard across authorized and unauthorized roles', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue([RoleCode.ADMIN, RoleCode.ACCOUNTANT]),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    const makeContext = (role: RoleCode) =>
      ({
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({
          getRequest: () => ({ user: { userId: '3', username: 'sales', role } }),
        }),
      }) as never;

    expect(guard.canActivate(makeContext(RoleCode.ACCOUNTANT))).toBe(true);
    expect(() => guard.canActivate(makeContext(RoleCode.SALES))).toThrow(ForbiddenException);
  });

  it('4) should force customer balance=0 on create and require audited opening balance approval', async () => {
    const txMock = {
      customer: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'c1',
          code: 'CUS-010',
          name: 'شركة اختبار',
          balance: 0,
        }),
        update: jest.fn().mockResolvedValue({
          id: 'c1',
          code: 'CUS-010',
          name: 'شركة اختبار',
          email: 'a@b.com',
          phone: '0500',
          company: 'شركة',
          city: 'الرياض',
          taxNumber: null,
          balance: 2500,
          status: EntityStatus.Active,
          createdAt: '2026-12-12',
          notes: null,
        }),
      },
      partyBalanceAdjustment: { create: jest.fn().mockResolvedValue({}) },
    };

    const prismaMock = {
      customer: {
        create: jest.fn().mockImplementation(({ data }) => ({
          id: 'c1',
          ...data,
        })),
      },
      $transaction: jest.fn((cb: (tx: typeof txMock) => Promise<unknown>) => cb(txMock)),
    } as never;

    const auditMock = { log: jest.fn().mockResolvedValue(undefined) } as never;
    const service = new CustomersService(prismaMock, auditMock);

    const created = await service.create({
      code: 'CUS-010',
      name: 'شركة اختبار',
      email: 'a@b.com',
      phone: '0500',
      company: 'شركة',
      city: 'الرياض',
    });
    expect(created.balance).toBe(0);

    const adjusted = await service.recordOpeningBalance(
      'c1',
      { amount: 2500, reason: 'ترحيل رصيد افتتاحي معتمد من عام 2025', reference: 'OB-2026-1' },
      {
        userId: '2',
        username: 'accountant',
        fullName: 'خالد المنصور',
        role: RoleCode.ACCOUNTANT,
        mustChangePassword: false,
      },
    );

    expect(adjusted.balance).toBe(2500);
    expect(txMock.partyBalanceAdjustment.create).toHaveBeenCalledTimes(1);
  });

  it('5) should strip costPrice for SALES and record documented StockMovement with atomic conditional SUB', async () => {
    const txMock = {
      product: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce({ id: 'p1', sku: 'PRD-1', name: 'لابتوب', stock: 5 })
          .mockResolvedValueOnce({ id: 'p1', sku: 'PRD-1', name: 'لابتوب', stock: 3 })
          .mockResolvedValueOnce({
            id: 'p1',
            sku: 'PRD-1',
            name: 'لابتوب',
            categoryId: '1',
            categoryName: 'حواسيب',
            unit: 'جهاز',
            costPrice: 3100,
            sellingPrice: 3850,
            stock: 3,
            minStock: 2,
            status: EntityStatus.Active,
          }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      stockMovement: { create: jest.fn().mockResolvedValue({ id: 'mv-1', quantityDelta: -2 }) },
    };

    const prismaMock = {
      product: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: '1',
            sku: 'PRD-1001',
            name: 'لابتوب أعمال',
            categoryId: '1',
            categoryName: 'حواسيب',
            unit: 'جهاز',
            costPrice: 3100,
            sellingPrice: 3850,
            stock: 10,
            minStock: 3,
            status: EntityStatus.Active,
          },
        ]),
      },
      $transaction: jest.fn((cb: (tx: typeof txMock) => Promise<unknown>) => cb(txMock)),
    } as never;

    const auditMock = { log: jest.fn().mockResolvedValue(undefined) } as never;
    const service = new ProductsService(prismaMock, auditMock);

    const salesView = await service.findAll(RoleCode.SALES);
    expect(salesView[0].costPrice).toBe(0);

    const moveRes = await service.createStockMovement(
      'p1',
      { mode: 'SUB', quantity: 2, warehouse: 'المستودع الرئيسي', reason: 'صرف تالف معتمد' },
      {
        userId: '4',
        username: 'warehouse',
        fullName: 'ياسر',
        role: RoleCode.WAREHOUSE,
        mustChangePassword: false,
      },
    );

    expect(txMock.product.updateMany).toHaveBeenCalledWith({
      where: { id: 'p1', stock: { gte: 2 } },
      data: { stock: { decrement: 2 } },
    });
    expect(txMock.stockMovement.create).toHaveBeenCalledTimes(1);
    expect(moveRes.product.stock).toBe(3);
  });

  it('6) should reject concurrent oversell when atomic conditional updateMany returns count=0', async () => {
    const txMock = {
      customer: { findUnique: jest.fn().mockResolvedValue({ id: 'c1', name: 'عميل', balance: 0 }) },
      product: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'p1',
            sku: 'PRD-1',
            name: 'شاشة',
            sellingPrice: 1500,
            stock: 5,
            status: EntityStatus.Active,
          },
        ]),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    };

    const prismaMock = {
      $transaction: jest.fn((cb: (tx: typeof txMock) => Promise<unknown>) => cb(txMock)),
    } as never;

    const auditMock = { log: jest.fn() } as never;
    const service = new InvoicesService(prismaMock, auditMock);

    await expect(
      service.create(
        {
          invoiceNumber: 'INV-2026-999',
          customerId: 'c1',
          date: '2026-12-12',
          dueDate: '2026-12-27',
          items: [{ productId: 'p1', quantity: 4 }],
        },
        {
          userId: '3',
          username: 'sales',
          fullName: 'سارة',
          role: RoleCode.SALES,
          mustChangePassword: false,
        },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('7) should compute invoice price & VAT strictly from DB, enforce SALES 5% discount ceiling, and issue Pending (paidAmount=0)', async () => {
    const makeTx = () => ({
      customer: {
        findUnique: jest.fn().mockResolvedValue({ id: 'c1', name: 'أحمد محمد', balance: 0 }),
        update: jest.fn().mockResolvedValue({}),
      },
      product: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'p1',
            sku: 'PRD-1',
            name: 'لابتوب',
            sellingPrice: 2000,
            stock: 10,
            status: EntityStatus.Active,
          },
        ]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUnique: jest.fn().mockResolvedValue({ stock: 8 }),
      },
      companySettings: {
        findUnique: jest.fn().mockResolvedValue({ id: 1, vatRate: 15 }),
      },
      invoice: {
        create: jest.fn().mockImplementation(({ data }) => ({
          id: 'inv-100',
          ...data,
          items: data.items.create,
        })),
      },
      stockMovement: { create: jest.fn().mockResolvedValue({}) },
    });

    // Reject unauthorized 20% discount by SALES
    const txReject = makeTx();
    const serviceReject = new InvoicesService(
      { $transaction: jest.fn((cb) => cb(txReject)) } as never,
      { log: jest.fn() } as never,
    );

    await expect(
      serviceReject.create(
        {
          invoiceNumber: 'INV-2026-101',
          customerId: 'c1',
          date: '2026-12-12',
          dueDate: '2026-12-27',
          discount: 800, // 20% of 4000 (> 5% max for SALES)
          items: [{ productId: 'p1', quantity: 2 }],
        },
        {
          userId: '3',
          username: 'sales',
          fullName: 'سارة',
          role: RoleCode.SALES,
          mustChangePassword: false,
        },
      ),
    ).rejects.toThrow(ForbiddenException);

    // Accept valid 5% discount (200 of 4000) -> server computes VAT 15% on 3800 = 570 -> total 4370, paidAmount 0, status Pending
    const txOk = makeTx();
    const serviceOk = new InvoicesService(
      { $transaction: jest.fn((cb) => cb(txOk)) } as never,
      { log: jest.fn().mockResolvedValue(undefined) } as never,
    );

    const res = await serviceOk.create(
      {
        invoiceNumber: 'INV-2026-102',
        customerId: 'c1',
        date: '2026-12-12',
        dueDate: '2026-12-27',
        discount: 200,
        items: [{ productId: 'p1', quantity: 2 }],
      },
      {
        userId: '3',
        username: 'sales',
        fullName: 'سارة',
        role: RoleCode.SALES,
        mustChangePassword: false,
      },
    );

    expect(res.subtotal).toBe(4000);
    expect(res.taxRate).toBe(15);
    expect(res.taxAmount).toBe(570);
    expect(res.totalAmount).toBe(4370);
    expect(res.paidAmount).toBe(0);
    expect(res.status).toBe(InvoiceStatus.Pending);
    expect(txOk.stockMovement.create).toHaveBeenCalledTimes(1);
    expect(txOk.customer.update).toHaveBeenCalledWith({
      where: { id: 'c1' },
      data: { balance: { increment: 4370 } },
    });
  });

  it('8) should never expose passwordHash and should clear mustChangePassword on changePassword', async () => {
    const bcrypt = await import('bcryptjs');
    const hash = await bcrypt.hash('OldStrong#2026', 4);

    const prismaMock = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: '1',
          username: 'admin',
          passwordHash: hash,
          fullName: 'وليد الشرعبي',
          role: RoleCode.ADMIN,
          email: 'admin@aureum-erp.com',
          phone: '770000001',
          status: EntityStatus.Active,
          mustChangePassword: true,
        }),
        update: jest.fn().mockResolvedValue({
          id: '1',
          username: 'admin',
          passwordHash: 'new-hash',
          fullName: 'وليد الشرعبي',
          role: RoleCode.ADMIN,
          email: 'admin@aureum-erp.com',
          phone: '770000001',
          status: EntityStatus.Active,
          mustChangePassword: false,
        }),
      },
    } as never;
    const jwtMock = { signAsync: jest.fn().mockResolvedValue('jwt-token-xyz') } as never;
    const auditMock = { log: jest.fn().mockResolvedValue(undefined) } as never;

    const authService = new AuthService(prismaMock, jwtMock, auditMock);
    const loginRes = await authService.login({ username: 'admin', password: 'OldStrong#2026' });

    expect(loginRes.user.mustChangePassword).toBe(true);
    expect((loginRes.user as Record<string, unknown>)['passwordHash']).toBeUndefined();

    const changeRes = await authService.changePassword('1', {
      currentPassword: 'OldStrong#2026',
      newPassword: 'NewUltraStrong#2026',
    });
    expect(changeRes.user.mustChangePassword).toBe(false);
    expect(PurchaseStatus.Received).toBe('Received');
  });
});
