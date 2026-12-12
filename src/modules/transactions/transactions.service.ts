import { Injectable } from '@nestjs/common';
import { FinancialTransaction } from '@prisma/client';
import { toArabicRole } from '../../common/constants/roles.constant';
import { AuthUserPayload } from '../../common/decorators/current-user.decorator';
import { generateUniqueVoucherNumber, toMoney } from '../../common/utils/number.util';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateTransactionDto } from './dto/transaction.dto';

export function mapTransaction(trx: FinancialTransaction) {
  return {
    id: trx.id,
    voucherNumber: trx.voucherNumber,
    type: trx.type,
    category: trx.category,
    amount: toMoney(trx.amount),
    date: trx.date,
    paymentMethod: trx.paymentMethod,
    partyName: trx.partyName,
    reference: trx.reference ?? '',
    description: trx.description,
  };
}

@Injectable()
export class TransactionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async findAll() {
    const list = await this.prisma.financialTransaction.findMany({
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    });
    return list.map(mapTransaction);
  }

  async create(dto: CreateTransactionDto, actor: AuthUserPayload) {
    const created = await this.prisma.$transaction(async (tx) => {
      const voucherNumber = dto.voucherNumber?.trim()
        ? dto.voucherNumber.trim()
        : await generateUniqueVoucherNumber(tx, 'VCH-2026-');

      const record = await tx.financialTransaction.create({
        data: {
          voucherNumber,
          type: dto.type,
          category: dto.category.trim(),
          amount: toMoney(dto.amount),
          date: dto.date,
          paymentMethod: dto.paymentMethod,
          partyName: dto.partyName.trim(),
          reference: dto.reference?.trim() || null,
          description: dto.description.trim(),
        },
      });

      await this.auditService.log(
        {
          userId: actor.userId,
          username: actor.username,
          role: toArabicRole(actor.role),
          action: 'CREATE',
          entity: 'FinancialTransaction',
          entityId: record.id,
          details: `سند ${record.type === 'Income' ? 'قبض' : 'صرف'} رقم ${record.voucherNumber} بمبلغ ${toMoney(record.amount)}`,
        },
        tx,
      );

      return record;
    });

    return mapTransaction(created);
  }

  async remove(id: string, actor: AuthUserPayload): Promise<void> {
    const existing = await this.prisma.financialTransaction.delete({ where: { id } });

    await this.auditService.log({
      userId: actor.userId,
      username: actor.username,
      role: toArabicRole(actor.role),
      action: 'DELETE',
      entity: 'FinancialTransaction',
      entityId: id,
      details: `حذف السند المالي رقم ${existing.voucherNumber}`,
    });
  }
}
