import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, AuditAction, EntityType } from '@prisma/client';
import { FindAllAuditLogsDto } from './dto';
import { PrismaService } from 'prisma/prisma.service';
import { AuditListReponse, AuditResponse, RecentAuditReponse } from './types';
import { PaginatedResponse } from 'src/common/types/paginated-response.type';

@Injectable()
export class AuditLogService {
  constructor(private prisma: PrismaService) {}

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

    if (userId) {
      where.userId = userId;
    }

    if (entityId) {
      where.entityId = entityId;
    }

    if (entityType) {
      where.entityType = entityType;
    }

    if (action) {
      where.action = action;
    }

    if (dateFrom || dateTo) {
      where.createdAt = {};
      if (dateFrom) {
        where.createdAt.gte = new Date(dateFrom);
      }
      if (dateTo) {
        where.createdAt.lte = new Date(dateTo);
      }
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
          changes: true,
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
    const auditLog = await this.prisma.auditLog.findUnique({
      where: { id },
      select: {
        id: true,
        action: true,
        entityType: true,
        entityId: true,
        changes: true,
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

    if (!auditLog) {
      throw new NotFoundException('Запись в журнале не найдена');
    }

    return auditLog;
  }

  async create(data: {
    userId: string;
    action: AuditAction;
    entityType: EntityType;
    entityId: string;
    changes?: Prisma.InputJsonValue;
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
        ipAddress: data.ipAddress,
        userAgent: data.userAgent,
      },
    });
  }

  async getRecent(limit = 10): Promise<RecentAuditReponse[]> {
    const logs = await this.prisma.auditLog.findMany({
      take: limit,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        action: true,
        entityType: true,
        changes: true,
        createdAt: true,
        user: {
          select: {
            name: true,
          },
        },
      },
    });

    return logs.map((log) => ({
      id: log.id,
      action: log.action,
      entityType: log.entityType,
      entityInfo: this.extractEntityInfo(log.entityType, log.changes),
      userName: log.user.name,
      createdAt: log.createdAt,
    }));
  }

  private extractEntityInfo(
    entityType: EntityType,
    changes: Prisma.JsonValue,
  ): Record<string, string> | null {
    const wrapper = changes as Record<string, Record<string, unknown>> | null;
    const data = wrapper?.created || wrapper?.updated;
    if (!data) return null;

    switch (entityType) {
      case 'DEAL': {
        const contractNumber = data.contractNumber as string | undefined;
        return contractNumber ? { contractNumber } : null;
      }
      case 'CAR': {
        const make = data.make as string | undefined;
        const model = data.model as string | undefined;
        if (!make && !model) return null;
        return { make: make ?? '', model: model ?? '' };
      }
      case 'CLIENT': {
        const firstName = data.firstName as string | undefined;
        const lastName = data.lastName as string | undefined;
        if (!firstName && !lastName) return null;
        return { firstName: firstName ?? '', lastName: lastName ?? '' };
      }
      case 'INVESTOR': {
        const name = data.name as string | undefined;
        return name ? { name } : null;
      }
      case 'PAYMENT': {
        const amount = data.amount;
        if (amount == null) return null;
        return { amount: Number(amount).toString() };
      }
      case 'DOCUMENT': {
        const originalName = data.originalName as string | undefined;
        return originalName ? { originalName } : null;
      }
      case 'EXPENSE': {
        const amount = data.amount;
        if (amount == null) return null;
        return { amount: Number(amount).toString() };
      }
      default:
        return null;
    }
  }
}
