import {
  DealStatus,
  DocumentType,
  InvestorType,
  PaymentDirection,
  Prisma,
} from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { Document } from 'src/documents/types';

export interface DealsListResponse {
  id: string;
  contractNumber: string;
  startDate: Date;
  endDate: Date;
  term: number;
  monthlyPayment: Prisma.Decimal;
  finalCarPrice: Prisma.Decimal;
  clientTotalAmount: Prisma.Decimal;
  status: DealStatus;
  createdAt: Date;

  client: {
    id: string;
    firstName: string;
    lastName: string;
    phone: string;
  };

  dealInvestors: {
    investorTotalAmount: Prisma.Decimal;
    investor: {
      id: string;
      lastName: string;
      firstName: string;
      middleName: string;
      type: InvestorType;
    };
  }[];

  car: {
    id: string;
    make: string;
    model: string;
    year: number;
    vin: string | null;
    licensePlate: string | null;
  };

  _count: {
    payments: number;
  };
}

export interface DealResponse {
  id: string;
  contractNumber: string;
  startDate: Date;
  endDate: Date;
  term: number;

  firstPayment: Prisma.Decimal;
  monthlyPayment: Prisma.Decimal;
  finalCarPrice: Prisma.Decimal;
  clientTotalAmount: number;

  status: DealStatus;
  comments: string | null;
  notes: string[];

  contractScanId: string | null;
  investorContractScanId: string | null;

  client: {
    id: string;
    firstName: string;
    lastName: string;
    middleName: string | null;
    phone: string;
    passportData: string;
    address: string;
    comments: string | null;
  };

  car: {
    id: string;
    make: string;
    model: string;
    year: number;
    vin: string | null;
    licensePlate: string | null;
    color: string | null;
    equipment: string | null;
    showroom: string | null;
    purchasePrice: Prisma.Decimal;
    sellingPrice: Prisma.Decimal;
  };

  dealInvestors: {
    id: string;
    investorTotalAmount: Decimal;
    investorFirstPaymentDate: Date | null;
    investor: {
      id: string;
      lastName: string;
      firstName: string;
      middleName: string;
      type: InvestorType;
      contactPerson: string | null;
      phone: string | null;
      bankDetails: string | null;
      comments: string | null;
    };
  }[];

  payments: {
    id: string;
    direction: PaymentDirection;
    amount: Prisma.Decimal;
    paymentDate: Date;
    comments: string | null;
    documents: Omit<Document, 'expiresAt'>[];
  }[];

  contractScan: Omit<Document, 'type' | 'comments' | 'expiresAt'> | null;
  investorContractScan: Omit<
    Document,
    'type' | 'comments' | 'expiresAt'
  > | null;

  documents: Document[];

  clientRemaining: number;
  investorsRemaining: {
    investorId: string;
    investorName: string;
    totalAmount: number;
    paid: number;
    remaining: number;
  }[];
  clientPaid: number;
  investorPaid: number;

  createdAt: Date;
  updatedAt: Date;
}

export type DealWithInvestors = {
  contractNumber: string;
  status: string;
  term: number;
  startDate: Date;
  endDate: Date;
  firstPayment: number | Prisma.Decimal;
  monthlyPayment: number | Prisma.Decimal;
  finalCarPrice: number | Prisma.Decimal;
  clientTotalAmount: number | Prisma.Decimal;
  comments: string | null;
  notes: string[] | null;
  dealInvestors: {
    investorTotalAmount: number | Prisma.Decimal;
    investor: {
      id: string;
      firstName: string;
      lastName: string;
      middleName: string;
    } | null;
  }[];
};
