import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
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
  @ApiProperty({ description: 'معرف الصنف في قاعدة البيانات (يُؤخذ سعر البيع من الخادم حصراً)' })
  @IsString()
  @IsNotEmpty({ message: 'معرف الصنف مطلوب' })
  productId!: string;

  @ApiProperty({ example: 2 })
  @IsInt()
  @Min(1, { message: 'الكمية يجب أن تكون 1 على الأقل' })
  quantity!: number;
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

  @ApiProperty({ example: '2026-12-12' })
  @IsString()
  @IsNotEmpty({ message: 'تاريخ الفاتورة مطلوب' })
  date!: string;

  @ApiProperty({ example: '2026-12-27' })
  @IsString()
  @IsNotEmpty({ message: 'تاريخ الاستحقاق مطلوب' })
  dueDate!: string;

  @ApiProperty({ type: [CreateInvoiceItemDto] })
  @IsArray()
  @ArrayMinSize(1, { message: 'يجب إضافة صنف واحد على الأقل للفاتورة' })
  @ValidateNested({ each: true })
  @Type(() => CreateInvoiceItemDto)
  items!: CreateInvoiceItemDto[];

  @ApiPropertyOptional({
    default: 0,
    description: 'قيمة الخصم المطلوبة (تخضع لسياسة الحد الأقصى حسب صلاحية الدور)',
  })
  @IsOptional()
  @IsNumber()
  @Min(0, { message: 'قيمة الخصم يجب ألا تكون سالبة' })
  discount?: number;

  @ApiPropertyOptional({ description: 'سبب الخصم (إلزامي عند منح خصم)' })
  @IsOptional()
  @IsString()
  discountReason?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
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
