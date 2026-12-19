import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { DocumentType, Prisma } from '@prisma/client';
import * as fs from 'fs/promises';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';

import { FindAllDocumentsDto, UploadDocumentDto } from './dto';
import { PrismaService } from 'prisma/prisma.service';
import { UploadedFile } from 'src/common/types';
import { ExpiringInsuranceDto } from './dto/expiring-insurance.dto';
import { UpdateDocumentDto } from './dto/update-document.dto';
import { AuditLogService } from 'src/audit-log/audit-log.service';
import { PaginatedResponse } from 'src/common/types/paginated-response.type';
import {
  DocumentDetailsResponse,
  DocumentsListResponse,
} from './documents.types';

@Injectable()
export class DocumentsService {
  private readonly uploadDir = path.join(process.cwd(), 'uploads');

  constructor(
    private prisma: PrismaService,
    private auditLogService: AuditLogService,
  ) {
    void this.ensureUploadDir();
  }

  private async ensureUploadDir() {
    try {
      await fs.access(this.uploadDir);
    } catch {
      await fs.mkdir(this.uploadDir, { recursive: true });
    }
  }

  private getAbsolutePath(storagePath: string): string {
    return path.join(process.cwd(), storagePath);
  }

  async upload(
    file: UploadedFile,
    dto: UploadDocumentDto,
    userId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    if (
      !dto.carId &&
      !dto.dealId &&
      !dto.paymentId &&
      !dto.clientId &&
      !dto.investorId
    ) {
      throw new BadRequestException(
        'Документ должен быть привязан хотя бы к одной сущности (carId, dealId, paymentId, clientId или investorId)',
      );
    }

    if (dto.carId) {
      const car = await this.prisma.car.findUnique({
        where: { id: dto.carId },
      });
      if (!car) throw new NotFoundException('Машина не найдена');
    }

    if (dto.paymentId) {
      const payment = await this.prisma.payment.findUnique({
        where: { id: dto.paymentId },
      });
      if (!payment) {
        throw new NotFoundException('Платеж не найден');
      }
    }

    if (dto.dealId) {
      const deal = await this.prisma.deal.findUnique({
        where: { id: dto.dealId },
      });
      if (!deal) {
        throw new NotFoundException('Сделка не найдена');
      }
    }

    const ext = path.extname(file.originalname);
    const uniqueName = `${uuidv4()}${ext}`;

    const absolutePath = path.join(this.uploadDir, uniqueName);
    const relativeStoragePath = `/uploads/${uniqueName}`;

    await fs.writeFile(absolutePath, file.buffer);

    const document = await this.prisma.document.create({
      data: {
        fileName: uniqueName,
        originalName: file.originalname,
        mimeType: file.mimetype,
        size: file.size,
        storagePath: relativeStoragePath,
        type: dto.type,
        carId: dto.carId || null,
        clientId: dto.clientId || null,
        investorId: dto.investorId || null,
        dealId: dto.dealId || null,
        paymentId: dto.paymentId || null,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
        comments: dto.comments || null,
        notes: dto.notes || [],
      },
      include: {
        car: { select: { id: true, make: true, model: true } },
        deal: { select: { id: true, contractNumber: true } },
      },
    });

    await this.auditLogService.log({
      userId,
      action: 'CREATE',
      entityType: 'DOCUMENT',
      entityId: document.id,
      changes: {
        created: {
          originalName: document.originalName,
          type: document.type,
          expiresAt: this.auditLogService.formatDate(document.expiresAt),
          carId: document.carId,
          clientId: document.clientId,
          investorId: document.investorId,
          dealId: document.dealId,
          paymentId: document.paymentId,
        },
      },
      summary: { originalName: document.originalName },
      ipAddress,
      userAgent,
    });

    return document;
  }

  async findAll(
    query: FindAllDocumentsDto,
  ): Promise<PaginatedResponse<DocumentsListResponse>> {
    const {
      clientId,
      investorId,
      dealId,
      paymentId,
      carId,
      type,
      page = 1,
      limit = 20,
    } = query;
    const skip = (page - 1) * limit;

    const where: Prisma.DocumentWhereInput = {
      ...(clientId && { clientId }),
      ...(investorId && { investorId }),
      ...(dealId && { dealId }),
      ...(paymentId && { paymentId }),
      ...(carId && { carId }),
      ...(type && { type }),
    };

    const [documents, total] = await Promise.all([
      this.prisma.document.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          originalName: true,
          type: true,
          mimeType: true,
          size: true,
          createdAt: true,
          comments: true,

          car: {
            select: {
              make: true,
              model: true,
              licensePlate: true,
            },
          },

          deal: {
            select: {
              contractNumber: true,
            },
          },

          payment: {
            select: {
              deal: {
                select: {
                  contractNumber: true,
                },
              },
            },
          },

          client: {
            select: {
              firstName: true,
              lastName: true,
              middleName: true,
            },
          },

          investor: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              middleName: true,
            },
          },
        },
      }),
      this.prisma.document.count({ where }),
    ]);

    return {
      data: documents,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(id: string): Promise<DocumentDetailsResponse> {
    const document = await this.prisma.document.findUnique({
      where: { id },
      select: {
        id: true,
        originalName: true,
        type: true,
        mimeType: true,
        size: true,
        createdAt: true,
        updatedAt: true,
        comments: true,
        expiresAt: true,
        fileName: true,
        notes: true,

        car: {
          select: {
            id: true,
            make: true,
            model: true,
            licensePlate: true,
          },
        },

        deal: {
          select: {
            id: true,
            contractNumber: true,
          },
        },

        payment: {
          select: {
            id: true,
            deal: {
              select: {
                contractNumber: true,
              },
            },
          },
        },

        client: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            middleName: true,
          },
        },

        investor: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            middleName: true,
          },
        },
      },
    });

    if (!document) {
      throw new NotFoundException('Документ не найден');
    }

    return document;
  }

  async download(id: string): Promise<{ fileBuffer: Buffer; document: any }> {
    const document = await this.prisma.document.findUnique({
      where: { id },
    });

    if (!document) {
      throw new NotFoundException('Документ не найден');
    }

    try {
      const absolutePath = this.getAbsolutePath(document.storagePath);
      const fileBuffer = await fs.readFile(absolutePath);
      return { fileBuffer, document };
    } catch {
      throw new NotFoundException('Файл не найден на диске');
    }
  }

  async update(
    id: string,
    dto: UpdateDocumentDto,
    userId: string,
    ipAddress?: string,
    userAgent?: string,
    file?: UploadedFile,
  ) {
    const oldDoc = await this.prisma.document.findUnique({ where: { id } });
    if (!oldDoc) throw new NotFoundException('Документ не найден');

    if (dto.carId) {
      const car = await this.prisma.car.findUnique({
        where: { id: dto.carId },
      });
      if (!car) throw new NotFoundException('Машина не найдена');
    }

    if (dto.paymentId) {
      const payment = await this.prisma.payment.findUnique({
        where: { id: dto.paymentId },
      });
      if (!payment) throw new NotFoundException('Платеж не найден');
    }

    if (dto.dealId) {
      const deal = await this.prisma.deal.findUnique({
        where: { id: dto.dealId },
      });
      if (!deal) throw new NotFoundException('Сделка не найдена');
    }

    if (dto.clientId) {
      const client = await this.prisma.client.findUnique({
        where: { id: dto.clientId },
      });
      if (!client) throw new NotFoundException('Клиент не найден');
    }

    if (dto.investorId) {
      const investor = await this.prisma.investor.findUnique({
        where: { id: dto.investorId },
      });
      if (!investor) throw new NotFoundException('Инвестор не найден');
    }

    let newStoragePath = oldDoc.storagePath;
    let newFileName = oldDoc.fileName;
    let newOriginalName = oldDoc.originalName;
    let newMimeType = oldDoc.mimeType;
    let newSize = oldDoc.size;

    if (file) {
      try {
        const oldAbsolutePath = this.getAbsolutePath(oldDoc.storagePath);
        await fs.unlink(oldAbsolutePath);
      } catch {
        //
      }

      const ext = path.extname(file.originalname);
      const uniqueName = `${uuidv4()}${ext}`;
      const absolutePath = path.join(this.uploadDir, uniqueName);

      newStoragePath = `/uploads/${uniqueName}`;
      newFileName = uniqueName;
      newOriginalName = file.originalname;
      newMimeType = file.mimetype;
      newSize = file.size;

      await fs.writeFile(absolutePath, file.buffer);
    }

    const updatedDoc = await this.prisma.document.update({
      where: { id },
      data: {
        type: dto.type,
        carId: dto.carId ?? null,
        clientId: dto.clientId ?? null,
        investorId: dto.investorId ?? null,
        dealId: dto.dealId ?? null,
        paymentId: dto.paymentId ?? null,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
        comments: dto.comments ?? null,
        notes: dto.notes ?? undefined,
        storagePath: newStoragePath,
        fileName: newFileName,
        originalName: newOriginalName,
        mimeType: newMimeType,
        size: newSize,
      },
      include: {
        car: {
          select: {
            id: true,
            make: true,
            model: true,
            licensePlate: true,
            vin: true,
          },
        },
        deal: { select: { id: true, contractNumber: true } },
        client: {
          select: {
            id: true,
            lastName: true,
            firstName: true,
            middleName: true,
          },
        },
        investor: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            middleName: true,
          },
        },
        payment: {
          select: { id: true, deal: { select: { contractNumber: true } } },
        },
      },
    });

    const changes: Record<string, { old: unknown; new: unknown }> = {};

    const simpleFields = ['type', 'comments'] as const;
    for (const field of simpleFields) {
      if (
        dto[field] !== undefined &&
        this.auditLogService.hasChanged(oldDoc[field], dto[field])
      ) {
        changes[field] = { old: oldDoc[field], new: dto[field] };
      }
    }

    if (dto.expiresAt !== undefined) {
      const oldFormatted = this.auditLogService.formatDate(oldDoc.expiresAt);
      const newFormatted = this.auditLogService.formatDate(dto.expiresAt);
      if (oldFormatted !== newFormatted) {
        changes.expiresAt = { old: oldFormatted, new: newFormatted };
      }
    }

    const relationFields = [
      'carId',
      'clientId',
      'investorId',
      'dealId',
      'paymentId',
    ] as const;
    for (const field of relationFields) {
      if (
        dto[field] !== undefined &&
        this.auditLogService.hasChanged(oldDoc[field], dto[field])
      ) {
        changes[field] = { old: oldDoc[field], new: dto[field] };
      }
    }

    if (file) {
      changes.originalName = {
        old: oldDoc.originalName,
        new: updatedDoc.originalName,
      };
      changes.mimeType = { old: oldDoc.mimeType, new: updatedDoc.mimeType };
      changes.size = { old: oldDoc.size, new: updatedDoc.size };
    }

    if (dto.notes !== undefined) {
      const oldNotes = Array.isArray(oldDoc.notes)
        ? oldDoc.notes.join('\n')
        : '';
      const newNotes = Array.isArray(dto.notes) ? dto.notes.join('\n') : '';
      if (oldNotes !== newNotes) {
        changes.notes = { old: oldNotes, new: newNotes };
      }
    }

    await this.auditLogService.log({
      userId,
      action: 'UPDATE',
      entityType: 'DOCUMENT',
      entityId: id,
      changes: { updated: changes },
      summary: { originalName: updatedDoc.originalName },
      previousState: oldDoc,
      ipAddress,
      userAgent,
    });

    return updatedDoc;
  }

  async remove(
    id: string,
    userId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const document = await this.prisma.document.findUnique({
      where: { id },
    });

    if (!document) {
      throw new NotFoundException('Документ не найден');
    }

    try {
      const absolutePath = this.getAbsolutePath(document.storagePath);
      await fs.unlink(absolutePath);
    } catch {
      //
    }

    await this.prisma.document.delete({ where: { id } });

    await this.auditLogService.log({
      userId,
      action: 'DELETE',
      entityType: 'DOCUMENT',
      entityId: id,
      changes: { deleted: { id } },
      summary: { originalName: document.originalName },
      ipAddress,
      userAgent,
    });

    return { message: 'Документ успешно удален' };
  }

  async getExpiringInsurance(
    daysThreshold = 7,
  ): Promise<ExpiringInsuranceDto[]> {
    const now = new Date();
    now.setHours(0, 0, 0, 0);

    const thresholdDate = new Date(now);
    thresholdDate.setDate(thresholdDate.getDate() + daysThreshold);

    const insurances = await this.prisma.document.findMany({
      where: {
        type: DocumentType.INSURANCE,
        expiresAt: {
          not: null,
          lte: thresholdDate,
        },
        carId: { not: null },
      },
      include: {
        car: {
          select: {
            id: true,
            make: true,
            model: true,
            year: true,
            vin: true,
            licensePlate: true,
          },
        },
      },
      orderBy: {
        expiresAt: 'asc',
      },
    });

    const MS_PER_DAY = 1000 * 60 * 60 * 24;
    const result: ExpiringInsuranceDto[] = [];

    for (const insurance of insurances) {
      if (!insurance.expiresAt || !insurance.car) continue;

      const expiresAt = new Date(insurance.expiresAt);
      expiresAt.setHours(0, 0, 0, 0);

      const daysUntilExpiry = Math.floor(
        (expiresAt.getTime() - now.getTime()) / MS_PER_DAY,
      );

      let status: 'critical' | 'expiring' | 'expired';
      if (daysUntilExpiry < 0) {
        status = 'expired';
      } else if (daysUntilExpiry <= 1) {
        status = 'critical';
      } else {
        status = 'expiring';
      }

      const car = insurance.car;
      const carName = `${car.make} ${car.model} ${car.year}`.trim();

      result.push({
        carId: car.id,
        carName,
        licensePlate: car.licensePlate ?? undefined,
        insuranceId: insurance.id,
        expiresAt,
        daysUntilExpiry,
        status,
      });
    }

    return result;
  }

  async getCarInsurance(carId: string) {
    const car = await this.prisma.car.findUnique({
      where: { id: carId },
      select: { id: true, make: true, model: true },
    });

    if (!car) {
      throw new NotFoundException('Машина не найдена');
    }

    const insurances = await this.prisma.document.findMany({
      where: {
        carId,
        type: DocumentType.INSURANCE,
      },
      orderBy: { expiresAt: 'desc' },
    });

    const now = new Date();
    now.setHours(0, 0, 0, 0);

    return insurances.map((doc) => {
      const expiresAt = doc.expiresAt ? new Date(doc.expiresAt) : null;
      const isExpired = expiresAt ? expiresAt < now : false;
      const isExpiringSoon =
        expiresAt && !isExpired
          ? (expiresAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24) <= 7
          : false;

      return {
        ...doc,
        isExpired,
        isExpiringSoon,
      };
    });
  }
}
