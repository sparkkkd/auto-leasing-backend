import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';

import { UserRole } from '@prisma/client';

import { Roles } from 'src/auth/decorators';
import { RolesGuard } from 'src/auth/guards/roles.guard';

import { AuditLogService } from './audit-log.service';
import { FindAllAuditLogsDto } from './dto';

@Controller('audit-logs')
@UseGuards(RolesGuard)
export class AuditLogController {
  constructor(private readonly auditLogService: AuditLogService) {}

  @Get()
  @Roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.VIEWER)
  findAll(@Query() query: FindAllAuditLogsDto) {
    return this.auditLogService.findAll(query);
  }

  @Get('recent')
  @Roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.VIEWER)
  getRecent(@Query('limit') limit?: string) {
    const limitNum = limit ? parseInt(limit, 10) : 10;
    return this.auditLogService.getRecent(limitNum);
  }

  @Get(':id')
  @Roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.VIEWER)
  findOne(@Param('id') id: string) {
    return this.auditLogService.findOne(id);
  }
}
