import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EntityStatus, Product, RoleCode, StockMovementType } from '@prisma/client';
import { toArabicRole } from '../../common/constants/roles.constant';
import { AuthUserPayload } from '../../common/decorators/current-user.decorator';
import { toMoney } from '../../common/utils/number.util';
import { runAtomicTransaction } from '../../common/utils/transaction.util';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateProductDto, CreateStockMovementDto, UpdateProductDto } from './dto/product.dto';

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
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async findAll(requesterRole: RoleCode) {
    const products = await this.prisma.product.findMany({
      orderBy: { createdAt: 'desc' },
    });
    const hideCost = requesterRole === RoleCode.SALES;
    return products.map((p) => mapProduct(p, hideCost));
  }

  async create(dto: CreateProductDto, actor: AuthUserPayload) {
    const category = await this.prisma.category.findUnique({
      where: { id: dto.categoryId },
    });
    if (!category) {
      throw new BadRequestException('التصنيف المحدد غير موجود.');
    }

    // Stock ALWAYS initializes to 0; any initial/subsequent stock must pass through StockMovement or Purchase.
    const created = await this.prisma.product.create({
      data: {
        sku: dto.sku.trim(),
        name: dto.name.trim(),
        categoryId: category.id,
        categoryName: category.name,
        unit: dto.unit.trim(),
        costPrice: toMoney(dto.costPrice),
        sellingPrice: toMoney(dto.sellingPrice),
        stock: 0,
        minStock: dto.minStock,
        status: dto.status ?? EntityStatus.Active,
      },
    });

    await this.auditService.log({
      userId: actor.userId,
      username: actor.username,
      role: toArabicRole(actor.role),
      action: 'CREATE',
      entity: 'Product',
      entityId: created.id,
      details: `إنشاء صنف جديد ${created.sku} (${created.name}) بسعر بيع ${toMoney(created.sellingPrice)} وبرصيد مبدئي 0`,
    });

    return mapProduct(created, false);
  }

  async update(id: string, dto: UpdateProductDto, actor: AuthUserPayload) {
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

    // Stock is intentionally excluded here; stock modifications require a documented StockMovement.
    const updated = await this.prisma.product.update({
      where: { id },
      data: {
        ...(dto.sku !== undefined ? { sku: dto.sku.trim() } : {}),
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.categoryId !== undefined
          ? { categoryId: dto.categoryId, categoryName: resolvedCategoryName }
          : {}),
        ...(dto.unit !== undefined ? { unit: dto.unit.trim() } : {}),
        ...(dto.costPrice !== undefined ? { costPrice: toMoney(dto.costPrice) } : {}),
        ...(dto.sellingPrice !== undefined ? { sellingPrice: toMoney(dto.sellingPrice) } : {}),
        ...(dto.minStock !== undefined ? { minStock: dto.minStock } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
    });

    await this.auditService.log({
      userId: actor.userId,
      username: actor.username,
      role: toArabicRole(actor.role),
      action: 'UPDATE',
      entity: 'Product',
      entityId: updated.id,
      details: `تحديث بطاقة الصنف ${updated.sku} (سعر البيع: ${toMoney(updated.sellingPrice)})`,
    });

    return mapProduct(updated, false);
  }

  async createStockMovement(id: string, dto: CreateStockMovementDto, actor: AuthUserPayload) {
    const warehouse = dto.warehouse?.trim() || 'المستودع الرئيسي';
    const reason = dto.reason.trim();
    const reference = dto.reference?.trim() || null;

    if ((dto.mode === 'ADD' || dto.mode === 'SUB') && dto.quantity <= 0) {
      throw new BadRequestException('الكمية يجب أن تكون أكبر من الصفر لعمليات الإضافة والخصم.');
    }

    const result = await runAtomicTransaction(this.prisma, async (tx) => {
      const product = await tx.product.findUnique({ where: { id } });
      if (!product) {
        throw new NotFoundException('الصنف المطلوب غير موجود.');
      }

      const previousStock = product.stock;
      let newStock = previousStock;
      let quantityDelta = 0;
      let movementType: StockMovementType = StockMovementType.ADJUSTMENT_IN;

      if (dto.mode === 'ADD') {
        movementType =
          previousStock === 0 ? StockMovementType.OPENING : StockMovementType.ADJUSTMENT_IN;
        quantityDelta = dto.quantity;
        const updated = await tx.product.update({
          where: { id },
          data: { stock: { increment: dto.quantity } },
        });
        newStock = updated.stock;
      } else if (dto.mode === 'SUB') {
        movementType = StockMovementType.ADJUSTMENT_OUT;
        quantityDelta = -dto.quantity;
        const decResult = await tx.product.updateMany({
          where: { id, stock: { gte: dto.quantity } },
          data: { stock: { decrement: dto.quantity } },
        });
        if (decResult.count !== 1) {
          throw new BadRequestException(
            `الكمية المطلوب خصمها (${dto.quantity}) تتجاوز الرصيد المتاح حالياً (${previousStock}).`,
          );
        }
        const refreshed = await tx.product.findUnique({ where: { id } });
        newStock = refreshed!.stock;
      } else {
        // Optimistic concurrency check on direct audit set
        movementType = StockMovementType.AUDIT_SET;
        quantityDelta = dto.quantity - previousStock;
        const setResult = await tx.product.updateMany({
          where: { id, stock: previousStock },
          data: { stock: dto.quantity },
        });
        if (setResult.count !== 1) {
          throw new ConflictException(
            'تغيّر رصيد الصنف أثناء عملية الجرد بسبب حركة متزامنة. يرجى إعادة المحاولة.',
          );
        }
        newStock = dto.quantity;
      }

      const movement = await tx.stockMovement.create({
        data: {
          productId: product.id,
          productName: product.name,
          sku: product.sku,
          type: movementType,
          quantityDelta,
          previousStock,
          newStock,
          warehouse,
          reason,
          reference,
          userId: actor.userId,
          username: actor.username,
        },
      });

      await this.auditService.log(
        {
          userId: actor.userId,
          username: actor.username,
          role: toArabicRole(actor.role),
          action: 'STOCK_MOVEMENT',
          entity: 'Product',
          entityId: product.id,
          details: `حركة مخزنية (${movementType}) للصنف ${product.sku}: ${previousStock} -> ${newStock} (الفرق: ${quantityDelta >= 0 ? '+' : ''}${quantityDelta}) | المستودع: ${warehouse} | السبب: ${reason}`,
        },
        tx,
      );

      const finalProduct = await tx.product.findUnique({ where: { id } });
      return {
        product: mapProduct(finalProduct!, false),
        movement,
      };
    });

    return result;
  }

  async getStockMovements(productId: string) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      select: { id: true },
    });
    if (!product) {
      throw new NotFoundException('الصنف المطلوب غير موجود.');
    }

    return this.prisma.stockMovement.findMany({
      where: { productId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async remove(id: string): Promise<void> {
    await this.prisma.product.delete({ where: { id } });
  }
}
