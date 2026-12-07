import Fastify from 'fastify';
import { ibmiDiagnostic, type OrderStatus } from './ibmi.ts';
import type { InboundOrder, IntakeResult } from './intake.ts';
import type { OrderDetails, OrderPage } from './orders.ts';

type OrderHandlers = {
  lookup: (orderId: string) => Promise<OrderStatus | null>;
  create: (order: InboundOrder) => Promise<IntakeResult>;
  list: (before?: string) => Promise<OrderPage>;
  details: (orderId: string) => Promise<OrderDetails | null>;
};

const storedOrderId = { type: 'string', minLength: 1, maxLength: 10 } as const;

export function buildApp({ lookup, create, list, details }: OrderHandlers) {
  const app = Fastify({
    logger: true,
    ajv: { customOptions: { coerceTypes: false, removeAdditional: false } },
  });

  app.get<{ Querystring: { before?: string } }>('/api/v1/orders', {
    schema: {
      querystring: { type: 'object', additionalProperties: false, properties: { before: storedOrderId } },
    },
  }, async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    try {
      return await list(request.query.before);
    } catch (error) {
      request.log.warn({ diagnostic: ibmiDiagnostic(error) }, 'IBM i order list failed');
      return reply.code(503).send({ code: 'ORDER_LIST_UNAVAILABLE', message: 'The order list is temporarily unavailable.' });
    }
  });

  app.get<{ Params: { orderId: string } }>('/api/v1/orders/:orderId', {
    schema: {
      params: { type: 'object', required: ['orderId'], properties: { orderId: storedOrderId } },
    },
  }, async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    try {
      const order = await details(request.params.orderId);
      if (order) return order;
      return reply.code(404).send({ code: 'ORDER_NOT_FOUND', message: 'Order not found.' });
    } catch (error) {
      request.log.warn({ diagnostic: ibmiDiagnostic(error) }, 'IBM i order details failed');
      return reply.code(503).send({ code: 'ORDER_DETAILS_UNAVAILABLE', message: 'Order details are temporarily unavailable.' });
    }
  });

  app.get<{ Params: { orderId: string } }>('/api/v1/orders/:orderId/status', async (request, reply) => {
    const { orderId } = request.params;
    reply.header('Cache-Control', 'no-store');

    if (!/^ORD[0-9]{7}$/.test(orderId)) {
      return reply.code(400).send({
        code: 'INVALID_ORDER_ID',
        message: 'Use ORD followed by seven digits.',
      });
    }

    let status: OrderStatus | null;
    try {
      status = await lookup(orderId);
    } catch (error) {
      request.log.warn({ diagnostic: ibmiDiagnostic(error) }, 'IBM i order lookup failed');
      return reply.code(503).send({
        code: 'ORDER_STATUS_UNAVAILABLE',
        message: 'Order status is temporarily unavailable.',
      });
    }

    if (status === null) {
      return reply.code(404).send({ code: 'ORDER_NOT_FOUND', message: 'Order not found.' });
    }

    return { orderId, status };
  });

  const orderSchema = {
    type: 'object',
    additionalProperties: false,
    required: ['partnerId', 'externalOrderId', 'sku', 'quantity'],
    properties: {
      partnerId: { type: 'string', maxLength: 16, pattern: '^[A-Z0-9][A-Z0-9_-]*$' },
      externalOrderId: { type: 'string', maxLength: 32, pattern: '^[A-Z0-9][A-Z0-9_-]*$' },
      sku: { type: 'string', maxLength: 24, pattern: '^[A-Z0-9][A-Z0-9_-]*$' },
      quantity: { type: 'integer', minimum: 1, maximum: 9999 },
    },
  } as const;

  app.post<{ Body: InboundOrder }>('/api/v1/orders', {
    attachValidation: true,
    schema: { body: orderSchema },
  }, async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    if (request.validationError) {
      return reply.code(400).send({ code: 'INVALID_ORDER', message: 'Check the partner, order reference, SKU, and quantity.' });
    }

    let result: IntakeResult;
    try {
      result = await create(request.body);
    } catch (error) {
      request.log.warn({ diagnostic: ibmiDiagnostic(error) }, 'IBM i order submission failed');
      return reply.code(503).send({
        code: 'ORDER_INTAKE_UNAVAILABLE',
        message: 'Order intake is unavailable. Retry with the same partner and external order ID.',
      });
    }

    if (result.outcome === 'conflict') {
      return reply.code(409).send({
        code: 'ORDER_PAYLOAD_CONFLICT',
        message: 'This partner and external order ID already belong to an order with a different SKU or quantity.',
      });
    }
    if (result.outcome === 'invalid') {
      return reply.code(400).send({ code: 'INVALID_ORDER', message: 'Check the partner, order reference, SKU, and quantity.' });
    }

    const replayed = result.outcome === 'replayed';
    if (!replayed) {
      reply.header('Location', '/api/v1/orders/' + result.orderId + '/status');
    }
    return reply.code(replayed ? 200 : 201).send({ orderId: result.orderId, replayed });
  });

  return app;
}
