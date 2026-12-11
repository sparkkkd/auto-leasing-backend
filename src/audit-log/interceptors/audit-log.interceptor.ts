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
    const url = request.url;

    if (!['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) {
      return next.handle();
    }

    if (!request.user) {
      return next.handle();
    }

    if (url.startsWith('/auth/')) {
      return next.handle();
    }

    const entityType = this.extractEntityType(url);
    if (!entityType) {
      return next.handle();
    }

    const action = this.extractAction(method, url, entityType);
    const user = request.user;
    const entityId = this.extractEntityId(url, method);
    const ipAddress = this.getIpAddress(request);

    const rawUserAgent = request.headers['user-agent'];
    const userAgent =
      typeof rawUserAgent === 'string' ? rawUserAgent : undefined;

    if ((action === 'UPDATE' || action === 'DELETE') && entityId) {
      return from(
        this.snapshotBuilder
          .getCurrentState(entityType, entityId)
          .catch((error) => {
            console.error(
              '[AuditLog] Failed to get previous state:',
              error instanceof Error ? error.message : String(error),
            );
            return null;
          }),
      ).pipe(
        switchMap((preActionState) =>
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
                preActionState,
                ipAddress,
                userAgent,
                method,
                url,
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
          preActionState: null,
          ipAddress,
          userAgent,
          method,
          url,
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
    preActionState: Record<string, unknown> | null;
    ipAddress: string | undefined;
    userAgent: string | undefined;
    method: string;
    url: string;
  }) {
    const {
      userId,
      action,
      entityType,
      entityId,
      requestBody,
      responseData,
      preActionState,
      ipAddress,
      userAgent,
      method,
      url,
    } = params;

    const finalEntityId = entityId || this.getSafeId(responseData);

    const changes = this.extractChanges(
      action,
      requestBody,
      responseData,
      preActionState,
      method,
      url,
      entityType,
    );

    const dataForSummary =
      action === 'DELETE' ? preActionState || responseData : requestBody;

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
          previousState: preActionState
            ? this.serializeState(preActionState)
            : null,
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

  private extractAction(
    method: string,
    url: string,
    entityType: EntityType,
  ): AuditAction {
    if (
      method === 'DELETE' &&
      entityType === 'USER' &&
      !url.includes('/permanent')
    ) {
      return 'UPDATE';
    }

    if (method === 'PATCH' && url.includes('/activate')) {
      return 'UPDATE';
    }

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
      const lastSegment = segments[segments.length - 1];

      if (['activate', 'permanent'].includes(lastSegment)) {
        return segments[segments.length - 2] || null;
      }

      return lastSegment || null;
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
    preActionState?: Record<string, unknown> | null,
    method?: string,
    url?: string,
    entityType?: EntityType,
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

        let filtered: Record<string, unknown> = {};

        if (preActionState && Object.keys(preActionState).length > 0) {
          for (const key of Object.keys(safeUpdate)) {
            const oldValue = preActionState[key];
            const newValue = safeUpdate[key];

            if (
              this.normalizeForComparison(oldValue) !==
              this.normalizeForComparison(newValue)
            ) {
              filtered[key] = newValue;
            }
          }
        } else {
          filtered = { ...safeUpdate };
        }

        if (
          method === 'DELETE' &&
          entityType === 'USER' &&
          url &&
          !url.includes('/permanent')
        ) {
          filtered.isActive = false;
        }
        if (method === 'PATCH' && url && url.includes('/activate')) {
          filtered.isActive = true;
        }

        return { updated: filtered } as Prisma.InputJsonValue;
      }
      case 'DELETE': {
        return { deleted: { id: this.getSafeId(responseData) } };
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
      const trimmed = value.trim();
      const num = Number(trimmed);
      if (!isNaN(num)) return String(num);
      return trimmed;
    }
    return JSON.stringify(value);
  }

  private serializeState(
    state: Record<string, unknown>,
  ): Record<string, string> {
    const serialized: Record<string, string> = {};
    for (const [key, value] of Object.entries(state)) {
      if (value !== null && value !== undefined) {
        serialized[key] = this.normalizeForComparison(value);
      }
    }
    return serialized;
  }

  private getSafeId(obj: Record<string, unknown> | undefined): string {
    if (typeof obj?.id === 'string') return obj.id;
    if (typeof obj?.id === 'number') return String(obj.id);
    return 'unknown';
  }
}
