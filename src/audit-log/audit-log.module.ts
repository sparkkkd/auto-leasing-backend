import { Module } from '@nestjs/common';
import { AuditLogService } from './audit-log.service';
import { AuditLogController } from './audit-log.controller';
import { AuditSnapshotBuilder } from './audit-snapshot-builder.service';

@Module({
  controllers: [AuditLogController],
  providers: [AuditLogService, AuditSnapshotBuilder],
  exports: [AuditLogService, AuditSnapshotBuilder],
})
export class AuditLogModule {}
