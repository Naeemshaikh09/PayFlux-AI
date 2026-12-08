import { Injectable } from '@nestjs/common';
import { LedgerAccountType, LedgerSide, Prisma } from '@prisma/client';

type TransactionClient = Prisma.TransactionClient;

@Injectable()
export class LedgerService {
  /**
   * Posts the merchant-facing settlement journal for a successful payment.
   * sourceEventId makes retries safe: one provider event can create only one journal.
   */
  async postSuccessfulPayment(tx: TransactionClient, attemptId: string, sourceEventId: string) {
    const existing = await tx.journal.findUnique({ where: { sourceEventId } });
    if (existing) return { posted: false, journalId: existing.id };

    const attempt = await tx.paymentAttempt.findUnique({
      where: { id: attemptId },
      include: { intent: true },
    });
    if (!attempt) return null;

    const amountMinor = attempt.intent.amountMinor;
    const currency = attempt.intent.currency;
    const [providerReceivable, merchantPayable] = await Promise.all([
      tx.ledgerAccount.upsert({
        where: {
          merchantId_type_currency: {
            merchantId: attempt.intent.merchantId,
            type: LedgerAccountType.PROVIDER_RECEIVABLE,
            currency,
          },
        },
        create: {
          merchantId: attempt.intent.merchantId,
          type: LedgerAccountType.PROVIDER_RECEIVABLE,
          currency,
        },
        update: {},
      }),
      tx.ledgerAccount.upsert({
        where: {
          merchantId_type_currency: {
            merchantId: attempt.intent.merchantId,
            type: LedgerAccountType.MERCHANT_PAYABLE,
            currency,
          },
        },
        create: {
          merchantId: attempt.intent.merchantId,
          type: LedgerAccountType.MERCHANT_PAYABLE,
          currency,
        },
        update: {},
      }),
    ]);

    const journal = await tx.journal.create({
      data: {
        sourceEventId,
        currency,
        entries: {
          create: [
            { accountId: providerReceivable.id, side: LedgerSide.DEBIT, amountMinor },
            { accountId: merchantPayable.id, side: LedgerSide.CREDIT, amountMinor },
          ],
        },
      },
    });
    return { posted: true, journalId: journal.id };
  }
}
