export function handlePaymentSucceeded(event, orders) {
  if (!orders.some((order) => order.paymentEventId === event.id)) {
    orders.push({ paymentEventId: event.id });
  }
  return { accepted: true };
}
