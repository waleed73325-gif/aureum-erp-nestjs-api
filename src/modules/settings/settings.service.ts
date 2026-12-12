import { Injectable } from '@nestjs/common';
import { AuthUserPayload } from '../../common/decorators/current-user.decorator';
import { toArabicRole } from '../../common/constants/roles.constant';
import { toMoney } from '../../common/utils/number.util';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { UpdateSettingsDto } from './dto/update-settings.dto';

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async getSettings() {
    const settings = await this.prisma.companySettings.upsert({
      where: { id: 1 },
      update: {},
      create: {
        id: 1,
        companyName: 'مجموعة أوريوم التجارية',
        companyTagline: 'حلول الأعمال والتوريدات المتكاملة',
        taxNumber: '310485920100003',
        crNumber: '1010849320',
        currency: 'ر.س',
        vatRate: 15,
        phone: '920014580',
        email: 'info@aureum-erp.com',
        address: 'الرياض - طريق الملك فهد - برج الأعمال الذهبي',
        invoicePrefix: 'INV-2026-',
        purchasePrefix: 'PO-2026-',
      },
    });

    return {
      ...settings,
      vatRate: toMoney(settings.vatRate),
    };
  }

  async updateSettings(dto: UpdateSettingsDto, actor: AuthUserPayload) {
    const updated = await this.prisma.companySettings.upsert({
      where: { id: 1 },
      update: { ...dto },
      create: { id: 1, ...dto },
    });

    await this.auditService.log({
      userId: actor.userId,
      username: actor.username,
      role: toArabicRole(actor.role),
      action: 'UPDATE',
      entity: 'CompanySettings',
      entityId: '1',
      details: `تحديث إعدادات المنشأة (${updated.companyName})`,
    });

    return {
      ...updated,
      vatRate: toMoney(updated.vatRate),
    };
  }
}
