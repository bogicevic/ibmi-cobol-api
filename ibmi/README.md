# Build and verify on IBM i

Use your existing Code for IBM i connection and your own mainframe (PUB400.com) library. Replace `DEMOLIB` with that library in the commands below and in local copies of the SQL scripts.

1. Run `sql/01-orders.sql` and `sql/02-seed-orders.sql` from the Db2 for i extension. These scripts initialize the demo table and its three synthetic orders once. If the seed insert gets `SQL7008` because the table is unjournaled, upload the seed script to the IFS and run it for this disposable fixture with `RUNSQLSTM SRCSTMF('/home/YOURUSER/02-seed-orders.sql') COMMIT(*NONE) NAMING(*SQL)`.
2. Upload `cobol/ORDSTATUS.sqlcblle` to your IBM i home directory in the IFS. Preserve the leading spaces in this fixed-format source file. Run this command from the IBM i command line, substituting the uploaded IFS path as well as the library.

   ```text
   CRTSQLCBLI OBJ(DEMOLIB/ORDSTATUS) OBJTYPE(*PGM) SRCSTMF('/home/YOURUSER/ORDSTATUS.sqlcblle') DFTRDBCOL(DEMOLIB) COMMIT(*NONE) OPTION(*SQL *APOST *EVENTF) DBGVIEW(*SOURCE)
   ```

   `DFTRDBCOL` tells the SQL precompiler which library contains the unqualified table in the COBOL source. `COMMIT(*NONE)` is for this read-only program.

3. Run `sql/03-order-status-procedure.sql` after the program compiles. Then run `sql/04-verify-order-status.sql` as one `BEGIN … END` statement in the Db2 extension. The block uses SQL variables for the two output parameters because the extension's query runner prompts for `?` markers as input values. A successful execution with no result set means the known order returned `F` and `SHIPPED` and the unknown order returned `N` and a blank status.

## Call it from your Mac

Install the [IBM i Access ODBC driver and its macOS prerequisites](https://github.com/IBM/ibmi-oss-docs/blob/main/odbc/installation.md) and use Node.js 24. In `api/`, run `npm ci`, copy `.env.example` to `.env` and supply your IBM i connection details, then run `npm run smoke:ibmi`. The sample string uses `SSL=1`. Keep the populated `.env` local.

If IBM i Access reports `CWBCO1050`, point the smoke test at your Homebrew OpenSSL CA bundle and keep `SSL=1` in the connection string.

```sh
SSL_CERT_FILE="$(brew --prefix)/etc/openssl@3/cert.pem" npm run smoke:ibmi
```

You can also put the verified bundle's absolute path in `SSL_CERT_FILE` in `api/.env`.
