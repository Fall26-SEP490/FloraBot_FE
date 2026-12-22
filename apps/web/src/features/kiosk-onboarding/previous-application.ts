export function hidePreviousRental(app: {
  status: string;
  paymentId?: string | null;
  paymentStatus?: string | null;
}) {
  return (
    app.status === 'REFUNDED' ||
    (app.status === 'CANCELLED' &&
      (['CANCELLED', 'FAILED', 'EXPIRED'].includes(app.paymentStatus ?? '') ||
        (!app.paymentId && !app.paymentStatus)))
  );
}
