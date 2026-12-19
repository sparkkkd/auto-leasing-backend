import { CarStatus, DealStatus, DocumentType, Prisma } from '@prisma/client';

export interface CarsListResponse {
  id: string;
  make: string;
  model: string;
  year: number;
  color: string | null;
  licensePlate: string | null;
  vin: string | null;
  sellingPrice: Prisma.Decimal;
  status: CarStatus;

  client: {
    firstName: string;
    lastName: string;
    middleName: string | null;
  } | null;
}

export interface CarResponse {
  id: string;
  make: string;
  model: string;
  year: number;
  color: string | null;
  licensePlate: string | null;
  vin: string | null;
  equipment: string | null;
  purchasePrice: Prisma.Decimal;
  sellingPrice: Prisma.Decimal;
  showroom: string | null;
  status: CarStatus;
  comments: string | null;
  notes: string[];
  clientId: string | null;
  createdAt: Date;
  updatedAt: Date;

  client: {
    id: string;
    firstName: string;
    lastName: string;
    middleName: string | null;
  } | null;

  deals: {
    id: string;
    contractNumber: string;
    status: DealStatus;
    startDate: Date;
    endDate: Date;
    monthlyPayment: Prisma.Decimal;
    clientTotalAmount: Prisma.Decimal;
  }[];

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

  expenses: {
    id: string;
    amount: Prisma.Decimal;
    comments: string | null;
    createdAt: Date;
    author: {
      name: string;
    } | null;
  }[];
}
