/**
 * verify_9step.mjs — 9-step verification for three-bug fix.
 *
 * Tests:
 *   Step 1  Register new gmail.com patient (Bug 3)
 *   Step 2  Login with that patient → Patient Portal (Bug 2)
 *   Step 3  Refresh → Patient Portal (Bug 1)
 *   Step 4  Logout
 *   Step 5  Admin login → Admin Portal
 *   Step 6  Refresh → Admin Portal (Bug 1)
 *   Step 7  Logout
 *   Step 8  Patient login again → Patient Portal (Bug 2 second confirmation)
 *   Step 9  Refresh → Patient Portal (Bug 1 third confirmation)
 */

import { chromium } from 'playwright';
import https from 'https';
import http from 'http';

const BASE           = 'http://localhost:5173';
const BACKEND        = 'http://localhost:8000';
const ADMIN_EMAIL    = 'testadmin@debug.com';
const ADMIN_PASSWORD = 'debugpass';
const ADMIN_CODE     = 'AIHEALTH@ADMIN2024';

const ts = Date.now();
const GMAIL_EMAIL    = `verifytest${ts}@gmail.com`;
const GMAIL_PASSWORD = 'testpass123';
const GMAIL_NAME     = 'Verify Test Patient';

function pass(n, label) { console.log(`✅ Step ${n}: ${label}`); }
function fail(n, label, detail) { console.log(`❌ Step ${n}: ${label}\n   Detail: ${detail}`); }

async function apiPost(path, body) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const opts = {
      hostname: 'localhost', port: 8000, path,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) }
    };
    const req = http.request(opts, res => {
      let raw = '';
      res.on('data', c => raw += c);
      res.on('end', () => resolve({ status: res.statusCode, body: raw }));
    });
    req.on('error', reject);
    req.setTimeout(10000, () => { req.destroy(); reject(new Error('timeout')); });
    req.write(data);
    req.end();
  });
}

async function visiblePortal(page) {
  const txt = await page.evaluate(() => document.body.innerText.slice(0, 400));
  if (txt.includes('Admin Portal'))   return 'ADMIN PORTAL';
  if (txt.includes('Patient Portal')) return 'PATIENT PORTAL';
  if (txt.includes('Doctor Portal'))  return 'DOCTOR PORTAL';
  if (txt.includes('Sign in') || txt.includes('Sign In') || txt.includes('sign in')) return 'LOGIN PAGE';
  return 'UNKNOWN: ' + txt.slice(0, 100).replace(/\n/g, ' ');
}

async function clearSession(page) {
  await page.evaluate(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  });
}

async function loginAdmin(page) {
  await page.goto(`${BASE}/admin-login-2024`, { waitUntil: 'networkidle' });
  await page.fill('input[type="email"]', ADMIN_EMAIL);
  const pwds = await page.locator('input[type="password"]').all();
  if (pwds.length >= 1) await pwds[0].fill(ADMIN_PASSWORD);
  if (pwds.length >= 2) await pwds[pwds.length - 1].fill(ADMIN_CODE);
  await page.click('button[type="submit"]');
  await page.waitForURL(`${BASE}/`, { timeout: 10000 });
  await page.waitForTimeout(1500);
}

async function loginPatient(page, email, password) {
  await page.goto(BASE, { waitUntil: 'networkidle' });
  // Switch to Patient tab if visible
  try { await page.click('button:has-text("Patient")', { timeout: 2000 }); } catch {}
  // Switch to Sign In mode if on signup
  try {
    const signIn = page.locator('button:has-text("Sign in"), a:has-text("Sign in")');
    if (await signIn.count() > 0) await signIn.first().click();
  } catch {}
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', password);
  await page.click('button[type="submit"]');
  await page.waitForTimeout(3000);
}

async function logout(page) {
  try { await page.click('button:has-text("Logout")', { timeout: 4000 }); } catch {}
  await page.waitForTimeout(1000);
}

async function main() {
  console.log('=== 9-Step Verification ===\n');
  console.log(`Gmail account: ${GMAIL_EMAIL}`);
  console.log('');

  const results = new Array(9).fill(null);

  // ─── Step 1: Register new gmail.com patient via API ─────────────────────────
  console.log('--- Step 1: Register new gmail.com patient ---');
  const reg = await apiPost('/auth/register', {
    email: GMAIL_EMAIL,
    password: GMAIL_PASSWORD,
    name: GMAIL_NAME,
    role: 'patient',
    phone_number: '9123456789',
    aadhaar_number: '123456789012',
    address: 'Test Address, Test City',
    age: 28,
    gender: 'Male',
  });
  console.log(`  Status: ${reg.status}  Body: ${reg.body.slice(0, 120)}`);
  if (reg.status === 200 || reg.status === 201) {
    pass(1, `Registered ${GMAIL_EMAIL} — no DNS rejection (Bug 3 fixed)`);
    results[0] = true;
  } else {
    fail(1, 'Registration rejected', reg.body);
    results[0] = false;
  }
  console.log('');

  // ─── Browser steps ───────────────────────────────────────────────────────────
  const browser = await chromium.launch({ headless: false, slowMo: 100 });
  const ctx  = await browser.newContext();
  const page = await ctx.newPage();

  // Start clean
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await clearSession(page);
  await page.goto(BASE, { waitUntil: 'networkidle' });

  // ─── Step 2: Login with newly registered gmail patient → Patient Portal ───────
  console.log('--- Step 2: Login with gmail patient ---');
  await loginPatient(page, GMAIL_EMAIL, GMAIL_PASSWORD);
  const portal2 = await visiblePortal(page);
  console.log(`  Portal: ${portal2}`);
  if (portal2 === 'PATIENT PORTAL') {
    pass(2, 'Gmail patient login → Patient Portal (Bug 2 fixed)');
    results[1] = true;
  } else {
    fail(2, `Expected PATIENT PORTAL, got: ${portal2}`, '');
    results[1] = false;
  }
  console.log('');

  // ─── Step 3: Refresh → Patient Portal ────────────────────────────────────────
  console.log('--- Step 3: Refresh → Patient Portal ---');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  const portal3 = await visiblePortal(page);
  console.log(`  Portal after refresh: ${portal3}`);
  if (portal3 === 'PATIENT PORTAL') {
    pass(3, 'After refresh: still Patient Portal (Bug 1 fixed — patient)');
    results[2] = true;
  } else {
    fail(3, `Expected PATIENT PORTAL after refresh, got: ${portal3}`, '');
    results[2] = false;
  }
  console.log('');

  // ─── Step 4: Logout ───────────────────────────────────────────────────────────
  console.log('--- Step 4: Logout ---');
  await logout(page);
  const portal4 = await visiblePortal(page);
  console.log(`  Portal after logout: ${portal4}`);
  if (portal4 === 'LOGIN PAGE') {
    pass(4, 'Logout → Login Page');
    results[3] = true;
  } else {
    fail(4, `Expected LOGIN PAGE after logout, got: ${portal4}`, '');
    results[3] = false;
  }
  console.log('');

  // ─── Step 5: Admin login → Admin Portal ───────────────────────────────────────
  console.log('--- Step 5: Admin login ---');
  await loginAdmin(page);
  const portal5 = await visiblePortal(page);
  console.log(`  Portal: ${portal5}`);
  if (portal5 === 'ADMIN PORTAL') {
    pass(5, 'Admin login → Admin Portal');
    results[4] = true;
  } else {
    fail(5, `Expected ADMIN PORTAL, got: ${portal5}`, '');
    results[4] = false;
  }
  console.log('');

  // ─── Step 6: Refresh → Admin Portal ───────────────────────────────────────────
  console.log('--- Step 6: Refresh → Admin Portal ---');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  const portal6 = await visiblePortal(page);
  console.log(`  Portal after refresh: ${portal6}`);
  if (portal6 === 'ADMIN PORTAL') {
    pass(6, 'After refresh: still Admin Portal (Bug 1 fixed — admin)');
    results[5] = true;
  } else {
    fail(6, `Expected ADMIN PORTAL after refresh, got: ${portal6}`, '');
    results[5] = false;
  }
  console.log('');

  // ─── Step 7: Logout ───────────────────────────────────────────────────────────
  console.log('--- Step 7: Logout from Admin ---');
  await logout(page);
  await page.goto(BASE, { waitUntil: 'networkidle' });
  const portal7 = await visiblePortal(page);
  console.log(`  Portal after admin logout: ${portal7}`);
  if (portal7 === 'LOGIN PAGE') {
    pass(7, 'Admin logout → Login Page');
    results[6] = true;
  } else {
    fail(7, `Expected LOGIN PAGE, got: ${portal7}`, '');
    results[6] = false;
  }
  console.log('');

  // ─── Step 8: Patient login again → Patient Portal ─────────────────────────────
  console.log('--- Step 8: Patient login again (after admin session) ---');
  await loginPatient(page, GMAIL_EMAIL, GMAIL_PASSWORD);
  const portal8 = await visiblePortal(page);
  console.log(`  Portal: ${portal8}`);
  if (portal8 === 'PATIENT PORTAL') {
    pass(8, 'Patient login after admin session → Patient Portal (Bug 2 second confirmation)');
    results[7] = true;
  } else {
    fail(8, `Expected PATIENT PORTAL, got: ${portal8}`, '');
    results[7] = false;
  }
  console.log('');

  // ─── Step 9: Refresh → Patient Portal ────────────────────────────────────────
  console.log('--- Step 9: Refresh → Patient Portal (third confirmation) ---');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  const portal9 = await visiblePortal(page);
  console.log(`  Portal after refresh: ${portal9}`);
  if (portal9 === 'PATIENT PORTAL') {
    pass(9, 'After refresh: Patient Portal — no admin bleed-through (Bug 1 third confirmation)');
    results[8] = true;
  } else {
    fail(9, `Expected PATIENT PORTAL after refresh, got: ${portal9}`, '');
    results[8] = false;
  }
  console.log('');

  await browser.close();

  // ─── Final summary ────────────────────────────────────────────────────────────
  console.log('═══════════════════════════════════════════════════');
  console.log('FINAL RESULTS');
  console.log('═══════════════════════════════════════════════════');
  const labels = [
    'Step 1 — Gmail registration (Bug 3)',
    'Step 2 — Gmail patient login (Bug 2)',
    'Step 3 — Patient Portal on refresh (Bug 1)',
    'Step 4 — Logout → Login Page',
    'Step 5 — Admin login → Admin Portal',
    'Step 6 — Admin Portal on refresh (Bug 1)',
    'Step 7 — Admin logout → Login Page',
    'Step 8 — Patient login after admin session (Bug 2)',
    'Step 9 — Patient Portal on refresh after admin (Bug 1)',
  ];
  results.forEach((ok, i) => console.log(`${ok ? '✅' : '❌'} ${labels[i]}`));
  const allPass = results.every(Boolean);
  console.log('');
  console.log(allPass ? '🎉 ALL 9 STEPS PASS' : '❌ SOME STEPS FAILED');
  process.exit(allPass ? 0 : 1);
}

main().catch(e => { console.error(e); process.exit(1); });
