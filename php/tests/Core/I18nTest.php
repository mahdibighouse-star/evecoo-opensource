<?php
declare(strict_types=1);

namespace Evecoo\Tests\Core;

use Evecoo\I18n;
use Evecoo\Request;
use PHPUnit\Framework\TestCase;

final class I18nTest extends TestCase
{
    protected function setUp(): void
    {
        I18n::reset();
    }

    public function testLocalesAndCatalog(): void
    {
        self::assertContains('en', I18n::locales());
        self::assertContains('fr', I18n::locales());
        self::assertSame('fr', I18n::DEFAULT_LOCALE);
        self::assertSame("Bienvenue, Ada\u{A0}!", I18n::t('fr', 'automations.welcome.title', ['name' => 'Ada']));
        self::assertSame(I18n::locales(), array_values(array_unique(I18n::locales())));
        self::assertSame('Welcome, Ada!', I18n::t('en', 'automations.welcome.title', ['name' => 'Ada']));
        self::assertSame('3 / 10 stamps', I18n::t('en', 'card.progress', ['stamps' => 3, 'total' => 10]));
        self::assertSame('Too many attempts. Please wait a moment and try again.', I18n::t('en', 'errors.rateLimited'));
        self::assertSame('This action is not supported.', I18n::t('en', 'errors.methodNotAllowed'));
    }

    public function testMissingKeyAndUnknownLocaleFallBack(): void
    {
        self::assertSame('no.such.key', I18n::t('en', 'no.such.key'));
        self::assertSame('Enregistrer', I18n::t('xx', 'common.save'));
        self::assertSame('Enregistrer', I18n::t('../../etc/passwd', 'common.save'));
        self::assertSame(I18n::messages('fr'), I18n::messages('zz-ZZ'));
        self::assertSame('Save', I18n::t('en', 'common.save'));
    }

    public function testInterpolationLeavesUnknownVars(): void
    {
        self::assertSame(
            '"name" must be text between 1 and {max} characters long.',
            I18n::t('en', 'errors.validation.string', ['field' => 'name', 'min' => 1]),
        );
    }

    public function testResolve(): void
    {
        self::assertSame('fr', I18n::resolve(null, null));
        self::assertSame('fr', I18n::resolve('zz', 'zz-ZZ,en;q=0.8'));
        self::assertSame('fr', I18n::resolve('../../etc/passwd', null));
        // Accept-Language never switches the language.
        self::assertSame('fr', I18n::resolve(null, 'en-GB,en;q=0.9'));
        self::assertSame('fr', I18n::resolve(null, 'en;q=0'));
        self::assertSame('en', I18n::resolve('EN', null));
        self::assertSame('en', I18n::resolve('en-GB', 'fr'));
        self::assertSame('fr', I18n::resolve('fr', 'en'));
    }

    public function testFromRequestReadsCookieAndHeader(): void
    {
        $r = new Request('GET', '/api/x', ['Cookie' => 'a=1; locale=en; b=2', 'Accept-Language' => 'de'], '', '');
        self::assertSame('en', I18n::fromRequest($r));
        self::assertSame('en', I18n::cookieValue('a=1; locale=en', 'locale'));
        self::assertSame('a b', I18n::cookieValue('locale=a%20b', 'locale'));
        self::assertNull(I18n::cookieValue('locale=%E0%A4%A', 'locale'));
        self::assertNull(I18n::cookieValue('other=1', 'locale'));
        self::assertNull(I18n::cookieValue(null, 'locale'));
    }

    public function testPluralFallback(): void
    {
        // Keys that do not exist exercise the .other / category fallback without touching the catalog.
        self::assertSame('n', I18n::t('en', 'n', ['count' => 1]));
    }
}
