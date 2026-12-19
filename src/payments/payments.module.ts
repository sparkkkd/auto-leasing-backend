import { Module } from '@nestjs/common';
import { PaymentsService } from './payments.service';
import { PaymentsController } from './payments.controller';
import { AuditLogService } from 'src/audit-log/audit-log.service';

@Module({
  controllers: [PaymentsController],
  providers: [PaymentsService, AuditLogService],
  exports: [PaymentsService],
})
export class PaymentsModule {}
