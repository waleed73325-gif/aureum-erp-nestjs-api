import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'admin' })
  @IsString({ message: 'اسم المستخدم مطلوب' })
  @IsNotEmpty({ message: 'اسم المستخدم لا يمكن أن يكون فارغاً' })
  username!: string;

  @ApiProperty({ example: 'StrongPass#2026' })
  @IsString({ message: 'كلمة المرور مطلوبة' })
  @MinLength(4, { message: 'كلمة المرور غير صالحة' })
  password!: string;
}

export class ChangePasswordDto {
  @ApiProperty({ description: 'كلمة المرور الحالية' })
  @IsString({ message: 'كلمة المرور الحالية مطلوبة' })
  @IsNotEmpty({ message: 'كلمة المرور الحالية مطلوبة' })
  currentPassword!: string;

  @ApiProperty({ description: 'كلمة المرور الجديدة (8 أحرف على الأقل)' })
  @IsString({ message: 'كلمة المرور الجديدة مطلوبة' })
  @MinLength(8, { message: 'كلمة المرور الجديدة يجب أن تكون 8 أحرف على الأقل' })
  newPassword!: string;
}
