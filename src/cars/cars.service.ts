import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { DealStatus, Prisma } from '@prisma/client';
import { CreateCarDto, UpdateCarDto, FindAllCarsDto } from './dto';
import { PrismaService } from 'prisma/prisma.service';
import { PaginatedResponse } from 'src/common/types/paginated-response.type';
import { CarResponse, CarsListResponse } from './cars.types';
import { AuditLogService } from 'src/audit-log/audit-log.service';

@Injectable()
export class CarsService {
  constructor(
    private prisma: PrismaService,
    private auditLogService: AuditLogService,
  ) {}

  async findAll(
    query: FindAllCarsDto,
  ): Promise<PaginatedResponse<CarsListResponse>> {
    const { search, status, page = 1, limit = 20 } = query;
    const skip = (page - 1) * limit;

    const where: Prisma.CarWhereInput = {};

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
            { make: { contains: word, mode: 'insensitive' } },
            { model: { contains: word, mode: 'insensitive' } },
            { vin: { contains: word, mode: 'insensitive' } },
            { licensePlate: { contains: word, mode: 'insensitive' } },
            { color: { contains: word, mode: 'insensitive' } },
          ],
        }));
      }
    }

    const [cars, total] = await Promise.all([
      this.prisma.car.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          make: true,
          model: true,
          year: true,
          color: true,
          licensePlate: true,
          vin: true,
          status: true,
          sellingPrice: true,
          client: {
            select: {
              firstName: true,
              lastName: true,
              middleName: true,
            },
          },
        },
      }),
      this.prisma.car.count({ where }),
    ]);

    return {
      data: cars,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(id: string): Promise<CarResponse> {
    const car = await this.prisma.car.findUnique({
      where: { id },
      select: {
        id: true,
        make: true,
        model: true,
        year: true,
        color: true,
        licensePlate: true,
        vin: true,
        equipment: true,
        purchasePrice: true,
        sellingPrice: true,
        showroom: true,
        status: true,
        comments: true,
        notes: true,
        clientId: true,
        createdAt: true,
        updatedAt: true,

        client: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            middleName: true,
          },
        },

        deals: {
          select: {
            id: true,
            contractNumber: true,
            status: true,
            startDate: true,
            endDate: true,
            monthlyPayment: true,
            clientTotalAmount: true,
          },
          orderBy: { startDate: 'desc' },
        },

        documents: {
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
          orderBy: { createdAt: 'desc' },
        },

        expenses: {
          select: {
            id: true,
            amount: true,
            comments: true,
            createdAt: true,
            author: {
              select: {
                name: true,
              },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!car) {
      throw new NotFoundException('Машина не найдена');
    }

    return car;
  }

  async create(
    createCarDto: CreateCarDto,
    userId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    if (createCarDto.vin) {
      const existingVin = await this.prisma.car.findUnique({
        where: { vin: createCarDto.vin },
      });

      if (existingVin) {
        throw new ConflictException('Машина с таким VIN уже существует');
      }
    }

    if (createCarDto.sellingPrice < createCarDto.purchasePrice) {
      throw new BadRequestException(
        'Цена продажи не может быть ниже цены покупки',
      );
    }

    if (createCarDto.licensePlate) {
      const existingPlate = await this.prisma.car.findUnique({
        where: { licensePlate: createCarDto.licensePlate },
      });

      if (existingPlate) {
        throw new ConflictException('Машина с таким госномером уже существует');
      }
    }

    const car = await this.prisma.car.create({ data: createCarDto });

    await this.auditLogService.log({
      userId,
      action: 'CREATE',
      entityType: 'CAR',
      entityId: car.id,
      changes: {
        created: createCarDto,
      },
      summary: {
        make: car.make,
        model: car.model,
        licensePlate: car.licensePlate || 'Без номера',
      },
      ipAddress,
      userAgent,
    });

    return car;
  }

  async update(
    id: string,
    updateCarDto: UpdateCarDto,
    userId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const oldCar = await this.prisma.car.findUnique({ where: { id } });
    if (!oldCar) throw new NotFoundException('Машина не найдена');

    const finalPurchasePrice =
      updateCarDto.purchasePrice ?? oldCar.purchasePrice;
    const finalSellingPrice = updateCarDto.sellingPrice ?? oldCar.sellingPrice;

    if (finalSellingPrice < finalPurchasePrice) {
      throw new BadRequestException(
        'Цена продажи не может быть ниже цены покупки',
      );
    }

    if (updateCarDto.vin && updateCarDto.vin !== oldCar.vin) {
      const existingVin = await this.prisma.car.findUnique({
        where: { vin: updateCarDto.vin },
      });

      if (existingVin) {
        throw new ConflictException('Машина с таким VIN уже существует');
      }
    }

    if (
      updateCarDto.licensePlate &&
      updateCarDto.licensePlate !== oldCar.licensePlate
    ) {
      const existingPlate = await this.prisma.car.findUnique({
        where: { licensePlate: updateCarDto.licensePlate },
      });

      if (existingPlate) {
        throw new ConflictException('Машина с таким госномером уже существует');
      }
    }

    const updatedCar = await this.prisma.car.update({
      where: { id },
      data: updateCarDto,
    });

    const changes: Record<string, { old: any; new: any }> = {};

    const simpleFields = [
      'make',
      'model',
      'color',
      'equipment',
      'licensePlate',
      'vin',
      'comments',
      'notes',
    ] as const;
    for (const field of simpleFields) {
      if (
        updateCarDto[field] !== undefined &&
        this.auditLogService.hasChanged(oldCar[field], updateCarDto[field])
      ) {
        changes[field] = { old: oldCar[field], new: updateCarDto[field] };
      }
    }

    if (updateCarDto.purchasePrice !== undefined) {
      const oldPrice = this.auditLogService.formatDecimal(oldCar.purchasePrice);
      if (oldPrice !== updateCarDto.purchasePrice) {
        changes.purchasePrice = {
          old: oldPrice,
          new: updateCarDto.purchasePrice,
        };
      }
    }

    if (updateCarDto.year !== undefined) {
      const oldYear = this.auditLogService.formatDecimal(oldCar.year);
      if (oldYear !== updateCarDto.year) {
        changes.purchasePrice = {
          old: oldYear,
          new: updateCarDto.year,
        };
      }
    }

    if (updateCarDto.sellingPrice !== undefined) {
      const oldPrice = this.auditLogService.formatDecimal(oldCar.sellingPrice);
      if (oldPrice !== updateCarDto.sellingPrice) {
        changes.sellingPrice = {
          old: oldPrice,
          new: updateCarDto.sellingPrice,
        };
      }
    }

    await this.auditLogService.log({
      userId: userId,
      action: 'UPDATE',
      entityType: 'CAR',
      entityId: id,
      changes: { updated: changes },
      summary: {
        make: updatedCar.make,
        model: updatedCar.model,
        licensePlate: updatedCar.licensePlate || 'Без номера',
      },
      previousState: oldCar,
      ipAddress,
      userAgent,
    });

    return updatedCar;
  }

  async remove(
    id: string,
    userId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const car = await this.prisma.car.findUnique({
      where: { id },
      include: {
        deals: {
          where: {
            status: {
              in: [DealStatus.ACTIVE, DealStatus.DRAFT],
            },
          },
          select: { id: true },
        },
      },
    });

    if (!car) {
      throw new NotFoundException('Машина не найдена');
    }

    if (car.deals.length > 0) {
      throw new BadRequestException('Нельзя удалить машину с активной сделкой');
    }

    await this.prisma.car.delete({ where: { id } });

    await this.auditLogService.log({
      userId,
      action: 'DELETE',
      entityType: 'CAR',
      entityId: id,
      changes: { deleted: { id } },
      summary: {
        make: car.make,
        model: car.model,
        licensePlate: car.licensePlate || 'Без номера',
      },
      ipAddress,
      userAgent,
    });

    return { message: 'Машина успешно удалена' };
  }
}
