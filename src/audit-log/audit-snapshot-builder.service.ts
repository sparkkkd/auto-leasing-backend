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

  private async buildFromDatabase(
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
          return car
            ? { make: car.make, model: car.model, year: String(car.year) }
            : null;
        }
        case 'DEAL': {
          const deal = await this.prisma.deal.findUnique({
            where: { id: entityId },
            select: { contractNumber: true, status: true },
          });
          return deal
            ? { contractNumber: deal.contractNumber, status: deal.status }
            : null;
        }
        case 'CLIENT': {
          const client = await this.prisma.client.findUnique({
            where: { id: entityId },
            select: { firstName: true, lastName: true },
          });
          return client
            ? { firstName: client.firstName, lastName: client.lastName }
            : null;
        }
        case 'INVESTOR': {
          const investor = await this.prisma.investor.findUnique({
            where: { id: entityId },
            select: { name: true },
          });
          return investor ? { name: investor.name } : null;
        }
        case 'DOCUMENT': {
          const doc = await this.prisma.document.findUnique({
            where: { id: entityId },
            select: { originalName: true },
          });
          return doc ? { originalName: doc.originalName } : null;
        }
        case 'PAYMENT': {
          const payment = await this.prisma.payment.findUnique({
            where: { id: entityId },
            select: {
              amount: true,
              deal: { select: { contractNumber: true } },
            },
          });
          return payment
            ? {
                amount: payment.amount.toString(),
                contractNumber: payment.deal.contractNumber,
              }
            : null;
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
          const snapshot: AuditSnapshot = { amount: expense.amount.toString() };
          if (expense.type === 'CAR' && expense.car)
            snapshot.carInfo =
              `${expense.car.make} ${expense.car.model} ${expense.car.year}`.trim();
          else if (expense.type === 'RENT') snapshot.expenseType = 'Аренда';
          return snapshot;
        }
        case 'USER': {
          const user = await this.prisma.user.findUnique({
            where: { id: entityId },
            select: { email: true, name: true },
          });
          return user ? { email: user.email, name: user.name } : null;
        }
        default:
          return null;
      }
    } catch {
      return null;
    }
  }

  async buildPreviousState(
    entityType: EntityType,
    entityId: string,
    changedFields: Record<string, unknown>,
  ): Promise<AuditSnapshot | null> {
    try {
      const currentState = await this.getCurrentState(entityType, entityId);
      if (!currentState) return null;

      const previousState: AuditSnapshot = {};

      for (const key of Object.keys(changedFields)) {
        const value = currentState[key];

        if (value !== undefined && value !== null) {
          previousState[key] = this.serializeValue(value);
        }
      }

      return Object.keys(previousState).length > 0 ? previousState : null;
    } catch (error) {
      console.error(
        `[AuditSnapshotBuilder] Failed to build previous state for ${entityType}:${entityId}`,
        error,
      );
      return null;
    }
  }

  private serializeValue(value: unknown): string {
    if (value === null || value === undefined) return '';
    if (typeof value === 'string') return value;
    if (typeof value === 'number' || typeof value === 'boolean')
      return String(value);
    if (value instanceof Date) return value.toISOString();
    if (Array.isArray(value)) return JSON.stringify(value);
    return JSON.stringify(value);
  }

  private async getCurrentState(
    entityType: EntityType,
    entityId: string,
  ): Promise<Record<string, unknown> | null> {
    switch (entityType) {
      case 'CAR': {
        const car = await this.prisma.car.findUnique({
          where: { id: entityId },
          select: {
            make: true,
            model: true,
            year: true,
            comments: true,
            notes: true,
            color: true,
            equipment: true,
            showroom: true,
            status: true,
            purchasePrice: true,
            sellingPrice: true,
            licensePlate: true,
            vin: true,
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
            comments: true,
            notes: true,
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
        const client = await this.prisma.client.findUnique({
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
        return client;
      }
      case 'INVESTOR': {
        const investor = await this.prisma.investor.findUnique({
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
        return investor;
      }
      case 'PAYMENT': {
        const payment = await this.prisma.payment.findUnique({
          where: { id: entityId },
          select: {
            amount: true,
            comments: true,
            notes: true,
            direction: true,
            paymentDate: true,
            dealId: true,
          },
        });
        if (!payment) return null;
        return {
          ...payment,
          amount: Number(payment.amount),
        };
      }
      case 'EXPENSE': {
        const expense = await this.prisma.expense.findUnique({
          where: { id: entityId },
          select: {
            amount: true,
            type: true,
            notes: true,
            comments: true,
            carId: true,
          },
        });
        if (!expense) return null;
        return {
          ...expense,
          amount: Number(expense.amount),
        };
      }
      case 'DOCUMENT': {
        const doc = await this.prisma.document.findUnique({
          where: { id: entityId },
          select: {
            originalName: true,
            comments: true,
            type: true,
            expiresAt: true,
          },
        });
        return doc;
      }
      case 'USER': {
        const user = await this.prisma.user.findUnique({
          where: { id: entityId },
          select: { email: true, name: true },
        });
        return user;
      }
      default:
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

    const name = data.name as string | undefined;
    const email = data.email as string | undefined;

    const snapshot: AuditSnapshot = {};
    if (name) snapshot.name = name;
    if (email) snapshot.email = email;

    return Object.keys(snapshot).length > 0 ? snapshot : null;
  }
}
