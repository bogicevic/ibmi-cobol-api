# IBM i COBOL/DB2 API Integration

A live order integration demo for distributors and manufacturers. Use React or the TypeScript API to browse orders, view their details, and submit a one-line purchase order. Fastify queries Db2 for i and calls ILE COBOL through stored procedures over TLS.

![VS Code with the IBM i extension and the PUB400 5250 terminal](docs/images/ibmi-cobol-vscode.png)

## How it works

The `NEWORDER` COBOL program creates an order in `PROCESSING` status and saves the purchase order reference, SKU, and quantity. The API commits both changes in one Db2 transaction. The partner ID and external order ID identify retries, so a lost response does not result in a duplicate order. The `ORDSTATUS` program reads fulfillment status from the same Db2 order table.

## Run the local API

Follow the [IBM i setup](ibmi/README.md) to install both procedures and configure ODBC. From `api/`, run `npm ci`, `npm run smoke:ibmi`, and `npm start`. The server listens on `127.0.0.1:3000` by default. Set `PORT` to choose another local port.

Browse orders and retrieve the details for a selected order.

```sh
curl -i http://127.0.0.1:3000/api/v1/orders
curl -i http://127.0.0.1:3000/api/v1/orders/ORD0000002
```

The list returns up to 25 orders from Db2 in descending order number. When `nextBefore` has a value, pass it as `?before=` to get the next page. The detail endpoint returns the order number, status, and intake fields when available. Orders created before intake have `"intake": null`.

The original COBOL status endpoint is also available.

```sh
curl -i http://127.0.0.1:3000/api/v1/orders/ORD0000002/status
```

The response body is `{"orderId":"ORD0000002","status":"SHIPPED"}`. Try `ORD9999999` for `404` and `invalid` for `400`.

Submit a synthetic order. Use a fresh external order ID each time you want to create a new order.

```sh
curl -i http://127.0.0.1:3000/api/v1/orders \
  -H 'Content-Type: application/json' \
  --data '{"partnerId":"DEMO-DIST","externalOrderId":"PO-1001","sku":"BRACKET-01","quantity":12}'
```

| Response | Meaning |
| --- | --- |
| `201 Created` | Db2 saved the order. The response includes the IBM i order number and a `Location` header for its status. |
| `200 OK` | The same partner, external order ID, SKU, and quantity were already accepted. The response returns the original IBM i order number. |
| `409 Conflict` | That partner and external order ID were already accepted with a different SKU or quantity. |
| `400 Bad Request` | An order field failed validation. |
| `503 Service Unavailable` | The API could not confirm the result. Retry with the original values. |

Partner IDs, external order IDs, and SKUs allow uppercase letters, digits, hyphens, and underscores. Start each with a letter or digit. The maximum lengths are 16, 32, and 24 characters respectively. Quantity must be an integer from 1 to 9999.

## Run the React demo

With the API running, use `npm ci` and `npm run dev` from `web/`. Open the URL Vite prints. Select an order from **All orders** to see its status and purchase order details. Choose **Submit an order** to enter a synthetic purchase order, then choose **View order details** on its receipt.

Vite forwards `/api` requests to `http://127.0.0.1:3000` in development and preview. You can override the target with `API_PROXY_TARGET`. Build the UI with `npm run build` and try the result with `npm run preview`. A hosted build needs a same-origin route that forwards `/api` to the Fastify service.
