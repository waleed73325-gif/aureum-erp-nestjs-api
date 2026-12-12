import { Injectable, NotFoundException } from '@nestjs/common';
import { EntityStatus, Supplier } from '@prisma/client';
import { toMoney } from '../../common/utils/number.util';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateSupplierDto, UpdateSupplierDto } from './dto/supplier.dto';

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
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    const list = await this.prisma.supplier.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return list.map(mapSupplier);
  }

  async create(dto: CreateSupplierDto) {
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
        balance: dto.balance ?? 0,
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
        ...(dto.balance !== undefined ? { balance: dto.balance } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
    });
    return mapSupplier(updated);
  }

  async remove(id: string): Promise<void> {
    await this.prisma.supplier.delete({ where: { id } });
  }
}
