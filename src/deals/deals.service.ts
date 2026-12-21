import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import {
  Prisma,
  CarStatus,
  DealStatus,
  PaymentDirection,
} from '@prisma/client';
import { CreateDealDto, UpdateDealDto, FindAllDealsDto } from './dto';
import { PrismaService } from 'prisma/prisma.service';
import { OverduePaymentDto } from './dto/overdue-payment.dto';
import { addMonthsSafe } from 'src/common/utils/addMonthsSafe';
import {
  ClientPaymentSchedulesDto,
  PaymentScheduleDto,
  PaymentScheduleItem,
} from './dto/payment-schedule.dto';
import { PaginatedResponse } from 'src/common/types/paginated-response.type';
import {
  DealResponse,
  DealsListResponse,
  DealWithInvestors,
} from './deals.types';
import {
  InvestorPaymentScheduleDto,
  InvestorPaymentScheduleItem,
  InvestorPaymentSchedulesDto,
} from 'src/investors/dto/investor-payment-schedule.dto';
import { OverdueInvestorPaymentDto } from 'src/investors/dto/overdue-investor-payment.dto';
import { AuditLogService } from 'src/audit-log/audit-log.service';

@Injectable()
export class DealsService {
  constructor(
    private prisma: PrismaService,
    private auditLogService: AuditLogService,
  ) {}

  async findAll(
    query: FindAllDealsDto,
  ): Promise<PaginatedResponse<DealsListResponse>> {
    const {
      search,
      clientId,
      investorId,
      status,
      page = 1,
      limit = 20,
    } = query;
    const skip = (page - 1) * limit;

    const where: Prisma.DealWhereInput = {};

    if (clientId) {
      where.clientId = clientId;
    }

    if (investorId) {
      where.dealInvestors = {
        some: { investorId },
      };
    }

    if (status) {
      where.status = status;
    }

    if (search) {
      const words = search
        .trim()
        .split(/\s+/)
        .filter((w) => w.length > 0);

      if (words.length > 0) {
        where.AND = words.map((word) => ({
          OR: [
            { contractNumber: { contains: word, mode: 'insensitive' } },
            { comments: { contains: word, mode: 'insensitive' } },
            { client: { firstName: { contains: word, mode: 'insensitive' } } },
            { client: { lastName: { contains: word, mode: 'insensitive' } } },
            { car: { make: { contains: word, mode: 'insensitive' } } },
            { car: { model: { contains: word, mode: 'insensitive' } } },
            { car: { vin: { contains: word, mode: 'insensitive' } } },
            { car: { licensePlate: { contains: word, mode: 'insensitive' } } },
            {
              dealInvestors: {
                some: {
                  investor: {
                    OR: [
                      { lastName: { contains: word, mode: 'insensitive' } },
                      { firstName: { contains: word, mode: 'insensitive' } },
                      { middleName: { contains: word, mode: 'insensitive' } },
                    ],
                  },
                },
              },
            },
          ],
        }));
      }
    }

    const [deals, total] = await Promise.all([
      this.prisma.deal.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          contractNumber: true,
          finalCarPrice: true,
          status: true,

          client: {
            select: {
              firstName: true,
              lastName: true,
            },
          },

          car: {
            select: {
              make: true,
              model: true,
              vin: true,
              licensePlate: true,
            },
          },

          dealInvestors: {
            select: {
              investor: {
                select: {
                  id: true,
                  lastName: true,
                  firstName: true,
                  middleName: true,
                },
              },
            },
          },

          _count: {
            select: {
              payments: {
                where: {
                  direction: 'CLIENT_TO_COMPANY',
                },
              },
            },
          },
        },
      }),
      this.prisma.deal.count({ where }),
    ]);

    return {
      data: deals,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(id: string): Promise<DealResponse> {
    const deal = await this.prisma.deal.findUnique({
      where: { id },
      select: {
        id: true,
        contractNumber: true,
        startDate: true,
        endDate: true,
        term: true,
        firstPayment: true,
        monthlyPayment: true,
        finalCarPrice: true,
        clientTotalAmount: true,
        status: true,
        comments: true,
        notes: true,
        contractScanId: true,
        investorContractScanId: true,
        clientId: true,
        carId: true,
        createdAt: true,
        updatedAt: true,

        client: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            middleName: true,
            phone: true,
            passportData: true,
            address: true,
            comments: true,
          },
        },

        car: {
          select: {
            id: true,
            make: true,
            model: true,
            year: true,
            vin: true,
            licensePlate: true,
            color: true,
            equipment: true,
            showroom: true,
            purchasePrice: true,
            sellingPrice: true,
          },
        },

        dealInvestors: {
          select: {
            id: true,
            investorTotalAmount: true,
            investorFirstPaymentDate: true,
            investorMarkup: true,
            investorMarkupPercent: true,
            investorMonthlyPayment: true,
            investorTotalReturn: true,

            investor: {
              select: {
                id: true,
                lastName: true,
                firstName: true,
                middleName: true,
                type: true,
                contactPerson: true,
                phone: true,
              },
            },
          },
        },

        payments: {
          orderBy: { paymentDate: 'desc' },
          select: {
            id: true,
            direction: true,
            amount: true,
            paymentDate: true,
            comments: true,
            createdAt: true,
            investorId: true,
          },
        },

        contractScan: {
          select: {
            id: true,
            originalName: true,
            mimeType: true,
            size: true,
            createdAt: true,
          },
        },

        investorContractScan: {
          select: {
            id: true,
            originalName: true,
            mimeType: true,
            size: true,
            createdAt: true,
          },
        },

        documents: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            type: true,
            originalName: true,
            mimeType: true,
            size: true,
            createdAt: true,
            comments: true,
            expiresAt: true,
          },
        },
      },
    });

    if (!deal) {
      throw new NotFoundException('Сделка не найдена');
    }

    const clientPaymentsTotal = deal.payments
      .filter((p) => p.direction === 'CLIENT_TO_COMPANY')
      .reduce((sum, p) => sum + Number(p.amount), 0);

    const investorPaymentsTotal = deal.payments
      .filter((p) => p.direction === 'COMPANY_TO_INVESTOR')
      .reduce((sum, p) => sum + Number(p.amount), 0);

    const paymentsByInvestor = new Map<string, number>();
    for (const p of deal.payments) {
      if (p.direction === 'COMPANY_TO_INVESTOR' && p.investorId) {
        paymentsByInvestor.set(
          p.investorId,
          (paymentsByInvestor.get(p.investorId) || 0) + Number(p.amount),
        );
      }
    }

    const enrichedDealInvestors = deal.dealInvestors.map((di) => {
      const investorPaid = paymentsByInvestor.get(di.investor.id) || 0;
      const investorTotalReturn = Number(di.investorTotalReturn);
      const investorRemaining = investorTotalReturn - investorPaid;

      return {
        ...di,
        paid: Math.round(investorPaid),
        remaining: Math.round(investorRemaining),
      };
    });

    const clientTotalAmount = Number(deal.clientTotalAmount);

    return {
      ...deal,
      dealInvestors: enrichedDealInvestors,
      clientTotalAmount,
      clientRemaining: clientTotalAmount - clientPaymentsTotal,
      clientPaid: clientPaymentsTotal,
      investorPaid: investorPaymentsTotal,
    };
  }

  async create(
    createDealDto: CreateDealDto,
    userId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const startDate = new Date(createDealDto.startDate);
    const endDate = new Date(createDealDto.endDate);

    if (endDate <= startDate) {
      throw new BadRequestException(
        'Дата окончания должна быть позже даты начала',
      );
    }

    const client = await this.prisma.client.findUnique({
      where: { id: createDealDto.clientId },
    });
    if (!client) {
      throw new NotFoundException('Клиент не найден');
    }

    for (const inv of createDealDto.investors) {
      const investor = await this.prisma.investor.findUnique({
        where: { id: inv.investorId },
      });
      if (!investor) {
        throw new NotFoundException(`Инвестор ${inv.investorId} не найден`);
      }
    }

    const car = await this.prisma.car.findUnique({
      where: { id: createDealDto.carId },
      include: { deals: true },
    });

    if (!car) {
      throw new NotFoundException('Машина не найдена');
    }

    const existingActiveDeal = await this.prisma.deal.findFirst({
      where: {
        carId: createDealDto.carId,
        status: {
          in: [DealStatus.ACTIVE, DealStatus.DRAFT],
        },
      },
    });

    const uniqueInvestorIds = new Set(
      createDealDto.investors.map((inv) => inv.investorId),
    );
    if (uniqueInvestorIds.size !== createDealDto.investors.length) {
      throw new BadRequestException('Переданы дубликаты инвесторов');
    }

    if (existingActiveDeal?.status === 'ACTIVE') {
      throw new ConflictException('Эта машина уже участвует в активной сделке');
    }

    if (existingActiveDeal?.status === 'DRAFT') {
      throw new ConflictException('Эта машина уже участвует в черновой сделке');
    }

    const existingDeal = await this.prisma.deal.findUnique({
      where: { contractNumber: createDealDto.contractNumber },
    });
    if (existingDeal) {
      throw new ConflictException(
        'Сделка с таким номером договора уже существует',
      );
    }

    const deal = await this.prisma.$transaction(async (tx) => {
      const newDeal = await tx.deal.create({
        data: {
          clientId: createDealDto.clientId,
          carId: createDealDto.carId,
          contractNumber: createDealDto.contractNumber,
          startDate: new Date(createDealDto.startDate),
          endDate: new Date(createDealDto.endDate),
          term: createDealDto.term,
          firstPayment: createDealDto.firstPayment,
          monthlyPayment: createDealDto.monthlyPayment,
          finalCarPrice: createDealDto.finalCarPrice,
          clientTotalAmount: createDealDto.clientTotalAmount,
          status: createDealDto.status || 'ACTIVE',
          contractScanId: createDealDto.contractScanId,
          investorContractScanId: createDealDto.investorContractScanId,
          comments: createDealDto.comments,
          notes: createDealDto.notes,

          dealInvestors: {
            create: createDealDto.investors.map((inv) => ({
              investor: { connect: { id: inv.investorId } },
              investorTotalAmount: inv.investorTotalAmount,
              investorFirstPaymentDate: inv.investorFirstPaymentDate
                ? new Date(inv.investorFirstPaymentDate)
                : undefined,
              investorMarkupPercent: inv.investorMarkupPercent,
              investorMarkup: inv.investorMarkup,
              investorTotalReturn: inv.investorTotalReturn,
              investorMonthlyPayment: inv.investorMonthlyPayment,
            })),
          },
        },
        include: {
          client: { select: { id: true, firstName: true, lastName: true } },
          dealInvestors: {
            include: {
              investor: {
                select: {
                  id: true,
                  lastName: true,
                  firstName: true,
                  middleName: true,
                },
              },
            },
          },
          car: { select: { id: true, make: true, model: true, vin: true } },
          contractScan: true,
          investorContractScan: true,
        },
      });

      await tx.car.update({
        where: { id: createDealDto.carId },
        data: { status: CarStatus.IN_WORK, clientId: createDealDto.clientId },
      });

      return newDeal;
    });

    await this.auditLogService.log({
      userId,
      action: 'CREATE',
      entityType: 'DEAL',
      entityId: deal.id,
      changes: {
        created: {
          contractNumber: deal.contractNumber,
          startDate: this.auditLogService.formatDate(deal.startDate),
          endDate: this.auditLogService.formatDate(deal.endDate),
          term: deal.term,
          firstPayment: this.auditLogService.formatDecimal(deal.firstPayment),
          monthlyPayment: this.auditLogService.formatDecimal(
            deal.monthlyPayment,
          ),
          finalCarPrice: this.auditLogService.formatDecimal(deal.finalCarPrice),
          clientTotalAmount: this.auditLogService.formatDecimal(
            deal.clientTotalAmount,
          ),
          carId: deal.carId,
          status: deal.status,
          clientId: deal.clientId,
          investors: deal.dealInvestors.map((di) => ({
            investorId: di.investor.id,
            investorName: `${di.investor.lastName} ${di.investor.firstName}`,
            investorTotalAmount: this.auditLogService.formatDecimal(
              di.investorTotalAmount,
            ),
            investorMarkupPercent: this.auditLogService.formatDecimal(
              di.investorMarkupPercent,
            ),
            investorMarkup: this.auditLogService.formatDecimal(
              di.investorMarkup,
            ),
            investorTotalReturn: this.auditLogService.formatDecimal(
              di.investorTotalReturn,
            ),
            investorMonthlyPayment: this.auditLogService.formatDecimal(
              di.investorMonthlyPayment,
            ),
          })),
        },
      },
      summary: { contractNumber: deal.contractNumber },
      ipAddress,
      userAgent,
    });

    return deal;
  }

  async update(
    id: string,
    updateDealDto: UpdateDealDto,
    userId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const oldDeal = await this.prisma.deal.findUnique({
      where: { id },
      include: {
        dealInvestors: {
          include: {
            investor: {
              select: {
                id: true,
                lastName: true,
                firstName: true,
                middleName: true,
              },
            },
          },
        },
      },
    });

    if (!oldDeal) {
      throw new NotFoundException('Сделка не найдена');
    }

    const { investors: incomingInvestors, ...dtoWithoutInvestors } =
      updateDealDto;

    const data: Prisma.DealUpdateInput = {
      ...dtoWithoutInvestors,
      startDate: updateDealDto.startDate
        ? new Date(updateDealDto.startDate)
        : undefined,
      endDate: updateDealDto.endDate
        ? new Date(updateDealDto.endDate)
        : undefined,
    };

    const startDate = data.startDate ?? oldDeal.startDate;
    const endDate = data.endDate ?? oldDeal.endDate;

    if (endDate <= startDate) {
      throw new BadRequestException(
        'Дата окончания должна быть позже даты начала',
      );
    }

    if (
      updateDealDto.contractNumber &&
      updateDealDto.contractNumber !== oldDeal.contractNumber
    ) {
      const existingDeal = await this.prisma.deal.findUnique({
        where: { contractNumber: updateDealDto.contractNumber },
      });
      if (existingDeal) {
        throw new ConflictException(
          'Сделка с таким номером договора уже существует',
        );
      }
    }

    const RELEASE_CAR_STATUSES: DealStatus[] = [
      DealStatus.CANCELLED,
      DealStatus.TERMINATED,
    ];

    const ACTIVE_CAR_STATUSES: DealStatus[] = [
      DealStatus.ACTIVE,
      DealStatus.DRAFT,
    ];

    const shouldReleaseCar =
      updateDealDto.status !== undefined &&
      RELEASE_CAR_STATUSES.includes(updateDealDto.status) &&
      !RELEASE_CAR_STATUSES.includes(oldDeal.status);

    const shouldRestoreCar =
      updateDealDto.status !== undefined &&
      ACTIVE_CAR_STATUSES.includes(updateDealDto.status) &&
      RELEASE_CAR_STATUSES.includes(oldDeal.status);

    const includeRelations = {
      client: { select: { id: true, firstName: true, lastName: true } },
      dealInvestors: {
        include: {
          investor: {
            select: {
              id: true,
              lastName: true,
              firstName: true,
              middleName: true,
            },
          },
        },
      },
      car: { select: { id: true, make: true, model: true, vin: true } },
    };

    const processDealInvestors = async (tx: Prisma.TransactionClient) => {
      if (incomingInvestors && Array.isArray(incomingInvestors)) {
        const uniqueIds = new Set(
          incomingInvestors.map((inv) => inv.investorId),
        );
        if (uniqueIds.size !== incomingInvestors.length) {
          throw new BadRequestException('Переданы дубликаты инвесторов');
        }

        const currentInvestors = await tx.dealInvestor.findMany({
          where: { dealId: id },
          select: { id: true, investorId: true },
        });

        const incomingIds = incomingInvestors.map((inv) => inv.investorId);

        const toDelete = currentInvestors.filter(
          (c) => !incomingIds.includes(c.investorId),
        );
        if (toDelete.length > 0) {
          await tx.dealInvestor.deleteMany({
            where: { id: { in: toDelete.map((c) => c.id) } },
          });
        }

        for (const inv of incomingInvestors) {
          const existing = currentInvestors.find(
            (c) => c.investorId === inv.investorId,
          );

          const investorData = {
            investorTotalAmount: inv.investorTotalAmount,
            investorFirstPaymentDate: inv.investorFirstPaymentDate
              ? new Date(inv.investorFirstPaymentDate)
              : null,
            investorMarkupPercent: inv.investorMarkupPercent,
            investorMarkup: inv.investorMarkup,
            investorTotalReturn: inv.investorTotalReturn,
            investorMonthlyPayment: inv.investorMonthlyPayment,
          };

          if (existing) {
            await tx.dealInvestor.update({
              where: { id: existing.id },
              data: investorData,
            });
          } else {
            await tx.dealInvestor.create({
              data: {
                dealId: id,
                investorId: inv.investorId,
                ...investorData,
              },
            });
          }
        }
      }
    };

    let updatedDeal: DealWithInvestors;

    if (shouldReleaseCar) {
      updatedDeal = (await this.prisma.$transaction(async (tx) => {
        await tx.deal.update({ where: { id }, data });
        await processDealInvestors(tx);
        await tx.car.update({
          where: { id: oldDeal.carId },
          data: { status: CarStatus.IN_STOCK, clientId: null },
        });
        return tx.deal.findUnique({ where: { id }, include: includeRelations });
      })) as DealWithInvestors;
    } else if (shouldRestoreCar) {
      updatedDeal = (await this.prisma.$transaction(async (tx) => {
        await tx.deal.update({ where: { id }, data });
        await processDealInvestors(tx);
        await tx.car.update({
          where: { id: oldDeal.carId },
          data: { status: CarStatus.IN_WORK, clientId: oldDeal.clientId },
        });
        return tx.deal.findUnique({ where: { id }, include: includeRelations });
      })) as DealWithInvestors;
    } else {
      updatedDeal = (await this.prisma.$transaction(async (tx) => {
        await tx.deal.update({ where: { id }, data });
        await processDealInvestors(tx);
        return tx.deal.findUnique({ where: { id }, include: includeRelations });
      })) as DealWithInvestors;
    }

    await this.auditLogService.log({
      userId,
      action: 'UPDATE',
      entityType: 'DEAL',
      entityId: id,
      changes: this.buildDealChanges(oldDeal, updateDealDto, updatedDeal),
      summary: { contractNumber: updatedDeal.contractNumber },
      previousState: oldDeal,
      ipAddress,
      userAgent,
    });

    return updatedDeal;
  }

  async remove(
    id: string,
    userId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const deal = await this.prisma.deal.findUnique({
      where: { id },
      include: {
        _count: { select: { payments: true } },
      },
    });

    if (!deal) {
      throw new NotFoundException('Сделка не найдена');
    }

    if (deal._count.payments > 0) {
      throw new BadRequestException(
        'Нельзя удалить сделку с существующими платежами. Отмените сделку вместо удаления.',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.deal.delete({ where: { id } });

      await tx.car.update({
        where: { id: deal.carId },
        data: { status: CarStatus.IN_STOCK, clientId: null },
      });
    });

    await this.auditLogService.log({
      userId,
      action: 'DELETE',
      entityType: 'DEAL',
      entityId: id,
      changes: { deleted: { id } },
      summary: { contractNumber: deal.contractNumber },
      ipAddress,
      userAgent,
    });

    return { message: 'Сделка успешно удалена' };
  }

  async getActiveParties() {
    const where = { status: DealStatus.ACTIVE };

    const [clients, investors] = await Promise.all([
      this.prisma.client.findMany({
        where: { deals: { some: where } },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          middleName: true,
        },
        orderBy: { lastName: 'asc' },
      }),
      this.prisma.investor.findMany({
        where: { dealInvestors: { some: { deal: where } } },
        select: {
          id: true,
          lastName: true,
          firstName: true,
          middleName: true,
        },
        orderBy: { lastName: 'asc' },
      }),
    ]);

    return { clients, investors };
  }

  async getOverduePayments(): Promise<OverduePaymentDto[]> {
    const deals = await this.prisma.deal.findMany({
      where: {
        status: DealStatus.ACTIVE,
      },
      include: {
        client: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            middleName: true,
            phone: true,
          },
        },
        payments: {
          where: {
            direction: PaymentDirection.CLIENT_TO_COMPANY,
          },
          orderBy: {
            paymentDate: 'asc',
          },
        },
      },
    });

    const now = new Date();
    const todayUTC = new Date(
      Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()),
    );
    const MS_PER_DAY = 1000 * 60 * 60 * 24;
    const overdueList: OverduePaymentDto[] = [];

    for (const deal of deals) {
      const paidCount = deal.payments.length;

      if (paidCount >= deal.term) {
        continue;
      }

      const currentMonth = paidCount + 1;

      const d = new Date(deal.startDate);
      const baseDate = new Date(
        Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()),
      );

      const expectedDate = new Date(baseDate);
      expectedDate.setUTCMonth(expectedDate.getUTCMonth() + paidCount + 1);

      const daysUntilDue = Math.floor(
        (expectedDate.getTime() - todayUTC.getTime()) / MS_PER_DAY,
      );

      let status: 'warning' | 'critical' | 'overdue';
      if (daysUntilDue < 0) {
        status = 'overdue';
      } else if (daysUntilDue <= 1) {
        status = 'critical';
      } else if (daysUntilDue <= 3) {
        status = 'warning';
      } else {
        continue;
      }

      const clientName = [
        deal.client.lastName,
        deal.client.firstName,
        deal.client.middleName,
      ]
        .filter(Boolean)
        .join(' ');

      overdueList.push({
        dealId: deal.id,
        dealContractNumber: deal.contractNumber,
        clientId: deal.client.id,
        clientName,
        clientPhone: deal.client.phone,
        nextPaymentDate: expectedDate,
        monthlyPayment: Number(deal.monthlyPayment),
        status,
        daysUntilDue,
        currentMonth,
      });
    }

    return overdueList.sort((a, b) => a.daysUntilDue - b.daysUntilDue);
  }

  async getPaymentSchedule(
    clientId: string,
  ): Promise<ClientPaymentSchedulesDto> {
    const client = await this.prisma.client.findUnique({
      where: { id: clientId },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        middleName: true,
      },
    });

    if (!client) {
      throw new NotFoundException('Клиент не найден');
    }

    const deals = await this.prisma.deal.findMany({
      where: { clientId },
      include: {
        payments: {
          where: { direction: PaymentDirection.CLIENT_TO_COMPANY },
          orderBy: { paymentDate: 'asc' },
        },
      },
      orderBy: { startDate: 'desc' },
    });

    const now = new Date();
    now.setUTCHours(0, 0, 0, 0);

    const schedules: PaymentScheduleDto[] = deals.map((deal) => {
      const monthToPayment = new Map<number, (typeof deal.payments)[0]>();
      const sortedPayments = [...deal.payments].sort(
        (a, b) =>
          new Date(a.paymentDate).getTime() - new Date(b.paymentDate).getTime(),
      );

      for (const payment of sortedPayments) {
        const paymentDate = new Date(payment.paymentDate);
        paymentDate.setUTCHours(0, 0, 0, 0);

        let targetMonth = 1;
        let minDiff = Infinity;

        for (let monthIndex = 1; monthIndex <= deal.term; monthIndex++) {
          const dueDate = addMonthsSafe(deal.startDate, monthIndex);
          dueDate.setUTCHours(0, 0, 0, 0);

          const diff = Math.abs(paymentDate.getTime() - dueDate.getTime());

          if (diff < minDiff && !monthToPayment.has(monthIndex + 1)) {
            minDiff = diff;
            targetMonth = monthIndex + 1;
          }
        }

        monthToPayment.set(targetMonth, payment);
      }

      const payments: PaymentScheduleItem[] = [];

      for (let monthIndex = 1; monthIndex <= deal.term; monthIndex++) {
        const month = monthIndex + 1;
        const dueDate = addMonthsSafe(deal.startDate, monthIndex);
        dueDate.setUTCHours(0, 0, 0, 0);

        const actualPayment = monthToPayment.get(month);

        let status: 'paid' | 'pending' | 'overdue';
        let paymentId: string | undefined;
        let paidAt: Date | undefined;
        let amount: number | undefined;
        const id = deal.id || undefined;

        if (actualPayment) {
          status = 'paid';
          paymentId = actualPayment.id;
          paidAt = new Date(actualPayment.paymentDate);
          amount = Number(actualPayment.amount);
        } else {
          amount = Number(deal.monthlyPayment);

          if (
            deal.status === DealStatus.COMPLETED ||
            deal.status === DealStatus.CANCELLED ||
            deal.status === DealStatus.TERMINATED
          ) {
            status = 'pending';
          } else {
            const daysUntilDue = Math.floor(
              (dueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24),
            );
            status = daysUntilDue < 0 ? 'overdue' : 'pending';
          }
        }

        payments.push({
          id,
          month,
          dueDate,
          status,
          paymentId,
          paidAt,
          amount,
        });
      }

      return {
        dealId: deal.id,
        dealStatus: deal.status,
        dealContractNumber: deal.contractNumber,
        clientName: [client.lastName, client.firstName, client.middleName]
          .filter(Boolean)
          .join(' '),
        monthlyPayment: Number(deal.monthlyPayment),
        term: deal.term,
        startDate: deal.startDate,
        endDate: deal.endDate,
        payments,
      };
    });

    return {
      clientId: client.id,
      clientName: [client.lastName, client.firstName, client.middleName]
        .filter(Boolean)
        .join(' '),
      schedules,
    };
  }

  async getInvestorPaymentSchedule(
    investorId: string,
  ): Promise<InvestorPaymentSchedulesDto> {
    const investor = await this.prisma.investor.findUnique({
      where: { id: investorId },
      select: {
        id: true,
        lastName: true,
        firstName: true,
        middleName: true,
      },
    });

    if (!investor) {
      throw new NotFoundException('Инвестор не найден');
    }

    const dealInvestors = await this.prisma.dealInvestor.findMany({
      where: { investorId },
      include: {
        deal: {
          include: {
            payments: {
              where: {
                direction: PaymentDirection.COMPANY_TO_INVESTOR,
                investorId,
              },
              orderBy: { paymentDate: 'asc' },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const now = new Date();
    now.setUTCHours(0, 0, 0, 0);

    const investorName = [
      investor.lastName,
      investor.firstName,
      investor.middleName,
    ]
      .filter(Boolean)
      .join(' ');

    const schedules = dealInvestors.map((di) =>
      this.buildInvestorSchedule(
        di.deal,
        investor,
        Number(di.investorMonthlyPayment),
        di.investorFirstPaymentDate,
        di.deal.payments,
        now,
      ),
    );

    return {
      investorId: investor.id,
      investorName,
      schedules,
    };
  }

  async getDealInvestorSchedules(
    dealId: string,
  ): Promise<InvestorPaymentSchedulesDto[]> {
    const deal = await this.prisma.deal.findUnique({
      where: { id: dealId },
      include: {
        dealInvestors: {
          include: {
            investor: {
              select: {
                id: true,
                lastName: true,
                firstName: true,
                middleName: true,
              },
            },
          },
        },
        payments: {
          where: { direction: PaymentDirection.COMPANY_TO_INVESTOR },
          orderBy: { paymentDate: 'asc' },
        },
      },
    });

    if (!deal) {
      throw new NotFoundException('Сделка не найдена');
    }

    const now = new Date();
    now.setUTCHours(0, 0, 0, 0);

    const paymentsByInvestor = new Map<
      string,
      (typeof deal.payments)[number][]
    >();

    for (const payment of deal.payments) {
      if (payment.investorId) {
        const existing = paymentsByInvestor.get(payment.investorId);
        if (existing) {
          existing.push(payment);
        } else {
          paymentsByInvestor.set(payment.investorId, [payment]);
        }
      }
    }

    return deal.dealInvestors.map((di) => ({
      investorId: di.investor.id,
      investorName: [
        di.investor.lastName,
        di.investor.firstName,
        di.investor.middleName,
      ]
        .filter(Boolean)
        .join(' '),
      schedules: [
        this.buildInvestorSchedule(
          deal,
          di.investor,
          Number(di.investorMonthlyPayment),
          di.investorFirstPaymentDate,
          paymentsByInvestor.get(di.investorId) || [],
          now,
        ),
      ],
    }));
  }

  async getOverdueInvestorPayments(): Promise<OverdueInvestorPaymentDto[]> {
    const dealInvestors = await this.prisma.dealInvestor.findMany({
      where: { deal: { status: DealStatus.ACTIVE } },
      include: {
        investor: {
          select: {
            id: true,
            lastName: true,
            firstName: true,
            middleName: true,
            contactPerson: true,
            phone: true,
          },
        },
        deal: {
          include: {
            payments: {
              where: { direction: PaymentDirection.COMPANY_TO_INVESTOR },
              orderBy: { paymentDate: 'asc' },
            },
          },
        },
      },
    });

    const now = new Date();
    const todayUTC = new Date(
      Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()),
    );
    const MS_PER_DAY = 1000 * 60 * 60 * 24;
    const overdueList: OverdueInvestorPaymentDto[] = [];

    for (const di of dealInvestors) {
      const deal = di.deal;
      const investorPayments = deal.payments.filter(
        (p) => p.investorId === di.investorId,
      );
      const paidCount = investorPayments.length;

      if (paidCount >= deal.term) continue;

      const currentMonth = paidCount + 1;

      const dateInput = di.investorFirstPaymentDate || deal.startDate;
      const d = new Date(dateInput);
      const baseDate = new Date(
        Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()),
      );

      const expectedDate = new Date(baseDate);
      expectedDate.setUTCMonth(expectedDate.getUTCMonth() + paidCount);

      const daysUntilDue = Math.floor(
        (expectedDate.getTime() - todayUTC.getTime()) / MS_PER_DAY,
      );

      let status: 'warning' | 'critical' | 'overdue';
      if (daysUntilDue < 0) {
        status = 'overdue';
      } else if (daysUntilDue <= 1) {
        status = 'critical';
      } else if (daysUntilDue <= 3) {
        status = 'warning';
      } else {
        continue;
      }

      const investorName = [
        di.investor.lastName,
        di.investor.firstName,
        di.investor.middleName,
      ]
        .filter(Boolean)
        .join(' ');

      overdueList.push({
        dealId: deal.id,
        dealContractNumber: deal.contractNumber,
        investorId: di.investor.id,
        investorName,
        investorContactPerson: di.investor.contactPerson,
        investorPhone: di.investor.phone,
        nextPaymentDate: expectedDate,
        monthlyPayment: Number(di.investorMonthlyPayment),
        status,
        daysUntilDue,
        currentMonth,
      });
    }

    return overdueList.sort((a, b) => a.daysUntilDue - b.daysUntilDue);
  }

  private buildInvestorSchedule(
    deal: {
      id: string;
      status: DealStatus;
      contractNumber: string;
      startDate: Date;
      endDate: Date;
      term: number;
      payments: {
        id: string;
        amount: Prisma.Decimal;
        paymentDate: Date;
      }[];
    },
    investor: {
      id: string;
      lastName: string;
      firstName: string;
      middleName: string | null;
    },
    investorMonthlyPayment: number,
    investorFirstPaymentDate: Date | null,
    payments: (typeof deal.payments)[number][],
    now: Date,
  ): InvestorPaymentScheduleDto {
    const baseDate = investorFirstPaymentDate
      ? new Date(investorFirstPaymentDate)
      : new Date(deal.startDate);

    baseDate.setUTCHours(0, 0, 0, 0);

    const monthlyPayment = investorMonthlyPayment;

    const monthToPayment = new Map<number, (typeof payments)[number]>();
    const sortedPayments = [...payments].sort(
      (a, b) =>
        new Date(a.paymentDate).getTime() - new Date(b.paymentDate).getTime(),
    );

    for (const payment of sortedPayments) {
      const paymentDate = new Date(payment.paymentDate);
      paymentDate.setUTCHours(0, 0, 0, 0);

      let targetMonth = 1;
      let minDiff = Infinity;

      for (let monthIndex = 0; monthIndex < deal.term; monthIndex++) {
        const dueDate = addMonthsSafe(baseDate, monthIndex);
        dueDate.setUTCHours(0, 0, 0, 0);

        const diff = Math.abs(paymentDate.getTime() - dueDate.getTime());

        if (diff < minDiff && !monthToPayment.has(monthIndex + 1)) {
          minDiff = diff;
          targetMonth = monthIndex + 1;
        }
      }

      monthToPayment.set(targetMonth, payment);
    }

    const schedulePayments: InvestorPaymentScheduleItem[] = [];

    for (let monthIndex = 0; monthIndex < deal.term; monthIndex++) {
      const month = monthIndex + 1;
      const dueDate = addMonthsSafe(baseDate, monthIndex);
      dueDate.setUTCHours(0, 0, 0, 0);

      const actualPayment = monthToPayment.get(month);

      let status: 'paid' | 'pending' | 'overdue';
      let paymentId: string | undefined;
      let paidAt: Date | undefined;
      let amount: number;

      if (actualPayment) {
        status = 'paid';
        paymentId = actualPayment.id;
        paidAt = new Date(actualPayment.paymentDate);
        amount = Number(actualPayment.amount);
      } else {
        amount = monthlyPayment;

        if (
          deal.status === DealStatus.COMPLETED ||
          deal.status === DealStatus.CANCELLED ||
          deal.status === DealStatus.TERMINATED
        ) {
          status = 'pending';
        } else {
          const daysUntilDue = Math.floor(
            (dueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24),
          );
          status = daysUntilDue < 0 ? 'overdue' : 'pending';
        }
      }

      schedulePayments.push({
        id: deal.id,
        month,
        dueDate,
        status,
        paymentId,
        paidAt,
        amount,
      });
    }

    const investorName = [
      investor.lastName,
      investor.firstName,
      investor.middleName,
    ]
      .filter(Boolean)
      .join(' ');

    return {
      dealId: deal.id,
      dealStatus: deal.status,
      dealContractNumber: deal.contractNumber,
      investorName,
      monthlyPayment,
      term: deal.term,
      startDate: deal.startDate,
      endDate: deal.endDate,
      payments: schedulePayments,
    };
  }

  private buildDealChanges(
    oldDeal: DealWithInvestors,
    dto: UpdateDealDto,
    newDeal: DealWithInvestors,
  ): Record<string, unknown> {
    const changes: Record<string, { old: unknown; new: unknown } | unknown[]> =
      {};

    if (
      dto.contractNumber !== undefined &&
      this.auditLogService.hasChanged(
        oldDeal.contractNumber,
        dto.contractNumber,
      )
    ) {
      changes.contractNumber = {
        old: oldDeal.contractNumber,
        new: dto.contractNumber,
      };
    }

    if (
      dto.status !== undefined &&
      this.auditLogService.hasChanged(oldDeal.status, dto.status)
    ) {
      changes.status = { old: oldDeal.status, new: dto.status };
    }

    if (
      dto.term !== undefined &&
      this.auditLogService.hasChanged(oldDeal.term, dto.term)
    ) {
      changes.term = { old: oldDeal.term, new: dto.term };
    }

    if (dto.startDate !== undefined) {
      const oldFormatted = this.auditLogService.formatDate(oldDeal.startDate);
      const newFormatted = this.auditLogService.formatDate(dto.startDate);
      if (oldFormatted !== newFormatted) {
        changes.startDate = { old: oldFormatted, new: newFormatted };
      }
    }

    if (dto.endDate !== undefined) {
      const oldFormatted = this.auditLogService.formatDate(oldDeal.endDate);
      const newFormatted = this.auditLogService.formatDate(dto.endDate);
      if (oldFormatted !== newFormatted) {
        changes.endDate = { old: oldFormatted, new: newFormatted };
      }
    }

    if (dto.firstPayment !== undefined) {
      const oldNum = this.auditLogService.formatDecimal(oldDeal.firstPayment);
      if (oldNum !== dto.firstPayment) {
        changes.firstPayment = { old: oldNum, new: dto.firstPayment };
      }
    }

    if (dto.monthlyPayment !== undefined) {
      const oldNum = this.auditLogService.formatDecimal(oldDeal.monthlyPayment);
      if (oldNum !== dto.monthlyPayment) {
        changes.monthlyPayment = { old: oldNum, new: dto.monthlyPayment };
      }
    }

    if (dto.finalCarPrice !== undefined) {
      const oldNum = this.auditLogService.formatDecimal(oldDeal.finalCarPrice);
      if (oldNum !== dto.finalCarPrice) {
        changes.finalCarPrice = { old: oldNum, new: dto.finalCarPrice };
      }
    }

    if (dto.clientTotalAmount !== undefined) {
      const oldNum = this.auditLogService.formatDecimal(
        oldDeal.clientTotalAmount,
      );
      if (oldNum !== dto.clientTotalAmount) {
        changes.clientTotalAmount = { old: oldNum, new: dto.clientTotalAmount };
      }
    }

    if (dto.investors) {
      // ✅ Строгая типизация структуры изменений инвестора
      type InvestorChange =
        | {
            investorId: string;
            investorName: string;
            type: 'updated';
            changes: Record<
              string,
              { old: string | number; new: string | number }
            >;
          }
        | {
            investorId: string;
            investorName: string;
            type: 'added' | 'removed';
            data: Record<string, string | number>;
          };

      const investorChanges: InvestorChange[] = [];

      // ✅ Строгая типизация аргумента функции getName
      const getName = (inv: {
        lastName: string;
        firstName: string;
        middleName: string | null;
      }) =>
        [inv.lastName, inv.firstName, inv.middleName].filter(Boolean).join(' ');

      // ✅ Тип элементов Map выводится автоматически из oldDeal.dealInvestors
      const oldMap = new Map(
        oldDeal.dealInvestors.map((di) => [di.investor.id, di]),
      );
      const newMap = new Map(
        newDeal.dealInvestors.map((di) => [di.investor.id, di]),
      );

      // 1. Проверяем обновленных и новых инвесторов
      for (const [investorId, newDi] of newMap) {
        const oldDi = oldMap.get(investorId);
        const name = getName(newDi.investor);

        if (oldDi) {
          // Инвестор уже был, ищем изменения в конкретных полях
          const fieldChanges: Record<
            string,
            { old: string | number; new: string | number }
          > = {};

          // ✅ as const делает массив readonly, чтобы TypeScript знал точные ключи
          const fieldsToCheck = [
            'investorTotalAmount',
            'investorMarkupPercent',
            'investorMarkup',
            'investorTotalReturn',
            'investorMonthlyPayment',
          ] as const;

          for (const field of fieldsToCheck) {
            const oldVal = this.auditLogService.formatDecimal(oldDi[field]);
            const newVal = this.auditLogService.formatDecimal(newDi[field]);

            if (oldVal !== newVal) {
              fieldChanges[field] = { old: oldVal, new: newVal };
            }
          }

          // Если есть изменения, добавляем в лог
          if (Object.keys(fieldChanges).length > 0) {
            investorChanges.push({
              investorId,
              investorName: name,
              type: 'updated',
              changes: fieldChanges,
            });
          }
        } else {
          // Инвестор был добавлен
          investorChanges.push({
            investorId,
            investorName: name,
            type: 'added',
            data: {
              investorTotalAmount: this.auditLogService.formatDecimal(
                newDi.investorTotalAmount,
              ),
              investorMarkupPercent: this.auditLogService.formatDecimal(
                newDi.investorMarkupPercent,
              ),
              investorMarkup: this.auditLogService.formatDecimal(
                newDi.investorMarkup,
              ),
              investorTotalReturn: this.auditLogService.formatDecimal(
                newDi.investorTotalReturn,
              ),
              investorMonthlyPayment: this.auditLogService.formatDecimal(
                newDi.investorMonthlyPayment,
              ),
            },
          });
        }
      }

      // 2. Проверяем удаленных инвесторов
      for (const [investorId, oldDi] of oldMap) {
        if (!newMap.has(investorId)) {
          investorChanges.push({
            investorId,
            investorName: getName(oldDi.investor),
            type: 'removed',
            data: {
              investorTotalAmount: this.auditLogService.formatDecimal(
                oldDi.investorTotalAmount,
              ),
              investorMarkupPercent: this.auditLogService.formatDecimal(
                oldDi.investorMarkupPercent,
              ),
              investorMarkup: this.auditLogService.formatDecimal(
                oldDi.investorMarkup,
              ),
              investorTotalReturn: this.auditLogService.formatDecimal(
                oldDi.investorTotalReturn,
              ),
              investorMonthlyPayment: this.auditLogService.formatDecimal(
                oldDi.investorMonthlyPayment,
              ),
            },
          });
        }
      }

      if (investorChanges.length > 0) {
        changes.investors = investorChanges;
      }
    }

    if (
      dto.comments !== undefined &&
      this.auditLogService.hasChanged(oldDeal.comments, dto.comments)
    ) {
      changes.comments = { old: oldDeal.comments, new: dto.comments };
    }

    if (dto.notes !== undefined) {
      const oldNotes = Array.isArray(oldDeal.notes)
        ? oldDeal.notes.join('\n')
        : '';
      const newNotes = Array.isArray(dto.notes) ? dto.notes.join('\n') : '';
      if (oldNotes !== newNotes) {
        changes.notes = { old: oldNotes, new: newNotes };
      }
    }

    return { updated: changes };
  }
}
