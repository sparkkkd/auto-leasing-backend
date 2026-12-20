import {
  Controller,
  Get,
  Post,
  Param,
  Delete,
  Query,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  Res,
  Body,
  Patch,
  NotFoundException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { DocumentsService } from './documents.service';
import { FindAllDocumentsDto, UploadDocumentDto } from './dto';
import { DocumentType, UserRole } from '@prisma/client';
import { RolesGuard } from 'src/auth/guards';
import { CurrentUser, Roles } from 'src/auth/decorators';

import type { Response } from 'express';
import type {
  DocumentDownloadResult,
  UploadedFile as UploadedFileDocument,
} from 'src/common/types';
import { ExpiringInsuranceDto } from './dto/expiring-insurance.dto';
import { UpdateDocumentDto } from './dto/update-document.dto';
import { DocumentGeneratorService } from 'src/document-generator/document-generator.service';
import { IpAddress } from 'src/common/decorators/ip-address.decorator';
import { UserAgent } from 'src/common/decorators/user-agent.decorator';

@Controller('documents')
@UseGuards(RolesGuard)
export class DocumentsController {
  constructor(
    private readonly documentsService: DocumentsService,
    private documentGenerator: DocumentGeneratorService,
  ) {}

  @Post('upload')
  @Roles(UserRole.ADMIN, UserRole.MANAGER)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: {
        fileSize: 10 * 1024 * 1024, // 10 MB
      },
      fileFilter: (req, file, callback) => {
        const allowedMimeTypes = [
          'application/pdf',
          'image/jpeg',
          'image/jpg',
          'image/png',
        ];

        if (!allowedMimeTypes.includes(file.mimetype)) {
          callback(
            new BadRequestException('Разрешены только PDF, JPG и PNG файлы'),
            false,
          );
          return;
        }

        callback(null, true);
      },
    }),
  )
  upload(
    @UploadedFile() file: UploadedFileDocument,
    @Body() uploadDocumentDto: UploadDocumentDto,
    @CurrentUser('id') userId: string,
    @IpAddress() ipAddress: string | undefined,
    @UserAgent() userAgent: string | undefined,
  ) {
    if (!file) {
      throw new BadRequestException('Файл не был загружен');
    }

    const correctOriginalName = Buffer.from(
      file.originalname,
      'latin1',
    ).toString('utf8');

    const fixedFile = {
      ...file,
      originalname: correctOriginalName,
    };

    return this.documentsService.upload(
      fixedFile,
      uploadDocumentDto,
      userId,
      ipAddress,
      userAgent,
    );
  }

  @Get('insurance/expiring')
  @Roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.VIEWER)
  getExpiringInsurance(
    @Query('days') days?: string,
  ): Promise<ExpiringInsuranceDto[]> {
    const daysThreshold = days ? Number(days) : 7;
    return this.documentsService.getExpiringInsurance(daysThreshold);
  }

  @Roles(UserRole.ADMIN, UserRole.MANAGER)
  @Get('generate/client/:dealId')
  async generateDocument(
    @Param('dealId') dealId: string,
    @Res() res: Response,
  ) {
    try {
      const buffer =
        await this.documentGenerator.generateClientDealDocument(dealId);

      const fileName = `contract-client-${dealId.slice(0, 8)}.docx`;

      res.set({
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': `attachment; filename="${encodeURIComponent(fileName)}"`,
        'Content-Length': buffer.length,
      });

      res.send(buffer);
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }

      console.error('Ошибка генерации документа:', error);

      const message =
        error instanceof Error ? error.message : 'Неизвестная ошибка';
      throw new BadRequestException(`Ошибка генерации: ${message}`);
    }
  }

  @Roles(UserRole.ADMIN, UserRole.MANAGER)
  @Get('generate/:dealId/investor/:investorId')
  async generateInvestorDocument(
    @Param('dealId') dealId: string,
    @Param('investorId') investorId: string,
    @Res() res: Response,
  ) {
    try {
      const buffer = await this.documentGenerator.generateInvestorDealDocument(
        dealId,
        investorId,
      );

      const fileName = `contract-investor-${dealId.slice(0, 8)}-${investorId.slice(0, 8)}.docx`;

      res.set({
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
        'Content-Length': buffer.length,
      });

      res.send(buffer);
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }

      console.error('Ошибка генерации договора инвестора:', error);

      const message =
        error instanceof Error ? error.message : 'Неизвестная ошибка';
      throw new BadRequestException(`Ошибка генерации: ${message}`);
    }
  }

  @Get()
  @Roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.VIEWER)
  findAll(@Query() query: FindAllDocumentsDto) {
    return this.documentsService.findAll(query);
  }

  @Get(':id')
  @Roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.VIEWER)
  findOne(@Param('id') id: string) {
    return this.documentsService.findOne(id);
  }

  @Get(':id/download')
  @Roles(UserRole.ADMIN, UserRole.MANAGER, UserRole.VIEWER)
  async download(@Param('id') id: string, @Res() res: Response) {
    const result: DocumentDownloadResult =
      await this.documentsService.download(id);

    res.set({
      'Content-Type': result.document.mimeType,
      'Content-Disposition': `attachment; filename="${encodeURIComponent(result.document.originalName)}"`,
      'Content-Length': result.fileBuffer.length,
    });

    res.send(result.fileBuffer);
  }

  @Roles(UserRole.ADMIN, UserRole.MANAGER)
  @Patch(':id')
  @UseInterceptors(FileInterceptor('file'))
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateDocumentDto,
    @CurrentUser('id') userId: string,
    @IpAddress() ipAddress: string | undefined,
    @UserAgent() userAgent: string | undefined,
    @UploadedFile() file?: UploadedFileDocument,
  ) {
    return this.documentsService.update(
      id,
      dto,
      userId,
      ipAddress,
      userAgent,
      file,
    );
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  remove(
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @IpAddress() ipAddress: string | undefined,
    @UserAgent() userAgent: string | undefined,
  ) {
    return this.documentsService.remove(id, userId, ipAddress, userAgent);
  }
}
