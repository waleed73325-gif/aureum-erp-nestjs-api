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
import { CreateEmployeeDto, PaySalaryDto, UpdateEmployeeDto } from './dto/employee.dto';
import { EmployeesService } from './employees.service';

@ApiTags('Employees')
@ApiBearerAuth()
@Controller('employees')
export class EmployeesController {
  constructor(private readonly employeesService: EmployeesService) {}

  @Get()
  @Roles(RoleCode.ADMIN, RoleCode.ACCOUNTANT)
  @ApiOperation({ summary: 'قائمة الموظفين والرواتب' })
  findAll() {
    return this.employeesService.findAll();
  }

  @Post()
  @Roles(RoleCode.ADMIN)
  @ApiOperation({ summary: 'تسجيل موظف جديد' })
  create(@Body() dto: CreateEmployeeDto) {
    return this.employeesService.create(dto);
  }

  @Patch(':id')
  @Roles(RoleCode.ADMIN)
  @ApiOperation({ summary: 'تحديث بيانات الموظف' })
  update(@Param('id') id: string, @Body() dto: UpdateEmployeeDto) {
    return this.employeesService.update(id, dto);
  }

  @Post(':id/pay-salary')
  @Roles(RoleCode.ADMIN, RoleCode.ACCOUNTANT)
  @ApiOperation({ summary: 'صرف راتب موظف وقيده في الخزينة' })
  paySalary(
    @Param('id') id: string,
    @Body() dto: PaySalaryDto,
    @CurrentUser() actor: AuthUserPayload,
  ) {
    return this.employeesService.paySalary(id, dto, actor);
  }

  @Delete(':id')
  @Roles(RoleCode.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'حذف سجل موظف' })
  remove(@Param('id') id: string) {
    return this.employeesService.remove(id);
  }
}
