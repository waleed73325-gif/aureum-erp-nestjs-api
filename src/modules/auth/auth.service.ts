import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { EntityStatus, User } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { toArabicRole } from '../../common/constants/roles.constant';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ChangePasswordDto, LoginDto } from './dto/login.dto';

export function mapSafeUser(user: User) {
  return {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    role: toArabicRole(user.role),
    email: user.email,
    phone: user.phone,
    status: user.status,
    mustChangePassword: user.mustChangePassword,
  };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly auditService: AuditService,
  ) {}

  async login(dto: LoginDto) {
    const username = dto.username.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { username },
    });

    if (!user) {
      throw new UnauthorizedException('اسم المستخدم أو كلمة المرور غير صحيحة.');
    }

    const passwordMatched = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordMatched) {
      throw new UnauthorizedException('اسم المستخدم أو كلمة المرور غير صحيحة.');
    }

    if (user.status !== EntityStatus.Active) {
      throw new UnauthorizedException('هذا الحساب موقوف حالياً، راجع مدير النظام.');
    }

    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      username: user.username,
      role: user.role,
    });

    await this.auditService.log({
      userId: user.id,
      username: user.username,
      role: toArabicRole(user.role),
      action: 'LOGIN',
      entity: 'Auth',
      entityId: user.id,
      details: `تسجيل دخول ناجح للمستخدم ${user.fullName}${user.mustChangePassword ? ' (بانتظار تغيير كلمة المرور)' : ''}`,
    });

    return {
      accessToken,
      user: mapSafeUser(user),
    };
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.status !== EntityStatus.Active) {
      throw new UnauthorizedException('الحساب غير نشط أو غير موجود.');
    }

    const currentMatches = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!currentMatches) {
      throw new BadRequestException('كلمة المرور الحالية غير صحيحة.');
    }

    if (dto.newPassword === dto.currentPassword) {
      throw new BadRequestException('كلمة المرور الجديدة يجب أن تختلف عن كلمة المرور الحالية.');
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, 12);
    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        mustChangePassword: false,
      },
    });

    await this.auditService.log({
      userId: user.id,
      username: user.username,
      role: toArabicRole(user.role),
      action: 'CHANGE_PASSWORD',
      entity: 'Auth',
      entityId: user.id,
      details: `قام المستخدم ${user.username} بتحديث كلمة المرور بنجاح`,
    });

    return {
      message: 'تم تغيير كلمة المرور بنجاح.',
      user: mapSafeUser(updated),
    };
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new UnauthorizedException('المستخدم غير موجود.');
    }

    return mapSafeUser(user);
  }
}
