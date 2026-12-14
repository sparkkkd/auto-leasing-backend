import { Injectable } from '@nestjs/common';
import { AuditAction, EntityType } from '@prisma/client';
import { PrismaService } from 'prisma/prisma.service';

export type AuditSnapshot = Record<string, string>;

@Injectable()
export class AuditSnapshotBuilder {
  constructor(private prisma: PrismaService) {}

  async buildSummary(
    entityType: EntityType,
    data: Record<string, unknown> | null,
    action: AuditAction,
    entityId?: string,
  ): Promise<AuditSnapshot | null> {
    if (!data && !entityId) return null;

    if (action === 'UPDATE' && entityId) {
      return this.buildFromDatabase(entityType, entityId);
    }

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

  async getCurrentState(
    entityType: EntityType,
    entityId: string,
  ): Promise<Record<string, unknown> | null> {
    try {
      switch (entityType) {
        case 'CAR': {
          const car = await this.prisma.car.findUnique({
            where: { id: entityId },
            select: {
              make: true,
              model: true,
              year: true,
              licensePlate: true,
              vin: true,
              color: true,
              equipment: true,
              showroom: true,
              status: true,
              purchasePrice: true,
              sellingPrice: true,
              comments: true,
              notes: true,
              clientId: true,
            },
          });
          if (!car) return null;
          return {
            ...car,
            purchasePrice: Number(car.purchasePrice),
            sellingPrice: Number(car.sellingPrice),
          };
        }
        case 'DEAL': {
          const deal = await this.prisma.deal.findUnique({
            where: { id: entityId },
            select: {
              contractNumber: true,
              status: true,
              startDate: true,
              endDate: true,
              term: true,
              firstPayment: true,
              monthlyPayment: true,
              finalCarPrice: true,
              clientTotalAmount: true,
              investorTotalAmount: true,
              clientId: true,
              investorId: true,
              carId: true,
              comments: true,
              notes: true,
            },
          });
          if (!deal) return null;
          return {
            ...deal,
            firstPayment: Number(deal.firstPayment),
            monthlyPayment: Number(deal.monthlyPayment),
            finalCarPrice: Number(deal.finalCarPrice),
            clientTotalAmount: Number(deal.clientTotalAmount),
            investorTotalAmount: Number(deal.investorTotalAmount),
          };
        }
        case 'CLIENT': {
          return await this.prisma.client.findUnique({
            where: { id: entityId },
            select: {
              firstName: true,
              lastName: true,
              middleName: true,
              phone: true,
              email: true,
              passportData: true,
              address: true,
              comments: true,
              notes: true,
            },
          });
        }
        case 'INVESTOR': {
          return await this.prisma.investor.findUnique({
            where: { id: entityId },
            select: {
              name: true,
              type: true,
              contactPerson: true,
              phone: true,
              email: true,
              bankDetails: true,
              comments: true,
              notes: true,
            },
          });
        }
        case 'PAYMENT': {
          const payment = await this.prisma.payment.findUnique({
            where: { id: entityId },
            select: {
              amount: true,
              direction: true,
              paymentDate: true,
              dealId: true,
              comments: true,
              deal: {
                select: {
                  contractNumber: true,
                },
              },
              notes: true,
            },
          });
          if (!payment) return null;
          return {
            amount: Number(payment.amount),
            direction: payment.direction,
            paymentDate: payment.paymentDate,
            dealId: payment.dealId,
            contractNumber: payment.deal?.contractNumber || '',
            comments: payment.comments,
            notes: payment.notes,
          };
        }
        case 'EXPENSE': {
          const expense = await this.prisma.expense.findUnique({
            where: { id: entityId },
            select: {
              amount: true,
              type: true,
              comments: true,
              notes: true,
              carId: true,
            },
          });
          if (!expense) return null;
          return { ...expense, amount: Number(expense.amount) };
        }
        case 'DOCUMENT': {
          return await this.prisma.document.findUnique({
            where: { id: entityId },
            select: {
              originalName: true,
              type: true,
              expiresAt: true,
              comments: true,
              notes: true,
              clientId: true,
              investorId: true,
              dealId: true,
              paymentId: true,
              carId: true,
            },
          });
        }
        case 'USER': {
          return await this.prisma.user.findUnique({
            where: { id: entityId },
            select: {
              login: true,
              name: true,
              role: true,
              isActive: true,
            },
          });
        }
        default:
          return null;
      }
    } catch {
      return null;
    }
  }

  private async buildFromDatabase(
    entityType: EntityType,
    entityId: string,
  ): Promise<AuditSnapshot | null> {
    const state = await this.getCurrentState(entityType, entityId);
    if (!state) return null;

    const snapshot: AuditSnapshot = {};
    for (const [key, value] of Object.entries(state)) {
      if (value === null || value === undefined) {
        continue;
      }

      if (value instanceof Date) {
        snapshot[key] = value.toISOString();
      } else if (
        typeof value === 'string' ||
        typeof value === 'number' ||
        typeof value === 'boolean'
      ) {
        snapshot[key] = String(value);
      } else {
        snapshot[key] = JSON.stringify(value);
      }
    }

    return snapshot;
  }

  private buildCarSnapshot(
    data: Record<string, unknown> | null,
  ): AuditSnapshot | null {
    if (!data) return null;
    const make = data.make as string | undefined;
    const model = data.model as string | undefined;
    const year = data.year as number | undefined;
    const licensePlate = data.licensePlate as string | undefined;
    if (!make && !model) return null;
    return {
      make: make ?? '',
      model: model ?? '',
      year: year != null ? String(year) : '',
      licensePlate: licensePlate ?? '',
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
    const middleName = data.middleName as string | undefined;
    if (!firstName && !lastName) return null;
    return {
      firstName: firstName ?? '',
      lastName: lastName ?? '',
      middleName: middleName ?? '',
    };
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

    const contractNumber = data.contractNumber as string | undefined;
    if (contractNumber) {
      snapshot.contractNumber = contractNumber;
    } else {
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
          select: {
            make: true,
            model: true,
            year: true,
            licensePlate: true,
            vin: true,
          },
        });
        if (car) {
          const parts = [
            car.make,
            car.model,
            String(car.year),
            car.licensePlate ? `(${car.licensePlate})` : '',
          ].filter(Boolean);
          snapshot.carInfo = parts.join(' ');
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

    const snapshot: AuditSnapshot = {};

    if (typeof data.name === 'string' && data.name.trim() !== '') {
      snapshot.name = data.name;
    }
    if (typeof data.email === 'string' && data.email.trim() !== '') {
      snapshot.email = data.email;
    }

    return Object.keys(snapshot).length > 0 ? snapshot : null;
  }
}
