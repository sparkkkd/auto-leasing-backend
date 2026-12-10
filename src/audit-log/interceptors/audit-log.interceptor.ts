import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { AuditAction, EntityType, Prisma } from '@prisma/client';
import { Observable, from, switchMap, tap } from 'rxjs';

import { AuthenticatedRequest } from 'src/common/types';

import { AuditLogService } from '../audit-log.service';
import { AuditSnapshotBuilder } from '../audit-snapshot-builder.service';

@Injectable()
export class AuditLogInterceptor implements NestInterceptor {
  constructor(
    private auditLogService: AuditLogService,
    private snapshotBuilder: AuditSnapshotBuilder,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const method = request.method;

    if (!['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) {
      return next.handle();
    }

    if (!request.user) {
      return next.handle();
    }

    if (request.url.startsWith('/auth/')) {
      return next.handle();
    }

    const entityType = this.extractEntityType(request.url);
    if (!entityType) {
      return next.handle();
    }

    const action = this.extractAction(method);
    const user = request.user;
    const entityId = this.extractEntityId(request.url, method);
    const ipAddress = this.getIpAddress(request);

    const rawUserAgent = request.headers['user-agent'];
    const userAgent =
      typeof rawUserAgent === 'string' ? rawUserAgent : undefined;

    if (action === 'UPDATE' && entityId) {
      return from(
        this.snapshotBuilder
          .buildPreviousState(
            entityType,
            entityId,
            (request.body as Record<string, unknown>) || {},
          )
          .catch((error) => {
            console.error(
              '[AuditLog] Failed to build previous state:',
              error instanceof Error ? error.message : String(error),
            );
            return null;
          }),
      ).pipe(
        switchMap((previousState) =>
          next.handle().pipe(
            tap((responseData: unknown) => {
              const res = responseData as Record<string, unknown> | undefined;
              this.logAudit({
                userId: user.id,
                action,
                entityType,
                entityId,
                requestBody: request.body as
                  Record<string, unknown> | undefined,
                responseData: res,
                previousState,
                ipAddress,
                userAgent,
              });
            }),
          ),
        ),
      );
    }

    return next.handle().pipe(
      tap((responseData: unknown) => {
        const res = responseData as Record<string, unknown> | undefined;
        this.logAudit({
          userId: user.id,
          action,
          entityType,
          entityId,
          requestBody: request.body as Record<string, unknown> | undefined,
          responseData: res,
          previousState: null,
          ipAddress,
          userAgent,
        });
      }),
    );
  }

  private logAudit(params: {
    userId: string;
    action: AuditAction;
    entityType: EntityType;
    entityId: string | null;
    requestBody: Record<string, unknown> | undefined;
    responseData: Record<string, unknown> | undefined;
    previousState: Record<string, string> | null;
    ipAddress: string | undefined;
    userAgent: string | undefined;
  }) {
    const {
      userId,
      action,
      entityType,
      entityId,
      requestBody,
      responseData,
      previousState,
      ipAddress,
      userAgent,
    } = params;

    const finalEntityId = entityId || this.getSafeId(responseData);

    const changes = this.extractChanges(
      action,
      requestBody,
      responseData,
      previousState,
    );

    const dataForSummary = action === 'DELETE' ? responseData : requestBody;

    this.snapshotBuilder
      .buildSummary(entityType, dataForSummary ?? null, action, finalEntityId)
      .then((summary) =>
        this.auditLogService.create({
          userId,
          action,
          entityType,
          entityId: finalEntityId,
          changes,
          summary,
          previousState,
          ipAddress,
          userAgent,
        }),
      )
      .catch((error: unknown) => {
        const errorMessage =
          error instanceof Error ? error.message : String(error);
        console.error('[AuditLog] Failed to write audit log:', errorMessage);
      });
  }

  private extractEntityType(url: string): EntityType | null {
    const segments = url.split('/').filter(Boolean);
    const resource = segments[0];

    const mapping: Record<string, EntityType> = {
      users: 'USER',
      clients: 'CLIENT',
      investors: 'INVESTOR',
      cars: 'CAR',
      deals: 'DEAL',
      payments: 'PAYMENT',
      documents: 'DOCUMENT',
      expenses: 'EXPENSE',
    };

    return mapping[resource] || null;
  }

  private extractAction(method: string): AuditAction {
    switch (method) {
      case 'POST':
        return 'CREATE';
      case 'PATCH':
      case 'PUT':
        return 'UPDATE';
      case 'DELETE':
        return 'DELETE';
      default:
        return 'UPDATE';
    }
  }

  private extractEntityId(url: string, method: string): string | null {
    if (['PATCH', 'PUT', 'DELETE'].includes(method)) {
      const segments = url.split('/').filter(Boolean);
      return segments[segments.length - 1] || null;
    }
    return null;
  }

  private getIpAddress(request: AuthenticatedRequest): string | undefined {
    const forwarded = request.headers['x-forwarded-for'];
    if (typeof forwarded === 'string') {
      return forwarded.split(',')[0].trim();
    }
    if (Array.isArray(forwarded)) {
      return forwarded[0];
    }
    return request.ip;
  }

  private extractChanges(
    action: AuditAction,
    body: Record<string, unknown> | undefined,
    responseData: Record<string, unknown> | undefined,
    previousState?: Record<string, string> | null,
  ): Prisma.InputJsonValue {
    switch (action) {
      case 'CREATE': {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { password, ...safeBody } = body || {};
        return { created: safeBody } as Prisma.InputJsonValue;
      }
      case 'UPDATE': {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { password: _password, ...safeUpdate } = body || {};

        if (previousState && Object.keys(previousState).length > 0) {
          const filtered: Record<string, unknown> = {};

          for (const key of Object.keys(safeUpdate)) {
            const oldValue = previousState[key];
            const newValue = safeUpdate[key];

            const normalizedOld = this.normalizeForComparison(oldValue);
            const normalizedNew = this.normalizeForComparison(newValue);

            if (normalizedOld !== normalizedNew) {
              filtered[key] = newValue;
            }
          }

          if (Object.keys(filtered).length > 0) {
            return { updated: filtered } as Prisma.InputJsonValue;
          }

          return { updated: {} };
        }

        return { updated: safeUpdate } as Prisma.InputJsonValue;
      }
      case 'DELETE': {
        return {
          deleted: { id: this.getSafeId(responseData) },
        };
      }
      default:
        return {};
    }
  }

  private normalizeForComparison(value: unknown): string {
    if (value === null || value === undefined || value === '') return '';
    if (typeof value === 'number') return String(value);
    if (typeof value === 'boolean') return String(value);
    if (typeof value === 'string') {
      const num = Number(value);
      if (!isNaN(num)) return String(num);
      return value;
    }
    return JSON.stringify(value);
  }

  private getSafeId(obj: Record<string, unknown> | undefined): string {
    if (typeof obj?.id === 'string') return obj.id;
    if (typeof obj?.id === 'number') return String(obj.id);
    return 'unknown';
  }
}
