import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RoleCode } from '@prisma/client';
import { AuthUserPayload, CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { CreateTransactionDto } from './dto/transaction.dto';
import { TransactionsService } from './transactions.service';

@ApiTags('Transactions')
@ApiBearerAuth()
@Controller('transactions')
export class TransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  @Get()
  @Roles(RoleCode.ADMIN, RoleCode.ACCOUNTANT)
  @ApiOperation({ summary: 'استعراض حركات الخزينة والسندات المالية' })
  findAll() {
    return this.transactionsService.findAll();
  }

  @Post()
  @Roles(RoleCode.ADMIN, RoleCode.ACCOUNTANT)
  @ApiOperation({ summary: 'إنشاء سند قبض أو صرف جديد' })
  create(@Body() dto: CreateTransactionDto, @CurrentUser() actor: AuthUserPayload) {
    return this.transactionsService.create(dto, actor);
  }

  @Delete(':id')
  @Roles(RoleCode.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'حذف سند مالي' })
  remove(@Param('id') id: string, @CurrentUser() actor: AuthUserPayload) {
    return this.transactionsService.remove(id, actor);
  }
}
