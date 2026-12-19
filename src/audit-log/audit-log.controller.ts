import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';

import { UserRole } from '@prisma/client';

import { Roles } from 'src/auth/decorators';
import { RolesGuard } from 'src/auth/guards/roles.guard';

import { AuditLogService } from './audit-log.service';
import { GetAuditLogsDto } from './dto/get-audit-logs.dto';

@Controller('audit-logs')
@UseGuards(RolesGuard)
export class AuditLogController {
  constructor(private readonly auditLogService: AuditLogService) {}

  @Get()
  @Roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.VIEWER)
  async findAll(@Query() query: GetAuditLogsDto) {
    return this.auditLogService.findAll(query);
  }

  @Get(':id')
  @Roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.VIEWER)
  async findOne(@Param('id') id: string) {
    return this.auditLogService.findOne(id);
  }

  @Get('recent')
  @Roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.VIEWER)
  async getRecent(@Query('limit') limit?: string) {
    const limitNum = limit ? parseInt(limit, 10) : 10;

    if (isNaN(limitNum) || limitNum < 1 || limitNum > 50) {
      throw new BadRequestException(
        'Параметр limit должен быть числом от 1 до 50',
      );
    }

    return this.auditLogService.getRecent(limitNum);
  }

  @Post('resolve-entities')
  @Roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.VIEWER)
  async resolveEntityNames(
    @Body() body: { idsByField: Record<string, string[]> },
  ) {
    return this.auditLogService.resolveEntityNames(body.idsByField);
  }
}
