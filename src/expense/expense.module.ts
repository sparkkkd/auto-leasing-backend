import { Module } from '@nestjs/common';
import { ExpenseService } from './expense.service';
import { ExpenseController } from './expense.controller';
import { AuditLogService } from 'src/audit-log/audit-log.service';

@Module({
  controllers: [ExpenseController],
  providers: [ExpenseService, AuditLogService],
})
export class ExpenseModule {}
