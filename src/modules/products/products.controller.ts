import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RoleCode } from '@prisma/client';
import { AuthUserPayload, CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { CreateProductDto, CreateStockMovementDto, UpdateProductDto } from './dto/product.dto';
import { ProductsService } from './products.service';

@ApiTags('Products')
@ApiBearerAuth()
@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  @Roles(RoleCode.ADMIN, RoleCode.WAREHOUSE, RoleCode.SALES, RoleCode.ACCOUNTANT)
  @ApiOperation({ summary: 'قائمة الأصناف والمخزون (يتم إخفاء سعر التكلفة عن مسؤول المبيعات)' })
  findAll(@CurrentUser() user: AuthUserPayload) {
    return this.productsService.findAll(user.role);
  }

  @Post()
  @Roles(RoleCode.ADMIN, RoleCode.WAREHOUSE)
  @ApiOperation({ summary: 'إضافة صنف جديد للمخزون (برصيد مبدئي 0)' })
  create(@Body() dto: CreateProductDto, @CurrentUser() actor: AuthUserPayload) {
    return this.productsService.create(dto, actor);
  }

  @Patch(':id')
  @Roles(RoleCode.ADMIN, RoleCode.WAREHOUSE)
  @ApiOperation({ summary: 'تحديث بيانات بطاقة الصنف (دون المساس بالكمية مباشرة)' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateProductDto,
    @CurrentUser() actor: AuthUserPayload,
  ) {
    return this.productsService.update(id, dto, actor);
  }

  @Post(':id/stock-movements')
  @Roles(RoleCode.ADMIN, RoleCode.WAREHOUSE)
  @ApiOperation({ summary: 'تنفيذ حركة مخزنية موثّقة (إضافة / خصم / جرد) مع السبب والمستودع' })
  createStockMovement(
    @Param('id') id: string,
    @Body() dto: CreateStockMovementDto,
    @CurrentUser() actor: AuthUserPayload,
  ) {
    return this.productsService.createStockMovement(id, dto, actor);
  }

  @Get(':id/stock-movements')
  @Roles(RoleCode.ADMIN, RoleCode.WAREHOUSE, RoleCode.ACCOUNTANT)
  @ApiOperation({ summary: 'سجل الحركات المخزنية الموثقة للصنف' })
  getStockMovements(@Param('id') id: string) {
    return this.productsService.getStockMovements(id);
  }

  @Delete(':id')
  @Roles(RoleCode.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'حذف صنف' })
  remove(@Param('id') id: string) {
    return this.productsService.remove(id);
  }
}
