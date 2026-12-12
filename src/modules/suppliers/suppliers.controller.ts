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
import {
  CreateSupplierDto,
  SupplierOpeningBalanceDto,
  UpdateSupplierDto,
} from './dto/supplier.dto';
import { SuppliersService } from './suppliers.service';

@ApiTags('Suppliers')
@ApiBearerAuth()
@Controller('suppliers')
export class SuppliersController {
  constructor(private readonly suppliersService: SuppliersService) {}

  @Get()
  @Roles(RoleCode.ADMIN, RoleCode.WAREHOUSE, RoleCode.ACCOUNTANT)
  @ApiOperation({ summary: 'قائمة الموردين' })
  findAll() {
    return this.suppliersService.findAll();
  }

  @Post()
  @Roles(RoleCode.ADMIN, RoleCode.WAREHOUSE)
  @ApiOperation({ summary: 'إضافة مورد جديد (برصيد 0 محاسبياً)' })
  create(@Body() dto: CreateSupplierDto) {
    return this.suppliersService.create(dto);
  }

  @Patch(':id')
  @Roles(RoleCode.ADMIN, RoleCode.WAREHOUSE)
  @ApiOperation({ summary: 'تحديث بيانات المورد الأساسية (دون المساس بالرصيد)' })
  update(@Param('id') id: string, @Body() dto: UpdateSupplierDto) {
    return this.suppliersService.update(id, dto);
  }

  @Post(':id/opening-balance')
  @Roles(RoleCode.ADMIN, RoleCode.ACCOUNTANT)
  @ApiOperation({ summary: 'اعتماد رصيد افتتاحي موثّق للمورد (للمدير والمحاسب فقط)' })
  recordOpeningBalance(
    @Param('id') id: string,
    @Body() dto: SupplierOpeningBalanceDto,
    @CurrentUser() actor: AuthUserPayload,
  ) {
    return this.suppliersService.recordOpeningBalance(id, dto, actor);
  }

  @Get(':id/balance-adjustments')
  @Roles(RoleCode.ADMIN, RoleCode.ACCOUNTANT, RoleCode.WAREHOUSE)
  @ApiOperation({ summary: 'سجل الأرصدة الافتتاحية والتسويات المعتمدة للمورد' })
  getBalanceAdjustments(@Param('id') id: string) {
    return this.suppliersService.getBalanceAdjustments(id);
  }

  @Delete(':id')
  @Roles(RoleCode.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'حذف مورد' })
  remove(@Param('id') id: string) {
    return this.suppliersService.remove(id);
  }
}
