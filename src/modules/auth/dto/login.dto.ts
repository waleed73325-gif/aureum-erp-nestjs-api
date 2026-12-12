import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'admin' })
  @IsString({ message: 'اسم المستخدم مطلوب' })
  @IsNotEmpty({ message: 'اسم المستخدم لا يمكن أن يكون فارغاً' })
  username!: string;

  @ApiProperty({ example: '123456' })
  @IsString({ message: 'كلمة المرور مطلوبة' })
  @MinLength(4, { message: 'كلمة المرور يجب أن تكون 4 أحرف على الأقل' })
  password!: string;
}
