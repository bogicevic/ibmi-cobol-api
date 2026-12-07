import type { Connection } from 'odbc';

export type InboundOrder = {
  partnerId: string;
  externalOrderId: string;
  sku: string;
  quantity: number;
};

export type IntakeResult =
  | { outcome: 'created'; orderId: string }
  | { outcome: 'replayed'; orderId: string }
  | { outcome: 'conflict' }
  | { outcome: 'invalid' };

export async function createOrder(
  connection: Connection,
  schema: string,
  order: InboundOrder,
): Promise<IntakeResult> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    await connection.beginTransaction();

    let outcome: string;
    let orderId: string;
    try {
      const result = await connection.callProcedure(null, schema, 'CREATE_ORDER', [
        order.partnerId, order.externalOrderId, order.sku, order.quantity, ' ', ' ',
      ]);
      outcome = String(result.parameters[4]).trim();
      orderId = String(result.parameters[5]).trim();

      if (outcome === 'C' || outcome === 'R') {
        if (!/^ORD[0-9]{7}$/.test(orderId)) {
          throw new Error('CREATE_ORDER returned an invalid IBM i order number.');
        }
        if (outcome === 'C') {
          await connection.commit();
          return { outcome: 'created', orderId };
        }
      } else if (outcome !== 'D' && outcome !== 'X' && outcome !== 'V') {
        throw new Error('CREATE_ORDER could not write the order.');
      }
    } catch (error) {
      await connection.rollback().catch(() => undefined);
      throw error;
    }

    await connection.rollback();
    if (outcome === 'R') return { outcome: 'replayed', orderId };
    if (outcome === 'X') return { outcome: 'conflict' };
    if (outcome === 'V') return { outcome: 'invalid' };
    // A concurrent request won the unique key. Read its result after rollback.
  }

  throw new Error('CREATE_ORDER did not resolve the concurrent submission.');
}
