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
import { AuditLogService } from 'src/audit-log/audit-log.service';

@Injectable()
export class ClientsService {
  constructor(
    private prisma: PrismaService,
    private auditLogService: AuditLogService,
  ) {}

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

          deals: {
            select: {
              status: true,
            },
          },

          cars: {
            select: {
              make: true,
              model: true,
            },
            take: 1,
          },

          _count: {
            select: {
              cars: true,
              deals: true,
            },
          },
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
      select: {
        id: true,
        firstName: true,
        lastName: true,
        middleName: true,
        phone: true,
        email: true,
        passportData: true,
        address: true,
        comments: true,
        notes: true,
        createdAt: true,
        updatedAt: true,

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

        deals: {
          select: {
            id: true,
            contractNumber: true,
            status: true,
            startDate: true,
            endDate: true,
            term: true,
            monthlyPayment: true,
            car: {
              select: {
                id: true,
                make: true,
                model: true,
                year: true,
                color: true,
                licensePlate: true,
              },
            },
          },
          orderBy: { startDate: 'desc' },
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
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!client) {
      throw new NotFoundException('Клиент не найден');
    }

    return client;
  }

  async create(
    createClientDto: CreateClientDto,
    userId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    if (createClientDto.email) {
      const existing = await this.prisma.client.findUnique({
        where: { email: createClientDto.email },
      });

      if (existing) {
        throw new ConflictException('Клиент с таким email уже существует');
      }
    }

    const client = await this.prisma.client.create({
      data: createClientDto,
    });

    await this.auditLogService.log({
      userId,
      action: 'CREATE',
      entityType: 'CLIENT',
      entityId: client.id,
      changes: { created: createClientDto },
      summary: {
        firstName: client.firstName,
        lastName: client.lastName,
        middleName: client.middleName || '',
      },
      ipAddress,
      userAgent,
    });

    return client;
  }

  async update(
    id: string,
    updateClientDto: UpdateClientDto,
    userId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const oldClient = await this.prisma.client.findUnique({ where: { id } });
    if (!oldClient) throw new NotFoundException('Клиент не найден');

    if (updateClientDto.email && updateClientDto.email !== oldClient.email) {
      const existing = await this.prisma.client.findUnique({
        where: { email: updateClientDto.email },
      });
      if (existing) {
        throw new ConflictException('Клиент с таким email уже существует');
      }
    }

    const updatedClient = await this.prisma.client.update({
      where: { id },
      data: updateClientDto,
    });

    const changes: Record<string, { old: any; new: any }> = {};

    const simpleFields = [
      'firstName',
      'lastName',
      'middleName',
      'phone',
      'email',
      'passportData',
      'address',
      'comments',
    ] as const;

    for (const field of simpleFields) {
      if (
        updateClientDto[field] !== undefined &&
        this.auditLogService.hasChanged(
          oldClient[field],
          updateClientDto[field],
        )
      ) {
        changes[field] = { old: oldClient[field], new: updateClientDto[field] };
      }
    }

    if (updateClientDto.notes !== undefined) {
      const oldNotes = Array.isArray(oldClient.notes)
        ? oldClient.notes.join('\n')
        : '';
      const newNotes = Array.isArray(updateClientDto.notes)
        ? updateClientDto.notes.join('\n')
        : '';
      if (oldNotes !== newNotes) {
        changes.notes = { old: oldNotes, new: newNotes };
      }
    }

    await this.auditLogService.log({
      userId,
      action: 'UPDATE',
      entityType: 'CLIENT',
      entityId: id,
      changes: { updated: changes },
      summary: {
        firstName: updatedClient.firstName,
        lastName: updatedClient.lastName,
        middleName: updatedClient.middleName || '',
      },
      previousState: oldClient,
      ipAddress,
      userAgent,
    });

    return updatedClient;
  }

  async remove(
    id: string,
    userId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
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

    await this.auditLogService.log({
      userId,
      action: 'DELETE',
      entityType: 'CLIENT',
      entityId: id,
      changes: { deleted: { id } },
      summary: {
        firstName: client.firstName,
        lastName: client.lastName,
        middleName: client.middleName || '',
      },
      ipAddress,
      userAgent,
    });

    await this.prisma.client.delete({ where: { id } });

    return { message: 'Клиент успешно удален' };
  }
}
