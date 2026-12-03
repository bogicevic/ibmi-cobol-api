# IBM i COBOL/DB2 API Integration

A project that exposes a read-only order lookup from ILE COBOL and Db2 for i through a TypeScript API. The first milestone is a local TypeScript call to a real COBOL program on IBM i.

![VS Code with the IBM i extension and the PUB400 5250 terminal](docs/images/ibmi-cobol-vscode.png)

## Build sequence

1. **IBM i lookup.** Create synthetic orders in your PUB400 library, compile the COBOL source, and register the Db2 procedure. Verify a known order and an unknown order in VS Code, then repeat the checks from Node over TLS. See [the IBM i setup](ibmi/README.md).
2. **Local API.** Add the Fastify route `GET /api/v1/orders/:orderId/status`. Return the order ID and status on success, `400` for an invalid ID, `404` for an unknown order, and `503` if the IBM i lookup fails.
3. **React demo.** Build the order lookup page against the same response contract. Provide a sample-data mode for the public GitHub Pages demo and record a walkthrough of the live COBOL call.
4. **Inbound order intake.** Add one write operation after verifying journaling on the IBM i demo tables. Use the partner ID and external order ID as the unique business key so a retried request can resolve to the original order.

## First milestone acceptance

The IBM i procedure and the local Node smoke test both return `SHIPPED` for `ORD0000002` and report `ORD9999999` as missing. To prove the result comes from Db2, change the status of a synthetic order on IBM i and check that the next live lookup sees the change.

## Run the local API

After the IBM i smoke test passes, run `npm ci` and `npm start` from `api/`. The server listens on `127.0.0.1:3000` by default. Set `PORT` to choose another local port.

```sh
curl -i http://127.0.0.1:3000/api/v1/orders/ORD0000002/status
```

The response body is `{"orderId":"ORD0000002","status":"SHIPPED"}`. Try `ORD9999999` for `404` and `invalid` for `400`.

## Run the React order lookup

From `web/`, run `npm ci` and `npm run dev` for the sample-data demo. Vite prints the local URL. The sample orders match the IBM i seed data and work without a running API.

For live mode, start the API in `api/` first, then run `npm run dev:live` from `web/`. Vite forwards `/api` requests to `http://127.0.0.1:3000`. If the backend listens on port 3001, for example, start Vite with `API_PROXY_TARGET=http://127.0.0.1:3001 npm run dev:live`.

Run `npm run build` from `web/` to create the static sample-data build in `web/dist/`. Its asset paths work under a GitHub Pages repository path.
