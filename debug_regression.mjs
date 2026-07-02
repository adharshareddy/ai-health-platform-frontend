/**
 * debug_regression.mjs  — 4-direction regression test for role/session fix.
 *
 * Tests:
 *   S1. Admin login → refresh  (must show Admin Portal)
 *   S2. Patient login → refresh  (must show Patient Portal)
 *   S3. Admin → logout → Patient login → refresh  (must show Patient Portal)
 *   S4. Patient → logout → Admin login → refresh  (must show Admin Portal)
 *
 * Run: node debug_regression.mjs
 */

import { chromium } from 'playwright';

const BASE            = 'http://localhost:5173';
const ADMIN_EMAIL     = 'testadmin@debug.com';
const ADMIN_PASSWORD  = 'debugpass';
const ADMIN_CODE      = 'AIHEALTH@ADMIN2024';
const PATIENT_EMAIL   = 'testpatient@debug.com';
const PATIENT_PASSWORD = 'debugpass';

function hr(label) {
  const line = '─'.repeat(58);
  console.log(`\n┌${line}┐`);
  console.log(`│  ${label.padEnd(56)} │`);
  console.log(`└${line}┘`);
}

async function ls(page) {
  return page.evaluate(() => ({
    token: localStorage.getItem('token'),
    user:  localStorage.getItem('user'),
  }));
}

async function clearSession(page) {
  await page.evaluate(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  });
}

async function visiblePortal(page) {
  const txt = await page.evaluate(() => document.body.innerText.slice(0, 300));
  if (txt.includes('Admin Portal'))   return 'ADMIN PORTAL';
  if (txt.includes('Patient Portal')) return 'PATIENT PORTAL';
  if (txt.includes('Doctor Portal'))  return 'DOCTOR PORTAL';
  if (txt.includes('Sign in') || txt.includes('Sign In')) return 'LOGIN PAGE';
  return 'UNKNOWN: ' + txt.slice(0, 80).replace(/\n/g, ' ');
}

async function loginAdmin(page) {
  await page.goto(`${BASE}/admin-login-2024`, { waitUntil: 'networkidle' });
  await page.fill('input[type="email"]', ADMIN_EMAIL);
  // Fill password inputs in order
  const pwds = await page.locator('input[type="password"]').all();
  if (pwds.length >= 1) await pwds[0].fill(ADMIN_PASSWORD);
  if (pwds.length >= 2) await pwds[pwds.length - 1].fill(ADMIN_CODE);
  await page.click('button[type="submit"]');
  await page.waitForURL(`${BASE}/`, { timeout: 10000 });
  await page.waitForTimeout(1200);
}

async function loginPatient(page) {
  // Patient Login is rendered by App.jsx when user=null; we may already be at /
  // If not on login page, navigate there
  const portal = await visiblePortal(page);
  if (!portal.includes('LOGIN')) {
    await page.goto(BASE, { waitUntil: 'networkidle' });
  }
  try { await page.click('button:has-text("Patient")', { timeout: 2000 }); } catch {}
  try {
    const signIn = page.locator('button:has-text("Sign in"), button:has-text("Sign In")');
    if (await signIn.count() > 0) await signIn.first().click();
  } catch {}
  await page.fill('input[type="email"]', PATIENT_EMAIL);
  await page.fill('input[type="password"]', PATIENT_PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForTimeout(2500);
}

async function logout(page) {
  try { await page.click('button:has-text("Logout")', { timeout: 4000 }); } catch {}
  await page.waitForTimeout(800);
}

// ─── collect guard logs from the page ────────────────────────────────────────
function attachLogger(page, bucket) {
  page.on('console', msg => {
    const t = msg.text();
    if (t.startsWith('[GUARD]') || t.includes('rawUser') || t.includes('rawToken') ||
        t.includes('JWT payload') || t.includes('EXPIRED') || t.includes('resolvedRole') ||
        t.includes('storedUser') || t.includes('GUARD THREW') || t.includes('JWT decode')) {
      bucket.push(t);
    }
  });
}

// ─────────────────────────────────────────────────────────────────────────────
async function runScenario(browser, label, setup, verify) {
  hr(label);
  const ctx  = await browser.newContext();
  const page = await ctx.newPage();
  const logs = [];
  attachLogger(page, logs);

  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await clearSession(page);          // always start clean
  await page.goto(BASE, { waitUntil: 'networkidle' });

  await setup(page);

  // --- before refresh ---
  const beforeLS = await ls(page);
  const beforePortal = await visiblePortal(page);
  console.log('BEFORE refresh:');
  console.log('  localStorage["user"]  =', beforeLS.user);
  console.log('  localStorage["token"] =', beforeLS.token ? beforeLS.token.slice(0, 50) + '…' : null);
  console.log('  Portal visible        =', beforePortal);

  // --- refresh ---
  logs.length = 0;
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);

  // --- after refresh ---
  const afterLS = await ls(page);
  const afterPortal = await visiblePortal(page);
  console.log('\nAFTER refresh:');
  console.log('  localStorage["user"]  =', afterLS.user);
  console.log('  localStorage["token"] =', afterLS.token ? afterLS.token.slice(0, 50) + '…' : null);
  console.log('  Portal visible        =', afterPortal);
  console.log('\nGuard logs (from refresh):');
  logs.forEach(l => console.log('  ' + l));

  const result = verify(afterPortal);
  console.log('\n' + (result ? '✅ PASS' : '❌ FAIL') + '  —  ' + label);
  await ctx.close();
  return result;
}

// ─────────────────────────────────────────────────────────────────────────────
async function main() {
  const browser = await chromium.launch({ headless: false, slowMo: 150 });
  const results = [];

  // S1: Admin login → refresh → Admin Portal
  results.push(await runScenario(
    browser,
    'S1: Admin login → refresh → must show ADMIN PORTAL',
    async (page) => { await loginAdmin(page); },
    (portal) => portal === 'ADMIN PORTAL',
  ));

  // S2: Patient login → refresh → Patient Portal
  results.push(await runScenario(
    browser,
    'S2: Patient login → refresh → must show PATIENT PORTAL',
    async (page) => { await loginPatient(page); },
    (portal) => portal === 'PATIENT PORTAL',
  ));

  // S3: Admin → logout → Patient → refresh → Patient Portal
  results.push(await runScenario(
    browser,
    'S3: Admin → logout → Patient → refresh → must show PATIENT PORTAL',
    async (page) => {
      await loginAdmin(page);
      await logout(page);
      await loginPatient(page);
    },
    (portal) => portal === 'PATIENT PORTAL',
  ));

  // S4: Patient → logout → Admin → refresh → Admin Portal
  results.push(await runScenario(
    browser,
    'S4: Patient → logout → Admin → refresh → must show ADMIN PORTAL',
    async (page) => {
      await loginPatient(page);
      await logout(page);
      await loginAdmin(page);
    },
    (portal) => portal === 'ADMIN PORTAL',
  ));

  hr('FINAL RESULTS');
  const labels = ['S1 Admin→refresh', 'S2 Patient→refresh',
                  'S3 Admin→logout→Patient→refresh', 'S4 Patient→logout→Admin→refresh'];
  results.forEach((ok, i) => console.log((ok ? '✅' : '❌') + '  ' + labels[i]));
  console.log('\n' + (results.every(Boolean) ? 'ALL 4 PASS' : 'SOME FAILED'));

  await browser.close();
  process.exit(results.every(Boolean) ? 0 : 1);
}

main().catch(e => { console.error(e); process.exit(1); });
