import { Injectable, NotFoundException } from '@nestjs/common';
import { AuditAction, EntityType, Prisma } from '@prisma/client';

import { PrismaService } from 'prisma/prisma.service';

import type {
  AuditListReponse,
  AuditResponse,
  RecentAuditReponse,
} from './types';
import type { PaginatedResponse } from 'src/common/types/paginated-response.type';
import { FindAllAuditLogsDto } from './dto';

@Injectable()
export class AuditLogService {
  constructor(private prisma: PrismaService) {}

  /**
   * Список записей журнала с фильтрами и пагинацией.
   * Возвращает summary для быстрого отображения в UI.
   */
  async findAll(
    query: FindAllAuditLogsDto,
  ): Promise<PaginatedResponse<AuditListReponse>> {
    const {
      userId,
      entityId,
      entityType,
      action,
      dateFrom,
      dateTo,
      page = 1,
      limit = 50,
    } = query;
    const skip = (page - 1) * limit;

    const where: Prisma.AuditLogWhereInput = {};

    if (userId) where.userId = userId;
    if (entityId) where.entityId = entityId;
    if (entityType) where.entityType = entityType;
    if (action) where.action = action;

    if (dateFrom || dateTo) {
      where.createdAt = {};
      if (dateFrom) where.createdAt.gte = new Date(dateFrom);
      if (dateTo) where.createdAt.lte = new Date(dateTo);
    }

    const [logs, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          action: true,
          entityType: true,
          entityId: true,
          summary: true,
          user: {
            select: {
              name: true,
              role: true,
            },
          },
          createdAt: true,
        },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      data: logs,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(id: string): Promise<AuditResponse> {
    const log = await this.prisma.auditLog.findUnique({
      where: { id },
      select: {
        id: true,
        action: true,
        entityType: true,
        entityId: true,
        changes: true,
        summary: true,
        previousState: true,
        user: {
          select: {
            id: true,
            name: true,
            role: true,
            email: true,
            isActive: true,
          },
        },
        ipAddress: true,
        userAgent: true,
        createdAt: true,
      },
    });

    if (!log) {
      throw new NotFoundException('Запись в журнале не найдена');
    }

    return log;
  }

  async getRecent(limit = 10): Promise<RecentAuditReponse[]> {
    const logs = await this.prisma.auditLog.findMany({
      take: limit,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        action: true,
        entityType: true,
        summary: true,
        user: {
          select: { name: true },
        },
        createdAt: true,
      },
    });

    return logs.map((log) => ({
      id: log.id,
      action: log.action,
      entityType: log.entityType,
      summary: (log.summary as Record<string, string>) ?? null,
      userName: log.user.name,
      createdAt: log.createdAt,
    }));
  }

  async create(data: {
    userId: string;
    action: AuditAction;
    entityType: EntityType;
    entityId: string;
    changes?: Prisma.InputJsonValue;
    summary?: Record<string, string> | null;
    previousState?: Record<string, string> | null;
    ipAddress?: string;
    userAgent?: string;
  }) {
    return this.prisma.auditLog.create({
      data: {
        userId: data.userId,
        action: data.action,
        entityType: data.entityType,
        entityId: data.entityId,
        changes: data.changes ?? {},
        summary: data.summary ?? Prisma.JsonNull,
        previousState: data.previousState ?? Prisma.JsonNull,
        ipAddress: data.ipAddress,
        userAgent: data.userAgent,
      },
    });
  }
}
