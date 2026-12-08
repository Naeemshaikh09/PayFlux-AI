export type CreatePaymentBody = {
  amount_minor: string;
  currency: string;
  method: string;
};

export type PaymentResponse = {
  id: string;
  state: string;
  amount_minor: string;
  currency: string;
  method: string;
  attempts?: Array<{
    id: string;
    provider_id: string;
    state: string;
    provider_ref: string | null;
  }>;
};
