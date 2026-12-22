export function hidePreviousRental(app: {
  status: string;
  paymentId?: string | null;
  paymentStatus?: string | null;
}) {
  return (
    app.status === 'REFUNDED' ||
    (app.status === 'CANCELLED' &&
      (app.paymentStatus === 'CANCELLED' || (!app.paymentId && !app.paymentStatus)))
  );
}
