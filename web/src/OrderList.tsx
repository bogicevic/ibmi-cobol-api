import { useEffect, useState } from 'react';
import { fetchOrders, statusLabels, type OrderPage } from './lookup';

type ListView =
  | { kind: 'loading' }
  | { kind: 'unavailable' }
  | { kind: 'ready'; page: OrderPage };

export function OrderList({
  selectedId,
  onSelect,
}: {
  selectedId: string | undefined;
  onSelect: (orderId: string) => void;
}) {
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const [view, setView] = useState<ListView>({ kind: 'loading' });

  useEffect(() => {
    const before = cursors[cursors.length - 1];
    const request = new AbortController();
    void fetchOrders(before, request.signal).then(
      (page) => {
        if (!request.signal.aborted) setView({ kind: 'ready', page });
      },
      () => {
        if (!request.signal.aborted) setView({ kind: 'unavailable' });
      },
    );
    return () => request.abort();
  }, [cursors]);

  function showPage(nextCursors: (string | null)[]) {
    setView({ kind: 'loading' });
    setCursors(nextCursors);
  }

  const next = view.kind === 'ready' ? view.page.nextBefore : null;
  const status = view.kind === 'loading'
    ? 'Loading orders…'
    : view.kind === 'unavailable'
      ? 'Orders couldn’t be loaded. Try refreshing the list.'
      : view.page.orders.length === 0 ? 'No orders on this page.' : '';

  return (
    <section className="order-browser" aria-labelledby="order-list-title">
      <div className="order-list-heading">
        <h3 id="order-list-title">All orders</h3>
        <button className="secondary" type="button" onClick={() => showPage([null])}
          disabled={view.kind === 'loading'}>
          Refresh
        </button>
      </div>
      <p className={status ? 'list-message' : 'visually-hidden'} role="status">
        {status || (view.kind === 'ready' ? `${view.page.orders.length} orders shown` : '')}
      </p>
      {view.kind === 'ready' && view.page.orders.length > 0 && (
        <ul className="order-list" aria-labelledby="order-list-title">
          {view.page.orders.map(({ orderId, status }) => (
            <li key={orderId}>
              <button className="order-row" type="button" aria-pressed={selectedId === orderId}
                onClick={() => onSelect(orderId)}>
                <span className="order-key">{orderId}</span>
                <span className={`order-status ${status.toLowerCase()}`}>{statusLabels[status]}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {(cursors.length > 1 || next !== null) && (
        <nav className="order-pagination" aria-label="Order list pages">
          <button type="button" className="secondary" disabled={cursors.length === 1 || view.kind === 'loading'}
            onClick={() => showPage(cursors.slice(0, -1))}>
            Previous
          </button>
          <span>Page {cursors.length}</span>
          <button type="button" className="secondary" disabled={next === null}
            onClick={() => { if (next !== null) showPage([...cursors, next]); }}>
            Next
          </button>
        </nav>
      )}
    </section>
  );
}
