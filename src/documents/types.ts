import { DocumentType } from '@prisma/client';

export interface Document {
  id: string;
  originalName: string;
  type: DocumentType;
  mimeType: string;
  size: number;
  createdAt: Date;
  expiresAt: Date | null;
  comments: string | null;
}
