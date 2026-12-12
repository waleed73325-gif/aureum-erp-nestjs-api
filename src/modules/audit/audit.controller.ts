import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RoleCode } from '@prisma/client';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuditService } from './audit.service';

@ApiTags('Audit')
@ApiBearerAuth()
@Controller('audit')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @Roles(RoleCode.ADMIN, RoleCode.ACCOUNTANT)
  @ApiOperation({ summary: 'عرض سجل المراقبة والعمليات الحساسة' })
  findRecent(@Query('limit') limit?: string) {
    const parsed = Math.min(200, Math.max(1, Number.parseInt(limit || '100', 10) || 100));
    return this.auditService.findRecent(parsed);
  }
}
