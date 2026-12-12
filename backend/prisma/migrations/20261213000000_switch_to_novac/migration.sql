-- Payments now go through Novac instead of Paystack
ALTER TYPE "PaymentProvider" RENAME VALUE 'PAYSTACK' TO 'NOVAC';
