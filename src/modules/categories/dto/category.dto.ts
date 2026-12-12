import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class CreateCategoryDto {
  @ApiProperty({ example: 'ملحقات شبكات' })
  @IsString()
  @IsNotEmpty({ message: 'اسم التصنيف مطلوب' })
  name!: string;

  @ApiProperty({ example: 'كابلات وموزعات شبكة احترافية' })
  @IsString()
  description!: string;
}
