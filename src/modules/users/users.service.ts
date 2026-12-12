import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { EntityStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { toArabicRole, toRoleCode } from '../../common/constants/roles.constant';
import { AuthUserPayload } from '../../common/decorators/current-user.decorator';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { mapSafeUser } from '../auth/auth.service';
import { CreateUserDto, UpdateUserDto } from './dto/user.dto';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async findAll() {
    const users = await this.prisma.user.findMany({
      orderBy: { createdAt: 'asc' },
    });
    return users.map(mapSafeUser);
  }

  async create(dto: CreateUserDto, actor: AuthUserPayload) {
    const roleCode = toRoleCode(dto.role);
    if (!roleCode) {
      throw new BadRequestException('الدور الوظيفي المحدد غير صالح.');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const created = await this.prisma.user.create({
      data: {
        username: dto.username.trim().toLowerCase(),
        passwordHash,
        fullName: dto.fullName.trim(),
        role: roleCode,
        email: dto.email.trim(),
        phone: dto.phone.trim(),
        status: dto.status ?? EntityStatus.Active,
        mustChangePassword: true,
      },
    });

    await this.auditService.log({
      userId: actor.userId,
      username: actor.username,
      role: toArabicRole(actor.role),
      action: 'CREATE',
      entity: 'User',
      entityId: created.id,
      details: `إضافة مستخدم جديد (${created.username}) بصلاحية ${toArabicRole(created.role)}`,
    });

    return mapSafeUser(created);
  }

  async update(id: string, dto: UpdateUserDto, actor: AuthUserPayload) {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('المستخدم المطلوب غير موجود.');
    }

    let roleCode = existing.role;
    if (dto.role !== undefined) {
      const mapped = toRoleCode(dto.role);
      if (!mapped) {
        throw new BadRequestException('الدور الوظيفي المحدد غير صالح.');
      }
      roleCode = mapped;
    }

    const trimmedPassword = dto.password?.trim();
    if (trimmedPassword && trimmedPassword.length < 8) {
      throw new BadRequestException('كلمة المرور الجديدة يجب أن تكون 8 أحرف على الأقل.');
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        ...(dto.username !== undefined ? { username: dto.username.trim().toLowerCase() } : {}),
        ...(dto.fullName !== undefined ? { fullName: dto.fullName.trim() } : {}),
        ...(dto.role !== undefined ? { role: roleCode } : {}),
        ...(dto.email !== undefined ? { email: dto.email.trim() } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(trimmedPassword
          ? { passwordHash: await bcrypt.hash(trimmedPassword, 12), mustChangePassword: true }
          : {}),
      },
    });

    await this.auditService.log({
      userId: actor.userId,
      username: actor.username,
      role: toArabicRole(actor.role),
      action: 'UPDATE',
      entity: 'User',
      entityId: updated.id,
      details: `تعديل بيانات المستخدم (${updated.username})`,
    });

    return mapSafeUser(updated);
  }

  async remove(id: string, actor: AuthUserPayload): Promise<void> {
    if (id === actor.userId) {
      throw new BadRequestException('لا يمكنك حذف حساب المستخدم المسجل دخوله حالياً.');
    }

    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('المستخدم المطلوب غير موجود.');
    }

    await this.prisma.user.delete({ where: { id } });

    await this.auditService.log({
      userId: actor.userId,
      username: actor.username,
      role: toArabicRole(actor.role),
      action: 'DELETE',
      entity: 'User',
      entityId: id,
      details: `حذف حساب المستخدم (${existing.username})`,
    });
  }
}
