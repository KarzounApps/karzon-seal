import { expect, test } from '@playwright/test';

test.describe('Karzoun Seal end-to-end workflows', () => {
  test('creates a secret link in URL fragment, never auto-decrypts, and renders plaintext safely', async ({
    page,
  }) => {
    const xssSecret = 'API_KEY=krz_live_987\n<img src=x onerror="window.__xss=true">';

    await page.goto('/#/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      'Share sensitive secrets with expiring links',
    );

    const textarea = page.getByLabel('Secret content');
    await textarea.fill(xssSecret);

    // Select 6 hours expiration
    await page.getByRole('radio', { name: '6 hours' }).click();
    await page.getByRole('button', { name: 'Create Secure Link' }).click();

    // Shareable URL must contain token inside URL fragment
    const shareInput = page.getByLabel('Shareable secret link');
    await expect(shareInput).toBeVisible();
    const shareUrl = await shareInput.inputValue();
    expect(shareUrl).toContain('/#/secret/');
    expect(shareUrl).not.toContain('?token=');

    // Navigate to secret link and confirm it does NOT auto-decrypt
    let unsealCalls = 0;
    page.on('request', (req) => {
      if (req.url().includes('/api/unseal')) {
        unsealCalls += 1;
      }
    });

    await page.goto(shareUrl);
    await expect(page.getByRole('button', { name: 'Reveal Secret' })).toBeVisible();
    expect(unsealCalls).toBe(0);

    // Confirm noindex meta tag is active on reveal screen
    const robotsContent = await page.locator('meta[name="robots"]').getAttribute('content');
    expect(robotsContent).toContain('noindex');

    // Click Reveal Secret
    await page.getByRole('button', { name: 'Reveal Secret' }).click();
    expect(unsealCalls).toBe(1);

    const revealedBox = page.getByTestId('revealed-secret');
    await expect(revealedBox).toBeVisible();
    await expect(revealedBox).toHaveText(xssSecret);

    // Verify XSS script did not execute and no secret was saved in browser storage
    const xssTriggered = await page.evaluate(() =>
      Boolean((window as unknown as { __xss?: boolean }).__xss),
    );
    expect(xssTriggered).toBe(false);

    const storageDump = await page.evaluate(() => ({
      local: JSON.stringify(localStorage),
      session: JSON.stringify(sessionStorage),
      cookies: document.cookie,
    }));
    expect(storageDump.local).not.toContain('krz_live_987');
    expect(storageDump.session).not.toContain('krz_live_987');
    expect(storageDump.cookies).not.toContain('krz_live_987');

    // Reopening the same link before expiration works again
    await page.reload();
    await page.getByRole('button', { name: 'Reveal Secret' }).click();
    await expect(page.getByTestId('revealed-secret')).toHaveText(xssSecret);
  });

  test('shows clear invalid state for tampered or malformed secret links', async ({ page }) => {
    await page.goto('/#/secret/not-a-valid-encrypted-token-12345');
    await page.getByRole('button', { name: 'Reveal Secret' }).click();
    await expect(page.getByRole('heading', { name: 'This secret link is invalid' })).toBeVisible();
  });

  test('supports Arabic (RTL) switching, dark mode toggle, and privacy transparency page', async ({
    page,
  }) => {
    await page.goto('/#/');

    // Switch to Arabic (RTL)
    await page.getByRole('button', { name: 'Switch language to Arabic' }).click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      'شارك بياناتك الحساسة بروابط مشفّرة ومؤقتة',
    );

    // Create & reveal secret in Arabic
    await page.getByLabel('المحتوى السرّي').fill('سر-كرزون-التجريبي-123');
    await page.getByRole('button', { name: 'إنشاء رابط آمن' }).click();
    const arLink = await page.getByLabel('رابط مشاركة السر').inputValue();
    await page.goto(arLink);
    await page.getByRole('button', { name: 'كشف السر' }).click();
    await expect(page.getByTestId('revealed-secret')).toHaveText('سر-كرزون-التجريبي-123');

    // Toggle dark mode
    await page.getByRole('button', { name: 'التبديل إلى الوضع الليلي' }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);

    // Visit Privacy & Security page
    await page.getByRole('link', { name: 'الخصوصية والأمان' }).first().click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('الخصوصية والأمان');
    await expect(page.getByText('Zero-Knowledge')).toBeVisible();
  });

  test('imports a small AWS credentials CSV file in memory, seals it, reveals filename & content, and rejects binary files', async ({
    page,
  }) => {
    const csvContent = 'Access key ID,Secret access key\nAKIAEXAMPLE12345,superSecretKeyValue999\n';

    await page.goto('/#/');
    const fileInput = page.getByTestId('secret-file-input');

    // Reject binary file with NUL bytes cleanly
    await fileInput.setInputFiles({
      name: 'binary.bin',
      mimeType: 'application/octet-stream',
      buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01]),
    });
    await expect(page.getByRole('alert')).toContainText('plain UTF-8 text files');

    // Import valid small CSV file
    await fileInput.setInputFiles({
      name: 'aws_accessKeys.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(csvContent, 'utf-8'),
    });
    await expect(page.getByText('aws_accessKeys.csv')).toBeVisible();
    await expect(page.getByLabel('Secret content')).toHaveValue(csvContent);

    // Seal & reveal
    await page.getByRole('button', { name: 'Create Secure Link' }).click();
    const shareUrl = await page.getByLabel('Shareable secret link').inputValue();
    await page.goto(shareUrl);
    await page.getByRole('button', { name: 'Reveal Secret' }).click();

    await expect(page.getByTestId('revealed-filename')).toHaveText('aws_accessKeys.csv');
    await expect(page.getByTestId('revealed-secret')).toHaveText(csvContent);
    await expect(page.getByRole('button', { name: 'Download' })).toBeVisible();
  });
});
