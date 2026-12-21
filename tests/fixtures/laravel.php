<?php

declare(strict_types=1);

$root = realpath((string) getenv('E2E_BACKEND_ROOT'));
$pgDatabase = (string) getenv('E2E_PG_DATABASE');
$pgPort = (string) getenv('E2E_PG_PORT');
$pgRole = (string) getenv('E2E_PG_USERNAME');
$pgPassword = getenv('E2E_PG_PASSWORD');
$postgres = $pgDatabase !== '';
if ($postgres && (! preg_match('/^ecommerce_frontend_[a-z0-9]+_test$/', $pgDatabase)
    || ! ctype_digit($pgPort) || (int) $pgPort < 1024 || (int) $pgPort > 65535
    || $pgRole === '' || strcasecmp($pgRole, 'postgres') === 0 || $pgPassword === false)) {
    throw new RuntimeException('Use a dedicated loopback PostgreSQL database and test role.');
}
if (! $root || ! preg_match('/^ecommerce-frontend-e2e-[a-f0-9]{32}$/', basename($root))
    || file_exists($root.'/.git') || file_exists($root.'/.env')
    || (! $postgres && ! is_file($root.'/database/e2e.sqlite'))) {
    throw new RuntimeException('Provide the disposable archived Laravel checkout and isolated test database.');
}

chdir($root);
foreach ([
    'APP_ENV' => 'testing', 'APP_KEY' => 'base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
    'APP_URL' => 'http://127.0.0.1:8189', 'DB_CONNECTION' => $postgres ? 'pgsql' : 'sqlite', 'DB_URL' => '',
    'DB_DATABASE' => $postgres ? $pgDatabase : $root.'/database/e2e.sqlite', 'DB_HOST' => '127.0.0.1',
    'DB_PORT' => $pgPort, 'DB_USERNAME' => $pgRole, 'DB_PASSWORD' => $pgPassword ?: '',
    'CACHE_STORE' => 'file', 'SESSION_DRIVER' => 'array',
    'MAIL_MAILER' => 'array', 'QUEUE_CONNECTION' => 'sync', 'PHONE_VERIFICATION_REQUIRED' => 'false',
    'BCRYPT_ROUNDS' => '4', 'LOG_CHANNEL' => 'null',
] as $key => $value) {
    putenv("$key=$value");
    $_ENV[$key] = $_SERVER[$key] = $value;
}

require $root.'/vendor/autoload.php';
$app = require $root.'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
$actual = $app->make('db')->connection();
if (! app()->environment('testing') || $actual->getDriverName() !== ($postgres ? 'pgsql' : 'sqlite')
    || ($postgres ? $actual->getDatabaseName() !== $pgDatabase || $actual->getConfig('host') !== '127.0.0.1'
        : realpath($actual->getDatabaseName()) !== realpath($root.'/database/e2e.sqlite'))) {
    throw new RuntimeException('Unexpected fixture database.');
}

use App\Domain\Customers\VerifyCustomerEmail;
use App\Domain\Customers\ResetCustomerPassword;
use App\Mail\CustomerEmailVerification;
use App\Mail\CustomerPasswordReset;
use App\Models\Address;
use App\Models\Brand;
use App\Models\Category;
use App\Models\PaymentMethod;
use App\Models\Product;
use App\Models\productVariant;
use App\Models\ShippingMethods;
use App\Models\Store;
use App\Models\User;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\DB;

$account = static function (string $name, string $role, ?int $store = null, ?int $branch = null): User {
    $user = User::withTrashed()->updateOrCreate(['email' => strtolower($name).'@frontend-fixture.test'], [
        'f_name' => $name, 'l_name' => 'Fixture', 'password' => 'FrontendFixture-32!',
    ]);
    $user->forceFill(['store_id' => $store, 'branch_id' => $branch, 'email_verified_at' => now(), 'deleted_at' => null])->save();
    $user->syncRoles($role);
    return $user;
};

$mode = $argv[1] ?? '';
if ($mode === 'seed') {
    $store = Store::where('slug', Store::DEFAULT_SLUG)->sole();
    // The reference-only seed can lack SYP. A silent USD fallback cannot exercise converted prices.
    App\Models\Currency::firstOrCreate(['store_id' => $store->id, 'code' => 'SYP'], [
        'name' => 'Syrian Pound', 'name_ar' => 'ليرة سورية', 'symbol' => 'SYP',
        'decimal_places' => 0, 'rate' => '13000', 'is_base' => false, 'is_active' => true,
    ]);
    app(App\Domain\Currency\CurrencyRepository::class)->flush($store->id);
    $branch = $store->branches()->where('slug', 'main')->sole();
    $otherBranch = $store->branches()->firstOrCreate(['slug' => 'west'], ['name' => 'Fixture West']);
    $otherStore = Store::firstOrCreate(['slug' => 'fixture-other'], ['name' => 'Fixture Other']);
    $otherStore->branches()->firstOrCreate(['slug' => 'main'], ['name' => 'Other Main']);
    $owner = $account('Owner', 'super_admin');
    $manager = $account('Manager', 'admin', $store->id);
    $store->forceFill(['manager_id' => $manager->id])->save();
    $branchManager = $account('Branch', 'branch_manager', $store->id, $branch->id);
    $cashier = $account('Cashier', 'store_staff', $store->id, $branch->id);
    $accountant = $account('Accountant', 'branch_accountant', $store->id, $branch->id);
    $customer = $account('Customer', 'user');
    $other = $account('Other', 'user');
    $closable = $account('Closable', 'user');
    $shipping = ShippingMethods::firstOrCreate(['name' => 'Fixture Standard'], ['cost' => '5', 'estimated_days' => 2]);
    $address = static fn (User $user) => Address::firstOrCreate(['user_id' => $user->id, 'address_line' => 'Fixture Street 1'],
        ['city' => 'Damascus', 'country' => 'Syria', 'postal_code' => '1234']);
    $delivery = $address($customer);
    $address($other);
    $category = Category::firstOrCreate(['name' => 'Fixture Home']);
    $brand = Brand::firstOrCreate(['name' => 'Fixture Brand'], ['description' => 'Test fixture']);
    $product = Product::firstOrCreate(['name' => 'Fixture Desk Lamp'], [
        'category_id' => $category->id, 'brand_id' => $brand->id, 'is_active' => true,
    ]);
    $variant = productVariant::firstOrCreate(['sku' => 'E2E-LAMP'], ['product_id' => $product->id, 'price' => '12.50']);
    foreach ([$branch->id => 400, $otherBranch->id => 6] as $branchId => $quantity) {
        DB::table('inventories')->updateOrInsert(['product_variant_id' => $variant->id, 'branch_id' => $branchId], [
            'store_id' => $store->id, 'quantity' => $quantity, 'created_at' => now(), 'updated_at' => now(),
        ]);
    }
    $cash = PaymentMethod::where('store_id', $store->id)->where('code', 'cash')->sole();
    $sham = PaymentMethod::where('store_id', $store->id)->where('code', 'sham_cash')->sole();
    Storage::disk('local')->put('e2e/qr.png', base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aYy8AAAAASUVORK5CYII='));
    $sham->forceFill(['qr_path' => 'e2e/qr.png', 'is_active' => true])->save();
    $manual = PaymentMethod::firstOrCreate(['name' => 'Fixture Manual Collection'], ['is_active' => true]);
    echo json_encode([
        'product' => $product->id, 'variant' => $variant->id, 'shipping' => $shipping->id, 'address' => $delivery->id,
        'cash' => $cash->id, 'sham' => $sham->id, 'manual' => $manual->id,
        'owner' => $owner->id, 'manager' => $manager->id, 'branch' => $branchManager->id,
        'cashier' => $cashier->id, 'accountant' => $accountant->id, 'customer' => $customer->id,
        'other' => $other->id, 'closable' => $closable->id, 'store' => $store->id, 'west' => $otherBranch->id,
    ], JSON_THROW_ON_ERROR);
    exit;
}

$email = $argv[2] ?? '';
if (! preg_match('/^[a-z0-9-]+@frontend-fixture\.test$/', $email)) {
    throw new RuntimeException('Only synthetic fixture accounts are allowed.');
}
$user = User::where('email', $email)->sole();
if ($mode === 'token') {
    $expires = match ($argv[3] ?? '') {
        'expired' => now()->subSecond(),
        'legacy' => null,
        default => now()->addHour(),
    };
    echo json_encode($user->createToken('frontend-e2e', ['*'], $expires)->plainTextToken, JSON_THROW_ON_ERROR);
} elseif ($mode === 'otp') {
    Mail::fake();
    $type = $argv[3] ?? '';
    if ($type === 'verify') {
        \Illuminate\Support\Carbon::setTestNow(now()->addSeconds(61));
        $app->make(VerifyCustomerEmail::class)->send($email);
        $mail = Mail::sent(CustomerEmailVerification::class)->sole();
    } elseif ($type === 'reset') {
        \Illuminate\Support\Carbon::setTestNow(now()->addSeconds(61));
        $app->make(ResetCustomerPassword::class)->send($email);
        $mail = Mail::sent(CustomerPasswordReset::class)->sole();
    } else {
        throw new RuntimeException('Unknown test mail type.');
    }
    echo json_encode($mail->code, JSON_THROW_ON_ERROR);
} else {
    throw new RuntimeException('Unknown fixture operation.');
}
