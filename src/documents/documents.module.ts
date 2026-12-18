import { Module } from '@nestjs/common';
import { DocumentsService } from './documents.service';
import { DocumentsController } from './documents.controller';
import { DocumentGeneratorService } from 'src/document-generator/document-generator.service';

@Module({
  controllers: [DocumentsController],
  providers: [DocumentsService, DocumentGeneratorService],
  exports: [DocumentsService],
})
export class DocumentsModule {}
