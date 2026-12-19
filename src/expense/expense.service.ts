import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';

import { CreateExpenseDto } from './dto/create-expense.dto';
import { UpdateExpenseDto } from './dto/update-expense.dto';

import { ExpenseType } from '@prisma/client';
import { PrismaService } from 'prisma/prisma.service';
import { ExpenseResponse } from './expense.types';
import { PaginatedResponse } from 'src/common/types/paginated-response.type';
import { AuditLogService } from 'src/audit-log/audit-log.service';

@Injectable()
export class ExpenseService {
  constructor(
    private prisma: PrismaService,
    private auditLogService: AuditLogService,
  ) {}

  async create(
    createExpenseDto: CreateExpenseDto,
    authorId: string,
    userId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    if (createExpenseDto.type === ExpenseType.CAR && !createExpenseDto.carId) {
      throw new BadRequestException(
        'Для расхода по машине необходимо указать машину (carId)',
      );
    }

    if (createExpenseDto.carId) {
      const car = await this.prisma.car.findUnique({
        where: { id: createExpenseDto.carId },
      });
      if (!car) {
        throw new NotFoundException('Машина не найдена');
      }
    }

    const expense = await this.prisma.expense.create({
      data: {
        ...createExpenseDto,
        authorId,
      },
      include: {
        car: true,
        author: {
          select: { id: true, name: true, login: true },
        },
      },
    });

    await this.auditLogService.log({
      userId,
      action: 'CREATE',
      entityType: 'EXPENSE',
      entityId: expense.id,
      changes: {
        created: {
          amount: this.auditLogService.formatDecimal(expense.amount),
          type: expense.type,
          carId: expense.carId,
          comments: expense.comments,
        },
      },
      summary: {
        amount: String(this.auditLogService.formatDecimal(expense.amount)),
        expenseType: expense.type,
      },
      ipAddress,
      userAgent,
    });

    return expense;
  }

  async findAll(params?: {
    carId?: string;
    type?: ExpenseType;
    page?: number;
    limit?: number;
  }): Promise<PaginatedResponse<ExpenseResponse>> {
    const { carId, type, page = 1, limit = 20 } = params || {};
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      this.prisma.expense.findMany({
        where: {
          ...(carId && { carId }),
          ...(type && { type }),
        },
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          type: true,
          amount: true,
          comments: true,
          notes: true,

          createdAt: true,
          updatedAt: true,

          car: {
            select: {
              id: true,
              make: true,
              model: true,
              year: true,
              vin: true,
              licensePlate: true,
              color: true,
              status: true,
            },
          },

          author: {
            select: {
              id: true,
              name: true,
              role: true,
            },
          },
        },
      }),
      this.prisma.expense.count({
        where: {
          ...(carId && { carId }),
          ...(type && { type }),
        },
      }),
    ]);

    return {
      data: items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(id: string): Promise<ExpenseResponse> {
    const expense = await this.prisma.expense.findUnique({
      where: { id },
      select: {
        id: true,
        type: true,
        amount: true,
        comments: true,
        notes: true,

        createdAt: true,
        updatedAt: true,

        car: {
          select: {
            id: true,
            make: true,
            model: true,
            year: true,
            vin: true,
            licensePlate: true,
            color: true,
            status: true,
          },
        },

        author: {
          select: {
            id: true,
            name: true,
            role: true,
          },
        },
      },
    });

    if (!expense) {
      throw new NotFoundException('Расход не найден');
    }

    return expense;
  }

  async update(
    id: string,
    updateExpenseDto: UpdateExpenseDto,
    userId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const oldExpense = await this.prisma.expense.findUnique({ where: { id } });
    if (!oldExpense) throw new NotFoundException('Расход не найден');

    if (updateExpenseDto.type === ExpenseType.CAR && !updateExpenseDto.carId) {
      throw new BadRequestException(
        'Для расхода по машине необходимо указать машину (carId)',
      );
    }

    const updatedExpense = await this.prisma.expense.update({
      where: { id },
      data: updateExpenseDto,
      include: {
        car: true,
        author: { select: { id: true, name: true } },
      },
    });

    const changes: Record<string, { old: unknown; new: unknown }> = {};

    if (updateExpenseDto.amount !== undefined) {
      const oldAmount = this.auditLogService.formatDecimal(oldExpense.amount);
      if (oldAmount !== updateExpenseDto.amount) {
        changes.amount = { old: oldAmount, new: updateExpenseDto.amount };
      }
    }

    if (
      updateExpenseDto.type !== undefined &&
      this.auditLogService.hasChanged(oldExpense.type, updateExpenseDto.type)
    ) {
      changes.type = { old: oldExpense.type, new: updateExpenseDto.type };
    }

    if (
      updateExpenseDto.carId !== undefined &&
      this.auditLogService.hasChanged(oldExpense.carId, updateExpenseDto.carId)
    ) {
      changes.carId = { old: oldExpense.carId, new: updateExpenseDto.carId };
    }

    if (
      updateExpenseDto.comments !== undefined &&
      this.auditLogService.hasChanged(
        oldExpense.comments,
        updateExpenseDto.comments,
      )
    ) {
      changes.comments = {
        old: oldExpense.comments,
        new: updateExpenseDto.comments,
      };
    }

    if (updateExpenseDto.notes !== undefined) {
      const oldNotes = Array.isArray(oldExpense.notes)
        ? oldExpense.notes.join('\n')
        : '';
      const newNotes = Array.isArray(updateExpenseDto.notes)
        ? updateExpenseDto.notes.join('\n')
        : '';
      if (oldNotes !== newNotes) {
        changes.notes = { old: oldNotes, new: newNotes };
      }
    }

    await this.auditLogService.log({
      userId,
      action: 'UPDATE',
      entityType: 'EXPENSE',
      entityId: id,
      changes: { updated: changes },
      summary: {
        amount: String(
          this.auditLogService.formatDecimal(updatedExpense.amount),
        ),
        expenseType: updatedExpense.type,
      },
      previousState: oldExpense,
      ipAddress,
      userAgent,
    });

    return updatedExpense;
  }

  async remove(
    id: string,
    userId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const expense = await this.prisma.expense.findUnique({
      where: { id },
      select: { id: true, amount: true, type: true },
    });

    if (!expense) throw new NotFoundException('Расход не найден');

    await this.prisma.expense.delete({ where: { id } });

    await this.auditLogService.log({
      userId,
      action: 'DELETE',
      entityType: 'EXPENSE',
      entityId: id,
      changes: { deleted: { id } },
      summary: {
        amount: String(this.auditLogService.formatDecimal(expense.amount)),
        expenseType: expense.type,
      },
      ipAddress,
      userAgent,
    });

    return { message: 'Расход успешно удалён' };
  }
}
