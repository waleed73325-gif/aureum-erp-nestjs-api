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
import { Roles } from '../../common/decorators/roles.decorator';
import { CustomersService } from './customers.service';
import { CreateCustomerDto, UpdateCustomerDto } from './dto/customer.dto';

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
  @ApiOperation({ summary: 'إضافة عميل جديد' })
  create(@Body() dto: CreateCustomerDto) {
    return this.customersService.create(dto);
  }

  @Patch(':id')
  @Roles(RoleCode.ADMIN, RoleCode.SALES)
  @ApiOperation({ summary: 'تحديث بيانات العميل' })
  update(@Param('id') id: string, @Body() dto: UpdateCustomerDto) {
    return this.customersService.update(id, dto);
  }

  @Delete(':id')
  @Roles(RoleCode.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'حذف عميل' })
  remove(@Param('id') id: string) {
    return this.customersService.remove(id);
  }
}
