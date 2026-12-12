import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RoleCode } from '@prisma/client';
import { AuthUserPayload, CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UpdateSettingsDto } from './dto/update-settings.dto';
import { SettingsService } from './settings.service';

@ApiTags('Settings')
@ApiBearerAuth()
@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  @ApiOperation({ summary: 'استعراض إعدادات الشركة والضريبة' })
  getSettings() {
    return this.settingsService.getSettings();
  }

  @Put()
  @Roles(RoleCode.ADMIN)
  @ApiOperation({ summary: 'تحديث إعدادات الشركة والضريبة' })
  updateSettings(@Body() dto: UpdateSettingsDto, @CurrentUser() actor: AuthUserPayload) {
    return this.settingsService.updateSettings(dto, actor);
  }
}
