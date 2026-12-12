import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RoleCode } from '@prisma/client';
import { Roles } from '../../common/decorators/roles.decorator';
import { CategoriesService } from './categories.service';
import { CreateCategoryDto } from './dto/category.dto';

@ApiTags('Categories')
@ApiBearerAuth()
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) { }

  @Get()
  @Roles(RoleCode.ADMIN, RoleCode.WAREHOUSE, RoleCode.SALES, RoleCode.ACCOUNTANT)
  @ApiOperation({ summary: 'قائمة التصنيفات المخزنية' })
  findAll() {
    return this.categoriesService.findAll();
  }

  @Post()
  @Roles(RoleCode.ADMIN, RoleCode.WAREHOUSE)
  @ApiOperation({ summary: 'إضافة تصنيف مخزني جديد' })
  create(@Body() dto: CreateCategoryDto) {
    return this.categoriesService.create(dto);
  }

  @Delete(':id')
  @Roles(RoleCode.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'حذف تصنيف مخزني' })
  remove(@Param('id') id: string) {
    return this.categoriesService.remove(id);
  }
}
