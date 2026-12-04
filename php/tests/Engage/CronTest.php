<?php
declare(strict_types=1);

namespace Evecoo\Tests\Engage;

use Evecoo\Automations;
use Evecoo\Db;
use Evecoo\Tests\Support\TestCase;
use Evecoo\Time;

/** Scheduler: Automations::runAll, POST /api/cron/automations, bin/run-automations.php (CLI only). */
final class CronTest extends TestCase
{
    private const SECRET = 'test-cron-secret-0123456789abcdef';
    private const BIN = __DIR__ . '/../../api/_app/bin/run-automations.php';

    /** Two businesses, each with one customer stamped today (welcome due) and one with a birthday on 2026-03-14. */
    private function seedTwo(): array
    {
        $ids = [];
        foreach (['fr', 'en'] as $locale) {
            $b = $this->seedBusiness(['locale' => $locale]);
            $c = $this->seedCustomer($b['businessId']);
            $this->seedStamp($b['businessId'], $c, '2026-03-14T08:00:00.000Z');
            $this->seedCustomer($b['businessId'], ['birthday' => '1990-03-14']);
            $ids[] = $b['businessId'];
        }
        return $ids;
    }

    private static function messageCount(): int
    {
        return (int) Db::one('SELECT COUNT(*) AS n FROM messages')['n'];
    }

    private function cron(?string $secret, string $ip = '127.0.0.1')
    {
        $h = ['X-Test-Ip' => $ip];
        if ($secret !== null) $h['X-Cron-Secret'] = $secret;
        return $this->req('POST', '/api/cron/automations', null, null, $h);
    }

    public function testRunAllCoversEveryBusinessAndIsIdempotent(): void
    {
        $this->seedTwo();
        $now = (int) Time::isoToMs('2026-03-14T10:00:00Z');
        self::assertSame(['businesses' => 2, 'sent' => 4, 'errors' => 0], Automations::runAll($now));
        self::assertSame(['businesses' => 2, 'sent' => 0, 'errors' => 0], Automations::runAll($now + 3600000));
        self::assertSame(4, self::messageCount());
        $kinds = array_column(Db::all('SELECT kind FROM messages ORDER BY kind'), 'kind');
        self::assertSame(['birthday', 'birthday', 'welcome', 'welcome'], $kinds);
    }

    public function testRunAllCountsAFailingBusinessAndContinues(): void
    {
        if (Db::driver() !== 'sqlite') self::markTestSkipped('uses a SQLite temp trigger');
        [$bad] = $this->seedTwo();
        Db::run("CREATE TEMP TRIGGER fail_one BEFORE INSERT ON messages WHEN NEW.business_id = '$bad' BEGIN SELECT RAISE(ABORT, 'boom'); END");
        try {
            $r = Automations::runAll((int) Time::isoToMs('2026-03-14T10:00:00Z'));
        } finally {
            Db::run('DROP TRIGGER fail_one');
        }
        self::assertSame(['businesses' => 2, 'sent' => 2, 'errors' => 1], $r);
        self::assertSame(0, (int) Db::one('SELECT COUNT(*) AS n FROM automation_log a JOIN customers c ON c.id = a.customer_id WHERE c.business_id = ?', [$bad])['n']);
    }

    public function testHttpEndpointIs404UntilASecretIsConfigured(): void
    {
        $this->setConfig('cron', []);
        self::assertSame(404, $this->cron(self::SECRET)->status);
        $this->setConfig('cron', ['secret' => '']);
        self::assertSame(404, $this->cron('')->status);
        $this->setConfig('cron', ['secret' => 'short']);
        self::assertSame(404, $this->cron('short')->status);
        self::assertSame('not_found', self::body($this->cron('short'))['error']);
    }

    public function testHttpEndpointChecksTheSecretAndRunsAll(): void
    {
        $this->setConfig('cron', ['secret' => self::SECRET]);
        $this->seedTwo();
        self::assertSame(401, $this->cron(null)->status);
        self::assertSame(401, $this->cron('wrong')->status);
        self::assertSame(401, $this->cron(self::SECRET . 'x')->status);
        self::assertSame(0, self::messageCount());
        $r = $this->cron(self::SECRET);
        self::assertSame(200, $r->status);
        $b = self::body($r);
        self::assertSame(2, $b['businesses']);
        self::assertSame(0, $b['errors']);
        self::assertSame(405, $this->req('GET', '/api/cron/automations')->status);
        // via the Hostinger path form
        self::assertSame(200, $this->req('POST', '/api/cron/automations', null, null, ['X-Cron-Secret' => self::SECRET])->status);
    }

    public function testHttpEndpointIsRateLimited(): void
    {
        $this->setConfig('cron', ['secret' => self::SECRET]);
        $this->setLimits(['cron_ip' => [2, 3600]]);
        self::assertSame([401, 200, 429], [$this->cron('bad', '10.1.1.1')->status, $this->cron(self::SECRET, '10.1.1.1')->status, $this->cron(self::SECRET, '10.1.1.1')->status]);
    }

    /** @return array{0:int,1:string,2:string} exit code, stdout, stderr */
    private static function cli(array $args, ?string $config = null): array
    {
        $env = getenv();
        $env['EVECOO_CONFIG'] = $config ?? self::configFile();
        $p = proc_open([PHP_BINARY, self::BIN, ...$args], [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, null, $env);
        self::assertIsResource($p);
        $out = (string) stream_get_contents($pipes[1]);
        $err = (string) stream_get_contents($pipes[2]);
        fclose($pipes[1]);
        fclose($pipes[2]);
        return [proc_close($p), $out, $err];
    }

    public function testCliRunsAllBusinessesAndPrintsASummary(): void
    {
        $this->seedTwo();
        Db::reset(); // release the SQLite handle so the child process sees committed data without contention
        [$code, $out] = self::cli(['--now=2026-03-14T10:00:00Z']);
        self::assertSame(0, $code, $out);
        self::assertSame("automations 2026-03-14T10:00:00.000Z: businesses=2 sent=4 errors=0\n", $out);
        self::assertSame(4, self::messageCount());
        [$code, $out] = self::cli(['--now=2026-03-14T11:00:00Z']);
        self::assertSame(0, $code);
        self::assertStringContainsString('sent=0', $out);
    }

    public function testCliFailsNonZeroOnBadArgumentsOrConfig(): void
    {
        [$code, , $err] = self::cli(['--now=yesterday']);
        self::assertSame(2, $code);
        self::assertStringContainsString('invalid --now', $err);
        self::assertSame(2, self::cli(['--bogus'])[0]);
        $bad = tempnam(sys_get_temp_dir(), 'evecoo-badcfg-');
        file_put_contents($bad, "<?php return ['db' => ['dsn' => 'pgsql:host=nowhere']];\n");
        try {
            [$code, $out] = self::cli([], $bad);
            self::assertSame(2, $code);
            self::assertSame('', $out);
        } finally {
            @unlink($bad);
        }
    }

    public function testCliScriptDoesNothingOverHttp(): void
    {
        $this->seedTwo();
        Db::reset();
        $sock = stream_socket_server('tcp://127.0.0.1:0');
        $port = (int) substr((string) strrchr((string) stream_socket_get_name($sock, false), ':'), 1);
        fclose($sock);
        $env = getenv();
        $env['EVECOO_CONFIG'] = self::configFile();
        $srv = proc_open(
            [PHP_BINARY, '-S', "127.0.0.1:$port", '-t', dirname(self::BIN)],
            [0 => ['pipe', 'r'], 1 => ['file', '/dev/null', 'w'], 2 => ['file', '/dev/null', 'w']],
            $pipes, null, $env,
        );
        try {
            $body = false;
            $headers = [];
            for ($i = 0; $i < 50 && $body === false; $i++) {
                usleep(100000);
                $ctx = stream_context_create(['http' => ['ignore_errors' => true, 'timeout' => 5]]);
                $body = @file_get_contents("http://127.0.0.1:$port/run-automations.php", false, $ctx);
                $headers = $http_response_header ?? [];
            }
            self::assertNotFalse($body, 'dev server did not start');
            self::assertMatchesRegularExpression('#^HTTP/\S+ 404#', (string) ($headers[0] ?? ''));
            self::assertSame('', $body);
            self::assertSame(0, self::messageCount());
        } finally {
            proc_terminate($srv);
            proc_close($srv);
        }
    }
}
