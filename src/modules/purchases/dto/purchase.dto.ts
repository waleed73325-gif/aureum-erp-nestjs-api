import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PurchaseStatus } from '@prisma/client';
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

export class CreatePurchaseItemDto {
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

  @ApiProperty({ example: 5 })
  @IsInt()
  @Min(1, { message: 'الكمية يجب أن تكون 1 على الأقل' })
  quantity!: number;

  @ApiProperty({ example: 2450 })
  @IsNumber()
  @Min(0)
  unitCost!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  total?: number;
}

export class CreatePurchaseDto {
  @ApiProperty({ example: 'PO-2026-003' })
  @IsString()
  @IsNotEmpty({ message: 'رقم أمر الشراء مطلوب' })
  purchaseNumber!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty({ message: 'المورد مطلوب' })
  supplierId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  supplierName?: string;

  @ApiProperty({ example: '2026-12-12' })
  @IsString()
  @IsNotEmpty()
  date!: string;

  @ApiProperty({ type: [CreatePurchaseItemDto] })
  @IsArray()
  @ArrayMinSize(1, { message: 'يجب إضافة صنف واحد على الأقل لأمر الشراء' })
  @ValidateNested({ each: true })
  @Type(() => CreatePurchaseItemDto)
  items!: CreatePurchaseItemDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  subtotal?: number;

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

  @ApiPropertyOptional({ enum: PurchaseStatus, default: PurchaseStatus.Pending })
  @IsOptional()
  @IsEnum(PurchaseStatus)
  status?: PurchaseStatus;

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
