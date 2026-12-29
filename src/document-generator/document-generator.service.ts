import { Injectable, NotFoundException } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import Docxtemplater from 'docxtemplater';
import PizZip from 'pizzip';
import { PrismaService } from 'prisma/prisma.service';
import { addMonthsSafe } from 'src/common/utils/addMonthsSafe';
import {
  formatDateRu,
  formatMoney,
  formatMoneyToWords,
  formatPassport,
  formatPhone,
  formatShortName,
  plural,
} from 'src/common/utils/doc-format';
import { PaymentDirection, Prisma } from '@prisma/client';

type DealWithContractRelations = Prisma.DealGetPayload<{
  include: {
    client: true;
    dealInvestors: true;
    car: true;
    payments: {
      where: { direction: typeof PaymentDirection.CLIENT_TO_COMPANY };
      orderBy: { paymentDate: 'asc' };
    };
  };
}>;

type DealWithInvestorRelations = Prisma.DealGetPayload<{
  include: {
    car: true;
    dealInvestors: {
      where: { investorId: string };
      include: { investor: true };
    };
    payments: {
      where: {
        direction: typeof PaymentDirection.COMPANY_TO_INVESTOR;
        investorId: string;
      };
      orderBy: { paymentDate: 'asc' };
    };
  };
}>;

type DealInvestorWithInvestor =
  DealWithInvestorRelations['dealInvestors'][number];

@Injectable()
export class DocumentGeneratorService {
  constructor(private prisma: PrismaService) {}

  async generateClientDealDocument(dealId: string): Promise<Buffer> {
    const deal = await this.prisma.deal.findUnique({
      where: { id: dealId },
      include: {
        client: true,
        dealInvestors: true,
        car: true,
        payments: {
          where: { direction: 'CLIENT_TO_COMPANY' },
          orderBy: { paymentDate: 'asc' },
        },
      },
    });

    if (!deal) throw new NotFoundException('Сделка не найдена');

    const data = this.buildClientContractData(deal);

    const templatePath = path.join(
      process.cwd(),
      // 'src', only in dev
      'templates',
      'contract-client.docx',
    );

    if (!fs.existsSync(templatePath)) {
      throw new NotFoundException('Шаблон contract-client не найден');
    }

    const zip = new PizZip(fs.readFileSync(templatePath, 'binary'));
    const doc = new Docxtemplater(zip, {
      linebreaks: true,
    });

    doc.render(data);

    return doc.getZip().generate({
      type: 'nodebuffer',
      compression: 'DEFLATE',
    });
  }

  private buildClientContractData(deal: DealWithContractRelations) {
    const baseDate = new Date(deal.startDate);
    baseDate.setUTCHours(0, 0, 0, 0);
    const monthly = Number(deal.monthlyPayment);

    const paidMonths = new Set<number>();
    for (const p of deal.payments) {
      const pd = new Date(p.paymentDate);
      pd.setUTCHours(0, 0, 0, 0);
      let best = 1,
        minDiff = Infinity;
      for (let i = 0; i < deal.term; i++) {
        const due = addMonthsSafe(baseDate, i);
        due.setUTCHours(0, 0, 0, 0);
        const diff = Math.abs(pd.getTime() - due.getTime());
        if (diff < minDiff) {
          minDiff = diff;
          best = i + 1;
        }
      }
      paidMonths.add(best);
    }

    const payments: {
      month: number;
      dueDate: Date;
      amount: number;
    }[] = [];

    for (let i = 0; i < deal.term; i++) {
      const dueDate = addMonthsSafe(baseDate, i);
      payments.push({
        month: i + 1,
        dueDate,
        amount: monthly,
      });
    }

    const half = Math.ceil(payments.length / 2);
    const rows: {
      no1: string;
      date1: string;
      amount1: string;
      no2: string;
      date2: string;
      amount2: string;
    }[] = [];

    for (let i = 0; i < half; i++) {
      const left = payments[i];
      const right = payments[i + half];
      rows.push({
        no1: left ? String(left.month) : '',
        date1: left ? formatDateRu(left.dueDate) : '',
        amount1: left ? formatMoney(left.amount) : '',
        no2: right ? String(right.month) : '',
        date2: right ? formatDateRu(right.dueDate) : '',
        amount2: right ? formatMoney(right.amount) : '',
      });
    }

    return {
      date: formatDateRu(new Date()),

      clientFullName: [
        deal.client.lastName,
        deal.client.firstName,
        deal.client.middleName,
      ]
        .filter(Boolean)
        .join(' '),
      clientShortName: formatShortName(
        deal.client.lastName,
        deal.client.firstName,
        deal.client.middleName || '',
      ),
      address: deal.client.address || '',
      passportData: formatPassport(deal.client.passportData),
      phone: formatPhone(deal.client.phone),

      car: `${deal.car.make} ${deal.car.model}`,
      carFullName:
        `${deal.car.make} ${deal.car.model} ${deal.car.color?.toUpperCase() || ''} ${deal.car.year}`
          .replace(/\s+/g, ' ')
          .trim(),
      carVin: deal.car.vin,
      carYear: deal.car.year,
      carColor: deal.car.color || '',
      carLicensePlate: deal.car.licensePlate,

      carPrice: formatMoney(Number(deal.finalCarPrice)),
      carPriceText: formatMoneyToWords(Number(deal.finalCarPrice)),
      firstPayment: formatMoney(Number(deal.firstPayment)),

      fullTerm: `${deal.term} ${plural(deal.term, 'месяц', 'месяца', 'месяцев')}`,

      rows,
    };
  }

  async generateInvestorDealDocument(
    dealId: string,
    investorId: string,
  ): Promise<Buffer> {
    const deal = await this.prisma.deal.findUnique({
      where: { id: dealId },
      include: {
        car: true,
        dealInvestors: {
          where: { investorId },
          include: { investor: true },
        },
        payments: {
          where: {
            direction: 'COMPANY_TO_INVESTOR',
            investorId,
          },
          orderBy: { paymentDate: 'asc' },
        },
      },
    });

    if (!deal) throw new NotFoundException('Сделка не найдена');
    if (deal.dealInvestors.length === 0) {
      throw new NotFoundException('Инвестор не найден в этой сделке');
    }

    const dealInvestor = deal.dealInvestors[0];
    const data = this.buildInvestorContractData(deal, dealInvestor);

    const templatePath = path.join(
      process.cwd(),
      // 'src', only in dev
      'templates',
      'contract-investor.docx',
    );
    if (!fs.existsSync(templatePath)) {
      throw new NotFoundException('Шаблон contract-investor не найден');
    }

    const zip = new PizZip(fs.readFileSync(templatePath, 'binary'));
    const doc = new Docxtemplater(zip, { linebreaks: true });
    doc.render(data);

    return doc.getZip().generate({
      type: 'nodebuffer',
      compression: 'DEFLATE',
    });
  }

  private buildInvestorContractData(
    deal: DealWithInvestorRelations,
    dealInvestor: DealInvestorWithInvestor,
  ) {
    const investor = dealInvestor.investor;

    const baseDate = dealInvestor.investorFirstPaymentDate
      ? new Date(dealInvestor.investorFirstPaymentDate)
      : new Date(deal.startDate);
    baseDate.setUTCHours(0, 0, 0, 0);

    const monthlyInvestorPayment = Number(dealInvestor.investorMonthlyPayment);

    const paidMonths = new Set<number>();
    for (const p of deal.payments) {
      const pd = new Date(p.paymentDate);
      pd.setUTCHours(0, 0, 0, 0);
      let best = 1,
        minDiff = Infinity;
      for (let i = 0; i < deal.term; i++) {
        const due = addMonthsSafe(baseDate, i);
        due.setUTCHours(0, 0, 0, 0);
        const diff = Math.abs(pd.getTime() - due.getTime());
        if (diff < minDiff) {
          minDiff = diff;
          best = i + 1;
        }
      }
      paidMonths.add(best);
    }

    const payments: { month: number; dueDate: Date; amount: number }[] = [];
    for (let i = 0; i < deal.term; i++) {
      const dueDate = addMonthsSafe(baseDate, i);
      payments.push({
        month: i + 1,
        dueDate,
        amount: monthlyInvestorPayment,
      });
    }

    const half = Math.ceil(payments.length / 2);
    const rows: {
      no1: string;
      date1: string;
      amount1: string;
      no2: string;
      date2: string;
      amount2: string;
    }[] = [];

    for (let i = 0; i < half; i++) {
      const left = payments[i];
      const right = payments[i + half];
      rows.push({
        no1: left ? String(left.month) : '',
        date1: left ? formatDateRu(left.dueDate) : '',
        amount1: left ? formatMoney(left.amount) : '',
        no2: right ? String(right.month) : '',
        date2: right ? formatDateRu(right.dueDate) : '',
        amount2: right ? formatMoney(right.amount) : '',
      });
    }

    return {
      date: formatDateRu(new Date()),

      investorFullName: [
        investor.lastName,
        investor.firstName,
        investor.middleName,
      ]
        .filter(Boolean)
        .join(' '),

      birthDate: investor.birthDate
        ? formatDateRu(new Date(investor.birthDate))
        : '',
      address: investor.address || '',
      passportData: formatPassport(investor.passportData),
      passportIssuer: investor.passportIssuer || '',
      passportIssueDate: investor.passportIssueDate
        ? formatDateRu(new Date(investor.passportIssueDate))
        : '',
      passportCode: investor.passportCode || '',

      carName: `${deal.car.make} ${deal.car.model} VIN ${deal.car.vin}`,

      investorTotal: formatMoney(Number(dealInvestor.investorTotalAmount)),
      investorTotalText: formatMoneyToWords(
        Number(dealInvestor.investorTotalAmount),
      ),

      term: `${deal.term} ${plural(deal.term, 'месяц', 'месяца', 'месяцев')}`,

      investorMarkup: formatMoney(Number(dealInvestor.investorMarkup)),
      investorMarkupText: formatMoneyToWords(
        Number(dealInvestor.investorMarkup),
      ),

      rows,
    };
  }
}
