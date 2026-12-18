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
          changes: true,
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
            login: true,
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

  async resolveEntityNames(
    idsByField: Record<string, string[]>,
  ): Promise<Record<string, Record<string, string>>> {
    const result: Record<string, Record<string, string>> = {};

    const promises = Object.entries(idsByField).map(
      async ([fieldName, ids]) => {
        const names: Record<string, string> = {};

        if (ids.length === 0) return { fieldName, names };

        switch (fieldName) {
          case 'clientId': {
            const clients = await this.prisma.client.findMany({
              where: { id: { in: ids } },
              select: {
                id: true,
                firstName: true,
                lastName: true,
                middleName: true,
              },
            });
            for (const c of clients) {
              names[c.id] = [c.lastName, c.firstName, c.middleName]
                .filter(Boolean)
                .join(' ');
            }
            break;
          }
          case 'carId': {
            const cars = await this.prisma.car.findMany({
              where: { id: { in: ids } },
              select: { id: true, make: true, model: true, year: true },
            });
            for (const c of cars) {
              names[c.id] = `${c.make} ${c.model} ${c.year}`;
            }
            break;
          }
          case 'dealId': {
            const deals = await this.prisma.deal.findMany({
              where: { id: { in: ids } },
              select: { id: true, contractNumber: true },
            });
            for (const d of deals) {
              names[d.id] = d.contractNumber;
            }
            break;
          }
          case 'investorId': {
            const investors = await this.prisma.investor.findMany({
              where: { id: { in: ids } },
              select: {
                id: true,
                firstName: true,
                lastName: true,
                middleName: true,
              },
            });
            for (const i of investors) {
              names[i.id] = `${i.lastName} ${i.firstName} ${i.middleName}`;
            }
            break;
          }
          case 'paymentId': {
            const payments = await this.prisma.payment.findMany({
              where: { id: { in: ids } },
              select: {
                id: true,
                deal: { select: { contractNumber: true } },
                amount: true,
              },
            });
            for (const p of payments) {
              names[p.id] = `${p.deal.contractNumber} · ${String(p.amount)} ₽`;
            }
            break;
          }
        }

        return { fieldName, names };
      },
    );

    const results = await Promise.all(promises);

    for (const { fieldName, names } of results) {
      result[fieldName] = names;
    }

    return result;
  }
}
