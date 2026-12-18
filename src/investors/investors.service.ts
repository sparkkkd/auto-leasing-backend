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

@Injectable()
export class InvestorsService {
  constructor(private prisma: PrismaService) {}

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
          bankDetails: true,
          comments: true,
          createdAt: true,
          _count: { select: { dealInvestors: true } },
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
        lastName: true,
        firstName: true,
        middleName: true,
        type: true,
        contactPerson: true,
        phone: true,
        email: true,
        bankDetails: true,
        comments: true,
        notes: true,
        birthDate: true,
        address: true,
        passportData: true,
        passportIssuer: true,
        passportIssueDate: true,
        passportCode: true,
        createdAt: true,
        updatedAt: true,

        dealInvestors: {
          orderBy: { createdAt: 'desc' },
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

        _count: { select: { dealInvestors: true } },
      },
    });

    if (!investor) {
      throw new NotFoundException('Инвестор не найден');
    }

    return investor;
  }

  async create(createInvestorDto: CreateInvestorDto) {
    if (createInvestorDto.email) {
      const existing = await this.prisma.investor.findUnique({
        where: { email: createInvestorDto.email },
      });

      if (existing) {
        throw new ConflictException('Инвестор с таким email уже существует');
      }
    }

    return this.prisma.investor.create({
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
  }

  async update(id: string, updateInvestorDto: UpdateInvestorDto) {
    const investor = await this.prisma.investor.findUnique({
      where: { id },
    });

    if (!investor) {
      throw new NotFoundException('Инвестор не найден');
    }

    if (updateInvestorDto.email && updateInvestorDto.email !== investor.email) {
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

    return this.prisma.investor.update({
      where: { id },
      data,
    });
  }

  async remove(id: string) {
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

    return { message: 'Инвестор успешно удален' };
  }
}
