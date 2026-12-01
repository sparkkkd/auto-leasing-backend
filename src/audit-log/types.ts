import { AuditAction, EntityType, UserRole } from '@prisma/client';

export interface AuditListReponse {
  id: string;
  action: AuditAction;
  entityType: EntityType;
  changes: any;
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
  changes: any;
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
  entityInfo: Record<string, string> | null;
  userName: string;
  createdAt: Date;
}
