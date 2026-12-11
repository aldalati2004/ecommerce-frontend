# Frontend verification

## Static and isolated frontend checks

Use Node.js 26 and the repository lockfile.

```text
npm ci
npm run lint -- --max-warnings 0
npm run typecheck
npm run test:unit
npm run build
npx playwright install chromium
npm run test:e2e:smoke
```

Vitest runs pure-domain tests and HTTP client tests with a stubbed fetch. Playwright smoke checks exercise the real Next.js login shell in Chromium on 360px, 768px and 1440px screens. They require no Laravel responses. The GitHub workflow builds the frontend and runs those checks with a closed local API port.

## Browser workflows backed by Laravel

The approved Laravel commit is `3bc8698cd7db837bff0499f719ee503c805132d5`. Use PHP 8.5 with the Composer platform extensions required by Laravel.

1. Run `pwsh -File tests/fixtures/start-backend.ps1 -BackendRepo E:/Ecommerce/pro2`. It archives that commit into a new temporary directory, installs its locked PHP packages, runs migrations against the disposable database, and listens on `127.0.0.1:8189`. Keep the terminal open and copy the printed checkout path.
2. SQLite is the default for this script. To exercise PostgreSQL, provision a new empty database with a non-superuser test role on a local PostgreSQL instance. In both the setup and verification terminals, set `E2E_PG_DATABASE` to the disposable name matching `ecommerce_frontend_*_test` and set `E2E_PG_PORT`, `E2E_PG_USERNAME`, and `E2E_PG_PASSWORD`. The fixture requires loopback and verifies the effective driver and database before writing data.
3. Build and run Next.js with the fixture service. Keep the cookie override confined to the local HTTP test.

```powershell
$env:LARAVEL_API_URL = 'http://127.0.0.1:8189/api'
$env:SHOP_SECURE_COOKIES = 'false'
npm run build
npm run start -- --hostname 127.0.0.1 --port 3047
```

4. Run the browser suite from a separate terminal.

```powershell
$env:E2E_BACKEND_ROOT = '<the printed disposable checkout path>'
$env:E2E_BACKEND_URL = 'http://127.0.0.1:8189/api'
$env:E2E_BASE_URL = 'http://127.0.0.1:3047'
$env:E2E_PHP_BIN = '<path to the PHP executable>'
npm run test:e2e -- --output test-results/verification
```

To exercise the fault scenarios, keep `E2E_BASE_URL` unset. Playwright starts the built Next.js app and a loopback proxy at port 8192. The proxy forwards to the same Laravel fixture and injects only the selected test fault. The suite checks recovery after a read outage, the login retry window, and a checkout response timeout after Laravel has created the order. Run `npm run test:e2e -- --output test-results/verification` with the same Laravel fixture and PostgreSQL environment variables.

The fixture script provisions synthetic products, users, stores, branches and inventory. It reads generated email codes through Laravel’s fake mail delivery in a separate test process. Browser tests send no real email, SMS, money or payment credentials. Test screenshots and optional failure traces stay under the ignored `test-results/` directory. Stop the two local servers after verification and retire the disposable database and checkout when no longer needed.

The hosted workflow runs frontend smoke coverage. Running Laravel-backed checks in hosted CI requires access to the approved backend checkout and a disposable database.
