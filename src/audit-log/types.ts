import { AuditAction, EntityType, UserRole } from '@prisma/client';

export interface AuditListReponse {
  id: string;
  action: AuditAction;
  entityType: EntityType;
  entityId: string;
  summary: any;
  user: {
    name: string;
    role: UserRole;
  };
  createdAt: Date;
}

export interface AuditResponse {
  id: string;
  action: AuditAction;
  entityType: EntityType;
  entityId: string;
  changes: any;
  summary: any;
  previousState: any;
  user: {
    id: string;
    name: string;
    role: UserRole;
    email: string;
    isActive: boolean;
  };
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: Date;
}

export interface RecentAuditReponse {
  id: string;
  action: AuditAction;
  entityType: EntityType;
  summary: Record<string, string>;
  userName: string;
  createdAt: Date;
}
