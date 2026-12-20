import {
  DealStatus,
  DocumentType,
  InvestorType,
  PaymentDirection,
  Prisma,
} from '@prisma/client';

export interface DealsListResponse {
  id: string;
  contractNumber: string;
  finalCarPrice: Prisma.Decimal;
  status: DealStatus;

  client: {
    firstName: string;
    lastName: string;
  };

  car: {
    make: string;
    model: string;
    vin: string | null;
    licensePlate: string | null;
  };

  dealInvestors: {
    investor: {
      id: string;
      lastName: string;
      firstName: string;
      middleName: string;
    };
  }[];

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
  clientId: string | null;
  carId: string | null;
  createdAt: Date;
  updatedAt: Date;

  client: {
    id: string;
    firstName: string;
    lastName: string;
    middleName: string | null;
    phone: string;
    passportData: string | null;
    address: string | null;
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
    investorTotalAmount: Prisma.Decimal;
    investorFirstPaymentDate: Date | null;
    investorMarkup: Prisma.Decimal;
    investorMarkupPercent: Prisma.Decimal;
    investorMonthlyPayment: Prisma.Decimal;
    investorTotalReturn: Prisma.Decimal;
    paid: number;
    remaining: number;

    investor: {
      id: string;
      lastName: string;
      firstName: string;
      middleName: string | null;
      type: InvestorType;
      contactPerson: string | null;
      phone: string | null;
    };
  }[];

  payments: {
    id: string;
    direction: PaymentDirection;
    amount: Prisma.Decimal;
    paymentDate: Date;
    comments: string | null;
    createdAt: Date;
    investorId: string | null;
  }[];

  contractScan: {
    id: string;
    originalName: string;
    mimeType: string;
    size: number;
    createdAt: Date;
  } | null;

  investorContractScan: {
    id: string;
    originalName: string;
    mimeType: string;
    size: number;
    createdAt: Date;
  } | null;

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

  clientRemaining: number;
  clientPaid: number;
  investorPaid: number;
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
    investorMarkupPercent: number | Prisma.Decimal;
    investorMarkup: number | Prisma.Decimal;
    investorTotalReturn: number | Prisma.Decimal;
    investorMonthlyPayment: number | Prisma.Decimal;
    investor: {
      id: string;
      firstName: string;
      lastName: string;
      middleName: string;
    } | null;
  }[];
};
