import { useEffect, useRef, useState, type FormEvent } from 'react';
import { examples, isLive, lookupOrder, missingExample, type LookupResult, type OrderStatus } from './lookup';

type View = LookupResult | { kind: 'idle' } | { kind: 'loading'; orderId: string };

const statusLabels: Record<OrderStatus, string> = {
  PROCESSING: 'Processing',
  SHIPPED: 'Shipped',
  CANCELLED: 'Cancelled',
};

function LookupResultPanel({ view }: { view: View }) {
  const status = view.kind === 'found' ? view.status : null;
  const title = status ? statusLabels[status] : {
    idle: 'No order selected',
    loading: 'Checking order',
    missing: 'Order not found',
    unavailable: 'Status unavailable',
    found: '',
  }[view.kind];
  const detail = view.kind === 'idle'
    ? 'Enter an order number to see its status.'
    : view.kind === 'missing'
      ? 'Check the order number and try again.'
      : view.kind === 'unavailable'
        ? 'The IBM i service couldn’t be reached. Try again in a moment.'
        : null;

  return (
    <section className="result" aria-labelledby="result-title">
      <h2 id="result-title">Lookup result</h2>
      <div className="result-body" aria-live="polite" aria-atomic="true">
        <span className={'result-mark ' + (status?.toLowerCase() ?? view.kind)} aria-hidden="true">
          {view.kind === 'loading' ? <span className="spinner" /> : (
            <span>{status === 'SHIPPED' ? '✓' : view.kind === 'missing' || view.kind === 'unavailable' ? '!' : '□'}</span>
          )}
        </span>
        {'orderId' in view && <div className="result-id">{view.orderId}</div>}
        <p className="result-state">{title}</p>
        {detail && <p className="result-detail">{detail}</p>}
      </div>
    </section>
  );
}

export function App() {
  const [orderNumber, setOrderNumber] = useState('');
  const [inputError, setInputError] = useState(false);
  const [view, setView] = useState<View>({ kind: 'idle' });
  const activeRequest = useRef<AbortController | null>(null);

  useEffect(() => () => activeRequest.current?.abort(), []);

  async function runLookup(value: string) {
    const orderId = value.trim().toUpperCase();
    activeRequest.current?.abort();
    if (!/^ORD[0-9]{7}$/.test(orderId)) {
      setInputError(true);
      setView({ kind: 'idle' });
      return;
    }

    setOrderNumber(orderId);
    setInputError(false);
    setView({ kind: 'loading', orderId });
    const request = new AbortController();
    activeRequest.current = request;

    try {
      const result = await lookupOrder(orderId, request.signal);
      if (!request.signal.aborted) setView(result);
    } catch {
      if (!request.signal.aborted) setView({ kind: 'unavailable', orderId });
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runLookup(orderNumber);
  }

  return (
    <div className="shell">
      <header className="topbar">
        <div className="identity">
          <span className="identity-mark" aria-hidden="true"><i /><i /><i /></span>
          IBM i order lookup
        </div>
        <span className={'mode ' + (isLive ? 'live' : 'sample')}>{isLive ? 'Live IBM i' : 'Sample data'}</span>
      </header>

      <main>
        <div className="intro">
          <h1>Order status</h1>
          <p>Check the current fulfillment status of an order.</p>
        </div>

        <div className="workspace">
          <section className="lookup" aria-labelledby="lookup-title">
            <h2 id="lookup-title">Find an order</h2>
            <form onSubmit={submit}>
              <label htmlFor="order-number">Order number</label>
              <div className="form-row">
                <input
                  id="order-number"
                  type="text"
                  value={orderNumber}
                  onChange={(event) => {
                    setOrderNumber(event.target.value);
                    setInputError(false);
                  }}
                  placeholder="ORD0000002"
                  autoComplete="off"
                  spellCheck={false}
                  aria-invalid={inputError}
                  aria-describedby="order-help"
                />
                <button type="submit" className="primary" disabled={view.kind === 'loading'}>
                  {view.kind === 'loading' ? 'Checking…' : 'Check status'}
                </button>
              </div>
              <p id="order-help" className={inputError ? 'help invalid' : 'help'} role={inputError ? 'alert' : undefined}>
                {inputError ? 'Enter ORD followed by seven digits.' : 'Format: ORD followed by seven digits'}
              </p>
            </form>

            <section className="examples" aria-labelledby="examples-title">
              <h3 id="examples-title">{isLive ? 'Demo order numbers' : 'Try a sample order'}</h3>
              <div className="example-grid">
                {examples.map(({ orderId, status }) => (
                  <button
                    key={orderId}
                    type="button"
                    className="example"
                    onClick={() => void runLookup(orderId)}
                  >
                    <span className="example-id">{orderId}</span>
                    {!isLive && <span className="example-status">{statusLabels[status]}</span>}
                  </button>
                ))}
              </div>
              <button type="button" className="text-button" onClick={() => void runLookup(missingExample)}>
                Try a missing order
              </button>
            </section>
          </section>

          <LookupResultPanel view={view} />
        </div>
      </main>
    </div>
  );
}
