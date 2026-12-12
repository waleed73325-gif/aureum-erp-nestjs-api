import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { EntityStatus } from '@prisma/client';
import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  MinLength,
} from 'class-validator';

export class CreateSupplierDto {
  @ApiProperty({ example: 'SUP-004' })
  @IsString()
  @IsNotEmpty({ message: 'رمز المورد مطلوب' })
  code!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty({ message: 'اسم المورد مطلوب' })
  name!: string;

  @ApiProperty()
  @IsString()
  contactPerson!: string;

  @ApiProperty()
  @IsEmail({}, { message: 'البريد الإلكتروني غير صحيح' })
  email!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty({ message: 'رقم الهاتف مطلوب' })
  phone!: string;

  @ApiProperty()
  @IsString()
  company!: string;

  @ApiProperty()
  @IsString()
  category!: string;

  @ApiProperty()
  @IsString()
  city!: string;

  @ApiPropertyOptional({ enum: EntityStatus, default: EntityStatus.Active })
  @IsOptional()
  @IsEnum(EntityStatus)
  status?: EntityStatus;
}

export class UpdateSupplierDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contactPerson?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail({}, { message: 'البريد الإلكتروني غير صحيح' })
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  company?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional({ enum: EntityStatus })
  @IsOptional()
  @IsEnum(EntityStatus)
  status?: EntityStatus;
}

export class SupplierOpeningBalanceDto {
  @ApiProperty({ example: 3000, description: 'مبلغ الرصيد الافتتاحي المعتمد للمورد' })
  @IsNumber()
  @Min(0.01, { message: 'مبلغ الرصيد الافتتاحي يجب أن يكون أكبر من الصفر' })
  amount!: number;

  @ApiProperty({ example: 'رصيد افتتاحي دائن مرحل للمورد من السنة السابقة' })
  @IsString()
  @MinLength(5, { message: 'يرجى كتابة سبب واضح للرصيد الافتتاحي (5 أحرف على الأقل)' })
  reason!: string;

  @ApiPropertyOptional({ example: 'SOB-2026-001' })
  @IsOptional()
  @IsString()
  reference?: string;
}
