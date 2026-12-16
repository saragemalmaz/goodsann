// Browser checks for the GOODSAN site. Each test title starts with the criterion id, e.g. "[A1]".
// The report (report.mjs) groups results by that id.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const PAGES = [
  { name: 'home', path: '' },
  { name: 'services', path: 'hizmetlerimiz/' },
  { name: 'service-tubitak', path: 'hizmet/tubitak/' },
  { name: 'about', path: 'hakkimizda/' },
  { name: 'activities', path: 'aktiviteler/' },
  { name: 'contact', path: 'iletisim/' },
];
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

// Opens a page, waits for the app to draw it, and scrolls through so that every
// scroll-in section becomes visible.
async function open(page, path) {
  await page.goto(path);
  await page.waitForFunction(() => document.querySelector('#app-root')?.children.length > 0);
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += 300) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 30));
    }
    document.querySelectorAll('.reveal').forEach((el) => el.classList.add('visible'));
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(400);
}

const isDesktop = (testInfo) => testInfo.project.name === 'desktop';

for (const p of PAGES) {
  test.describe(p.name, () => {
    test(`[A1] no serious or critical axe violations: ${p.name}`, async ({ page }) => {
      await open(page, p.path);
      const r = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
      const bad = r.violations.filter((v) => ['serious', 'critical'].includes(v.impact));
      expect(bad.map((v) => `${v.id} (${v.nodes.length}): ${v.nodes[0].target.join(' ')}`)).toEqual([]);
    });

    test(`[A7] text contrast: ${p.name}`, async ({ page }) => {
      await open(page, p.path);
      const r = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
      const nodes = r.violations.flatMap((v) => v.nodes.map((n) => `${n.target.join(' ')}: ${n.any[0]?.message?.slice(0, 90)}`));
      expect(nodes).toEqual([]);
    });

    test(`[A2] no mouse-only click targets: ${p.name}`, async ({ page }) => {
      await open(page, p.path);
      const bad = await page.evaluate(() =>
        [...document.querySelectorAll('[onclick]')]
          .filter((el) => !['A', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'SUMMARY'].includes(el.tagName))
          .filter((el) => el.getClientRects().length > 0)
          .filter((el) => el.tabIndex < 0 || !el.getAttribute('role'))
          .map((el) => `${el.tagName.toLowerCase()}: ${el.textContent.trim().slice(0, 40) || el.getAttribute('alt') || ''}`)
      );
      expect(bad).toEqual([]);
    });

    test(`[A3] focus is visible on the first 40 tab stops: ${p.name}`, async ({ page }) => {
      await open(page, p.path);
      const invisible = [];
      for (let i = 0; i < 40; i++) {
        await page.keyboard.press('Tab');
        const info = await page.evaluate(() => {
          const el = document.activeElement;
          if (!el || el === document.body) return null;
          const s = getComputedStyle(el);
          const transparent = (c) => c === 'transparent' || /rgba\([^)]*,\s*0\)$/.test(c);
          const outline = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 && !transparent(s.outlineColor);
          const ring = s.boxShadow && s.boxShadow !== 'none';
          return { visible: outline || ring, label: `${el.tagName.toLowerCase()} "${(el.textContent.trim() || el.getAttribute('aria-label') || '').slice(0, 30)}"` };
        });
        if (info && !info.visible) invisible.push(info.label);
      }
      expect([...new Set(invisible)]).toEqual([]);
    });

    test(`[A8] targets at least 24 x 24 px: ${p.name}`, async ({ page }) => {
      await open(page, p.path);
      const small = await page.evaluate(() =>
        [...document.querySelectorAll('a[href], button, [role="link"], [role="button"]')]
          .filter((el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden')
          .filter((el) => {
            // WCAG exception: a link inside a sentence.
            const parent = el.parentElement;
            const inline = getComputedStyle(el).display === 'inline' && parent && parent.textContent.trim().length > el.textContent.trim().length + 15;
            if (inline) return false;
            const r = el.getBoundingClientRect();
            return r.width < 24 || r.height < 24;
          })
          .map((el) => {
            const r = el.getBoundingClientRect();
            return `"${el.textContent.trim().slice(0, 30)}" ${Math.round(r.width)}x${Math.round(r.height)}`;
          })
      );
      expect(small).toEqual([]);
    });

    test(`[A9] one h1 and no skipped heading levels: ${p.name}`, async ({ page }) => {
      await open(page, p.path);
      const r = await page.evaluate(() => {
        const hs = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter((h) => h.getClientRects().length > 0);
        const levels = hs.map((h) => +h.tagName[1]);
        const skips = [];
        for (let i = 1; i < levels.length; i++) {
          if (levels[i] > levels[i - 1] + 1) skips.push(`h${levels[i - 1]} -> h${levels[i]} "${hs[i].textContent.trim().slice(0, 30)}"`);
        }
        return { h1: levels.filter((l) => l === 1).length, skips };
      });
      expect(r).toEqual({ h1: 1, skips: [] });
    });

    test(`[A12] every image has alt: ${p.name}`, async ({ page }) => {
      await open(page, p.path);
      const missing = await page.$$eval('img:not([alt])', (imgs) => imgs.map((i) => i.getAttribute('src')));
      expect(missing).toEqual([]);
    });

    test(`[A13] page language is Turkish: ${p.name}`, async ({ page }) => {
      await open(page, p.path);
      expect(await page.getAttribute('html', 'lang')).toBe('tr');
    });

    test(`[C7] no console or script errors: ${p.name}`, async ({ page }) => {
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
      await open(page, p.path);
      expect(errors).toEqual([]);
    });

    test(`[V3] no text under 12 px: ${p.name}`, async ({ page }) => {
      await open(page, p.path);
      const small = await page.evaluate(() => {
        const out = new Set();
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          const n = walker.currentNode;
          const el = n.parentElement;
          if (!n.textContent.trim() || !el || el.getClientRects().length === 0) continue;
          if (getComputedStyle(el).visibility === 'hidden' || el.closest('.nav-dropdown')) continue;
          if (el.closest('[aria-hidden="true"], #global-modal.hidden, #toast-notification.hidden, #mobile-menu.hidden')) continue;
          const size = parseFloat(getComputedStyle(el).fontSize);
          if (size < 12) out.add(`${size}px "${n.textContent.trim().slice(0, 30)}"`);
        }
        return [...out];
      });
      expect(small).toEqual([]);
    });

    test(`[V6] no text cut off with an ellipsis: ${p.name}`, async ({ page }) => {
      await open(page, p.path);
      const cut = await page.evaluate(() =>
        [...document.querySelectorAll('body *')]
          .filter((el) => el.getClientRects().length > 0 && getComputedStyle(el).textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1)
          .map((el) => `"${el.textContent.trim().slice(0, 50)}"`)
      );
      expect(cut).toEqual([]);
    });

    test(`[V4] no sideways scrolling at common widths: ${p.name}`, async ({ page }, testInfo) => {
      test.skip(!isDesktop(testInfo), 'Runs once, on the desktop project, across all widths');
      const overflow = [];
      for (const width of [390, 768, 1024, 1300, 1920]) {
        await page.setViewportSize({ width, height: 900 });
        await open(page, p.path);
        const w = await page.evaluate(() => document.documentElement.scrollWidth);
        if (w > width + 1) overflow.push(`${width}px wide: page is ${w}px`);
      }
      expect(overflow).toEqual([]);
    });

    test(`[A14] no sideways scrolling at 320 px: ${p.name}`, async ({ page }, testInfo) => {
      test.skip(!isDesktop(testInfo), 'Runs once');
      await page.setViewportSize({ width: 320, height: 640 });
      await open(page, p.path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(321);
    });

    test(`screenshot: ${p.name}`, async ({ page }, testInfo) => {
      await open(page, p.path);
      await page.screenshot({ path: `results/screenshots/${testInfo.project.name}-${p.name}.png`, fullPage: true });
    });
  });
}

test('[A4] first Tab reaches a skip link', async ({ page }) => {
  await open(page, '');
  await page.keyboard.press('Tab');
  const el = await page.evaluate(() => {
    const a = document.activeElement;
    return { tag: a.tagName, href: a.getAttribute('href') || '', text: a.textContent.trim() };
  });
  expect(el.tag).toBe('A');
  expect(el.href.startsWith('#')).toBe(true);
  expect(el.text).toMatch(/içeriğe|içerik|skip/i);
});

test('[A5] focus moves into the new page after navigation', async ({ page }, testInfo) => {
  await open(page, '');
  if (isDesktop(testInfo)) {
    await page.click('nav[aria-label="Ana Menü"] a[data-nav="iletisim"]');
  } else {
    await page.click('#mobile-menu-btn');
    await page.click('#mobile-menu a[href="iletisim/"] >> nth=0');
  }
  await page.waitForURL(/iletisim/);
  await page.waitForTimeout(500);
  const inside = await page.evaluate(() => document.querySelector('#app-root').contains(document.activeElement));
  expect(inside).toBe(true);
});

test('[A6] modal keeps focus, closes on Esc and returns focus', async ({ page }) => {
  await open(page, '');
  const opener = page.locator('footer button', { hasText: 'KVKK' });
  await opener.scrollIntoViewIfNeeded();
  await opener.click();
  const escaped = [];
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab');
    const inside = await page.evaluate(() => document.getElementById('global-modal').contains(document.activeElement));
    if (!inside) escaped.push(`Tab ${i + 1}`);
  }
  expect(escaped, 'focus left the open modal').toEqual([]);
  await page.keyboard.press('Escape');
  await expect(page.locator('#global-modal')).toBeHidden();
  const back = await page.evaluate(() => document.activeElement?.textContent?.includes('KVKK'));
  expect(back).toBe(true);
});

test('[A10] menu buttons expose aria-expanded', async ({ page }, testInfo) => {
  await open(page, '');
  if (isDesktop(testInfo)) {
    const missing = await page.$$eval('nav[aria-label="Ana Menü"] .nav-group > button', (bs) =>
      bs.filter((b) => !b.hasAttribute('aria-expanded')).map((b) => b.textContent.trim())
    );
    expect(missing).toEqual([]);
  } else {
    const btn = page.locator('#mobile-menu-btn');
    await expect(btn).toHaveAttribute('aria-expanded', 'false');
    await btn.click();
    await expect(btn).toHaveAttribute('aria-expanded', 'true');
  }
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('[A11] nothing moves on its own with reduced motion', async ({ page }) => {
    await open(page, '');
    const endless = await page.evaluate(() =>
      document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.getTiming().iterations === Infinity).length
    );
    expect(endless).toBe(0);
    const before = await page.textContent('#active-call-info');
    await page.waitForTimeout(6500);
    expect(await page.textContent('#active-call-info')).toBe(before);
  });
});

test('[A11] pause buttons stop the logo strip and the calls ticker', async ({ page }) => {
  await open(page, '');
  await page.click('#marquee-toggle-btn');
  await expect(page.locator('#logo-marquee-track')).toHaveClass(/paused/);
  await page.click('#active-calls-toggle-btn');
  const before = await page.textContent('#active-call-info');
  await page.mouse.move(0, 0);
  await page.waitForTimeout(6500);
  expect(await page.textContent('#active-call-info')).toBe(before);
});

test('[U1] pre-analysis button leads to a lead form', async ({ page }) => {
  await open(page, '');
  await page.locator('main section').first().getByRole('button', { name: /İletişime Geçin|Ön Analiz/i }).first().click();
  await page.waitForTimeout(600);
  const form = page.locator('main form');
  await expect(form, 'no form on the page the CTA opens').toHaveCount(1);
  await expect(form.locator('input[type="email"], input[type="tel"]').first()).toBeVisible();
  await expect(form.locator('input[type="checkbox"]').first(), 'no KVKK consent checkbox').toBeVisible();
});

test('[U2] contact page within 2 taps on phone', async ({ page }, testInfo) => {
  test.skip(isDesktop(testInfo), 'Phone only');
  await open(page, '');
  await page.click('#mobile-menu-btn');
  await page.click('#mobile-menu a[href="iletisim/"] >> nth=0');
  await expect(page).toHaveURL(/iletisim\/?$/);
});

test('[U3] deadlines and day counts are current', async ({ page }, testInfo) => {
  test.skip(!isDesktop(testInfo), 'Data check, runs once');
  await open(page, '');
  const problems = await page.evaluate(() => {
    const today = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Istanbul' }));
    today.setHours(0, 0, 0, 0);
    const parse = (s) => {
      const m = /(\d{2})\.(\d{2})\.(\d{4})/.exec(s || '');
      return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null;
    };
    const out = [];
    // eslint-disable-next-line no-undef
    for (const c of activeCalls) {
      const d = parse(c.deadline);
      if (!d) continue;
      const left = Math.round((d - today) / 86400000);
      if (left < 0) out.push(`${c.shortTitle}: deadline ${c.deadline} has passed`);
      const shown = /(\d+)\s*gün/.exec(c.daysLeft)?.[1];
      if (shown && Math.abs(+shown - left) > 1) out.push(`${c.shortTitle}: shows "${c.daysLeft}" but ${c.deadline} is ${left} days away`);
    }
    // eslint-disable-next-line no-undef
    for (const a of activitiesData) {
      const date = parse(a.date);
      const deadline = parse(a.meta);
      if (a.category === 'Etkinlikler' && date && date < today && /kayıt/i.test(a.actionLabel)) out.push(`Event "${a.title.slice(0, 40)}" on ${a.date} is past but still offers registration`);
      if (deadline && /son başvuru/i.test(a.meta) && deadline < today) out.push(`"${a.title.slice(0, 40)}": ${a.meta} has passed`);
    }
    return out;
  });
  expect(problems).toEqual([]);
});

test('[U6] every activity category has items and registration works', async ({ page }, testInfo) => {
  test.skip(!isDesktop(testInfo), 'Runs once');
  await open(page, 'aktiviteler/');
  const empty = [];
  const filters = await page.locator('main section').first().locator('button').allTextContents();
  for (const f of filters.map((t) => t.trim())) {
    await page.locator('main section').first().locator('button', { hasText: f }).click();
    const n = await page.locator('main article').count();
    if (n === 0) empty.push(f);
  }
  expect(empty, 'empty categories').toEqual([]);
  await page.locator('main section').first().locator('button', { hasText: 'Tümü' }).click();
  const register = page.locator('main article button', { hasText: /Kayıt ol/i }).first();
  if (await register.count()) {
    await register.click();
    const links = await page.locator('#global-modal a[href]:not([href*="iletisim"]), #global-modal form').count();
    expect(links, '"Kayıt ol" opens no registration link or form').toBeGreaterThan(0);
  }
});

test('[U7] each activity has its own address', async ({ page }, testInfo) => {
  test.skip(!isDesktop(testInfo), 'Runs once');
  await open(page, 'aktiviteler/');
  const before = page.url();
  await page.locator('main article').first().locator('h2, h3, a').first().click();
  await page.waitForTimeout(500);
  expect(page.url()).not.toBe(before);
});

test('[V5] phone home page under 8 screens tall', async ({ page }, testInfo) => {
  test.skip(isDesktop(testInfo), 'Phone only');
  await open(page, '');
  const screens = await page.evaluate(() => document.documentElement.scrollHeight / window.innerHeight);
  expect(Math.round(screens * 10) / 10).toBeLessThanOrEqual(8);
});
