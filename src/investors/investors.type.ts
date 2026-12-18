import { DealStatus, DocumentType, InvestorType } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';

export interface InvestorListResponse {
  id: string;
  lastName: string;
  firstName: string;
  middleName: string;
  type: InvestorType;
  contactPerson: string | null;
  phone: string | null;
  bankDetails: string | null;
  comments: string | null;

  _count: {
    dealInvestors: number;
  };

  createdAt: Date;
}

export interface InvestorResponse {
  id: string;
  lastName: string;
  firstName: string;
  middleName: string;
  type: InvestorType;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  bankDetails: string | null;
  comments: string | null;
  notes: string[];

  birthDate: Date;
  address: string;
  passportData: string;
  passportIssuer: string;
  passportIssueDate: Date;
  passportCode: string;

  dealInvestors: {
    investorTotalAmount: Decimal;
    investorFirstPaymentDate: Date | null;
    deal: {
      id: string;
      contractNumber: string;
      status: DealStatus;
    };
  }[];

  documents: {
    id: string;
    originalName: string;
    type: DocumentType;
    mimeType: string;
    size: number;
    createdAt: Date;
    expiresAt: Date | null;
    comments: string | null;
  }[];

  _count: {
    dealInvestors: number;
  };

  createdAt: Date;
  updatedAt: Date;
}
