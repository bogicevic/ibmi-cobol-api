export const demoOrderIds = ['ORD0000001', 'ORD0000002', 'ORD0000003'];

export type OrderStatus = 'PROCESSING' | 'SHIPPED' | 'CANCELLED';

export type LookupResult =
  | { kind: 'found'; orderId: string; status: OrderStatus }
  | { kind: 'missing'; orderId: string }
  | { kind: 'unavailable'; orderId: string };

export async function lookupOrder(orderId: string, signal: AbortSignal): Promise<LookupResult> {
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
