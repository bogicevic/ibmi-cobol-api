export type OrderStatus = 'PROCESSING' | 'SHIPPED' | 'CANCELLED';
type OrderSummary = { orderId: string; status: OrderStatus };
type IntakeDetails = { partnerId: string; externalOrderId: string; sku: string; quantity: number };
type OrderDetails = OrderSummary & { intake: IntakeDetails | null };
export type OrderPage = { orders: OrderSummary[]; nextBefore: string | null };

export const statusLabels: Record<OrderStatus, string> = {
  PROCESSING: 'Processing',
  SHIPPED: 'Shipped',
  CANCELLED: 'Cancelled',
};

export type LookupResult =
  | ({ kind: 'found' } & OrderDetails)
  | { kind: 'missing'; orderId: string }
  | { kind: 'unavailable'; orderId: string };

const ordersUrl = '/api/v1/orders';

function requestOrders(path: string, signal: AbortSignal) {
  return fetch(ordersUrl + path, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.any([signal, AbortSignal.timeout(12_000)]),
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object';
}

function isSummary(value: unknown): value is OrderSummary {
  return isRecord(value)
    && typeof value.orderId === 'string'
    && (value.status === 'PROCESSING' || value.status === 'SHIPPED' || value.status === 'CANCELLED');
}

function isIntake(value: unknown): value is IntakeDetails {
  return isRecord(value)
    && typeof value.partnerId === 'string'
    && typeof value.externalOrderId === 'string'
    && typeof value.sku === 'string'
    && typeof value.quantity === 'number';
}

export async function fetchOrders(before: string | null, signal: AbortSignal): Promise<OrderPage> {
  const query = before === null ? '' : '?' + new URLSearchParams({ before });
  const response = await requestOrders(query, signal);
  if (!response.ok) throw new Error('Order list is unavailable.');
  const body: unknown = await response.json();
  if (isRecord(body) && Array.isArray(body.orders) && body.orders.every(isSummary)
    && (body.nextBefore === null || typeof body.nextBefore === 'string')) {
    return { orders: body.orders, nextBefore: body.nextBefore };
  }
  throw new Error('Unexpected order list response.');
}

export async function lookupOrder(orderId: string, signal: AbortSignal): Promise<LookupResult> {
  const response = await requestOrders('/' + encodeURIComponent(orderId), signal);
  if (response.status === 404) {
    const body: unknown = await response.json();
    if (isRecord(body) && body.code === 'ORDER_NOT_FOUND') {
      return { kind: 'missing', orderId };
    }
  }
  if (!response.ok) return { kind: 'unavailable', orderId };

  const body: unknown = await response.json();
  if (isSummary(body) && body.orderId === orderId && 'intake' in body
    && (body.intake === null || isIntake(body.intake))) {
    return { kind: 'found', orderId, status: body.status, intake: body.intake };
  }

  return { kind: 'unavailable', orderId };
}
