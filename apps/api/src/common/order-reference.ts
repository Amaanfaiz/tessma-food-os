/** The short code customers say at the counter: the end of the order id, so it needs no storage. */
export const orderReference = (orderId: string) => orderId.slice(-6).toUpperCase();
