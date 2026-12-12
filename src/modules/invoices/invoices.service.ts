import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Invoice, InvoiceItem, InvoiceStatus, TransactionType } from '@prisma/client';
import { toArabicRole } from '../../common/constants/roles.constant';
import { AuthUserPayload } from '../../common/decorators/current-user.decorator';
import {
  aggregateItemsByProduct,
  generateUniqueVoucherNumber,
  toMoney,
} from '../../common/utils/number.util';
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
    const created = await this.prisma.$transaction(async (tx) => {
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

      const stockErrors: string[] = [];
      for (const [productId, info] of aggregated.entries()) {
        const prod = productMap.get(productId);
        if (!prod) {
          stockErrors.push(`الصنف (${productId}) غير موجود في المخزون.`);
          continue;
        }
        if (info.quantity <= 0) {
          stockErrors.push(`الكمية المطلوبة من "${prod.name}" غير صالحة.`);
          continue;
        }
        if (info.quantity > prod.stock) {
          stockErrors.push(
            `الكمية المطلوبة من "${prod.name}" (${info.quantity}) تتجاوز المتاح بالمخزون (${prod.stock}).`,
          );
        }
      }

      if (stockErrors.length > 0) {
        throw new BadRequestException(stockErrors.join(' | '));
      }

      const normalizedItems = dto.items.map((item) => {
        const prod = productMap.get(item.productId)!;
        const unitPrice = toMoney(item.unitPrice);
        const total = toMoney(item.quantity * unitPrice);
        return {
          productId: prod.id,
          productName: item.productName?.trim() || prod.name,
          sku: item.sku?.trim() || prod.sku,
          quantity: Math.floor(Number(item.quantity)),
          unitPrice,
          total,
        };
      });

      const subtotal = toMoney(normalizedItems.reduce((sum, item) => sum + item.total, 0));
      const discount = Math.min(subtotal, Math.max(0, toMoney(dto.discount ?? 0)));
      const taxRate = Math.max(0, toMoney(dto.taxRate ?? 15));
      const taxableBase = Math.max(0, subtotal - discount);
      const taxAmount = toMoney(taxableBase * (taxRate / 100));
      const totalAmount = toMoney(taxableBase + taxAmount);
      const paidAmount = Math.min(totalAmount, Math.max(0, toMoney(dto.paidAmount ?? 0)));

      let status: InvoiceStatus = InvoiceStatus.Pending;
      if (paidAmount >= totalAmount && totalAmount > 0) {
        status = InvoiceStatus.Paid;
      } else if (paidAmount > 0) {
        status = InvoiceStatus.Partial;
      }

      const invoice = await tx.invoice.create({
        data: {
          invoiceNumber: dto.invoiceNumber.trim(),
          customerId: customer.id,
          customerName: customer.name,
          date: dto.date,
          dueDate: dto.dueDate,
          subtotal,
          discount,
          taxRate,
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

      // 1. Atomic stock deduction (once per distinct product)
      for (const [productId, info] of aggregated.entries()) {
        const prod = productMap.get(productId)!;
        await tx.product.update({
          where: { id: productId },
          data: { stock: Math.max(0, prod.stock - info.quantity) },
        });
      }

      // 2. Customer receivable balance update
      const unpaid = toMoney(Math.max(0, totalAmount - paidAmount));
      if (unpaid > 0) {
        await tx.customer.update({
          where: { id: customer.id },
          data: { balance: toMoney(toMoney(customer.balance) + unpaid) },
        });
      }

      // 3. Automatic Treasury receipt voucher when paidAmount > 0
      if (paidAmount > 0) {
        const voucherNumber = await generateUniqueVoucherNumber(tx, 'VCH-2026-');
        await tx.financialTransaction.create({
          data: {
            voucherNumber,
            type: TransactionType.Income,
            category: 'تحصيل فواتير مبيعات',
            amount: paidAmount,
            date: invoice.date,
            paymentMethod: dto.paymentMethod ?? 'تحويل بنكي',
            partyName: customer.name,
            reference: invoice.invoiceNumber,
            description: `تحصيل دفعة على فاتورة مبيعات رقم ${invoice.invoiceNumber}`,
          },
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
          details: `إصدار فاتورة مبيعات ${invoice.invoiceNumber} للعميل ${customer.name} بإجمالي ${totalAmount}`,
        },
        tx,
      );

      return invoice;
    });

    return mapInvoice(created);
  }

  async recordPayment(id: string, dto: RecordInvoicePaymentDto, actor: AuthUserPayload) {
    const updated = await this.prisma.$transaction(async (tx) => {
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

      const updatedInvoice = await tx.invoice.update({
        where: { id: invoice.id },
        data: { paidAmount: newPaid, status: newStatus },
        include: { items: true },
      });

      const customer = await tx.customer.findUnique({ where: { id: invoice.customerId } });
      if (customer) {
        await tx.customer.update({
          where: { id: customer.id },
          data: { balance: toMoney(Math.max(0, toMoney(customer.balance) - effectivePay)) },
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
          description: `سداد دفعة مستحقة للفاتورة ${invoice.invoiceNumber}`,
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
          details: `تحصيل دفعة بمبلغ ${effectivePay} على الفاتورة ${invoice.invoiceNumber}`,
        },
        tx,
      );

      return updatedInvoice;
    });

    return mapInvoice(updated);
  }

  async remove(id: string, actor: AuthUserPayload): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const invoice = await tx.invoice.findUnique({
        where: { id },
        include: { items: true },
      });

      if (!invoice) {
        throw new NotFoundException('الفاتورة المطلوبة غير موجودة.');
      }

      if (invoice.status !== InvoiceStatus.Cancelled) {
        // 1. Restore aggregated stock
        const aggregated = aggregateItemsByProduct(invoice.items);
        for (const [productId, info] of aggregated.entries()) {
          const prod = await tx.product.findUnique({ where: { id: productId } });
          if (prod) {
            await tx.product.update({
              where: { id: productId },
              data: { stock: prod.stock + info.quantity },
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
