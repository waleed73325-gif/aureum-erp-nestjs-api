import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { EntityStatus } from '@prisma/client';
import { IsEnum, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class CreateProductDto {
  @ApiProperty({ example: 'PRD-1006' })
  @IsString()
  @IsNotEmpty({ message: 'رمز الصنف (SKU) مطلوب' })
  sku!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty({ message: 'اسم الصنف مطلوب' })
  name!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty({ message: 'التصنيف مطلوب' })
  categoryId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  categoryName?: string;

  @ApiProperty({ example: 'قطعة' })
  @IsString()
  @IsNotEmpty({ message: 'وحدة القياس مطلوبة' })
  unit!: string;

  @ApiProperty({ example: 100 })
  @IsNumber()
  @Min(0, { message: 'سعر التكلفة يجب ألا يكون سالباً' })
  costPrice!: number;

  @ApiProperty({ example: 150 })
  @IsNumber()
  @Min(0, { message: 'سعر البيع يجب ألا يكون سالباً' })
  sellingPrice!: number;

  @ApiProperty({ example: 25 })
  @IsInt()
  @Min(0, { message: 'الكمية بالمخزون يجب ألا تكون سالبة' })
  stock!: number;

  @ApiProperty({ example: 5 })
  @IsInt()
  @Min(0, { message: 'حد الطلب يجب ألا يكون سالباً' })
  minStock!: number;

  @ApiPropertyOptional({ enum: EntityStatus, default: EntityStatus.Active })
  @IsOptional()
  @IsEnum(EntityStatus)
  status?: EntityStatus;
}

export class UpdateProductDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sku?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  categoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  categoryName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  unit?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  costPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  sellingPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  stock?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  minStock?: number;

  @ApiPropertyOptional({ enum: EntityStatus })
  @IsOptional()
  @IsEnum(EntityStatus)
  status?: EntityStatus;
}
