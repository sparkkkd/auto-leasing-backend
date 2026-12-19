import { DealStatus, DocumentType, Prisma } from '@prisma/client';
import { Document } from 'src/documents/documents.types';

export interface ClientsListResponse {
  id: string;
  firstName: string;
  lastName: string;
  middleName: string | null;
  phone: string;

  deals: {
    status: DealStatus;
  }[];

  cars: {
    make: string;
    model: string;
  }[];

  _count: {
    deals: number;
    cars: number;
  };
}

export interface ClientResponse {
  id: string;
  firstName: string;
  lastName: string;
  middleName: string | null;
  phone: string;
  email: string | null;
  passportData: string | null;
  address: string | null;
  comments: string | null;
  notes: string[];
  createdAt: Date;
  updatedAt: Date;

  documents: {
    id: string;
    type: DocumentType;
    originalName: string;
    mimeType: string;
    size: number;
    createdAt: Date;
    comments: string | null;
    expiresAt: Date | null;
  }[];

  deals: {
    id: string;
    contractNumber: string;
    status: DealStatus;
    startDate: Date;
    endDate: Date;
    term: number;
    monthlyPayment: Prisma.Decimal;
    car: {
      id: string;
      make: string;
      model: string;
      year: number;
      color: string | null;
      licensePlate: string | null;
    } | null;
  }[];

  cars: {
    id: string;
    make: string;
    model: string;
    year: number;
    color: string | null;
    licensePlate: string | null;
    vin: string | null;
    equipment: string | null;
  }[];
}
