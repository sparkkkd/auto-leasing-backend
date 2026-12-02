import { Injectable } from '@nestjs/common';
import { EntityType } from '@prisma/client';
import { PrismaService } from 'prisma/prisma.service';

export type AuditSnapshot = Record<string, string>;

@Injectable()
export class AuditSnapshotBuilder {
  constructor(private prisma: PrismaService) {}

  async buildSummary(
    entityType: EntityType,
    data: Record<string, unknown> | null,
    entityId?: string,
  ): Promise<AuditSnapshot | null> {
    if (!data && !entityId) return null;

    switch (entityType) {
      case 'CAR':
        return this.buildCarSnapshot(data);

      case 'DEAL':
        return this.buildDealSnapshot(data);

      case 'CLIENT':
        return this.buildClientSnapshot(data);

      case 'INVESTOR':
        return this.buildInvestorSnapshot(data);

      case 'DOCUMENT':
        return this.buildDocumentSnapshot(data);

      case 'PAYMENT':
        return this.buildPaymentSnapshot(data);

      case 'EXPENSE':
        return this.buildExpenseSnapshot(data);

      case 'USER':
        return this.buildUserSnapshot(data);

      default:
        return null;
    }
  }

  async buildPreviousState(
    entityType: EntityType,
    entityId: string,
  ): Promise<AuditSnapshot | null> {
    try {
      switch (entityType) {
        case 'CAR': {
          const car = await this.prisma.car.findUnique({
            where: { id: entityId },
            select: { make: true, model: true, year: true },
          });
          if (!car) return null;
          return {
            make: car.make,
            model: car.model,
            year: String(car.year),
          };
        }

        case 'DEAL': {
          const deal = await this.prisma.deal.findUnique({
            where: { id: entityId },
            select: { contractNumber: true, status: true },
          });
          if (!deal) return null;
          return {
            contractNumber: deal.contractNumber,
            status: deal.status,
          };
        }

        case 'CLIENT': {
          const client = await this.prisma.client.findUnique({
            where: { id: entityId },
            select: { firstName: true, lastName: true },
          });
          if (!client) return null;
          return {
            firstName: client.firstName,
            lastName: client.lastName,
          };
        }

        case 'INVESTOR': {
          const investor = await this.prisma.investor.findUnique({
            where: { id: entityId },
            select: { name: true },
          });
          if (!investor) return null;
          return { name: investor.name };
        }

        case 'DOCUMENT': {
          const doc = await this.prisma.document.findUnique({
            where: { id: entityId },
            select: { originalName: true },
          });
          if (!doc) return null;
          return { originalName: doc.originalName };
        }

        case 'PAYMENT': {
          const payment = await this.prisma.payment.findUnique({
            where: { id: entityId },
            select: {
              amount: true,
              deal: { select: { contractNumber: true } },
            },
          });
          if (!payment) return null;
          return {
            amount: payment.amount.toString(),
            contractNumber: payment.deal.contractNumber,
          };
        }

        case 'EXPENSE': {
          const expense = await this.prisma.expense.findUnique({
            where: { id: entityId },
            select: {
              amount: true,
              type: true,
              car: { select: { make: true, model: true, year: true } },
            },
          });
          if (!expense) return null;

          const snapshot: AuditSnapshot = {
            amount: expense.amount.toString(),
          };

          if (expense.type === 'CAR' && expense.car) {
            snapshot.carInfo =
              `${expense.car.make} ${expense.car.model} ${expense.car.year}`.trim();
          } else if (expense.type === 'RENT') {
            snapshot.expenseType = 'Аренда';
          }

          return snapshot;
        }

        case 'USER': {
          const user = await this.prisma.user.findUnique({
            where: { id: entityId },
            select: { email: true, name: true },
          });
          if (!user) return null;
          return { email: user.email, name: user.name };
        }

        default:
          return null;
      }
    } catch (error) {
      console.error(
        `[AuditSnapshotBuilder] Failed to build previous state for ${entityType}:${entityId}`,
        error,
      );
      return null;
    }
  }

  private buildCarSnapshot(
    data: Record<string, unknown> | null,
  ): AuditSnapshot | null {
    if (!data) return null;
    const make = data.make as string | undefined;
    const model = data.model as string | undefined;
    const year = data.year as number | undefined;
    if (!make && !model) return null;
    return {
      make: make ?? '',
      model: model ?? '',
      year: year != null ? String(year) : '',
    };
  }

  private buildDealSnapshot(
    data: Record<string, unknown> | null,
  ): AuditSnapshot | null {
    if (!data) return null;
    const contractNumber = data.contractNumber as string | undefined;
    return contractNumber ? { contractNumber } : null;
  }

  private buildClientSnapshot(
    data: Record<string, unknown> | null,
  ): AuditSnapshot | null {
    if (!data) return null;
    const firstName = data.firstName as string | undefined;
    const lastName = data.lastName as string | undefined;
    if (!firstName && !lastName) return null;
    return { firstName: firstName ?? '', lastName: lastName ?? '' };
  }

  private buildInvestorSnapshot(
    data: Record<string, unknown> | null,
  ): AuditSnapshot | null {
    if (!data) return null;
    const name = data.name as string | undefined;
    return name ? { name } : null;
  }

  private buildDocumentSnapshot(
    data: Record<string, unknown> | null,
  ): AuditSnapshot | null {
    if (!data) return null;
    const originalName = data.originalName as string | undefined;
    return originalName ? { originalName } : null;
  }

  private async buildPaymentSnapshot(
    data: Record<string, unknown> | null,
  ): Promise<AuditSnapshot | null> {
    if (!data) return null;

    const snapshot: AuditSnapshot = {};
    const amount = data.amount;
    if (amount != null) snapshot.amount = Number(amount).toString();

    const dealId = data.dealId as string | undefined;
    if (dealId) {
      try {
        const deal = await this.prisma.deal.findUnique({
          where: { id: dealId },
          select: { contractNumber: true },
        });
        if (deal) snapshot.contractNumber = deal.contractNumber;
      } catch {
        //
      }
    }

    return Object.keys(snapshot).length > 0 ? snapshot : null;
  }

  private async buildExpenseSnapshot(
    data: Record<string, unknown> | null,
  ): Promise<AuditSnapshot | null> {
    if (!data) return null;

    const snapshot: AuditSnapshot = {};
    const amount = data.amount;
    if (amount != null) snapshot.amount = Number(amount).toString();

    const type = data.type as string | undefined;
    const carId = data.carId as string | undefined;

    if (type === 'CAR' && carId) {
      try {
        const car = await this.prisma.car.findUnique({
          where: { id: carId },
          select: { make: true, model: true, year: true },
        });
        if (car) {
          snapshot.carInfo = `${car.make} ${car.model} ${car.year}`.trim();
        }
      } catch {
        //
      }
    } else if (type === 'RENT') {
      snapshot.expenseType = 'Аренда';
    }

    return Object.keys(snapshot).length > 0 ? snapshot : null;
  }

  private buildUserSnapshot(
    data: Record<string, unknown> | null,
  ): AuditSnapshot | null {
    if (!data) return null;
    const email = data.email as string | undefined;
    return email ? { email } : null;
  }
}
