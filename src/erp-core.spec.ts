import { ForbiddenException, BadRequestException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { EntityStatus, InvoiceStatus, PurchaseStatus, RoleCode } from '@prisma/client';
import { RolesGuard } from './common/guards/roles.guard';
import { aggregateItemsByProduct, toMoney } from './common/utils/number.util';
import { AuthService } from './modules/auth/auth.service';
import { InvoicesService } from './modules/invoices/invoices.service';
import { ProductsService } from './modules/products/products.service';

describe('Aureum Mini-ERP Backend Core Unit Tests', () => {
  it('should round Decimal/float values safely to 2 decimal places and merge duplicate product lines', () => {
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

  it('should enforce RBAC RolesGuard across authorized and unauthorized roles', () => {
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

  it('should strip costPrice for SALES role in ProductsService.findAll', async () => {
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
    } as never;

    const service = new ProductsService(prismaMock);

    const salesView = await service.findAll(RoleCode.SALES);
    expect(salesView[0].costPrice).toBe(0);
    expect(salesView[0].sellingPrice).toBe(3850);

    const adminView = await service.findAll(RoleCode.ADMIN);
    expect(adminView[0].costPrice).toBe(3100);
  });

  it('should reject invoice creation when aggregated duplicate-line quantity exceeds stock', async () => {
    const txMock = {
      customer: { findUnique: jest.fn().mockResolvedValue({ id: 'c1', name: 'عميل', balance: 0 }) },
      product: {
        findMany: jest.fn().mockResolvedValue([{ id: 'p1', sku: 'PRD-1', name: 'شاشة', stock: 3 }]),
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
          items: [
            { productId: 'p1', quantity: 2, unitPrice: 1000 },
            { productId: 'p1', quantity: 2, unitPrice: 1000 },
          ],
        },
        { userId: '1', username: 'admin', fullName: 'Admin', role: RoleCode.ADMIN },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('should create invoice, deduct aggregated stock, update customer balance, and create income voucher atomically', async () => {
    const createdInvoiceRow = {
      id: 'inv-100',
      invoiceNumber: 'INV-2026-100',
      customerId: 'c1',
      customerName: 'أحمد محمد',
      date: '2026-12-12',
      dueDate: '2026-12-27',
      subtotal: 6000,
      discount: 0,
      taxRate: 0,
      taxAmount: 0,
      totalAmount: 6000,
      paidAmount: 1000,
      status: InvoiceStatus.Partial,
      notes: null,
      items: [
        {
          productId: 'p1',
          productName: 'لابتوب',
          sku: 'PRD-1',
          quantity: 2,
          unitPrice: 1500,
          total: 3000,
        },
        {
          productId: 'p1',
          productName: 'لابتوب',
          sku: 'PRD-1',
          quantity: 2,
          unitPrice: 1500,
          total: 3000,
        },
      ],
    };

    const txMock = {
      customer: {
        findUnique: jest.fn().mockResolvedValue({ id: 'c1', name: 'أحمد محمد', balance: 0 }),
        update: jest.fn().mockResolvedValue({}),
      },
      product: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ id: 'p1', sku: 'PRD-1', name: 'لابتوب', stock: 5 }]),
        update: jest.fn().mockResolvedValue({}),
      },
      invoice: {
        create: jest.fn().mockResolvedValue(createdInvoiceRow),
      },
      financialTransaction: {
        findMany: jest.fn().mockResolvedValue([{ voucherNumber: 'VCH-2026-104' }]),
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({}),
      },
    };

    const prismaMock = {
      $transaction: jest.fn((cb: (tx: typeof txMock) => Promise<unknown>) => cb(txMock)),
    } as never;

    const auditMock = { log: jest.fn().mockResolvedValue(undefined) } as never;
    const service = new InvoicesService(prismaMock, auditMock);

    const res = await service.create(
      {
        invoiceNumber: 'INV-2026-100',
        customerId: 'c1',
        date: '2026-12-12',
        dueDate: '2026-12-27',
        discount: 0,
        taxRate: 0,
        paidAmount: 1000,
        paymentMethod: 'تحويل بنكي',
        items: [
          { productId: 'p1', quantity: 2, unitPrice: 1500 },
          { productId: 'p1', quantity: 2, unitPrice: 1500 },
        ],
      },
      { userId: '3', username: 'sales', fullName: 'سارة', role: RoleCode.SALES },
    );

    expect(res.totalAmount).toBe(6000);
    expect(txMock.product.update).toHaveBeenCalledWith({
      where: { id: 'p1' },
      data: { stock: 1 },
    });
    expect(txMock.customer.update).toHaveBeenCalledWith({
      where: { id: 'c1' },
      data: { balance: 5000 },
    });
    expect(txMock.financialTransaction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          voucherNumber: 'VCH-2026-105',
          amount: 1000,
          reference: 'INV-2026-100',
        }),
      }),
    );
  });

  it('should never expose passwordHash in AuthService.login response', async () => {
    const bcrypt = await import('bcryptjs');
    const hash = await bcrypt.hash('123456', 4);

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
        }),
      },
    } as never;
    const jwtMock = { signAsync: jest.fn().mockResolvedValue('jwt-token-xyz') } as never;
    const auditMock = { log: jest.fn().mockResolvedValue(undefined) } as never;

    const authService = new AuthService(prismaMock, jwtMock, auditMock);
    const result = await authService.login({ username: 'admin', password: '123456' });

    expect(result.accessToken).toBe('jwt-token-xyz');
    expect(result.user.role).toBe('مدير النظام');
    expect((result.user as Record<string, unknown>)['passwordHash']).toBeUndefined();
  });

  it('keeps PurchaseStatus enum reference usable', () => {
    expect(PurchaseStatus.Received).toBe('Received');
  });
});
