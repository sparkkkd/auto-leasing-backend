import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { DealStatus, Prisma } from '@prisma/client';
import { CreateClientDto, UpdateClientDto, FindAllClientsDto } from './dto';
import { PrismaService } from 'prisma/prisma.service';
import { PaginatedResponse } from 'src/common/types/paginated-response.type';
import { ClientResponse, ClientsListResponse } from './clients.types';

@Injectable()
export class ClientsService {
  constructor(private prisma: PrismaService) {}

  async findAll(
    query: FindAllClientsDto,
  ): Promise<PaginatedResponse<ClientsListResponse>> {
    const {
      search,
      page = 1,
      limit = 20,
      dateFrom,
      dateTo,
      hasActiveDeal,
    } = query;
    const skip = (page - 1) * limit;

    let where: Prisma.ClientWhereInput = {};

    if (search) {
      const words = search
        .trim()
        .split(/\s+/)
        .filter((w) => w.length > 0);

      if (words.length > 0) {
        where = {
          AND: words.map((word) => ({
            OR: [
              { firstName: { contains: word, mode: 'insensitive' } },
              { lastName: { contains: word, mode: 'insensitive' } },
              { middleName: { contains: word, mode: 'insensitive' } },
              { phone: { contains: word } },
              { email: { contains: word, mode: 'insensitive' } },
            ],
          })),
        };
      }
    }

    if (hasActiveDeal === 'true') {
      where.deals = {
        some: {
          status: DealStatus.ACTIVE,
        },
      };
    } else if (hasActiveDeal === 'false') {
      where.deals = {
        none: {
          status: DealStatus.ACTIVE,
        },
      };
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

    const [clients, total] = await Promise.all([
      this.prisma.client.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          middleName: true,
          phone: true,
          createdAt: true,

          deals: {
            select: {
              id: true,
              contractNumber: true,
              status: true,
            },
          },

          cars: {
            select: {
              id: true,
              model: true,
              make: true,
              color: true,
              licensePlate: true,
              vin: true,
              equipment: true,
            },
          },

          _count: { select: { deals: true, cars: true } },
        },
      }),
      this.prisma.client.count({ where }),
    ]);

    return {
      data: clients,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(id: string): Promise<ClientResponse> {
    const client = await this.prisma.client.findUnique({
      where: { id },
      include: {
        deals: {
          select: {
            id: true,
            contractNumber: true,
            startDate: true,
            endDate: true,
            createdAt: true,
            status: true,
            term: true,
            monthlyPayment: true,
            car: {
              select: {
                id: true,
                make: true,
                model: true,
                color: true,
                year: true,
                equipment: true,
                licensePlate: true,
                vin: true,
              },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
        cars: {
          select: {
            id: true,
            make: true,
            model: true,
            year: true,
            color: true,
            licensePlate: true,
            vin: true,
            equipment: true,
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
            expiresAt: true,
            comments: true,
          },
          orderBy: { createdAt: 'desc' },
        },
        _count: { select: { deals: true, cars: true } },
      },
    });

    if (!client) {
      throw new NotFoundException('Клиент не найден');
    }

    return client;
  }

  async create(createClientDto: CreateClientDto) {
    if (createClientDto.email) {
      const existing = await this.prisma.client.findUnique({
        where: { email: createClientDto.email },
      });

      if (existing) {
        throw new ConflictException('Клиент с таким email уже существует');
      }
    }

    return this.prisma.client.create({
      data: createClientDto,
    });
  }

  async update(id: string, updateClientDto: UpdateClientDto) {
    const client = await this.prisma.client.findUnique({
      where: { id },
    });

    if (!client) {
      throw new NotFoundException('Клиент не найден');
    }

    if (updateClientDto.email && updateClientDto.email !== client.email) {
      const existing = await this.prisma.client.findUnique({
        where: { email: updateClientDto.email },
      });

      if (existing) {
        throw new ConflictException('Клиент с таким email уже существует');
      }
    }

    return this.prisma.client.update({
      where: { id },
      data: updateClientDto,
    });
  }

  async remove(id: string) {
    const client = await this.prisma.client.findUnique({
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

    if (!client) {
      throw new NotFoundException('Клиент не найден');
    }

    if (client.deals.length > 0) {
      throw new BadRequestException(
        'Нельзя удалить клиента с активными или черновыми сделками',
      );
    }

    await this.prisma.client.delete({ where: { id } });

    return { message: 'Клиент успешно удален' };
  }
}
