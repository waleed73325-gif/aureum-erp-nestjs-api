import { Injectable, NotFoundException } from '@nestjs/common';
import { EntityStatus, PartyType, Supplier } from '@prisma/client';
import { toArabicRole } from '../../common/constants/roles.constant';
import { AuthUserPayload } from '../../common/decorators/current-user.decorator';
import { toMoney } from '../../common/utils/number.util';
import { runAtomicTransaction } from '../../common/utils/transaction.util';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  CreateSupplierDto,
  SupplierOpeningBalanceDto,
  UpdateSupplierDto,
} from './dto/supplier.dto';

export function mapSupplier(supplier: Supplier) {
  return {
    id: supplier.id,
    code: supplier.code,
    name: supplier.name,
    contactPerson: supplier.contactPerson,
    email: supplier.email,
    phone: supplier.phone,
    company: supplier.company,
    category: supplier.category,
    city: supplier.city,
    balance: toMoney(supplier.balance),
    status: supplier.status,
  };
}

@Injectable()
export class SuppliersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async findAll() {
    const list = await this.prisma.supplier.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return list.map(mapSupplier);
  }

  async create(dto: CreateSupplierDto) {
    // Balance is ALWAYS initialized to 0 and can only change via purchases or audited opening-balance approval.
    const created = await this.prisma.supplier.create({
      data: {
        code: dto.code.trim(),
        name: dto.name.trim(),
        contactPerson: dto.contactPerson.trim(),
        email: dto.email.trim(),
        phone: dto.phone.trim(),
        company: dto.company.trim(),
        category: dto.category.trim(),
        city: dto.city.trim(),
        balance: 0,
        status: dto.status ?? EntityStatus.Active,
      },
    });
    return mapSupplier(created);
  }

  async update(id: string, dto: UpdateSupplierDto) {
    const existing = await this.prisma.supplier.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('المورد المطلوب غير موجود.');
    }

    // Balance is intentionally immutable here; only profile fields are editable.
    const updated = await this.prisma.supplier.update({
      where: { id },
      data: {
        ...(dto.code !== undefined ? { code: dto.code.trim() } : {}),
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.contactPerson !== undefined ? { contactPerson: dto.contactPerson.trim() } : {}),
        ...(dto.email !== undefined ? { email: dto.email.trim() } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {}),
        ...(dto.company !== undefined ? { company: dto.company.trim() } : {}),
        ...(dto.category !== undefined ? { category: dto.category.trim() } : {}),
        ...(dto.city !== undefined ? { city: dto.city.trim() } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
    });
    return mapSupplier(updated);
  }

  async recordOpeningBalance(id: string, dto: SupplierOpeningBalanceDto, actor: AuthUserPayload) {
    const amount = toMoney(dto.amount);

    const updated = await runAtomicTransaction(this.prisma, async (tx) => {
      const supplier = await tx.supplier.findUnique({ where: { id } });
      if (!supplier) {
        throw new NotFoundException('المورد المطلوب غير موجود.');
      }

      const previousBalance = toMoney(supplier.balance);
      const newBalance = toMoney(previousBalance + amount);

      const saved = await tx.supplier.update({
        where: { id },
        data: { balance: { increment: amount } },
      });

      await tx.partyBalanceAdjustment.create({
        data: {
          partyType: PartyType.Supplier,
          partyId: supplier.id,
          partyName: supplier.name,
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
          entity: 'Supplier',
          entityId: supplier.id,
          details: `اعتماد رصيد افتتاحي للمورد ${supplier.name}: +${amount} (${previousBalance} -> ${newBalance}) | السبب: ${dto.reason.trim()}`,
        },
        tx,
      );

      return saved;
    });

    return mapSupplier(updated);
  }

  async getBalanceAdjustments(id: string) {
    const rows = await this.prisma.partyBalanceAdjustment.findMany({
      where: { partyType: PartyType.Supplier, partyId: id },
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
    await this.prisma.supplier.delete({ where: { id } });
  }
}
