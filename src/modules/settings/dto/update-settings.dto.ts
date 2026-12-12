import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNumber, IsString, Max, Min } from 'class-validator';

export class UpdateSettingsDto {
  @ApiProperty()
  @IsString()
  companyName!: string;

  @ApiProperty()
  @IsString()
  companyTagline!: string;

  @ApiProperty()
  @IsString()
  taxNumber!: string;

  @ApiProperty()
  @IsString()
  crNumber!: string;

  @ApiProperty()
  @IsString()
  currency!: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(100)
  vatRate!: number;

  @ApiProperty()
  @IsString()
  phone!: string;

  @ApiProperty()
  @IsEmail({}, { message: 'البريد الإلكتروني غير صحيح' })
  email!: string;

  @ApiProperty()
  @IsString()
  address!: string;

  @ApiProperty()
  @IsString()
  invoicePrefix!: string;

  @ApiProperty()
  @IsString()
  purchasePrefix!: string;
}
