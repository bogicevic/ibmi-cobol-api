import Fastify from 'fastify';
import { ibmiDiagnostic, type OrderStatus } from './ibmi.ts';

export function buildApp(lookup: (orderId: string) => Promise<OrderStatus | null>) {
  const app = Fastify({ logger: true });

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

  return app;
}
