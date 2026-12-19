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
import * as fs from 'fs/promises';
import * as path from 'path';
import { AuditLogService } from 'src/audit-log/audit-log.service';

@Injectable()
export class PaymentsService {
  constructor(
    private prisma: PrismaService,
    private auditLogService: AuditLogService,
  ) {}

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

  async create(
    createPaymentDto: CreatePaymentDto,
    userId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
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

    await this.auditLogService.log({
      userId,
      action: 'CREATE',
      entityType: 'PAYMENT',
      entityId: payment.id,
      changes: {
        created: {
          amount: this.auditLogService.formatDecimal(payment.amount),
          direction: payment.direction,
          paymentDate: this.auditLogService.formatDate(payment.paymentDate),
          dealId: payment.dealId,
          investorId: payment.investorId,
          comments: payment.comments,
        },
      },
      summary: {
        amount: String(this.auditLogService.formatDecimal(payment.amount)),
        contractNumber: payment.deal.contractNumber,
      },
      ipAddress,
      userAgent,
    });

    return {
      ...payment,
      amount: Number(payment.amount),
    };
  }

  async update(
    id: string,
    updatePaymentDto: UpdatePaymentDto,
    userId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const oldPayment = await this.prisma.payment.findUnique({
      where: { id },
      include: {
        deal: {
          include: {
            dealInvestors: { select: { investorId: true } },
          },
        },
      },
    });

    if (!oldPayment) throw new NotFoundException('Платеж не найден');

    if (
      updatePaymentDto.direction === PaymentDirection.COMPANY_TO_INVESTOR &&
      !updatePaymentDto.investorId
    ) {
      throw new BadRequestException(
        'Для платежей инвестору необходимо указать инвестора',
      );
    }

    if (updatePaymentDto.investorId) {
      const isInvestorInDeal = oldPayment.deal.dealInvestors.some(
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

    const changes: Record<string, { old: unknown; new: unknown }> = {};

    if (updatePaymentDto.amount !== undefined) {
      const oldAmount = this.auditLogService.formatDecimal(oldPayment.amount);
      if (oldAmount !== updatePaymentDto.amount) {
        changes.amount = { old: oldAmount, new: updatePaymentDto.amount };
      }
    }

    if (
      updatePaymentDto.direction !== undefined &&
      this.auditLogService.hasChanged(
        oldPayment.direction,
        updatePaymentDto.direction,
      )
    ) {
      changes.direction = {
        old: oldPayment.direction,
        new: updatePaymentDto.direction,
      };
    }

    if (updatePaymentDto.paymentDate !== undefined) {
      const oldFormatted = this.auditLogService.formatDate(
        oldPayment.paymentDate,
      );
      const newFormatted = this.auditLogService.formatDate(
        updatePaymentDto.paymentDate,
      );
      if (oldFormatted !== newFormatted) {
        changes.paymentDate = { old: oldFormatted, new: newFormatted };
      }
    }

    if (updatePaymentDto.investorId !== undefined) {
      const newValue = updatePaymentDto.investorId || null;
      if (this.auditLogService.hasChanged(oldPayment.investorId, newValue)) {
        changes.investorId = { old: oldPayment.investorId, new: newValue };
      }
    }

    if (
      updatePaymentDto.comments !== undefined &&
      this.auditLogService.hasChanged(
        oldPayment.comments,
        updatePaymentDto.comments,
      )
    ) {
      changes.comments = {
        old: oldPayment.comments,
        new: updatePaymentDto.comments,
      };
    }

    if (updatePaymentDto.notes !== undefined) {
      const oldNotes = Array.isArray(oldPayment.notes)
        ? oldPayment.notes.join('\n')
        : '';
      const newNotes = Array.isArray(updatePaymentDto.notes)
        ? updatePaymentDto.notes.join('\n')
        : '';
      if (oldNotes !== newNotes) {
        changes.notes = { old: oldNotes, new: newNotes };
      }
    }

    await this.auditLogService.log({
      userId,
      action: 'UPDATE',
      entityType: 'PAYMENT',
      entityId: id,
      changes: { updated: changes },
      summary: {
        amount: String(
          this.auditLogService.formatDecimal(updatedPayment.amount),
        ),
        contractNumber: updatedPayment.deal.contractNumber,
      },
      previousState: oldPayment,
      ipAddress,
      userAgent,
    });

    return {
      ...updatedPayment,
      amount: Number(updatedPayment.amount),
    };
  }

  async remove(
    id: string,
    userId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const payment = await this.prisma.payment.findUnique({
      where: { id },
      include: {
        deal: { select: { id: true, contractNumber: true } },
        documents: {
          select: { id: true, storagePath: true },
        },
      },
    });

    if (!payment) throw new NotFoundException('Платеж не найден');

    await this.prisma.$transaction(async (tx) => {
      await tx.document.deleteMany({ where: { paymentId: id } });
      await tx.payment.delete({ where: { id } });
    });

    for (const doc of payment.documents) {
      try {
        const absolutePath = path.join(process.cwd(), doc.storagePath);
        await fs.unlink(absolutePath);
      } catch (error) {
        console.warn(`Не удалось удалить файл документа ${doc.id}:`, error);
      }
    }

    await this.auditLogService.log({
      userId,
      action: 'DELETE',
      entityType: 'PAYMENT',
      entityId: id,
      changes: { deleted: { id } },
      summary: {
        amount: String(this.auditLogService.formatDecimal(payment.amount)),
        contractNumber: payment.deal.contractNumber,
      },
      ipAddress,
      userAgent,
    });

    return { message: 'Платеж и его документы успешно удалены' };
  }
}
