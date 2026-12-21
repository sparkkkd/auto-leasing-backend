import { Injectable, NotFoundException } from '@nestjs/common';
import { AuditAction, EntityType, Prisma } from '@prisma/client';
import { PrismaService } from 'prisma/prisma.service';
import { GetAuditLogsDto } from './dto/get-audit-logs.dto';

export interface AuditLogParams {
  userId?: string;
  action: AuditAction;
  entityType: EntityType;
  entityId: string;
  changes: Record<string, unknown>;
  summary?: Record<string, string> | null;
  previousState?: Record<string, unknown> | null;
  ipAddress?: string;
  userAgent?: string;
}

@Injectable()
export class AuditLogService {
  constructor(private prisma: PrismaService) {}

  async findAll(query: GetAuditLogsDto) {
    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const where: Prisma.AuditLogWhereInput = {};

    if (query.entityType) where.entityType = query.entityType;
    if (query.entityId) where.entityId = query.entityId;
    if (query.action) where.action = query.action;
    if (query.userId) where.userId = query.userId;

    if (query.dateFrom || query.dateTo) {
      where.createdAt = {};
      if (query.dateFrom) {
        const from = new Date(query.dateFrom);
        if (!isNaN(from.getTime())) where.createdAt.gte = from;
      }
      if (query.dateTo) {
        const to = new Date(query.dateTo);
        if (!isNaN(to.getTime())) where.createdAt.lte = to;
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
          entityId: true,
          summary: true,
          createdAt: true,
          user: {
            select: {
              id: true,
              login: true,
              name: true,
              role: true,
            },
          },
        },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      data: logs.map((log) => ({
        ...log,
        entityDisplayName: this.buildEntityDisplayName(
          log.entityType,
          this.asSummary(log.summary),
        ),
      })),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(id: string) {
    const log = await this.prisma.auditLog.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            login: true,
            name: true,
            role: true,
          },
        },
      },
    });

    if (!log) {
      throw new NotFoundException('Запись не найдена в журнале');
    }

    return {
      ...log,
      entityDisplayName: this.buildEntityDisplayName(
        log.entityType,
        this.asSummary(log.summary),
      ),
    };
  }

  async getRecent(limit: number = 10) {
    const safeLimit = Math.min(Math.max(1, limit), 50);

    const logs = await this.prisma.auditLog.findMany({
      take: safeLimit,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        action: true,
        entityType: true,
        entityId: true,
        summary: true,
        createdAt: true,
        user: {
          select: { id: true, login: true, name: true, role: true },
        },
      },
    });

    return logs.map((log) => ({
      ...log,
      entityDisplayName: this.buildEntityDisplayName(
        log.entityType,
        this.asSummary(log.summary),
      ),
    }));
  }

  async log(params: AuditLogParams) {
    try {
      return await this.prisma.auditLog.create({
        data: {
          userId: params.userId || null,
          action: params.action,
          entityType: params.entityType,
          entityId: params.entityId,
          changes: params.changes as Prisma.InputJsonValue,
          summary: params.summary ?? Prisma.JsonNull,
          previousState: params.previousState
            ? this.serializeState(params.previousState)
            : Prisma.JsonNull,
          ipAddress: params.ipAddress,
          userAgent: params.userAgent,
        },
      });
    } catch (error) {
      console.error('[AuditLog] Failed to write audit log:', error);
    }
  }

  async logAuth(
    action: 'LOGIN' | 'LOGOUT',
    userId: string,
    login: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    return this.log({
      userId,
      action,
      entityType: 'USER',
      entityId: userId,
      changes: { [action.toLowerCase()]: { userId, login } },
      summary: { login },
      ipAddress,
      userAgent,
    });
  }

  async logActivation(
    action: 'ACTIVATE' | 'DEACTIVATE',
    userId: string,
    targetUserId: string,
    targetUserLogin: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    return this.log({
      userId,
      action,
      entityType: 'USER',
      entityId: targetUserId,
      changes: { activation: { isActive: action === 'ACTIVATE' } },
      summary: { login: targetUserLogin },
      ipAddress,
      userAgent,
    });
  }

  private buildEntityDisplayName(
    entityType: EntityType,
    summary: Record<string, string> | null,
  ): string {
    if (!summary) return `#${entityType}`;

    switch (entityType) {
      case 'CAR': {
        const carParts = [summary.make, summary.model].filter(Boolean);
        const plate = summary.licensePlate;
        if (carParts.length > 0) {
          return plate && plate !== 'Без номера'
            ? `${carParts.join(' ')} (${plate})`
            : carParts.join(' ');
        }
        return 'Автомобиль';
      }

      case 'DEAL': {
        return summary.contractNumber || 'Сделка';
      }

      case 'CLIENT': {
        const clientParts = [
          summary.lastName,
          summary.firstName,
          summary.middleName,
        ].filter(Boolean);
        return clientParts.length > 0 ? clientParts.join(' ') : 'Клиент';
      }

      case 'INVESTOR': {
        const investorParts = [
          summary.lastName,
          summary.firstName,
          summary.middleName,
        ].filter(Boolean);
        return investorParts.length > 0 ? investorParts.join(' ') : 'Инвестор';
      }

      case 'PAYMENT': {
        const amount = summary.amount
          ? `${Number(summary.amount).toLocaleString('ru-RU')} ₽`
          : 'Платеж';
        return summary.contractNumber
          ? `${amount} по ${summary.contractNumber}`
          : amount;
      }

      case 'DOCUMENT': {
        return summary.originalName || 'Документ';
      }

      case 'EXPENSE': {
        const expAmount = summary.amount
          ? `${Number(summary.amount).toLocaleString('ru-RU')} ₽`
          : 'Расход';
        return summary.expenseType
          ? `${expAmount} (${summary.expenseType})`
          : expAmount;
      }

      case 'USER': {
        return summary.login || summary.name || 'Пользователь';
      }

      default: {
        return `#${String(entityType)}`;
      }
    }
  }

  async resolveEntityNames(
    idsByField: Record<string, string[]>,
  ): Promise<Record<string, Record<string, string>>> {
    const result: Record<string, Record<string, string>> = {};

    const fieldResolvers: Record<
      string,
      (ids: string[]) => Promise<Record<string, string>>
    > = {
      carId: async (ids) => {
        const cars = await this.prisma.car.findMany({
          where: { id: { in: ids } },
          select: {
            id: true,
            make: true,
            model: true,
            year: true,
            licensePlate: true,
          },
        });
        return cars.reduce(
          (acc, car) => {
            const parts = [car.make, car.model, String(car.year)].filter(
              Boolean,
            );
            const name = parts.join(' ');
            acc[car.id] = car.licensePlate
              ? `${name} (${car.licensePlate})`
              : name;
            return acc;
          },
          {} as Record<string, string>,
        );
      },

      clientId: async (ids) => {
        const clients = await this.prisma.client.findMany({
          where: { id: { in: ids } },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            middleName: true,
          },
        });
        return clients.reduce(
          (acc, client) => {
            acc[client.id] = [
              client.lastName,
              client.firstName,
              client.middleName,
            ]
              .filter(Boolean)
              .join(' ');
            return acc;
          },
          {} as Record<string, string>,
        );
      },

      investorId: async (ids) => {
        const investors = await this.prisma.investor.findMany({
          where: { id: { in: ids } },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            middleName: true,
          },
        });
        return investors.reduce(
          (acc, investor) => {
            acc[investor.id] = [
              investor.lastName,
              investor.firstName,
              investor.middleName,
            ]
              .filter(Boolean)
              .join(' ');
            return acc;
          },
          {} as Record<string, string>,
        );
      },

      investors: async (ids) => {
        const investors = await this.prisma.investor.findMany({
          where: { id: { in: ids } },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            middleName: true,
          },
        });

        return investors.reduce(
          (acc, investor) => {
            acc[investor.id] = [
              investor.lastName,
              investor.firstName,
              investor.middleName,
            ]
              .filter(Boolean)
              .join(' ');
            return acc;
          },
          {} as Record<string, string>,
        );
      },

      dealId: async (ids) => {
        const deals = await this.prisma.deal.findMany({
          where: { id: { in: ids } },
          select: { id: true, contractNumber: true },
        });
        return deals.reduce(
          (acc, deal) => {
            acc[deal.id] = deal.contractNumber;
            return acc;
          },
          {} as Record<string, string>,
        );
      },

      paymentId: async (ids) => {
        const payments = await this.prisma.payment.findMany({
          where: { id: { in: ids } },
          select: {
            id: true,
            amount: true,
            deal: { select: { contractNumber: true } },
          },
        });
        return payments.reduce(
          (acc, payment) => {
            const amount = Number(payment.amount).toLocaleString('ru-RU');
            acc[payment.id] = payment.deal?.contractNumber
              ? `${amount} ₽ (${payment.deal.contractNumber})`
              : `${amount} ₽`;
            return acc;
          },
          {} as Record<string, string>,
        );
      },

      userId: async (ids) => {
        const users = await this.prisma.user.findMany({
          where: { id: { in: ids } },
          select: { id: true, login: true, name: true },
        });
        return users.reduce(
          (acc, user) => {
            acc[user.id] = user.name || user.login;
            return acc;
          },
          {} as Record<string, string>,
        );
      },
    };

    for (const [fieldName, ids] of Object.entries(idsByField)) {
      if (ids.length === 0) continue;

      const resolver = fieldResolvers[fieldName];
      if (resolver) {
        result[fieldName] = await resolver(ids);
      }
    }

    return result;
  }

  hasChanged(oldValue: unknown, newValue: unknown): boolean {
    return this.normalize(oldValue) !== this.normalize(newValue);
  }

  formatDate(value: unknown): string {
    if (!value) return '';

    if (value instanceof Date) {
      if (isNaN(value.getTime())) return '';
      const day = String(value.getDate()).padStart(2, '0');
      const month = String(value.getMonth() + 1).padStart(2, '0');
      const year = value.getFullYear();
      return `${day}.${month}.${year}`;
    }

    if (typeof value === 'string') {
      const dateStr = value.trim();

      if (/^\d{2}\.\d{2}\.\d{4}$/.test(dateStr)) {
        return dateStr;
      }

      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;

      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();
      return `${day}.${month}.${year}`;
    }

    if (typeof value === 'number') {
      const d = new Date(value);
      if (isNaN(d.getTime())) return '';
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();
      return `${day}.${month}.${year}`;
    }

    return '';
  }

  formatDecimal(value: unknown): number {
    if (value === null || value === undefined) return 0;
    if (typeof value === 'number') return Math.round(value);
    if (typeof value === 'string') return Math.round(Number(value));
    if (
      typeof value === 'object' &&
      's' in value &&
      'e' in value &&
      'c' in value
    ) {
      return Math.round(Number(value));
    }
    return Math.round(Number(value));
  }

  formatArray<T>(items: T[], formatter: (item: T) => string): string {
    if (!items || items.length === 0) return '';
    return items.map(formatter).join(', ');
  }

  private normalize(value: unknown): string {
    if (value === null || value === undefined || value === '') return '';
    if (typeof value === 'number' || typeof value === 'boolean')
      return String(value);
    if (value instanceof Date) return value.toISOString();
    if (typeof value === 'string') {
      const trimmed = value.trim();
      const num = Number(trimmed);
      if (!isNaN(num) && trimmed !== '') return String(num);
      return trimmed;
    }
    if (
      typeof value === 'object' &&
      's' in value &&
      'e' in value &&
      'c' in value
    ) {
      return String(Number(value));
    }
    return JSON.stringify(value);
  }

  private serializeState(
    state: Record<string, unknown>,
  ): Record<string, string> {
    const serialized: Record<string, string> = {};
    for (const [key, value] of Object.entries(state)) {
      if (value !== null && value !== undefined) {
        serialized[key] = this.normalize(value);
      }
    }
    return serialized;
  }

  private asSummary(
    value: Prisma.JsonValue | null | undefined,
  ): Record<string, string> | null {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return null;
    }
    return value as Record<string, string>;
  }
}
