import assert from 'node:assert/strict';
import { findOrderStatus, ibmiDiagnostic, readIbmiConfig } from './ibmi.ts';

try {
  const { schema, connectionString } = readIbmiConfig();
  await verifyLookup(schema, connectionString);
} catch (error) {
  process.stderr.write(`${(error as Error).message}\n`);
  process.exitCode = 1;
}

async function verifyLookup(schema: string, connectionString: string) {
  let step = 'loading the Node ODBC driver';
  try {
    const { default: odbc } = await import('odbc');
    step = 'connecting to IBM i';
    const connection = await odbc.connect({ connectionString, loginTimeout: 10 });

    try {
      step = 'calling GET_ORDER_STATUS';
      const scenarios = [
        { orderId: 'ORD0000002', expectedStatus: 'SHIPPED' },
        { orderId: 'ORD9999999', expectedStatus: null },
      ];

      for (const { orderId, expectedStatus } of scenarios) {
        const status = await findOrderStatus(connection, schema, orderId);
        assert.equal(status, expectedStatus, `${orderId}: unexpected order status`);
        process.stdout.write(`${orderId}: ${status ?? 'not found'}\n`);
      }
      step = 'closing the IBM i connection';
    } finally {
      await connection.close();
    }
  } catch (error) {
    if (error instanceof assert.AssertionError) {
      process.stderr.write(`${error.message}\n`);
    } else {
      const details = ibmiDiagnostic(error);
      const diagnostic = details ? ` (${details})` : '';
      process.stderr.write(`IBM i smoke test failed while ${step}${diagnostic}.\n`);
    }
    process.exitCode = 1;
  }
}
