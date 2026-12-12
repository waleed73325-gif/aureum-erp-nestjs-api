import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  EntityStatus,
  Invoice,
  InvoiceItem,
  InvoiceStatus,
  StockMovementType,
  TransactionType,
} from '@prisma/client';
import {
  MAX_INVOICE_DISCOUNT_PERCENT_BY_ROLE,
  toArabicRole,
} from '../../common/constants/roles.constant';
import { AuthUserPayload } from '../../common/decorators/current-user.decorator';
import {
  aggregateItemsByProduct,
  generateUniqueVoucherNumber,
  toMoney,
} from '../../common/utils/number.util';
import { runAtomicTransaction } from '../../common/utils/transaction.util';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateInvoiceDto, RecordInvoicePaymentDto } from './dto/invoice.dto';

type InvoiceWithItems = Invoice & { items: InvoiceItem[] };

export function mapInvoice(inv: InvoiceWithItems) {
  return {
    id: inv.id,
    invoiceNumber: inv.invoiceNumber,
    customerId: inv.customerId,
    customerName: inv.customerName,
    date: inv.date,
    dueDate: inv.dueDate,
    items: inv.items.map((it) => ({
      productId: it.productId,
      productName: it.productName,
      sku: it.sku,
      quantity: it.quantity,
      unitPrice: toMoney(it.unitPrice),
      total: toMoney(it.total),
    })),
    subtotal: toMoney(inv.subtotal),
    discount: toMoney(inv.discount),
    taxRate: toMoney(inv.taxRate),
    taxAmount: toMoney(inv.taxAmount),
    totalAmount: toMoney(inv.totalAmount),
    paidAmount: toMoney(inv.paidAmount),
    status: inv.status,
    notes: inv.notes ?? '',
  };
}

@Injectable()
export class InvoicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async findAll() {
    const list = await this.prisma.invoice.findMany({
      include: { items: true },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    });
    return list.map(mapInvoice);
  }

  async create(dto: CreateInvoiceDto, actor: AuthUserPayload) {
    const created = await runAtomicTransaction(this.prisma, async (tx) => {
      const customer = await tx.customer.findUnique({
        where: { id: dto.customerId },
      });
      if (!customer) {
        throw new BadRequestException('العميل المحدد غير موجود.');
      }

      const aggregated = aggregateItemsByProduct(dto.items);
      const productIds = Array.from(aggregated.keys());
      const dbProducts = await tx.product.findMany({
        where: { id: { in: productIds } },
      });
      const productMap = new Map(dbProducts.map((p) => [p.id, p]));

      // Validate product existence and Active status before atomic deduction
      for (const [productId, info] of aggregated.entries()) {
        const prod = productMap.get(productId);
        if (!prod) {
          throw new BadRequestException(`الصنف (${productId}) غير موجود في المخزون.`);
        }
        if (prod.status !== EntityStatus.Active) {
          throw new BadRequestException(`الصنف "${prod.name}" موقوف حالياً ولا يمكن بيعه.`);
        }
        if (info.quantity <= 0) {
          throw new BadRequestException(`الكمية المطلوبة من "${prod.name}" غير صالحة.`);
        }
      }

      // 1. Concurrency-safe atomic conditional stock deduction (prevents overselling under concurrent requests)
      const deductedSnapshots = new Map<string, { previousStock: number; newStock: number }>();
      for (const [productId, info] of aggregated.entries()) {
        const prod = productMap.get(productId)!;
        const updateRes = await tx.product.updateMany({
          where: {
            id: productId,
            stock: { gte: info.quantity },
          },
          data: {
            stock: { decrement: info.quantity },
          },
        });

        if (updateRes.count !== 1) {
          throw new BadRequestException(
            `الكمية المطلوبة من "${prod.name}" (${info.quantity}) تتجاوز الرصيد المتاح حالياً في المخزون.`,
          );
        }

        const refreshed = await tx.product.findUnique({
          where: { id: productId },
          select: { stock: true },
        });
        const newStock = refreshed!.stock;
        deductedSnapshots.set(productId, {
          previousStock: newStock + info.quantity,
          newStock,
        });
      }

      // 2. Authoritative server-side pricing from Product catalog (never trust client unitPrice)
      const normalizedItems = dto.items.map((item) => {
        const prod = productMap.get(item.productId)!;
        const unitPrice = toMoney(prod.sellingPrice);
        const quantity = Math.floor(Number(item.quantity));
        return {
          productId: prod.id,
          productName: prod.name,
          sku: prod.sku,
          quantity,
          unitPrice,
          total: toMoney(quantity * unitPrice),
        };
      });

      const subtotal = toMoney(normalizedItems.reduce((sum, item) => sum + item.total, 0));

      // 3. Enforce role-based discount policy
      const requestedDiscount = toMoney(Math.max(0, Number(dto.discount ?? 0)));
      const maxDiscountPercent = MAX_INVOICE_DISCOUNT_PERCENT_BY_ROLE[actor.role] ?? 0;
      const maxAllowedDiscount = toMoney(subtotal * (maxDiscountPercent / 100));

      if (requestedDiscount > maxAllowedDiscount) {
        throw new ForbiddenException(
          `قيمة الخصم (${requestedDiscount}) تتجاوز الحد الأقصى المسموح لدورك (${maxDiscountPercent}% = ${maxAllowedDiscount}). يتطلب ذلك اعتماد مدير النظام.`,
        );
      }

      // 4. Authoritative VAT rate from CompanySettings (never trust client taxRate)
      const settings = await tx.companySettings.findUnique({ where: { id: 1 } });
      const taxRate = toMoney(settings?.vatRate ?? 15);
      const taxableBase = toMoney(Math.max(0, subtotal - requestedDiscount));
      const taxAmount = toMoney(taxableBase * (taxRate / 100));
      const totalAmount = toMoney(taxableBase + taxAmount);

      // 5. Strict separation of duties: invoice is ALWAYS issued Pending with paidAmount = 0.
      // Actual cash/bank collection MUST go through POST /api/invoices/:id/payments by Accountant/Admin.
      const invoice = await tx.invoice.create({
        data: {
          invoiceNumber: dto.invoiceNumber.trim(),
          customerId: customer.id,
          customerName: customer.name,
          date: dto.date,
          dueDate: dto.dueDate,
          subtotal,
          discount: requestedDiscount,
          taxRate,
          taxAmount,
          totalAmount,
          paidAmount: 0,
          status: InvoiceStatus.Pending,
          notes: dto.notes?.trim() || null,
          items: {
            create: normalizedItems,
          },
        },
        include: { items: true },
      });

      // 6. Record immutable StockMovement rows for every deducted product
      for (const [productId, info] of aggregated.entries()) {
        const prod = productMap.get(productId)!;
        const snap = deductedSnapshots.get(productId)!;
        await tx.stockMovement.create({
          data: {
            productId: prod.id,
            productName: prod.name,
            sku: prod.sku,
            type: StockMovementType.SALE_OUT,
            quantityDelta: -info.quantity,
            previousStock: snap.previousStock,
            newStock: snap.newStock,
            warehouse: 'المستودع الرئيسي',
            reason: `صرف مبيعات بموجب فاتورة رقم ${invoice.invoiceNumber}`,
            reference: invoice.invoiceNumber,
            userId: actor.userId,
            username: actor.username,
          },
        });
      }

      // 7. Increment customer receivable balance atomically by full totalAmount
      if (totalAmount > 0) {
        await tx.customer.update({
          where: { id: customer.id },
          data: { balance: { increment: totalAmount } },
        });
      }

      await this.auditService.log(
        {
          userId: actor.userId,
          username: actor.username,
          role: toArabicRole(actor.role),
          action: 'CREATE',
          entity: 'Invoice',
          entityId: invoice.id,
          details: `إصدار فاتورة ${invoice.invoiceNumber} للعميل ${customer.name} | الفرعي: ${subtotal} | الخصم: ${requestedDiscount}${dto.discountReason ? ` (${dto.discountReason.trim()})` : ''} | الضريبة (${taxRate}%): ${taxAmount} | الإجمالي: ${totalAmount}`,
        },
        tx,
      );

      return invoice;
    });

    return mapInvoice(created);
  }

  async recordPayment(id: string, dto: RecordInvoicePaymentDto, actor: AuthUserPayload) {
    const updated = await runAtomicTransaction(this.prisma, async (tx) => {
      const invoice = await tx.invoice.findUnique({
        where: { id },
        include: { items: true },
      });

      if (!invoice) {
        throw new NotFoundException('الفاتورة المطلوبة غير موجودة.');
      }
      if (invoice.status === InvoiceStatus.Cancelled) {
        throw new BadRequestException('لا يمكن تحصيل دفعة على فاتورة ملغاة.');
      }

      const totalAmount = toMoney(invoice.totalAmount);
      const currentPaid = toMoney(invoice.paidAmount);
      const remaining = toMoney(Math.max(0, totalAmount - currentPaid));
      if (remaining <= 0) {
        throw new BadRequestException('هذه الفاتورة مسددة بالكامل بالفعل.');
      }

      const effectivePay = toMoney(Math.min(remaining, Math.max(0, toMoney(dto.amount))));
      if (effectivePay <= 0) {
        throw new BadRequestException('مبلغ الدفعة غير صالح.');
      }

      const newPaid = toMoney(Math.min(totalAmount, currentPaid + effectivePay));
      const newStatus = newPaid >= totalAmount ? InvoiceStatus.Paid : InvoiceStatus.Partial;

      // Conditional update prevents over-collection if two accountants submit concurrently
      const payUpdate = await tx.invoice.updateMany({
        where: { id: invoice.id, paidAmount: invoice.paidAmount },
        data: { paidAmount: newPaid, status: newStatus },
      });
      if (payUpdate.count !== 1) {
        throw new BadRequestException(
          'تم تعديل حالة سداد الفاتورة من مستخدم آخر أثناء التنفيذ. يرجى التحديث وإعادة المحاولة.',
        );
      }

      const updatedInvoice = await tx.invoice.findUnique({
        where: { id: invoice.id },
        include: { items: true },
      });

      const customer = await tx.customer.findUnique({ where: { id: invoice.customerId } });
      if (customer) {
        const nextBalance = toMoney(Math.max(0, toMoney(customer.balance) - effectivePay));
        await tx.customer.update({
          where: { id: customer.id },
          data: { balance: nextBalance },
        });
      }

      const voucherNumber = await generateUniqueVoucherNumber(tx, 'VCH-2026-');
      await tx.financialTransaction.create({
        data: {
          voucherNumber,
          type: TransactionType.Income,
          category: 'تحصيل فواتير مبيعات',
          amount: effectivePay,
          date: new Date().toISOString().slice(0, 10),
          paymentMethod: dto.paymentMethod,
          partyName: invoice.customerName,
          reference: invoice.invoiceNumber,
          description: `سداد دفعة مستحقة للفاتورة ${invoice.invoiceNumber} (بواسطة ${actor.fullName})`,
        },
      });

      await this.auditService.log(
        {
          userId: actor.userId,
          username: actor.username,
          role: toArabicRole(actor.role),
          action: 'PAYMENT',
          entity: 'Invoice',
          entityId: invoice.id,
          details: `تحصيل دفعة بمبلغ ${effectivePay} (${dto.paymentMethod}) على الفاتورة ${invoice.invoiceNumber} | سند قبض: ${voucherNumber}`,
        },
        tx,
      );

      return updatedInvoice!;
    });

    return mapInvoice(updated);
  }

  async remove(id: string, actor: AuthUserPayload): Promise<void> {
    await runAtomicTransaction(this.prisma, async (tx) => {
      const invoice = await tx.invoice.findUnique({
        where: { id },
        include: { items: true },
      });

      if (!invoice) {
        throw new NotFoundException('الفاتورة المطلوبة غير موجودة.');
      }

      if (invoice.status !== InvoiceStatus.Cancelled) {
        // 1. Restore aggregated stock atomically + record StockMovement reversal
        const aggregated = aggregateItemsByProduct(invoice.items);
        for (const [productId, info] of aggregated.entries()) {
          const prod = await tx.product.findUnique({ where: { id: productId } });
          if (prod) {
            const updatedProd = await tx.product.update({
              where: { id: productId },
              data: { stock: { increment: info.quantity } },
            });
            await tx.stockMovement.create({
              data: {
                productId: prod.id,
                productName: prod.name,
                sku: prod.sku,
                type: StockMovementType.SALE_REVERSAL_IN,
                quantityDelta: info.quantity,
                previousStock: updatedProd.stock - info.quantity,
                newStock: updatedProd.stock,
                warehouse: 'المستودع الرئيسي',
                reason: `استرجاع مخزون بسبب حذف الفاتورة رقم ${invoice.invoiceNumber}`,
                reference: invoice.invoiceNumber,
                userId: actor.userId,
                username: actor.username,
              },
            });
          }
        }

        // 2. Reverse customer receivable balance
        const unpaid = toMoney(
          Math.max(0, toMoney(invoice.totalAmount) - toMoney(invoice.paidAmount)),
        );
        if (unpaid > 0) {
          const customer = await tx.customer.findUnique({ where: { id: invoice.customerId } });
          if (customer) {
            await tx.customer.update({
              where: { id: customer.id },
              data: { balance: toMoney(Math.max(0, toMoney(customer.balance) - unpaid)) },
            });
          }
        }

        // 3. Remove linked Income receipt vouchers
        await tx.financialTransaction.deleteMany({
          where: {
            type: TransactionType.Income,
            reference: invoice.invoiceNumber,
          },
        });
      }

      await tx.invoice.delete({ where: { id: invoice.id } });

      await this.auditService.log(
        {
          userId: actor.userId,
          username: actor.username,
          role: toArabicRole(actor.role),
          action: 'DELETE',
          entity: 'Invoice',
          entityId: invoice.id,
          details: `حذف الفاتورة ${invoice.invoiceNumber} وعكس أثر المخزون والذمم والسندات`,
        },
        tx,
      );
    });
  }
}
