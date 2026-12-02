export function handlePaymentSucceeded(event, orders) {
  orders.push({ paymentEventId: event.id });
  return { accepted: true };
}
