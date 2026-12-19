import { Module } from '@nestjs/common';
import { DocumentsService } from './documents.service';
import { DocumentsController } from './documents.controller';
import { DocumentGeneratorService } from 'src/document-generator/document-generator.service';
import { AuditLogService } from 'src/audit-log/audit-log.service';

@Module({
  controllers: [DocumentsController],
  providers: [DocumentsService, DocumentGeneratorService, AuditLogService],
  exports: [DocumentsService],
})
export class DocumentsModule {}
