import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PaymentDirection, Prisma } from '@prisma/client';
import { CreatePaymentDto, UpdatePaymentDto, FindAllPaymentsDto } from './dto';
import { PrismaService } from 'prisma/prisma.service';
import { PaginatedResponse } from 'src/common/types/paginated-response.type';
import { PaymentResponse, PaymentsListResponse } from './payments.types';

@Injectable()
export class PaymentsService {
  constructor(private prisma: PrismaService) {}

  async findAll(
    query: FindAllPaymentsDto,
  ): Promise<PaginatedResponse<PaymentsListResponse>> {
    const {
      dealId,
      investorId,
      direction,
      dateFrom,
      dateTo,
      page = 1,
      limit = 20,
    } = query;
    const skip = (page - 1) * limit;

    const where: Prisma.PaymentWhereInput = {};

    if (dealId) {
      where.dealId = dealId;
    }

    if (investorId) {
      where.investorId = investorId;
    }

    if (direction) {
      where.direction = direction;
    }

    if (dateFrom || dateTo) {
      where.paymentDate = {};
      if (dateFrom) {
        where.paymentDate.gte = new Date(dateFrom);
      }
      if (dateTo) {
        where.paymentDate.lte = new Date(dateTo);
      }
    }

    const [payments, total] = await Promise.all([
      this.prisma.payment.findMany({
        where,
        skip,
        take: limit,
        orderBy: { paymentDate: 'desc' },
        select: {
          id: true,
          direction: true,
          amount: true,
          paymentDate: true,
          investorId: true,
          comments: true,
          createdAt: true,

          deal: {
            select: {
              id: true,
              contractNumber: true,

              client: {
                select: {
                  id: true,
                  firstName: true,
                  lastName: true,
                  middleName: true,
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
                      type: true,
                    },
                  },
                },
              },

              car: {
                select: {
                  id: true,
                  make: true,
                  model: true,
                  color: true,
                  year: true,
                  licensePlate: true,
                  vin: true,
                },
              },
            },
          },

          investor: {
            select: {
              id: true,
              lastName: true,
              firstName: true,
              middleName: true,
              type: true,
            },
          },
        },
      }),
      this.prisma.payment.count({ where }),
    ]);

    return {
      data: payments,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(id: string): Promise<PaymentResponse> {
    const payment = await this.prisma.payment.findUnique({
      where: { id },
      select: {
        id: true,
        direction: true,
        amount: true,
        paymentDate: true,
        comments: true,
        notes: true,
        investorId: true,
        createdAt: true,
        updatedAt: true,

        deal: {
          select: {
            id: true,
            contractNumber: true,
            comments: true,

            client: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                middleName: true,
                phone: true,
                email: true,
                comments: true,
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
                    type: true,
                  },
                },
              },
            },

            car: {
              select: {
                id: true,
                make: true,
                model: true,
                color: true,
                year: true,
                licensePlate: true,
                vin: true,
                equipment: true,
                showroom: true,
                purchasePrice: true,
                sellingPrice: true,
              },
            },
          },
        },

        investor: {
          select: {
            id: true,
            lastName: true,
            firstName: true,
            middleName: true,
            type: true,
            contactPerson: true,
            phone: true,
            bankDetails: true,
          },
        },

        documents: {
          select: {
            id: true,
            originalName: true,
            type: true,
            mimeType: true,
            size: true,
            createdAt: true,
            comments: true,
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!payment) {
      throw new NotFoundException('Платеж не найден');
    }

    return payment;
  }

  async create(createPaymentDto: CreatePaymentDto) {
    const deal = await this.prisma.deal.findUnique({
      where: { id: createPaymentDto.dealId },
      include: {
        dealInvestors: {
          select: { investorId: true },
        },
      },
    });

    if (!deal) {
      throw new NotFoundException('Сделка не найдена');
    }

    if (
      createPaymentDto.direction === PaymentDirection.COMPANY_TO_INVESTOR &&
      !createPaymentDto.investorId
    ) {
      throw new BadRequestException(
        'Для платежей инвестору необходимо указать инвестора',
      );
    }

    if (createPaymentDto.investorId) {
      const isInvestorInDeal = deal.dealInvestors.some(
        (di) => di.investorId === createPaymentDto.investorId,
      );

      if (!isInvestorInDeal) {
        throw new BadRequestException(
          'Указанный инвестор не участвует в данной сделке',
        );
      }
    }

    if (
      createPaymentDto.direction === PaymentDirection.CLIENT_TO_COMPANY &&
      createPaymentDto.investorId
    ) {
      throw new BadRequestException(
        'Для платежей клиента нельзя указывать инвестора',
      );
    }

    const payment = await this.prisma.payment.create({
      data: {
        dealId: createPaymentDto.dealId,
        direction: createPaymentDto.direction,
        amount: createPaymentDto.amount,
        paymentDate: new Date(createPaymentDto.paymentDate),
        investorId: createPaymentDto.investorId || null,
        comments: createPaymentDto.comments,
        notes: createPaymentDto.notes,
      },
      include: {
        deal: {
          select: {
            id: true,
            contractNumber: true,
            client: { select: { firstName: true, lastName: true } },
            dealInvestors: {
              include: {
                investor: {
                  select: { id: true, lastName: true, firstName: true },
                },
              },
            },
          },
        },
        investor: {
          select: {
            id: true,
            lastName: true,
            firstName: true,
          },
        },
      },
    });

    return {
      ...payment,
      amount: Number(payment.amount),
    };
  }

  async update(id: string, updatePaymentDto: UpdatePaymentDto) {
    const payment = await this.prisma.payment.findUnique({
      where: { id },
      include: {
        deal: {
          include: {
            dealInvestors: {
              select: { investorId: true },
            },
          },
        },
      },
    });

    if (!payment) {
      throw new NotFoundException('Платеж не найден');
    }

    if (
      updatePaymentDto.direction === PaymentDirection.COMPANY_TO_INVESTOR &&
      !updatePaymentDto.investorId
    ) {
      throw new BadRequestException(
        'Для платежей инвестору необходимо указать инвестора',
      );
    }

    if (updatePaymentDto.investorId) {
      const isInvestorInDeal = payment.deal.dealInvestors.some(
        (di) => di.investorId === updatePaymentDto.investorId,
      );

      if (!isInvestorInDeal) {
        throw new BadRequestException(
          'Указанный инвестор не участвует в данной сделке',
        );
      }
    }

    if (
      updatePaymentDto.direction === PaymentDirection.CLIENT_TO_COMPANY &&
      updatePaymentDto.investorId
    ) {
      throw new BadRequestException(
        'Для платежей клиента нельзя указывать инвестора',
      );
    }

    const updatedPayment = await this.prisma.payment.update({
      where: { id },
      data: {
        ...updatePaymentDto,
        investorId:
          updatePaymentDto.investorId !== undefined
            ? updatePaymentDto.investorId
            : null,
        paymentDate: updatePaymentDto.paymentDate
          ? new Date(updatePaymentDto.paymentDate)
          : undefined,
      },
      include: {
        deal: {
          select: {
            id: true,
            contractNumber: true,
            client: { select: { firstName: true, lastName: true } },
            dealInvestors: {
              include: {
                investor: {
                  select: { id: true, lastName: true, firstName: true },
                },
              },
            },
          },
        },

        investor: {
          select: {
            id: true,
            lastName: true,
            firstName: true,
            middleName: true,
            type: true,
            contactPerson: true,
            phone: true,
            bankDetails: true,
          },
        },
        documents: {
          select: {
            id: true,
            originalName: true,
            type: true,
            mimeType: true,
            size: true,
            createdAt: true,
            comments: true,
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    return {
      ...updatedPayment,
      amount: Number(updatedPayment.amount),
    };
  }

  async remove(id: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { id },
      include: {
        _count: { select: { documents: true } },
      },
    });

    if (!payment) {
      throw new NotFoundException('Платеж не найден');
    }

    if (payment._count.documents > 0) {
      throw new BadRequestException(
        'Нельзя удалить платеж с прикрепленными документами. Сначала удалите документы.',
      );
    }

    await this.prisma.payment.delete({ where: { id } });

    return { message: 'Платеж успешно удален' };
  }
}
