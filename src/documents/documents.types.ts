import { DocumentType } from '@prisma/client';

export interface DocumentsListResponse {
  id: string;
  originalName: string;
  type: DocumentType | null;
  mimeType: string;
  size: number;
  createdAt: Date;
  comments: string | null;

  car: {
    make: string;
    model: string;
    licensePlate: string | null;
  } | null;

  deal: {
    contractNumber: string;
  } | null;

  payment: {
    deal: {
      contractNumber: string;
    };
  } | null;

  client: {
    firstName: string;
    lastName: string;
    middleName: string | null;
  } | null;

  investor: {
    id: string;
    firstName: string;
    lastName: string;
    middleName: string;
  } | null;
}

export interface DocumentDetailsResponse {
  id: string;
  originalName: string;
  type: DocumentType | null;
  mimeType: string;
  size: number;
  createdAt: Date;
  updatedAt: Date;
  comments: string | null;
  expiresAt: Date | null;
  fileName: string;
  notes: string[];

  car: {
    id: string;
    make: string;
    model: string;
    licensePlate: string | null;
  } | null;

  deal: {
    id: string;
    contractNumber: string;
  } | null;

  payment: {
    id: string;
    deal: {
      contractNumber: string;
    };
  } | null;

  client: {
    id: string;
    firstName: string;
    lastName: string;
    middleName: string | null;
  } | null;

  investor: {
    id: string;
    firstName: string;
    lastName: string;
    middleName: string;
  } | null;
}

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
