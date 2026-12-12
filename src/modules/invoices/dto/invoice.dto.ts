import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { InvoiceStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { VALID_PAYMENT_METHODS } from '../../../common/constants/roles.constant';

export class CreateInvoiceItemDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  productId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  productName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sku?: string;

  @ApiProperty({ example: 2 })
  @IsInt()
  @Min(1, { message: 'الكمية يجب أن تكون 1 على الأقل' })
  quantity!: number;

  @ApiProperty({ example: 3850 })
  @IsNumber()
  @Min(0)
  unitPrice!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  total?: number;
}

export class CreateInvoiceDto {
  @ApiProperty({ example: 'INV-2026-005' })
  @IsString()
  @IsNotEmpty({ message: 'رقم الفاتورة مطلوب' })
  invoiceNumber!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty({ message: 'العميل مطلوب' })
  customerId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customerName?: string;

  @ApiProperty({ example: '2026-12-12' })
  @IsString()
  @IsNotEmpty()
  date!: string;

  @ApiProperty({ example: '2026-12-27' })
  @IsString()
  @IsNotEmpty()
  dueDate!: string;

  @ApiProperty({ type: [CreateInvoiceItemDto] })
  @IsArray()
  @ArrayMinSize(1, { message: 'يجب إضافة صنف واحد على الأقل للفاتورة' })
  @ValidateNested({ each: true })
  @Type(() => CreateInvoiceItemDto)
  items!: CreateInvoiceItemDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  subtotal?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  discount?: number;

  @ApiPropertyOptional({ default: 15 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  taxRate?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  taxAmount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  totalAmount?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  paidAmount?: number;

  @ApiPropertyOptional({ enum: InvoiceStatus })
  @IsOptional()
  @IsEnum(InvoiceStatus)
  status?: InvoiceStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ enum: VALID_PAYMENT_METHODS, default: 'تحويل بنكي' })
  @IsOptional()
  @IsString()
  @IsIn([...VALID_PAYMENT_METHODS], { message: 'طريقة الدفع غير مدعومة' })
  paymentMethod?: string;
}

export class RecordInvoicePaymentDto {
  @ApiProperty({ example: 1000 })
  @IsNumber()
  @Min(0.01, { message: 'مبلغ الدفعة يجب أن يكون أكبر من الصفر' })
  amount!: number;

  @ApiProperty({ enum: VALID_PAYMENT_METHODS, example: 'تحويل بنكي' })
  @IsString()
  @IsIn([...VALID_PAYMENT_METHODS], { message: 'طريقة الدفع غير مدعومة' })
  paymentMethod!: string;
}
