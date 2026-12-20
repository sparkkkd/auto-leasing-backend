import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { DealStatus, Prisma } from '@prisma/client';
import {
  CreateInvestorDto,
  UpdateInvestorDto,
  FindAllInvestorsDto,
} from './dto';
import { PrismaService } from 'prisma/prisma.service';
import { PaginatedResponse } from 'src/common/types/paginated-response.type';
import { InvestorListResponse, InvestorResponse } from './investors.type';
import { AuditLogService } from 'src/audit-log/audit-log.service';

@Injectable()
export class InvestorsService {
  constructor(
    private prisma: PrismaService,
    private auditLogService: AuditLogService,
  ) {}

  async findAll(
    query: FindAllInvestorsDto,
  ): Promise<PaginatedResponse<InvestorListResponse>> {
    const { search, type, page = 1, limit = 20 } = query;
    const skip = (page - 1) * limit;

    const where: Prisma.InvestorWhereInput = {};

    if (type) {
      where.type = type;
    }

    if (search) {
      const words = search
        .trim()
        .split(/\s+/)
        .filter((w) => w.length > 0);

      if (words.length > 0) {
        where.AND = words.map((word) => ({
          OR: [
            { lastName: { contains: word, mode: 'insensitive' } },
            { firstName: { contains: word, mode: 'insensitive' } },
            { middleName: { contains: word, mode: 'insensitive' } },
            { contactPerson: { contains: word, mode: 'insensitive' } },
            { phone: { contains: word } },
            { email: { contains: word, mode: 'insensitive' } },
          ],
        }));
      }
    }

    const [investors, total] = await Promise.all([
      this.prisma.investor.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          lastName: true,
          firstName: true,
          middleName: true,
          type: true,
          contactPerson: true,
          phone: true,

          dealInvestors: {
            select: {
              deal: {
                select: { status: true },
              },
            },
          },

          _count: {
            select: {
              dealInvestors: true,
            },
          },
        },
      }),
      this.prisma.investor.count({ where }),
    ]);

    return {
      data: investors,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(id: string): Promise<InvestorResponse> {
    const investor = await this.prisma.investor.findUnique({
      where: { id },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        middleName: true,
        phone: true,
        email: true,
        type: true,
        contactPerson: true,
        bankDetails: true,
        birthDate: true,
        address: true,
        passportData: true,
        passportCode: true,
        passportIssueDate: true,
        passportIssuer: true,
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

        dealInvestors: {
          select: {
            investorTotalAmount: true,
            investorFirstPaymentDate: true,
            deal: {
              select: {
                id: true,
                contractNumber: true,
                status: true,
              },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!investor) {
      throw new NotFoundException('Инвестор не найден');
    }

    return investor;
  }

  async create(
    createInvestorDto: CreateInvestorDto,
    userId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    if (createInvestorDto.email) {
      const existing = await this.prisma.investor.findUnique({
        where: { email: createInvestorDto.email },
      });

      if (existing) {
        throw new ConflictException('Инвестор с таким email уже существует');
      }
    }

    const investor = await this.prisma.investor.create({
      data: {
        lastName: createInvestorDto.lastName,
        firstName: createInvestorDto.firstName,
        middleName: createInvestorDto.middleName,
        birthDate: new Date(createInvestorDto.birthDate),
        address: createInvestorDto.address,
        passportData: createInvestorDto.passportData,
        passportIssuer: createInvestorDto.passportIssuer,
        passportIssueDate: new Date(createInvestorDto.passportIssueDate),
        passportCode: createInvestorDto.passportCode,
        type: createInvestorDto.type,
        contactPerson: createInvestorDto.contactPerson,
        phone: createInvestorDto.phone,
        email: createInvestorDto.email,
        bankDetails: createInvestorDto.bankDetails,
        comments: createInvestorDto.comments,
        notes: createInvestorDto.notes,
      },
    });

    await this.auditLogService.log({
      userId,
      action: 'CREATE',
      entityType: 'INVESTOR',
      entityId: investor.id,
      changes: {
        created: {
          lastName: investor.lastName,
          firstName: investor.firstName,
          middleName: investor.middleName,
          type: investor.type,
          phone: investor.phone,
          email: investor.email,
        },
      },
      summary: {
        lastName: investor.lastName,
        firstName: investor.firstName,
        middleName: investor.middleName || '',
      },
      ipAddress,
      userAgent,
    });

    return investor;
  }

  async update(
    id: string,
    updateInvestorDto: UpdateInvestorDto,
    userId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const oldInvestor = await this.prisma.investor.findUnique({
      where: { id },
    });
    if (!oldInvestor) throw new NotFoundException('Инвестор не найден');

    if (
      updateInvestorDto.email &&
      updateInvestorDto.email !== oldInvestor.email
    ) {
      const existing = await this.prisma.investor.findUnique({
        where: { email: updateInvestorDto.email },
      });

      if (existing) {
        throw new ConflictException('Инвестор с таким email уже существует');
      }
    }

    const data: Prisma.InvestorUpdateInput = { ...updateInvestorDto };

    if (updateInvestorDto.birthDate) {
      data.birthDate = new Date(updateInvestorDto.birthDate);
    }
    if (updateInvestorDto.passportIssueDate) {
      data.passportIssueDate = new Date(updateInvestorDto.passportIssueDate);
    }

    const updatedInvestor = await this.prisma.investor.update({
      where: { id },
      data,
    });

    const changes: Record<string, { old: unknown; new: unknown }> = {};

    const simpleFields = [
      'lastName',
      'firstName',
      'middleName',
      'type',
      'contactPerson',
      'phone',
      'email',
      'bankDetails',
      'passportData',
      'passportIssuer',
      'passportCode',
      'address',
      'comments',
    ] as const;

    for (const field of simpleFields) {
      if (
        updateInvestorDto[field] !== undefined &&
        this.auditLogService.hasChanged(
          oldInvestor[field],
          updateInvestorDto[field],
        )
      ) {
        changes[field] = {
          old: oldInvestor[field],
          new: updateInvestorDto[field],
        };
      }
    }

    const dateFields = ['birthDate', 'passportIssueDate'] as const;
    for (const field of dateFields) {
      if (updateInvestorDto[field] !== undefined) {
        const oldFormatted = this.auditLogService.formatDate(
          oldInvestor[field],
        );
        const newFormatted = this.auditLogService.formatDate(
          updateInvestorDto[field],
        );
        if (oldFormatted !== newFormatted) {
          changes[field] = { old: oldFormatted, new: newFormatted };
        }
      }
    }

    if (updateInvestorDto.notes !== undefined) {
      const oldNotes = Array.isArray(oldInvestor.notes)
        ? oldInvestor.notes.join('\n')
        : '';
      const newNotes = Array.isArray(updateInvestorDto.notes)
        ? updateInvestorDto.notes.join('\n')
        : '';
      if (oldNotes !== newNotes) {
        changes.notes = { old: oldNotes, new: newNotes };
      }
    }

    await this.auditLogService.log({
      userId,
      action: 'UPDATE',
      entityType: 'INVESTOR',
      entityId: id,
      changes: { updated: changes },
      summary: {
        lastName: updatedInvestor.lastName,
        firstName: updatedInvestor.firstName,
        middleName: updatedInvestor.middleName || '',
      },
      previousState: oldInvestor,
      ipAddress,
      userAgent,
    });

    return updatedInvestor;
  }

  async remove(
    id: string,
    userId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const investor = await this.prisma.investor.findUnique({
      where: { id },
      include: {
        dealInvestors: {
          include: {
            deal: {
              select: {
                status: true,
              },
            },
          },
        },
      },
    });

    if (!investor) {
      throw new NotFoundException('Инвестор не найден');
    }

    const activeStatuses: DealStatus[] = [DealStatus.ACTIVE, DealStatus.DRAFT];

    const hasActiveDeals = investor.dealInvestors.some((di) =>
      activeStatuses.includes(di.deal.status),
    );

    if (hasActiveDeals) {
      throw new BadRequestException(
        'Нельзя удалить инвестора с активными или черновыми сделками',
      );
    }

    await this.prisma.investor.delete({ where: { id } });

    await this.auditLogService.log({
      userId,
      action: 'DELETE',
      entityType: 'INVESTOR',
      entityId: id,
      changes: { deleted: { id } },
      summary: {
        lastName: investor.lastName,
        firstName: investor.firstName,
        middleName: investor.middleName || '',
      },
      ipAddress,
      userAgent,
    });

    return { message: 'Инвестор успешно удален' };
  }
}
