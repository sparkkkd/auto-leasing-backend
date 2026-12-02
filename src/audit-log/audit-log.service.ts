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
        entityId: true,
        changes: true,
        createdAt: true,
        user: {
          select: {
            name: true,
          },
        },
      },
    });

    const dealIds = logs
      .filter((l) => l.action === 'UPDATE' && l.entityType === 'DEAL')
      .map((l) => l.entityId);

    const carIds = logs
      .filter((l) => l.action === 'UPDATE' && l.entityType === 'CAR')
      .map((l) => l.entityId);

    const clientIds = logs
      .filter((l) => l.action === 'UPDATE' && l.entityType === 'CLIENT')
      .map((l) => l.entityId);

    const investorIds = logs
      .filter((l) => l.action === 'UPDATE' && l.entityType === 'INVESTOR')
      .map((l) => l.entityId);

    const paymentDealIds = logs
      .filter((l) => l.entityType === 'PAYMENT')
      .map((l) => {
        const wrapper = l.changes as Record<
          string,
          Record<string, unknown>
        > | null;
        const data = wrapper?.created || wrapper?.updated;
        return data?.dealId as string | undefined;
      })
      .filter((id): id is string => typeof id === 'string');

    const expenseCarIds = logs
      .filter((l) => l.entityType === 'EXPENSE')
      .map((l) => {
        const wrapper = l.changes as Record<
          string,
          Record<string, unknown>
        > | null;
        const data = wrapper?.created || wrapper?.updated;
        if (data?.type === 'CAR' && typeof data.carId === 'string') {
          return data.carId;
        }
        return undefined;
      })
      .filter((id): id is string => typeof id === 'string');

    const expenseIds = logs
      .filter((l) => l.action === 'UPDATE' && l.entityType === 'EXPENSE')
      .map((l) => l.entityId);

    const uniquePaymentDealIds = Array.from(new Set(paymentDealIds));
    const uniqueExpenseCarIds = Array.from(new Set(expenseCarIds));

    const [
      dealsData,
      carsData,
      clientsData,
      investorsData,
      paymentDealsData,
      expenseCarsData,
      expensesData,
    ] = await Promise.all([
      dealIds.length > 0
        ? this.prisma.deal.findMany({
            where: { id: { in: dealIds } },
            select: { id: true, contractNumber: true },
          })
        : Promise.resolve(
            [] as Array<{ id: string; contractNumber: string | null }>,
          ),

      carIds.length > 0
        ? this.prisma.car.findMany({
            where: { id: { in: carIds } },
            select: { id: true, make: true, model: true, year: true },
          })
        : Promise.resolve(
            [] as Array<{
              id: string;
              make: string | null;
              model: string | null;
              year: number | null;
            }>,
          ),

      clientIds.length > 0
        ? this.prisma.client.findMany({
            where: { id: { in: clientIds } },
            select: { id: true, firstName: true, lastName: true },
          })
        : Promise.resolve(
            [] as Array<{ id: string; firstName: string; lastName: string }>,
          ),

      investorIds.length > 0
        ? this.prisma.investor.findMany({
            where: { id: { in: investorIds } },
            select: { id: true, name: true },
          })
        : Promise.resolve([] as Array<{ id: string; name: string }>),

      uniquePaymentDealIds.length > 0
        ? this.prisma.deal.findMany({
            where: { id: { in: uniquePaymentDealIds } },
            select: { id: true, contractNumber: true },
          })
        : Promise.resolve(
            [] as Array<{ id: string; contractNumber: string | null }>,
          ),

      uniqueExpenseCarIds.length > 0
        ? this.prisma.car.findMany({
            where: { id: { in: uniqueExpenseCarIds } },
            select: { id: true, make: true, model: true, year: true },
          })
        : Promise.resolve(
            [] as Array<{
              id: string;
              make: string;
              model: string;
              year: number;
            }>,
          ),

      expenseIds.length > 0
        ? this.prisma.expense.findMany({
            where: { id: { in: expenseIds } },
            select: { id: true, type: true, carId: true, amount: true },
          })
        : Promise.resolve(
            [] as Array<{
              id: string;
              type: string;
              carId: string | null;
              amount: number;
            }>,
          ),
    ]);

    // 4. Создаём Map для мгновенного поиска по ID (O(1))
    const dealMap = new Map(dealsData.map((d) => [d.id, d] as const));
    const carMap = new Map(carsData.map((c) => [c.id, c] as const));
    const clientMap = new Map(clientsData.map((c) => [c.id, c] as const));
    const investorMap = new Map(investorsData.map((i) => [i.id, i] as const));
    const paymentDealMap = new Map(
      paymentDealsData.map((d) => [d.id, d.contractNumber] as const),
    );

    const expenseCarMap = new Map(
      expenseCarsData.map(
        (c) => [c.id, { make: c.make, model: c.model, year: c.year }] as const,
      ),
    );

    const expenseMap = new Map(
      expensesData.map(
        (e) =>
          [e.id, { type: e.type, carId: e.carId, amount: e.amount }] as const,
      ),
    );

    return logs.map((log) => {
      let entityInfo = this.extractEntityInfo(
        log.entityType,
        log.changes,
        paymentDealMap,
        expenseCarMap,
      );

      // Если при UPDATE в changes не оказалось нужных полей, берём из Map
      if (!entityInfo && log.action === 'UPDATE') {
        switch (log.entityType) {
          case 'DEAL': {
            const deal = dealMap.get(log.entityId);
            if (deal?.contractNumber)
              entityInfo = { contractNumber: deal.contractNumber };
            break;
          }
          case 'CAR': {
            const car = carMap.get(log.entityId);
            if (car?.make || car?.model) {
              entityInfo = {
                make: car.make ?? '',
                model: car.model ?? '',
                year: car.year ? String(car.year) : '',
              };
            }
            break;
          }
          case 'CLIENT': {
            const client = clientMap.get(log.entityId);
            if (client?.firstName || client?.lastName) {
              entityInfo = {
                firstName: client.firstName ?? '',
                lastName: client.lastName ?? '',
              };
            }
            break;
          }
          case 'INVESTOR': {
            const investor = investorMap.get(log.entityId);
            if (investor?.name) entityInfo = { name: investor.name };
            break;
          }
          case 'EXPENSE': {
            const expense = expenseMap.get(log.entityId);
            if (expense) {
              const result: Record<string, string> = {};
              if (expense.amount != null)
                result.amount = Number(expense.amount).toString();

              if (expense.type === 'CAR' && expense.carId) {
                const car = expenseCarMap.get(expense.carId);
                if (car)
                  result.carInfo =
                    `${car.make} ${car.model} ${car.year}`.trim();
              } else if (expense.type === 'RENT') {
                result.expenseType = 'Аренда';
              }
              entityInfo = Object.keys(result).length > 0 ? result : null;
            }
            break;
          }
        }
      }

      return {
        id: log.id,
        action: log.action,
        entityType: log.entityType,
        entityInfo,
        userName: log.user.name,
        createdAt: log.createdAt,
      };
    });
  }

  private extractEntityInfo(
    entityType: EntityType,
    changes: Prisma.JsonValue,
    paymentDealMap: Map<string, string | null>,
    expenseCarMap: Map<string, { make: string; model: string; year: number }>,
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
        const year = data.year as number | undefined;
        if (!make && !model) return null;
        return {
          make: make ?? '',
          model: model ?? '',
          year: year ? String(year) : '',
        };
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
        const dealId = data.dealId as string | undefined;

        // Ищем contractNumber в нашей Map по dealId из changes
        const contractNumber = dealId ? paymentDealMap.get(dealId) : undefined;

        const result: Record<string, string> = {};
        if (amount != null) result.amount = Number(amount).toString();
        if (contractNumber) result.contractNumber = contractNumber;

        return Object.keys(result).length > 0 ? result : null;
      }
      case 'DOCUMENT': {
        const originalName = data.originalName as string | undefined;
        return originalName ? { originalName } : null;
      }
      case 'EXPENSE': {
        const amount = data.amount;
        const type = data.type as string | undefined;
        const carId = data.carId as string | undefined;

        const result: Record<string, string> = {};
        if (amount != null) result.amount = Number(amount).toString();

        if (type === 'CAR' && carId) {
          const car = expenseCarMap.get(carId);
          if (car) {
            result.carInfo = `${car.make} ${car.model} ${car.year}`.trim();
          }
        } else if (type === 'RENT') {
          result.expenseType = 'Аренда';
        }
        // Для 'OTHER' мы просто вернем amount, который уже добавлен выше

        return Object.keys(result).length > 0 ? result : null;
      }
      default:
        return null;
    }
  }
}
