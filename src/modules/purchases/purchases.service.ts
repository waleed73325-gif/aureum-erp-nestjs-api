import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Purchase, PurchaseItem, PurchaseStatus, TransactionType } from '@prisma/client';
import { toArabicRole } from '../../common/constants/roles.constant';
import { AuthUserPayload } from '../../common/decorators/current-user.decorator';
import {
  aggregateItemsByProduct,
  generateUniqueVoucherNumber,
  toMoney,
} from '../../common/utils/number.util';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreatePurchaseDto } from './dto/purchase.dto';

type PurchaseWithItems = Purchase & { items: PurchaseItem[] };

export function mapPurchase(po: PurchaseWithItems) {
  return {
    id: po.id,
    purchaseNumber: po.purchaseNumber,
    supplierId: po.supplierId,
    supplierName: po.supplierName,
    date: po.date,
    items: po.items.map((it) => ({
      productId: it.productId,
      productName: it.productName,
      sku: it.sku,
      quantity: it.quantity,
      unitCost: toMoney(it.unitCost),
      total: toMoney(it.total),
    })),
    subtotal: toMoney(po.subtotal),
    taxAmount: toMoney(po.taxAmount),
    totalAmount: toMoney(po.totalAmount),
    paidAmount: toMoney(po.paidAmount),
    status: po.status,
    notes: po.notes ?? '',
  };
}

@Injectable()
export class PurchasesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async findAll() {
    const list = await this.prisma.purchase.findMany({
      include: { items: true },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    });
    return list.map(mapPurchase);
  }

  async create(dto: CreatePurchaseDto, actor: AuthUserPayload) {
    const created = await this.prisma.$transaction(async (tx) => {
      const supplier = await tx.supplier.findUnique({ where: { id: dto.supplierId } });
      if (!supplier) {
        throw new BadRequestException('المورد المحدد غير موجود.');
      }

      const aggregated = aggregateItemsByProduct(dto.items);
      const productIds = Array.from(aggregated.keys());
      const dbProducts = await tx.product.findMany({
        where: { id: { in: productIds } },
      });
      const productMap = new Map(dbProducts.map((p) => [p.id, p]));

      for (const productId of productIds) {
        if (!productMap.has(productId)) {
          throw new BadRequestException(`الصنف (${productId}) غير موجود في المخزون.`);
        }
      }

      const normalizedItems = dto.items.map((item) => {
        const prod = productMap.get(item.productId)!;
        const unitCost = toMoney(item.unitCost);
        const quantity = Math.floor(Number(item.quantity));
        return {
          productId: prod.id,
          productName: item.productName?.trim() || prod.name,
          sku: item.sku?.trim() || prod.sku,
          quantity,
          unitCost,
          total: toMoney(quantity * unitCost),
        };
      });

      const settings = await tx.companySettings.findUnique({ where: { id: 1 } });
      const defaultVatRate = toMoney(settings?.vatRate ?? 15);
      const subtotal = toMoney(normalizedItems.reduce((sum, item) => sum + item.total, 0));
      const taxAmount =
        dto.taxAmount !== undefined
          ? toMoney(dto.taxAmount)
          : toMoney(subtotal * (defaultVatRate / 100));
      const totalAmount = toMoney(subtotal + taxAmount);
      const paidAmount = Math.min(totalAmount, Math.max(0, toMoney(dto.paidAmount ?? 0)));
      const status = dto.status ?? PurchaseStatus.Pending;

      const purchase = await tx.purchase.create({
        data: {
          purchaseNumber: dto.purchaseNumber.trim(),
          supplierId: supplier.id,
          supplierName: supplier.name,
          date: dto.date,
          subtotal,
          taxAmount,
          totalAmount,
          paidAmount,
          status,
          notes: dto.notes?.trim() || null,
          items: {
            create: normalizedItems,
          },
        },
        include: { items: true },
      });

      // 1. Increase stock & update cost price immediately if status is Received
      if (status === PurchaseStatus.Received) {
        for (const [productId, info] of aggregated.entries()) {
          const prod = productMap.get(productId)!;
          await tx.product.update({
            where: { id: productId },
            data: {
              stock: prod.stock + info.quantity,
              ...(info.unitCost !== undefined ? { costPrice: info.unitCost } : {}),
            },
          });
        }
      }

      // 2. Update supplier payable balance
      const unpaid = toMoney(Math.max(0, totalAmount - paidAmount));
      if (unpaid > 0) {
        await tx.supplier.update({
          where: { id: supplier.id },
          data: { balance: toMoney(toMoney(supplier.balance) + unpaid) },
        });
      }

      // 3. Record automatic Expense voucher if paidAmount > 0
      if (paidAmount > 0) {
        const voucherNumber = await generateUniqueVoucherNumber(tx, 'VCH-2026-');
        await tx.financialTransaction.create({
          data: {
            voucherNumber,
            type: TransactionType.Expense,
            category: 'مشتريات وتوريدات مخزنية',
            amount: paidAmount,
            date: purchase.date,
            paymentMethod: dto.paymentMethod ?? 'تحويل بنكي',
            partyName: supplier.name,
            reference: purchase.purchaseNumber,
            description: `سداد أمر شراء رقم ${purchase.purchaseNumber}`,
          },
        });
      }

      await this.auditService.log(
        {
          userId: actor.userId,
          username: actor.username,
          role: toArabicRole(actor.role),
          action: 'CREATE',
          entity: 'Purchase',
          entityId: purchase.id,
          details: `إنشاء أمر شراء ${purchase.purchaseNumber} من المورد ${supplier.name} (${status})`,
        },
        tx,
      );

      return purchase;
    });

    return mapPurchase(created);
  }

  async markReceived(id: string, actor: AuthUserPayload) {
    const updated = await this.prisma.$transaction(async (tx) => {
      const purchase = await tx.purchase.findUnique({
        where: { id },
        include: { items: true },
      });

      if (!purchase) {
        throw new NotFoundException('أمر الشراء المطلوب غير موجود.');
      }
      if (purchase.status !== PurchaseStatus.Pending) {
        throw new BadRequestException('تم استلام أو إلغاء أمر الشراء مسبقاً.');
      }

      const updatedPo = await tx.purchase.update({
        where: { id },
        data: { status: PurchaseStatus.Received },
        include: { items: true },
      });

      const aggregated = aggregateItemsByProduct(
        purchase.items.map((it) => ({
          productId: it.productId,
          quantity: it.quantity,
          unitCost: toMoney(it.unitCost),
        })),
      );

      for (const [productId, info] of aggregated.entries()) {
        const prod = await tx.product.findUnique({ where: { id: productId } });
        if (prod) {
          await tx.product.update({
            where: { id: productId },
            data: {
              stock: prod.stock + info.quantity,
              ...(info.unitCost !== undefined ? { costPrice: info.unitCost } : {}),
            },
          });
        }
      }

      await this.auditService.log(
        {
          userId: actor.userId,
          username: actor.username,
          role: toArabicRole(actor.role),
          action: 'RECEIVE',
          entity: 'Purchase',
          entityId: purchase.id,
          details: `تأكيد استلام بضاعة أمر الشراء ${purchase.purchaseNumber} وتغذية المخزون`,
        },
        tx,
      );

      return updatedPo;
    });

    return mapPurchase(updated);
  }

  async remove(id: string, actor: AuthUserPayload): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const purchase = await tx.purchase.findUnique({
        where: { id },
        include: { items: true },
      });

      if (!purchase) {
        throw new NotFoundException('أمر الشراء المطلوب غير موجود.');
      }

      if (purchase.status !== PurchaseStatus.Cancelled) {
        if (purchase.status === PurchaseStatus.Received) {
          const aggregated = aggregateItemsByProduct(purchase.items);
          for (const [productId, info] of aggregated.entries()) {
            const prod = await tx.product.findUnique({ where: { id: productId } });
            if (prod) {
              await tx.product.update({
                where: { id: productId },
                data: { stock: Math.max(0, prod.stock - info.quantity) },
              });
            }
          }
        }

        const unpaid = toMoney(
          Math.max(0, toMoney(purchase.totalAmount) - toMoney(purchase.paidAmount)),
        );
        if (unpaid > 0) {
          const supplier = await tx.supplier.findUnique({ where: { id: purchase.supplierId } });
          if (supplier) {
            await tx.supplier.update({
              where: { id: supplier.id },
              data: { balance: toMoney(Math.max(0, toMoney(supplier.balance) - unpaid)) },
            });
          }
        }

        await tx.financialTransaction.deleteMany({
          where: {
            type: TransactionType.Expense,
            reference: purchase.purchaseNumber,
          },
        });
      }

      await tx.purchase.delete({ where: { id: purchase.id } });

      await this.auditService.log(
        {
          userId: actor.userId,
          username: actor.username,
          role: toArabicRole(actor.role),
          action: 'DELETE',
          entity: 'Purchase',
          entityId: purchase.id,
          details: `حذف أمر الشراء ${purchase.purchaseNumber} وعكس أثر المخزون والموردين والسندات`,
        },
        tx,
      );
    });
  }
}
