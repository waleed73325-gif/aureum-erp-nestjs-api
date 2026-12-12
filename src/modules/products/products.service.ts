import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { EntityStatus, Product, RoleCode } from '@prisma/client';
import { toMoney } from '../../common/utils/number.util';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateProductDto, UpdateProductDto } from './dto/product.dto';

export function mapProduct(product: Product, hideCost = false) {
  return {
    id: product.id,
    sku: product.sku,
    name: product.name,
    categoryId: product.categoryId,
    categoryName: product.categoryName,
    unit: product.unit,
    costPrice: hideCost ? 0 : toMoney(product.costPrice),
    sellingPrice: toMoney(product.sellingPrice),
    stock: product.stock,
    minStock: product.minStock,
    status: product.status,
  };
}

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(requesterRole: RoleCode) {
    const products = await this.prisma.product.findMany({
      orderBy: { createdAt: 'desc' },
    });
    const hideCost = requesterRole === RoleCode.SALES;
    return products.map((p) => mapProduct(p, hideCost));
  }

  async create(dto: CreateProductDto) {
    const category = await this.prisma.category.findUnique({
      where: { id: dto.categoryId },
    });
    if (!category) {
      throw new BadRequestException('التصنيف المحدد غير موجود.');
    }

    const created = await this.prisma.product.create({
      data: {
        sku: dto.sku.trim(),
        name: dto.name.trim(),
        categoryId: category.id,
        categoryName: category.name,
        unit: dto.unit.trim(),
        costPrice: dto.costPrice,
        sellingPrice: dto.sellingPrice,
        stock: dto.stock,
        minStock: dto.minStock,
        status: dto.status ?? EntityStatus.Active,
      },
    });
    return mapProduct(created, false);
  }

  async update(id: string, dto: UpdateProductDto) {
    const existing = await this.prisma.product.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('الصنف المطلوب غير موجود.');
    }

    let resolvedCategoryName = existing.categoryName;
    if (dto.categoryId !== undefined && dto.categoryId !== existing.categoryId) {
      const cat = await this.prisma.category.findUnique({ where: { id: dto.categoryId } });
      if (!cat) {
        throw new BadRequestException('التصنيف المحدد غير موجود.');
      }
      resolvedCategoryName = cat.name;
    }

    const updated = await this.prisma.product.update({
      where: { id },
      data: {
        ...(dto.sku !== undefined ? { sku: dto.sku.trim() } : {}),
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.categoryId !== undefined
          ? { categoryId: dto.categoryId, categoryName: resolvedCategoryName }
          : {}),
        ...(dto.unit !== undefined ? { unit: dto.unit.trim() } : {}),
        ...(dto.costPrice !== undefined ? { costPrice: dto.costPrice } : {}),
        ...(dto.sellingPrice !== undefined ? { sellingPrice: dto.sellingPrice } : {}),
        ...(dto.stock !== undefined ? { stock: dto.stock } : {}),
        ...(dto.minStock !== undefined ? { minStock: dto.minStock } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
    });
    return mapProduct(updated, false);
  }

  async remove(id: string): Promise<void> {
    await this.prisma.product.delete({ where: { id } });
  }
}
