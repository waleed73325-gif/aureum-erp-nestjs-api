import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { EmployeeStatus } from '@prisma/client';
import {
  IsEmail,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { VALID_PAYMENT_METHODS } from '../../../common/constants/roles.constant';

export class CreateEmployeeDto {
  @ApiProperty({ example: 'EMP-005' })
  @IsString()
  @IsNotEmpty({ message: 'الرمز الوظيفي مطلوب' })
  employeeCode!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty({ message: 'اسم الموظف مطلوب' })
  name!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty({ message: 'القسم مطلوب' })
  department!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty({ message: 'المسمى الوظيفي مطلوب' })
  position!: string;

  @ApiProperty()
  @IsString()
  phone!: string;

  @ApiProperty()
  @IsEmail({}, { message: 'البريد الإلكتروني غير صحيح' })
  email!: string;

  @ApiProperty({ example: 7500 })
  @IsNumber()
  @Min(0)
  salary!: number;

  @ApiProperty({ example: '2026-01-01' })
  @IsString()
  joinDate!: string;

  @ApiPropertyOptional({ enum: EmployeeStatus, default: EmployeeStatus.Active })
  @IsOptional()
  @IsEnum(EmployeeStatus)
  status?: EmployeeStatus;
}

export class UpdateEmployeeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  employeeCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  department?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  position?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail({}, { message: 'البريد الإلكتروني غير صحيح' })
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  salary?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  joinDate?: string;

  @ApiPropertyOptional({ enum: EmployeeStatus })
  @IsOptional()
  @IsEnum(EmployeeStatus)
  status?: EmployeeStatus;
}

export class PaySalaryDto {
  @ApiPropertyOptional({ enum: VALID_PAYMENT_METHODS, default: 'تحويل بنكي' })
  @IsOptional()
  @IsString()
  @IsIn([...VALID_PAYMENT_METHODS])
  paymentMethod?: string;
}
