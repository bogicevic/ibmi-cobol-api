import { buildApp } from './app.ts';
import { findOrderStatus, readIbmiConfig } from './ibmi.ts';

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
  const app = buildApp(async (orderId) => {
    const connection = await odbc.connect({ connectionString, loginTimeout: 10 });
    try {
      return await findOrderStatus(connection, schema, orderId);
    } finally {
      await connection.close();
    }
  });

  await app.listen({ host: '127.0.0.1', port });
}

await start();
