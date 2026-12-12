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
import { CustomersService } from './customers.service';
import { CreateCustomerDto, OpeningBalanceDto, UpdateCustomerDto } from './dto/customer.dto';

@ApiTags('Customers')
@ApiBearerAuth()
@Controller('customers')
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  @Get()
  @Roles(RoleCode.ADMIN, RoleCode.SALES, RoleCode.ACCOUNTANT)
  @ApiOperation({ summary: 'قائمة العملاء' })
  findAll() {
    return this.customersService.findAll();
  }

  @Post()
  @Roles(RoleCode.ADMIN, RoleCode.SALES)
  @ApiOperation({ summary: 'إضافة عميل جديد (برصيد 0 محاسبياً)' })
  create(@Body() dto: CreateCustomerDto) {
    return this.customersService.create(dto);
  }

  @Patch(':id')
  @Roles(RoleCode.ADMIN, RoleCode.SALES)
  @ApiOperation({ summary: 'تحديث بيانات العميل الأساسية (دون المساس بالرصيد)' })
  update(@Param('id') id: string, @Body() dto: UpdateCustomerDto) {
    return this.customersService.update(id, dto);
  }

  @Post(':id/opening-balance')
  @Roles(RoleCode.ADMIN, RoleCode.ACCOUNTANT)
  @ApiOperation({ summary: 'اعتماد رصيد افتتاحي موثّق للعميل (للمدير والمحاسب فقط)' })
  recordOpeningBalance(
    @Param('id') id: string,
    @Body() dto: OpeningBalanceDto,
    @CurrentUser() actor: AuthUserPayload,
  ) {
    return this.customersService.recordOpeningBalance(id, dto, actor);
  }

  @Get(':id/balance-adjustments')
  @Roles(RoleCode.ADMIN, RoleCode.ACCOUNTANT, RoleCode.SALES)
  @ApiOperation({ summary: 'سجل الأرصدة الافتتاحية والتسويات المعتمدة للعميل' })
  getBalanceAdjustments(@Param('id') id: string) {
    return this.customersService.getBalanceAdjustments(id);
  }

  @Delete(':id')
  @Roles(RoleCode.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'حذف عميل' })
  remove(@Param('id') id: string) {
    return this.customersService.remove(id);
  }
}
