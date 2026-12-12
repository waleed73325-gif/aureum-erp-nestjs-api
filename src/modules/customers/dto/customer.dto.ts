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

export class CreateCustomerDto {
  @ApiProperty({ example: 'CUS-005' })
  @IsString()
  @IsNotEmpty({ message: 'رمز العميل مطلوب' })
  code!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty({ message: 'اسم العميل مطلوب' })
  name!: string;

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
  city!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  taxNumber?: string;

  @ApiPropertyOptional({ enum: EntityStatus, default: EntityStatus.Active })
  @IsOptional()
  @IsEnum(EntityStatus)
  status?: EntityStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  createdAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateCustomerDto {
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
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  taxNumber?: string;

  @ApiPropertyOptional({ enum: EntityStatus })
  @IsOptional()
  @IsEnum(EntityStatus)
  status?: EntityStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class OpeningBalanceDto {
  @ApiProperty({ example: 2500, description: 'مبلغ الرصيد الافتتاحي المعتمد' })
  @IsNumber()
  @Min(0.01, { message: 'مبلغ الرصيد الافتتاحي يجب أن يكون أكبر من الصفر' })
  amount!: number;

  @ApiProperty({ example: 'ترحيل رصيد افتتاحي من السنة المالية 2025' })
  @IsString()
  @MinLength(5, { message: 'يرجى كتابة سبب واضح للرصيد الافتتاحي (5 أحرف على الأقل)' })
  reason!: string;

  @ApiPropertyOptional({ example: 'OB-2026-001' })
  @IsOptional()
  @IsString()
  reference?: string;
}
