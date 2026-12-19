import { Module } from '@nestjs/common';
import { DealsService } from './deals.service';
import { DealsController } from './deals.controller';
import { AuditLogService } from 'src/audit-log/audit-log.service';

@Module({
  controllers: [DealsController],
  providers: [DealsService, AuditLogService],
  exports: [DealsService],
})
export class DealsModule {}
