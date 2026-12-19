import { Module } from '@nestjs/common';
import { InvestorsService } from './investors.service';
import { InvestorsController } from './investors.controller';
import { DealsService } from 'src/deals/deals.service';
import { AuditLogService } from 'src/audit-log/audit-log.service';

@Module({
  controllers: [InvestorsController],
  providers: [InvestorsService, DealsService, AuditLogService],
  exports: [InvestorsService],
})
export class InvestorsModule {}
