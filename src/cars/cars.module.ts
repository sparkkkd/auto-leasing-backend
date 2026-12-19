import { Module } from '@nestjs/common';
import { CarsService } from './cars.service';
import { CarsController } from './cars.controller';
import { DocumentsModule } from 'src/documents/documents.module';
import { AuditLogService } from 'src/audit-log/audit-log.service';

@Module({
  imports: [DocumentsModule],
  controllers: [CarsController],
  providers: [CarsService, AuditLogService],
  exports: [CarsService],
})
export class CarsModule {}
