import { Injectable } from '@nestjs/common';
import { PrismaService } from 'prisma/prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import { RecentAuditReponse } from 'src/audit-log/types';
import { DashboardRecentDealsResponse, DashboardStatsResponse } from './types';

@Injectable()
export class DashboardService {
  constructor(
    private prisma: PrismaService,
    private auditLogService: AuditLogService,
  ) {}

  async getStats(): Promise<DashboardStatsResponse> {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endOfMonth = new Date(
      now.getFullYear(),
      now.getMonth() + 1,
      0,
      23,
      59,
      59,
    );

    const [activeDeals, carsInStock, totalClients, paymentsAgg] =
      await Promise.all([
        this.prisma.deal.count({ where: { status: 'ACTIVE' } }),
        this.prisma.car.count({ where: { status: 'IN_STOCK' } }),
        this.prisma.client.count(),
        this.prisma.payment.aggregate({
          _sum: { amount: true },
          where: {
            paymentDate: { gte: startOfMonth, lte: endOfMonth },
          },
        }),
      ]);

    return {
      activeDeals,
      carsInStock,
      totalClients,
      monthlyPayments: paymentsAgg._sum.amount?.toString() ?? '0',
    };
  }

  async getRecentDeals(): Promise<DashboardRecentDealsResponse[]> {
    const deals = await this.prisma.deal.findMany({
      where: { status: 'ACTIVE' },
      take: 5,
      orderBy: { createdAt: 'desc' },
      include: {
        client: { select: { firstName: true, lastName: true } },
        car: { select: { make: true, model: true, year: true } },
        payments: {
          select: {
            direction: true,
            amount: true,
          },
        },
      },
    });

    return deals.map((deal) => {
      const clientPaymentsTotal = deal.payments
        .filter((p) => p.direction === 'CLIENT_TO_COMPANY')
        .reduce((sum, p) => sum + Number(p.amount), Number(deal.firstPayment));

      const clientTotalAmount = Number(deal.clientTotalAmount);
      const clientRemaining = clientTotalAmount - clientPaymentsTotal;

      return {
        id: deal.id,
        contractNumber: deal.contractNumber,
        contractDate: deal.startDate,
        clientName: `${deal.client.firstName} ${deal.client.lastName}`.trim(),
        carMake: deal.car.make,
        carModel: deal.car.model,
        carYear: deal.car.year,
        amount: deal.finalCarPrice.toString(),
        remainder: clientRemaining.toString(),
        status: deal.status,
      };
    });
  }

  async getRecentActivity(): Promise<RecentAuditReponse[]> {
    return this.auditLogService.getRecent(10);
  }
}
