# Build and verify on IBM i

Use your existing Code for IBM i connection and your own mainframe (PUB400.com) library. Replace `DEMOLIB` with that library in the commands below and in local copies of the SQL scripts.

1. Run `sql/01-orders.sql` and `sql/02-seed-orders.sql` from the Db2 for i extension. These scripts initialize the demo table and its three synthetic orders once. If the seed insert gets `SQL7008` because the table is unjournaled, upload the seed script to the IFS and run it for this disposable fixture with `RUNSQLSTM SRCSTMF('/home/YOURUSER/02-seed-orders.sql') COMMIT(*NONE) NAMING(*SQL)`.
2. Upload `cobol/ORDSTATUS.sqlcblle` to your IBM i home directory in the IFS. Preserve the leading spaces in this fixed-format source file. Run this command from the IBM i command line, substituting the uploaded IFS path as well as the library.

   ```text
   CRTSQLCBLI OBJ(DEMOLIB/ORDSTATUS) OBJTYPE(*PGM) SRCSTMF('/home/YOURUSER/ORDSTATUS.sqlcblle') DFTRDBCOL(DEMOLIB) COMMIT(*NONE) OPTION(*SQL *APOST *EVENTF) DBGVIEW(*SOURCE)
   ```

   `DFTRDBCOL` tells the SQL precompiler which library contains the unqualified table in the COBOL source. `COMMIT(*NONE)` is for this read-only program.

3. Run `sql/03-order-status-procedure.sql` after the program compiles. Then run `sql/04-verify-order-status.sql` as one `BEGIN … END` statement in the Db2 extension. The block uses SQL variables for the two output parameters because the extension's query runner prompts for `?` markers as input values. A successful execution with no result set means the known order returned `F` and `SHIPPED` and the unknown order returned `N` and a blank status.

## Enable order intake

1. Run `sql/05-order-intake.sql` once to create the order number sequence and the intake table.
2. Journal both tables before enabling writes. Find the system file name for `DEMO_ORDERS`. The intake table uses the system name `ORDINBOX`.

   ```sql
   SELECT TABLE_NAME, SYSTEM_TABLE_NAME
     FROM QSYS2.SYSTABLES
    WHERE TABLE_SCHEMA = 'DEMOLIB'
      AND TABLE_NAME IN ('DEMO_ORDERS', 'DEMO_ORDER_INTAKE');
   ```

   Check the tables in `QSYS2.JOURNALED_OBJECTS`. If `DEMO_ORDERS` is already journaled, use the same journal for `ORDINBOX`. For a fresh demo library with neither table journaled, create a journal and receiver. Replace `ORDERFILE` with the physical file name from the query. Skip `STRJRNPF` for an already journaled table.

   ```text
   CRTJRNRCV JRNRCV(DEMOLIB/ORDINRCV)
   CRTJRN JRN(DEMOLIB/ORDINJRN) JRNRCV(DEMOLIB/ORDINRCV) MNGRCV(*SYSTEM)
   STRJRNPF FILE(DEMOLIB/ORDERFILE) JRN(DEMOLIB/ORDINJRN) IMAGES(*BOTH) OMTJRNE(*OPNCLO)
   STRJRNPF FILE(DEMOLIB/ORDINBOX) JRN(DEMOLIB/ORDINJRN) IMAGES(*BOTH) OMTJRNE(*OPNCLO)
   ```

   [IBM i journaling and commitment control](https://www.ibm.com/docs/en/i/7.5.0?topic=objects-journaled-files-commitment-control)

3. Upload `cobol/NEWORDER.sqlcblle` to your IFS home as UTF-8. From the IBM i command line, set the library and file path for your connection and compile with commitment control and the caller's activation group. This allows the ODBC transaction to cover both inserts.

   ```text
   CRTSQLCBLI OBJ(DEMOLIB/NEWORDER) OBJTYPE(*PGM) SRCSTMF('/home/YOURUSER/NEWORDER.sqlcblle') CVTCCSID(37) DFTRDBCOL(DEMOLIB) COMMIT(*CS) OPTION(*SQL *APOST) COMPILEOPT('ACTGRP(*CALLER)')
   ```

4. Run `sql/06-create-order-procedure.sql`. Restart the local API and submit a synthetic purchase order using the [API example or React form](../README.md#run-the-local-api). Verify that the status is `PROCESSING` and that resubmitting the same details returns the same IBM i order number.

## Call it from your Mac

Install the [IBM i Access ODBC driver and its macOS prerequisites](https://github.com/IBM/ibmi-oss-docs/blob/main/odbc/installation.md) and use Node.js 24. In `api/`, run `npm ci`, copy `.env.example` to `.env` and supply your IBM i connection details, then run `npm run smoke:ibmi`. The sample string uses `SSL=1`. Keep the populated `.env` local.

If IBM i Access reports `CWBCO1050`, point the smoke test at your Homebrew OpenSSL CA bundle and keep `SSL=1` in the connection string.

```sh
SSL_CERT_FILE="$(brew --prefix)/etc/openssl@3/cert.pem" npm run smoke:ibmi
```

You can also put the verified bundle's absolute path in `SSL_CERT_FILE` in `api/.env`.
