param(
    [Parameter(Mandatory = $true)][string]$BackendRepo,
    [string]$Php = 'php'
)

$ErrorActionPreference = 'Stop'
$approvedReference = '3bc8698cd7db837bff0499f719ee503c805132d5'
$backendRoot = (Resolve-Path -LiteralPath $BackendRepo).Path
$fixturePostgres = [bool]$env:E2E_PG_DATABASE
if ($fixturePostgres -and ($env:E2E_PG_DATABASE -notmatch '^ecommerce_frontend_[a-z0-9]+_test$' -or
    $env:E2E_PG_PORT -notmatch '^\d{4,5}$' -or [int]$env:E2E_PG_PORT -lt 1024 -or [int]$env:E2E_PG_PORT -gt 65535 -or
    -not $env:E2E_PG_USERNAME -or $env:E2E_PG_USERNAME -eq 'postgres' -or $null -eq $env:E2E_PG_PASSWORD)) {
    throw 'Use a separate empty PostgreSQL test database and dedicated role.'
}
$fixtureRoot = Join-Path ([System.IO.Path]::GetTempPath()) ('ecommerce-frontend-e2e-' + [guid]::NewGuid().ToString('N'))
$fixtureArchive = Join-Path $fixtureRoot 'source.zip'
New-Item -ItemType Directory -Path $fixtureRoot | Out-Null
git -C $backendRoot archive --format=zip -o $fixtureArchive $approvedReference
if ($LASTEXITCODE -ne 0) { throw 'Could not archive the approved backend reference.' }
Expand-Archive -LiteralPath $fixtureArchive -DestinationPath $fixtureRoot

Push-Location -LiteralPath $fixtureRoot
try {
    $env:APP_ENV = 'testing'
    $env:APP_KEY = 'base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA='
    $env:APP_URL = 'http://127.0.0.1:8189'
    $env:DB_CONNECTION = if ($fixturePostgres) { 'pgsql' } else { 'sqlite' }
    $env:DB_DATABASE = if ($fixturePostgres) { $env:E2E_PG_DATABASE } else { Join-Path $fixtureRoot 'database/e2e.sqlite' }
    $env:DB_HOST = '127.0.0.1'
    if ($fixturePostgres) {
        $env:DB_PORT = $env:E2E_PG_PORT
        $env:DB_USERNAME = $env:E2E_PG_USERNAME
        $env:DB_PASSWORD = $env:E2E_PG_PASSWORD
    }
    $env:DB_URL = ''
    $env:CACHE_STORE = 'file'
    $env:SESSION_DRIVER = 'array'
    $env:QUEUE_CONNECTION = 'sync'
    $env:MAIL_MAILER = 'array'
    $env:PHONE_VERIFICATION_REQUIRED = 'false'
    $env:BCRYPT_ROUNDS = '4'
    $env:LOG_CHANNEL = 'null'
    if (-not $fixturePostgres) { New-Item -ItemType File -Path $env:DB_DATABASE | Out-Null }
    composer install --prefer-dist --no-interaction --no-progress --no-scripts
    if ($LASTEXITCODE -ne 0) { throw 'Composer could not install the approved backend dependencies.' }
    & $Php artisan migrate --seed --force
    if ($LASTEXITCODE -ne 0) { throw 'Fixture database initialization failed.' }
    Write-Host "E2E_BACKEND_ROOT=$fixtureRoot"
    & $Php artisan serve --host=127.0.0.1 --port=8189
} finally {
    Pop-Location
}
