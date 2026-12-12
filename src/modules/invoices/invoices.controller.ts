import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RoleCode } from '@prisma/client';
import { AuthUserPayload, CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { CreateInvoiceDto, RecordInvoicePaymentDto } from './dto/invoice.dto';
import { InvoicesService } from './invoices.service';

@ApiTags('Invoices')
@ApiBearerAuth()
@Controller('invoices')
export class InvoicesController {
  constructor(private readonly invoicesService: InvoicesService) {}

  @Get()
  @Roles(RoleCode.ADMIN, RoleCode.SALES, RoleCode.ACCOUNTANT)
  @ApiOperation({ summary: 'قائمة فواتير المبيعات وبنودها' })
  findAll() {
    return this.invoicesService.findAll();
  }

  @Post()
  @Roles(RoleCode.ADMIN, RoleCode.SALES)
  @ApiOperation({ summary: 'إصدار فاتورة مبيعات جديدة (عملية ذرية مع المخزون والذمم والخزينة)' })
  create(@Body() dto: CreateInvoiceDto, @CurrentUser() actor: AuthUserPayload) {
    return this.invoicesService.create(dto, actor);
  }

  @Post(':id/payments')
  @Roles(RoleCode.ADMIN, RoleCode.ACCOUNTANT)
  @ApiOperation({ summary: 'تحصيل دفعة على فاتورة مبيعات' })
  recordPayment(
    @Param('id') id: string,
    @Body() dto: RecordInvoicePaymentDto,
    @CurrentUser() actor: AuthUserPayload,
  ) {
    return this.invoicesService.recordPayment(id, dto, actor);
  }

  @Delete(':id')
  @Roles(RoleCode.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'حذف فاتورة وعكس جميع آثارها المخزنية والمالية' })
  remove(@Param('id') id: string, @CurrentUser() actor: AuthUserPayload) {
    return this.invoicesService.remove(id, actor);
  }
}
