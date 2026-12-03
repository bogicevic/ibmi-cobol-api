import type { Connection } from 'odbc';

export type OrderStatus = 'PROCESSING' | 'SHIPPED' | 'CANCELLED';

export function readIbmiConfig() {
  const schema = process.env.IBM_I_SCHEMA?.trim().toUpperCase();
  const connectionString = process.env.IBM_I_CONNECTION_STRING;

  if (!schema || !/^[A-Z][A-Z0-9_]{0,9}$/.test(schema) || !connectionString) {
    throw new Error('Set IBM_I_SCHEMA and IBM_I_CONNECTION_STRING in api/.env.');
  }
  if (/(?:^|;)\s*PWD\s*=\s*YOURPASSWORD\s*(?:;|$)/i.test(connectionString)) {
    throw new Error('Replace YOURPASSWORD with your IBM i password in api/.env.');
  }

  return { schema, connectionString };
}

export async function findOrderStatus(
  connection: Connection,
  schema: string,
  orderId: string,
): Promise<OrderStatus | null> {
  // ODBC binds the last two slots as output parameters from the routine metadata.
  const result = await connection.callProcedure(null, schema, 'GET_ORDER_STATUS', [orderId, ' ', ' ']);
  const [, rawOutcome, rawStatus] = result.parameters;
  const outcome = String(rawOutcome).trim();
  const status = String(rawStatus).trim();

  if (outcome === 'N' && status === '') return null;
  if (outcome === 'F' && (status === 'PROCESSING' || status === 'SHIPPED' || status === 'CANCELLED')) {
    return status;
  }

  throw new Error('GET_ORDER_STATUS returned an unexpected result.');
}

export function ibmiDiagnostic(error: unknown) {
  const odbcError = (error as {
    odbcErrors?: { state?: unknown; code?: unknown; message?: unknown }[];
  })?.odbcErrors?.[0];
  const details: string[] = [];
  if (typeof odbcError?.state === 'string' && /^[A-Z0-9]{5}$/.test(odbcError.state)) {
    details.push(`SQLSTATE ${odbcError.state}`);
  }
  if (typeof odbcError?.code === 'number' && Number.isInteger(odbcError.code)) {
    details.push(`native code ${odbcError.code}`);
  }
  if (typeof odbcError?.message === 'string') {
    const ibmCode = odbcError.message.match(/\b(?:CWB[A-Z]{2}|SQL)\d{4,5}\b/i)?.[0];
    if (ibmCode) details.push(ibmCode);
  }
  return details.join(', ');
}
