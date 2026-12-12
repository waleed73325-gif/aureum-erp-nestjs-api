import { Injectable, NotFoundException } from '@nestjs/common';
import { Customer, EntityStatus, PartyType } from '@prisma/client';
import { toArabicRole } from '../../common/constants/roles.constant';
import { AuthUserPayload } from '../../common/decorators/current-user.decorator';
import { toMoney } from '../../common/utils/number.util';
import { runAtomicTransaction } from '../../common/utils/transaction.util';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateCustomerDto, OpeningBalanceDto, UpdateCustomerDto } from './dto/customer.dto';

export function mapCustomer(customer: Customer) {
  return {
    id: customer.id,
    code: customer.code,
    name: customer.name,
    email: customer.email,
    phone: customer.phone,
    company: customer.company,
    city: customer.city,
    taxNumber: customer.taxNumber ?? '',
    balance: toMoney(customer.balance),
    status: customer.status,
    createdAt: customer.createdAt,
    notes: customer.notes ?? '',
  };
}

@Injectable()
export class CustomersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async findAll() {
    const list = await this.prisma.customer.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return list.map(mapCustomer);
  }

  async create(dto: CreateCustomerDto) {
    // Balance is ALWAYS initialized to 0 and can only change via invoices, payments, or audited opening-balance approval.
    const created = await this.prisma.customer.create({
      data: {
        code: dto.code.trim(),
        name: dto.name.trim(),
        email: dto.email.trim(),
        phone: dto.phone.trim(),
        company: dto.company.trim(),
        city: dto.city.trim(),
        taxNumber: dto.taxNumber?.trim() || null,
        balance: 0,
        status: dto.status ?? EntityStatus.Active,
        createdAt: dto.createdAt || new Date().toISOString().slice(0, 10),
        notes: dto.notes?.trim() || null,
      },
    });
    return mapCustomer(created);
  }

  async update(id: string, dto: UpdateCustomerDto) {
    const existing = await this.prisma.customer.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('العميل المطلوب غير موجود.');
    }

    // Balance is intentionally immutable here; only profile fields are editable.
    const updated = await this.prisma.customer.update({
      where: { id },
      data: {
        ...(dto.code !== undefined ? { code: dto.code.trim() } : {}),
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.email !== undefined ? { email: dto.email.trim() } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {}),
        ...(dto.company !== undefined ? { company: dto.company.trim() } : {}),
        ...(dto.city !== undefined ? { city: dto.city.trim() } : {}),
        ...(dto.taxNumber !== undefined ? { taxNumber: dto.taxNumber.trim() || null } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes.trim() || null } : {}),
      },
    });
    return mapCustomer(updated);
  }

  async recordOpeningBalance(id: string, dto: OpeningBalanceDto, actor: AuthUserPayload) {
    const amount = toMoney(dto.amount);

    const updated = await runAtomicTransaction(this.prisma, async (tx) => {
      const customer = await tx.customer.findUnique({ where: { id } });
      if (!customer) {
        throw new NotFoundException('العميل المطلوب غير موجود.');
      }

      const previousBalance = toMoney(customer.balance);
      const newBalance = toMoney(previousBalance + amount);

      const saved = await tx.customer.update({
        where: { id },
        data: { balance: { increment: amount } },
      });

      await tx.partyBalanceAdjustment.create({
        data: {
          partyType: PartyType.Customer,
          partyId: customer.id,
          partyName: customer.name,
          previousBalance,
          adjustmentAmount: amount,
          newBalance,
          reason: dto.reason.trim(),
          reference: dto.reference?.trim() || null,
          approvedByUserId: actor.userId,
          approvedByUsername: actor.username,
        },
      });

      await this.auditService.log(
        {
          userId: actor.userId,
          username: actor.username,
          role: toArabicRole(actor.role),
          action: 'OPENING_BALANCE',
          entity: 'Customer',
          entityId: customer.id,
          details: `اعتماد رصيد افتتاحي للعميل ${customer.name}: +${amount} (${previousBalance} -> ${newBalance}) | السبب: ${dto.reason.trim()}`,
        },
        tx,
      );

      return saved;
    });

    return mapCustomer(updated);
  }

  async getBalanceAdjustments(id: string) {
    const rows = await this.prisma.partyBalanceAdjustment.findMany({
      where: { partyType: PartyType.Customer, partyId: id },
      orderBy: { createdAt: 'desc' },
    });

    return rows.map((r) => ({
      ...r,
      previousBalance: toMoney(r.previousBalance),
      adjustmentAmount: toMoney(r.adjustmentAmount),
      newBalance: toMoney(r.newBalance),
    }));
  }

  async remove(id: string): Promise<void> {
    await this.prisma.customer.delete({ where: { id } });
  }
}
