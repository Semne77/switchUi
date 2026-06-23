// tests/export-dom.spec.ts
import { test } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const BASE_URL = 'https://www.bluemoonpizza.com';

const pages = [
  '/',
  '/menu/',
  '/locations/',
  '/testimonials-stories/',
  '/about/',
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

    const bodyHtml = await page.locator('body').evaluate(body => body.outerHTML);

    fs.writeFileSync(
      path.join(outputDir, `${fileName}.body.html`),
      bodyHtml,
      'utf-8'
    );

    const auditData = await page.evaluate(() => {
      function getElementInfo(el: Element) {
        const style = window.getComputedStyle(el);
        const rect = el.getBoundingClientRect();

        return {
          tag: el.tagName.toLowerCase(),
          text: (el.textContent || '').trim().replace(/\s+/g, ' '),
          id: el.id || '',
          className: typeof el.className === 'string' ? el.className : '',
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
      }

      function getLabelForField(el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement) {
        if (el.labels && el.labels.length > 0) {
          return Array.from(el.labels)
            .map(label => label.textContent?.trim())
            .filter(Boolean)
            .join(' ');
        }

        if (el.id) {
          const label = document.querySelector(`label[for="${el.id}"]`);
          if (label) return label.textContent?.trim() || '';
        }

        const parentLabel = el.closest('label');
        if (parentLabel) return parentLabel.textContent?.trim() || '';

        return '';
      }

      const headings = Array.from(
        document.querySelectorAll('h1,h2,h3,h4,h5,h6')
      ).map(getElementInfo);

      const fields = Array.from(
        document.querySelectorAll('input,select,textarea')
      ).map((el) => {
        const field = el as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
        return {
          ...getElementInfo(field),
          label: getLabelForField(field),
          name: field.getAttribute('name') || '',
          type: field.getAttribute('type') || field.tagName.toLowerCase(),
          placeholder: field.getAttribute('placeholder') || '',
          value: field.getAttribute('value') || '',
          required: field.hasAttribute('required'),
          disabled: field.hasAttribute('disabled'),
        };
      });

      const buttons = Array.from(
        document.querySelectorAll('button,input[type="button"],input[type="submit"],[role="button"]')
      ).map((el) => ({
        ...getElementInfo(el),
        type: el.getAttribute('type') || '',
        ariaLabel: el.getAttribute('aria-label') || '',
      }));

      const links = Array.from(
        document.querySelectorAll('a')
      )
        .map((el) => ({
          ...getElementInfo(el),
          href: el.getAttribute('href') || '',
          ariaLabel: el.getAttribute('aria-label') || '',
        }))
        .filter(link => link.text || link.ariaLabel || link.href);

      return {
        headings,
        fields,
        buttons,
        links,
      };
    });

    fs.writeFileSync(
      path.join(outputDir, `${fileName}.audit.json`),
      JSON.stringify(
        {
          url,
          pagePath,
          exportedAt: new Date().toISOString(),
          ...auditData,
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