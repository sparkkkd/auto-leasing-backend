import { DealStatus, DocumentType, InvestorType } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';

export interface InvestorListResponse {
  id: string;
  lastName: string;
  firstName: string;
  middleName: string | null;
  type: InvestorType;
  contactPerson: string | null;
  phone: string | null;

  dealInvestors: {
    deal: {
      status: DealStatus;
    };
  }[];

  _count: {
    dealInvestors: number;
  };
}

export interface InvestorResponse {
  id: string;
  firstName: string;
  lastName: string;
  middleName: string | null;
  phone: string | null;
  email: string | null;
  type: InvestorType;
  contactPerson: string | null;
  bankDetails: string | null;
  birthDate: Date;
  address: string | null;
  passportData: string | null;
  passportCode: string | null;
  passportIssueDate: Date;
  passportIssuer: string | null;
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

  dealInvestors: {
    investorTotalAmount: Decimal;
    investorFirstPaymentDate: Date | null;
    deal: {
      id: string;
      contractNumber: string;
      status: DealStatus;
    };
  }[];
}
