import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TransactionType } from '@prisma/client';
import { IsEnum, IsIn, IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { VALID_PAYMENT_METHODS } from '../../../common/constants/roles.constant';

export class CreateTransactionDto {
  @ApiPropertyOptional({ example: 'VCH-2026-105' })
  @IsOptional()
  @IsString()
  voucherNumber?: string;

  @ApiProperty({ enum: TransactionType })
  @IsEnum(TransactionType)
  type!: TransactionType;

  @ApiProperty({ example: 'مصروفات إدارية وعمومية' })
  @IsString()
  @IsNotEmpty({ message: 'تصنيف الحركة المالية مطلوب' })
  category!: string;

  @ApiProperty({ example: 1500 })
  @IsNumber()
  @Min(0.01, { message: 'المبلغ يجب أن يكون أكبر من الصفر' })
  amount!: number;

  @ApiProperty({ example: '2026-12-12' })
  @IsString()
  @IsNotEmpty({ message: 'التاريخ مطلوب' })
  date!: string;

  @ApiProperty({ enum: VALID_PAYMENT_METHODS, example: 'تحويل بنكي' })
  @IsString()
  @IsIn([...VALID_PAYMENT_METHODS], { message: 'طريقة الدفع غير مدعومة' })
  paymentMethod!: string;

  @ApiProperty({ example: 'شركة الخدمات' })
  @IsString()
  @IsNotEmpty({ message: 'اسم الطرف المستفيد أو الدافع مطلوب' })
  partyName!: string;

  @ApiPropertyOptional({ example: 'REF-100' })
  @IsOptional()
  @IsString()
  reference?: string;

  @ApiProperty({ example: 'سداد مصروف تشغيل' })
  @IsString()
  @IsNotEmpty({ message: 'البيان مطلوب' })
  description!: string;
}
