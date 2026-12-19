import {
  DocumentType,
  InvestorType,
  PaymentDirection,
  Prisma,
} from '@prisma/client';
import { Document } from 'src/documents/documents.types';

export interface PaymentsListResponse {
  id: string;
  direction: PaymentDirection;
  amount: Prisma.Decimal;
  paymentDate: Date;

  deal: {
    contractNumber: string;
    client: {
      firstName: string;
      lastName: string;
    };
    car: {
      make: string;
      model: string;
      year: number;
      licensePlate: string | null;
      vin: string | null;
    };
  };
}

export interface PaymentResponse {
  id: string;
  direction: PaymentDirection;
  amount: Prisma.Decimal;
  paymentDate: Date;
  comments: string | null;
  notes: string[];
  investorId: string | null;
  createdAt: Date;
  updatedAt: Date;

  deal: {
    id: string;
    contractNumber: string;
    comments: string | null;
    client: {
      id: string;
      firstName: string;
      lastName: string;
      phone: string;
    };
    car: {
      id: string;
      make: string;
      model: string;
      year: number;
      licensePlate: string | null;
      vin: string | null;
      purchasePrice: Prisma.Decimal;
      sellingPrice: Prisma.Decimal;
    };
    dealInvestors: {
      investor: {
        id: string;
        lastName: string;
        firstName: string;
        middleName: string | null;
        type: InvestorType;
      };
    }[];
  };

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
}
