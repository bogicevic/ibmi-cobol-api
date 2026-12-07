import { useRef, useState, type FormEvent } from 'react';

type Submission =
  | { kind: 'idle' | 'sending' | 'invalid' | 'conflict' | 'unavailable' }
  | { kind: 'accepted'; orderId: string; replayed: boolean };

const referenceFields = [
  { name: 'partnerId', label: 'Partner ID', placeholder: 'DEMO-DIST', maxLength: 16 },
  { name: 'externalOrderId', label: 'External order ID', placeholder: 'PO-1001', maxLength: 32 },
  { name: 'sku', label: 'SKU', placeholder: 'BRACKET-01', maxLength: 24 },
] as const;

const titles = {
  idle: 'No order submitted',
  sending: 'Submitting…',
  invalid: 'Check your entries',
  conflict: 'Order reference already used',
  unavailable: 'Submission unconfirmed',
};

const details = {
  idle: 'The IBM i order number will appear here after submission.',
  sending: null,
  invalid: 'Check the partner ID, external order ID, SKU, and quantity.',
  conflict: 'This partner and external order ID already have a different SKU or quantity.',
  unavailable: 'Retry with the same partner ID, external order ID, SKU, and quantity.',
};

export function Intake({ onLookup, onAccepted }: { onLookup: (orderId: string) => void; onAccepted: () => void }) {
  const [submission, setSubmission] = useState<Submission>({ kind: 'idle' });
  const submitting = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const data = new FormData(event.currentTarget);
    const body = {
      partnerId: String(data.get('partnerId')).trim().toUpperCase(),
      externalOrderId: String(data.get('externalOrderId')).trim().toUpperCase(),
      sku: String(data.get('sku')).trim().toUpperCase(),
      quantity: Number(data.get('quantity')),
    };

    submitting.current = true;
    setSubmission({ kind: 'sending' });
    try {
      const response = await fetch('/api/v1/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15_000),
      });
      if (response.status === 409) {
        setSubmission({ kind: 'conflict' });
        return;
      }
      if (response.status === 400) {
        setSubmission({ kind: 'invalid' });
        return;
      }
      if (response.status !== 200 && response.status !== 201) {
        setSubmission({ kind: 'unavailable' });
        return;
      }

      const result = await response.json() as { orderId?: unknown };
      if (typeof result.orderId === 'string' && /^ORD[0-9]{7}$/.test(result.orderId)) {
        setSubmission({ kind: 'accepted', orderId: result.orderId, replayed: response.status === 200 });
        onAccepted();
      } else {
        setSubmission({ kind: 'unavailable' });
      }
    } catch {
      setSubmission({ kind: 'unavailable' });
    } finally {
      submitting.current = false;
    }
  }

  const accepted = submission.kind === 'accepted' ? submission : null;
  const title = submission.kind === 'accepted'
    ? submission.replayed ? 'Existing order returned' : 'Order accepted'
    : titles[submission.kind];
  const detail = submission.kind === 'accepted' ? null : details[submission.kind];

  return (
    <>
      <div className="intro">
        <h1>Order intake</h1>
        <p>Submit a one-line purchase order to IBM i. Use test order details only.</p>
      </div>
      <div className="workspace">
        <section className="lookup" aria-labelledby="intake-title">
          <h2 id="intake-title">Order details</h2>
          <form onSubmit={submit} autoComplete="off">
            <fieldset disabled={submission.kind === 'sending'} className="intake-fields">
              <legend className="visually-hidden">Purchase order fields</legend>
              {referenceFields.map(({ name, label, placeholder, maxLength }) => (
                <div key={name}>
                  <label htmlFor={name}>{label}</label>
                  <input
                    id={name}
                    name={name}
                    placeholder={placeholder}
                    maxLength={maxLength}
                    pattern={'[A-Za-z0-9][A-Za-z0-9_\\-]*'}
                    aria-describedby="reference-help"
                    spellCheck={false}
                    required
                  />
                </div>
              ))}
              <div>
                <label htmlFor="quantity">Quantity</label>
                <input id="quantity" name="quantity" type="number" min="1" max="9999" step="1" placeholder="1" required />
              </div>
              <p id="reference-help" className="help">Use letters, numbers, hyphens, or underscores. Start each ID and SKU with a letter or number.</p>
              <button className="primary" type="submit">
                {submission.kind === 'sending' ? 'Submitting…' : 'Submit order'}
              </button>
            </fieldset>
          </form>
        </section>
        <section className="result" aria-labelledby="intake-result-title">
          <h2 id="intake-result-title">Submission result</h2>
          <div className="result-body">
            <div role="status" aria-atomic="true">
              {accepted && <div className="result-id">{accepted.orderId}</div>}
              <p className="result-state">{title}</p>
              {detail && <p className="result-detail">{detail}</p>}
            </div>
            {accepted && (
              <button className="result-action" type="button" onClick={() => onLookup(accepted.orderId)}>
                View order details
              </button>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
