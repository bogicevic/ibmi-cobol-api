import type { Connection } from 'odbc';
import type { OrderStatus } from './ibmi.ts';
import type { InboundOrder } from './intake.ts';

type OrderRow = {
  ORDER_ID: string;
  ORDER_STATUS: OrderStatus;
};

type IntakeColumns = {
  PARTNER_ID: string;
  EXTERNAL_ORDER_ID: string;
  SKU: string;
  QUANTITY: number;
};

type OrderSummary = { orderId: string; status: OrderStatus };
export type OrderDetails = OrderSummary & { intake: InboundOrder | null };
export type OrderPage = { orders: OrderSummary[]; nextBefore: string | null };

const pageSize = 25;

function summarize(row: OrderRow): OrderSummary {
  return { orderId: row.ORDER_ID.trimEnd(), status: row.ORDER_STATUS.trimEnd() as OrderStatus };
}

export async function listOrders(connection: Connection, schema: string, before?: string): Promise<OrderPage> {
  const where = before === undefined ? '' : 'WHERE ORDER_ID < ?';
  const rows = await connection.query<OrderRow>(`
    SELECT ORDER_ID, ORDER_STATUS
      FROM ${schema}.DEMO_ORDERS
      ${where}
     ORDER BY ORDER_ID DESC
     FETCH FIRST ${pageSize + 1} ROWS ONLY
     WITH CS
  `, before === undefined ? [] : [before]);

  const orders = rows.slice(0, pageSize).map(summarize);
  return { orders, nextBefore: rows.length > pageSize ? orders[pageSize - 1].orderId : null };
}

export async function findOrderDetails(
  connection: Connection,
  schema: string,
  orderId: string,
): Promise<OrderDetails | null> {
  const [row] = await connection.query<OrderRow & (IntakeColumns | { [Key in keyof IntakeColumns]: null })>(`
    SELECT o.ORDER_ID, o.ORDER_STATUS, i.PARTNER_ID, i.EXTERNAL_ORDER_ID, i.SKU, i.QUANTITY
      FROM ${schema}.DEMO_ORDERS o
      LEFT JOIN ${schema}.DEMO_ORDER_INTAKE i ON i.ORDER_ID = o.ORDER_ID
     WHERE o.ORDER_ID = ?
     WITH CS
  `, [orderId]);

  if (!row) return null;
  return {
    ...summarize(row),
    intake: row.PARTNER_ID === null ? null : {
      partnerId: row.PARTNER_ID.trimEnd(),
      externalOrderId: row.EXTERNAL_ORDER_ID.trimEnd(),
      sku: row.SKU.trimEnd(),
      quantity: row.QUANTITY,
    },
  };
}
