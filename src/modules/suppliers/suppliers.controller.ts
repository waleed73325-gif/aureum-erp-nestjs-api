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
import { CreateSupplierDto, UpdateSupplierDto } from './dto/supplier.dto';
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
  @ApiOperation({ summary: 'إضافة مورد جديد' })
  create(@Body() dto: CreateSupplierDto) {
    return this.suppliersService.create(dto);
  }

  @Patch(':id')
  @Roles(RoleCode.ADMIN, RoleCode.WAREHOUSE)
  @ApiOperation({ summary: 'تحديث بيانات المورد' })
  update(@Param('id') id: string, @Body() dto: UpdateSupplierDto) {
    return this.suppliersService.update(id, dto);
  }

  @Delete(':id')
  @Roles(RoleCode.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'حذف مورد' })
  remove(@Param('id') id: string) {
    return this.suppliersService.remove(id);
  }
}
