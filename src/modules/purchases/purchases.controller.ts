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
import { CreatePurchaseDto } from './dto/purchase.dto';
import { PurchasesService } from './purchases.service';

@ApiTags('Purchases')
@ApiBearerAuth()
@Controller('purchases')
export class PurchasesController {
  constructor(private readonly purchasesService: PurchasesService) {}

  @Get()
  @Roles(RoleCode.ADMIN, RoleCode.WAREHOUSE, RoleCode.ACCOUNTANT)
  @ApiOperation({ summary: 'قائمة أوامر الشراء وبنودها' })
  findAll() {
    return this.purchasesService.findAll();
  }

  @Post()
  @Roles(RoleCode.ADMIN, RoleCode.WAREHOUSE)
  @ApiOperation({ summary: 'إنشاء أمر شراء جديد (عملية ذرية مع المخزون والموردين والخزينة)' })
  create(@Body() dto: CreatePurchaseDto, @CurrentUser() actor: AuthUserPayload) {
    return this.purchasesService.create(dto, actor);
  }

  @Patch(':id/receive')
  @Roles(RoleCode.ADMIN, RoleCode.WAREHOUSE)
  @ApiOperation({ summary: 'تأكيد استلام التوريد بالمستودع وزيادة الأرصدة' })
  markReceived(@Param('id') id: string, @CurrentUser() actor: AuthUserPayload) {
    return this.purchasesService.markReceived(id, actor);
  }

  @Delete(':id')
  @Roles(RoleCode.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'حذف أمر شراء وعكس آثاره المخزنية والمالية' })
  remove(@Param('id') id: string, @CurrentUser() actor: AuthUserPayload) {
    return this.purchasesService.remove(id, actor);
  }
}
