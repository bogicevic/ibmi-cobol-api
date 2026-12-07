import { buildApp } from './app.ts';
import { findOrderStatus, readIbmiConfig } from './ibmi.ts';
import { createOrder } from './intake.ts';
import { findOrderDetails, listOrders } from './orders.ts';

function getPort() {
  const port = Number(process.env.PORT ?? '3000');
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }
  return port;
}

async function start() {
  const { schema, connectionString } = readIbmiConfig();
  const port = getPort();
  const { default: odbc } = await import('odbc');
  async function withConnection<Result>(run: (connection: Awaited<ReturnType<typeof odbc.connect>>) => Promise<Result>) {
    const connection = await odbc.connect({ connectionString, loginTimeout: 10 });
    try {
      return await run(connection);
    } finally {
      await connection.close();
    }
  }
  const app = buildApp({
    lookup: (orderId) => withConnection((connection) => findOrderStatus(connection, schema, orderId)),
    list: (before) => withConnection((connection) => listOrders(connection, schema, before)),
    details: (orderId) => withConnection((connection) => findOrderDetails(connection, schema, orderId)),
    create: (order) => withConnection(async (connection) => {
      await connection.setIsolationLevel(odbc.SQL_TXN_READ_COMMITTED);
      return createOrder(connection, schema, order);
    }),
  });

  await app.listen({ host: '127.0.0.1', port });
}

await start();
