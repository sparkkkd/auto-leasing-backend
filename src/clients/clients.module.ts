import { Module } from '@nestjs/common';
import { ClientsService } from './clients.service';
import { ClientsController } from './clients.controller';
import { DealsService } from 'src/deals/deals.service';
import { AuditLogService } from 'src/audit-log/audit-log.service';

@Module({
  controllers: [ClientsController],
  providers: [ClientsService, DealsService, AuditLogService],
  exports: [ClientsService],
})
export class ClientsModule {}
