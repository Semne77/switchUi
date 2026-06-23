// tests/export-dom.spec.ts
import { test } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const BASE_URL = 'https://www.bluemoonpizza.com';

const pages = [
  '/',
  '/menu',
  '/locations',
  '/testimonials-stories',
  '/about',
];

function safeFileName(urlPath: string) {
  return urlPath === '/'
    ? 'home'
    : urlPath.replace(/^\/|\/$/g, '').replace(/\//g, '__');
}

test('export UI audit files', async ({ page }) => {
  const outputDir = path.join(process.cwd(), 'ui-audit-export');

  fs.mkdirSync(outputDir, { recursive: true });

  for (const pagePath of pages) {
    const url = `${BASE_URL}${pagePath}`;
    const fileName = safeFileName(pagePath);

    console.log(`Exporting ${url}`);

    await page.goto(url, {
      waitUntil: 'networkidle',
      timeout: 60000,
    });

    await page.waitForTimeout(1000);

    const bodyHtml = await page.locator('body').evaluate((body) => {
      return body.outerHTML;
    });

    fs.writeFileSync(
      path.join(outputDir, `${fileName}.body.html`),
      bodyHtml,
      'utf-8'
    );

    const auditData = await page.evaluate(() => {
      const selector = [
        'h1',
        'h2',
        'h3',
        'h4',
        'h5',
        'h6',
        'p',
        'label',
        'input',
        'select',
        'textarea',
        'button',
        'a',
        '[role="button"]',
      ].join(',');

      const elements = Array.from(document.querySelectorAll(selector));

      return elements.map((el, index) => {
        const style = window.getComputedStyle(el);
        const rect = el.getBoundingClientRect();

        return {
          index,
          tag: el.tagName.toLowerCase(),
          text: (el.textContent || '').trim().replace(/\s+/g, ' '),

          id: el.id || '',
          className:
            typeof el.className === 'string'
              ? el.className
              : '',

          name: el.getAttribute('name') || '',
          type: el.getAttribute('type') || '',
          placeholder: el.getAttribute('placeholder') || '',
          value: el.getAttribute('value') || '',
          href: el.getAttribute('href') || '',
          role: el.getAttribute('role') || '',
          ariaLabel: el.getAttribute('aria-label') || '',
          required: el.hasAttribute('required'),
          disabled: el.hasAttribute('disabled'),

          position: {
            x: Math.round(rect.x),
            y: Math.round(rect.y),
            width: Math.round(rect.width),
            height: Math.round(rect.height),
          },

          styles: {
            fontFamily: style.fontFamily,
            fontSize: style.fontSize,
            fontWeight: style.fontWeight,
            lineHeight: style.lineHeight,
            color: style.color,
            backgroundColor: style.backgroundColor,
            textAlign: style.textAlign,
            display: style.display,
            margin: style.margin,
            padding: style.padding,
            border: style.border,
            borderRadius: style.borderRadius,
          },
        };
      });
    });

    fs.writeFileSync(
      path.join(outputDir, `${fileName}.audit.json`),
      JSON.stringify(
        {
          url,
          pagePath,
          exportedAt: new Date().toISOString(),
          elements: auditData,
        },
        null,
        2
      ),
      'utf-8'
    );

    await page.screenshot({
      path: path.join(outputDir, `${fileName}.png`),
      fullPage: true,
    });
  }
});