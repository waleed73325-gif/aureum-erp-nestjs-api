import { Injectable, NotFoundException } from '@nestjs/common';
import { Customer, EntityStatus } from '@prisma/client';
import { toMoney } from '../../common/utils/number.util';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateCustomerDto, UpdateCustomerDto } from './dto/customer.dto';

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
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    const list = await this.prisma.customer.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return list.map(mapCustomer);
  }

  async create(dto: CreateCustomerDto) {
    const created = await this.prisma.customer.create({
      data: {
        code: dto.code.trim(),
        name: dto.name.trim(),
        email: dto.email.trim(),
        phone: dto.phone.trim(),
        company: dto.company.trim(),
        city: dto.city.trim(),
        taxNumber: dto.taxNumber?.trim() || null,
        balance: dto.balance ?? 0,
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
        ...(dto.balance !== undefined ? { balance: dto.balance } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes.trim() || null } : {}),
      },
    });
    return mapCustomer(updated);
  }

  async remove(id: string): Promise<void> {
    await this.prisma.customer.delete({ where: { id } });
  }
}
