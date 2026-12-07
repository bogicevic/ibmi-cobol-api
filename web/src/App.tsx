import { useEffect, useRef, useState, type FormEvent, type Ref } from 'react';
import { Intake } from './Intake';
import { OrderList } from './OrderList';
import { lookupOrder, statusLabels, type LookupResult } from './lookup';

type View = LookupResult | { kind: 'idle' } | { kind: 'loading'; orderId: string };

function LookupResultPanel({ view, headingRef }: { view: View; headingRef: Ref<HTMLHeadingElement> }) {
  const status = view.kind === 'found' ? view.status : null;
  const title = status ? statusLabels[status] : {
    idle: 'No order selected',
    loading: 'Loading order details',
    missing: 'Order not found',
    unavailable: 'Order details unavailable',
    found: '',
  }[view.kind];
  const detail = view.kind === 'idle'
    ? 'Select an order from the list or enter its order number.'
    : view.kind === 'missing'
      ? 'Check the order number and try again.'
      : view.kind === 'unavailable'
        ? 'The IBM i service couldn’t be reached. Try again in a moment.'
        : null;

  return (
    <section className="result order-details" aria-labelledby="result-title">
      <h2 id="result-title" ref={headingRef} tabIndex={-1}>Order details</h2>
      <div className="result-body" aria-live="polite" aria-atomic="true">
        <span className={'result-mark ' + (status?.toLowerCase() ?? view.kind)} aria-hidden="true">
          {view.kind === 'loading' ? <span className="spinner" /> : (
            <span>{status === 'SHIPPED' ? '✓' : view.kind === 'missing' || view.kind === 'unavailable' ? '!' : '□'}</span>
          )}
        </span>
        {'orderId' in view && <div className="result-id">{view.orderId}</div>}
        <p className="result-state">{title}</p>
        {detail && <p className="result-detail">{detail}</p>}
        {view.kind === 'found' && (view.intake ? (
          <dl className="order-fields">
            <div><dt>Partner ID</dt><dd>{view.intake.partnerId}</dd></div>
            <div><dt>External order ID</dt><dd>{view.intake.externalOrderId}</dd></div>
            <div><dt>SKU</dt><dd>{view.intake.sku}</dd></div>
            <div><dt>Quantity</dt><dd>{view.intake.quantity}</dd></div>
          </dl>
        ) : <p className="result-detail">No purchase order details are recorded for this order.</p>)}
      </div>
    </section>
  );
}

export function App() {
  const [page, setPage] = useState<'lookup' | 'intake'>('lookup');
  const detailHeading = useRef<HTMLHeadingElement>(null);
  const focusLookup = useRef(false);
  const [listVersion, setListVersion] = useState(0);
  const [orderNumber, setOrderNumber] = useState('');
  const [inputError, setInputError] = useState(false);
  const [view, setView] = useState<View>({ kind: 'idle' });
  const activeRequest = useRef<AbortController | null>(null);

  useEffect(() => () => activeRequest.current?.abort(), []);
  useEffect(() => {
    if (page === 'lookup' && focusLookup.current) {
      focusLookup.current = false;
      detailHeading.current?.focus();
    }
  }, [page]);

  function runLookup(value: string) {
    const orderId = value.trim().toUpperCase();
    if (!/^ORD[0-9]{7}$/.test(orderId)) {
      activeRequest.current?.abort();
      setInputError(true);
      setView({ kind: 'idle' });
      return;
    }
    selectOrder(orderId);
  }

  function selectOrder(orderId: string) {
    detailHeading.current?.focus();
    void loadOrder(orderId);
  }

  async function loadOrder(orderId: string) {
    activeRequest.current?.abort();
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
    runLookup(orderNumber);
  }

  function lookupNewOrder(orderId: string) {
    focusLookup.current = true;
    setPage('lookup');
    void loadOrder(orderId);
  }

  return (
    <div className="shell">
      <header className="topbar">
        <div className="identity">
          <span className="identity-mark" aria-hidden="true"><i /><i /><i /></span>
          IBM i orders
        </div>
        <span className="mode">Live IBM i</span>
      </header>

      <main>
        <nav className="view-nav" aria-label="Order workflows">
          <button type="button" aria-pressed={page === 'lookup'} onClick={() => setPage('lookup')}>
            Orders
          </button>
          <button type="button" aria-pressed={page === 'intake'} onClick={() => setPage('intake')}>
            Submit an order
          </button>
        </nav>

        <div hidden={page !== 'lookup'}>
          <div className="intro">
            <h1>Orders</h1>
            <p>Browse orders on IBM i and select one to see its details.</p>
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
                    autoComplete="off"
                    spellCheck={false}
                    aria-invalid={inputError}
                    aria-describedby="order-help"
                  />
                  <button type="submit" className="primary" disabled={view.kind === 'loading'}>
                    {view.kind === 'loading' ? 'Loading…' : 'Find order'}
                  </button>
                </div>
                <p id="order-help" className={inputError ? 'help invalid' : 'help'} role={inputError ? 'alert' : undefined}>
                  {inputError ? 'Enter ORD followed by seven digits.' : 'Format: ORD followed by seven digits'}
                </p>
              </form>

              {page === 'lookup' && (
                <OrderList key={listVersion} selectedId={'orderId' in view ? view.orderId : undefined} onSelect={selectOrder} />
              )}
            </section>

            <LookupResultPanel view={view} headingRef={detailHeading} />
          </div>
        </div>
        <div hidden={page !== 'intake'}>
          <Intake onLookup={lookupNewOrder} onAccepted={() => setListVersion((version) => version + 1)} />
        </div>
      </main>
    </div>
  );
}
