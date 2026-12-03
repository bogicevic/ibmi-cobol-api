export const examples = [
  { orderId: 'ORD0000001', status: 'PROCESSING' },
  { orderId: 'ORD0000002', status: 'SHIPPED' },
  { orderId: 'ORD0000003', status: 'CANCELLED' },
] as const;

export const missingExample = 'ORD9999999';
export const isLive = import.meta.env.MODE === 'live';

export type OrderStatus = (typeof examples)[number]['status'];

export type LookupResult =
  | { kind: 'found'; orderId: string; status: OrderStatus }
  | { kind: 'missing'; orderId: string }
  | { kind: 'unavailable'; orderId: string };

export async function lookupOrder(orderId: string, signal: AbortSignal): Promise<LookupResult> {
  if (!isLive) {
    const sample = examples.find((order) => order.orderId === orderId);
    return sample ? { kind: 'found', ...sample } : { kind: 'missing', orderId };
  }

  const response = await fetch('/api/v1/orders/' + encodeURIComponent(orderId) + '/status', {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.any([signal, AbortSignal.timeout(12_000)]),
  });
  if (response.status === 404) {
    const body: unknown = await response.json();
    if (body && typeof body === 'object' && 'code' in body && body.code === 'ORDER_NOT_FOUND') {
      return { kind: 'missing', orderId };
    }
  }
  if (!response.ok) return { kind: 'unavailable', orderId };

  const body: unknown = await response.json();
  if (body && typeof body === 'object' && 'orderId' in body && body.orderId === orderId && 'status' in body) {
    const { status } = body;
    if (status === 'PROCESSING' || status === 'SHIPPED' || status === 'CANCELLED') {
      return { kind: 'found', orderId, status };
    }
  }

  return { kind: 'unavailable', orderId };
}
