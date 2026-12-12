import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  Purchase,
  PurchaseItem,
  PurchaseStatus,
  StockMovementType,
  TransactionType,
} from '@prisma/client';
import { toArabicRole } from '../../common/constants/roles.constant';
import { AuthUserPayload } from '../../common/decorators/current-user.decorator';
import {
  aggregateItemsByProduct,
  generateUniqueVoucherNumber,
  toMoney,
} from '../../common/utils/number.util';
import { runAtomicTransaction } from '../../common/utils/transaction.util';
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
    const created = await runAtomicTransaction(this.prisma, async (tx) => {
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
          productName: prod.name,
          sku: prod.sku,
          quantity,
          unitCost,
          total: toMoney(quantity * unitCost),
        };
      });

      const settings = await tx.companySettings.findUnique({ where: { id: 1 } });
      const defaultVatRate = toMoney(settings?.vatRate ?? 15);
      const subtotal = toMoney(normalizedItems.reduce((sum, item) => sum + item.total, 0));
      const taxAmount = toMoney(subtotal * (defaultVatRate / 100));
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

      // 1. Atomic stock increment + StockMovement ledger entry if Received
      if (status === PurchaseStatus.Received) {
        for (const [productId, info] of aggregated.entries()) {
          const prod = productMap.get(productId)!;
          const updatedProd = await tx.product.update({
            where: { id: productId },
            data: {
              stock: { increment: info.quantity },
              ...(info.unitCost !== undefined ? { costPrice: info.unitCost } : {}),
            },
          });
          await tx.stockMovement.create({
            data: {
              productId: prod.id,
              productName: prod.name,
              sku: prod.sku,
              type: StockMovementType.PURCHASE_IN,
              quantityDelta: info.quantity,
              previousStock: updatedProd.stock - info.quantity,
              newStock: updatedProd.stock,
              warehouse: 'المستودع الرئيسي',
              reason: `توريد مشتريات بموجب أمر شراء رقم ${purchase.purchaseNumber}`,
              reference: purchase.purchaseNumber,
              userId: actor.userId,
              username: actor.username,
            },
          });
        }
      }

      // 2. Update supplier payable balance
      const unpaid = toMoney(Math.max(0, totalAmount - paidAmount));
      if (unpaid > 0) {
        await tx.supplier.update({
          where: { id: supplier.id },
          data: { balance: { increment: unpaid } },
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
    const updated = await runAtomicTransaction(this.prisma, async (tx) => {
      const purchase = await tx.purchase.findUnique({
        where: { id },
        include: { items: true },
      });

      if (!purchase) {
        throw new NotFoundException('أمر الشراء المطلوب غير موجود.');
      }

      // Conditional status flip prevents double-receiving under concurrent clicks
      const statusFlip = await tx.purchase.updateMany({
        where: { id, status: PurchaseStatus.Pending },
        data: { status: PurchaseStatus.Received },
      });
      if (statusFlip.count !== 1) {
        throw new BadRequestException('تم استلام أو إلغاء أمر الشراء مسبقاً.');
      }

      const aggregated = aggregateItemsByProduct(purchase.items);
      for (const [productId, info] of aggregated.entries()) {
        const prod = await tx.product.findUnique({ where: { id: productId } });
        if (prod) {
          const updatedProd = await tx.product.update({
            where: { id: productId },
            data: {
              stock: { increment: info.quantity },
              ...(info.unitCost !== undefined ? { costPrice: info.unitCost } : {}),
            },
          });
          await tx.stockMovement.create({
            data: {
              productId: prod.id,
              productName: prod.name,
              sku: prod.sku,
              type: StockMovementType.PURCHASE_IN,
              quantityDelta: info.quantity,
              previousStock: updatedProd.stock - info.quantity,
              newStock: updatedProd.stock,
              warehouse: 'المستودع الرئيسي',
              reason: `استلام بضاعة أمر شراء رقم ${purchase.purchaseNumber}`,
              reference: purchase.purchaseNumber,
              userId: actor.userId,
              username: actor.username,
            },
          });
        }
      }

      const updatedPo = await tx.purchase.findUnique({
        where: { id },
        include: { items: true },
      });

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

      return updatedPo!;
    });

    return mapPurchase(updated);
  }

  async remove(id: string, actor: AuthUserPayload): Promise<void> {
    await runAtomicTransaction(this.prisma, async (tx) => {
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
              const dec = await tx.product.updateMany({
                where: { id: productId, stock: { gte: info.quantity } },
                data: { stock: { decrement: info.quantity } },
              });
              if (dec.count !== 1) {
                throw new BadRequestException(
                  `لا يمكن حذف أمر الشراء لأن كمية الصنف "${prod.name}" المتبقية بالمخزون أقل من الكمية المستلمة (${info.quantity}).`,
                );
              }
              const refreshed = await tx.product.findUnique({ where: { id: productId } });
              await tx.stockMovement.create({
                data: {
                  productId: prod.id,
                  productName: prod.name,
                  sku: prod.sku,
                  type: StockMovementType.PURCHASE_REVERSAL_OUT,
                  quantityDelta: -info.quantity,
                  previousStock: refreshed!.stock + info.quantity,
                  newStock: refreshed!.stock,
                  warehouse: 'المستودع الرئيسي',
                  reason: `عكس توريد بسبب حذف أمر الشراء رقم ${purchase.purchaseNumber}`,
                  reference: purchase.purchaseNumber,
                  userId: actor.userId,
                  username: actor.username,
                },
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
