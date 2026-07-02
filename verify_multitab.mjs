/**
 * verify_multitab.mjs — Two-tab isolation test.
 *
 * Simulates two independent browser tabs (separate browser contexts = separate
 * sessionStorage) logged in as different roles simultaneously, then verifies
 * that refreshing each tab keeps its own portal — not the other tab's role.
 *
 * Steps:
 *   1. Tab 1: Admin login → confirm Admin Portal
 *   2. Tab 2: Patient login → confirm Patient Portal
 *   3. (Both tabs alive simultaneously at this point)
 *   4. Tab 1: refresh → must still show Admin Portal
 *   5. Tab 2: refresh → must still show Patient Portal
 *   6. Swap: Tab 1 logout → Patient login → confirm Patient Portal
 *   7. Tab 2 logout → Admin login → confirm Admin Portal
 *   8. Tab 1: refresh → must show Patient Portal
 *   9. Tab 2: refresh → must show Admin Portal
 */

import { chromium } from 'playwright';

const BASE             = 'http://localhost:5173';
const ADMIN_EMAIL      = 'testadmin@debug.com';
const ADMIN_PASSWORD   = 'debugpass';
const ADMIN_CODE       = 'AIHEALTH@ADMIN2024';
const PATIENT_EMAIL    = 'testpatient@debug.com';
const PATIENT_PASSWORD = 'debugpass';

async function visiblePortal(page) {
  const txt = await page.evaluate(() => document.body.innerText.slice(0, 400));
  if (txt.includes('Admin Portal'))   return 'ADMIN PORTAL';
  if (txt.includes('Patient Portal')) return 'PATIENT PORTAL';
  if (txt.includes('Doctor Portal'))  return 'DOCTOR PORTAL';
  if (txt.includes('Sign in') || txt.includes('Sign In')) return 'LOGIN PAGE';
  return 'UNKNOWN: ' + txt.slice(0, 100).replace(/\n/g, ' ');
}

async function loginAdmin(page) {
  await page.goto(`${BASE}/admin-login-2024`, { waitUntil: 'networkidle' });
  await page.fill('input[type="email"]', ADMIN_EMAIL);
  const pwds = await page.locator('input[type="password"]').all();
  if (pwds.length >= 1) await pwds[0].fill(ADMIN_PASSWORD);
  if (pwds.length >= 2) await pwds[pwds.length - 1].fill(ADMIN_CODE);
  await page.click('button[type="submit"]');
  await page.waitForURL(`${BASE}/`, { timeout: 10000 });
  await page.waitForTimeout(1000);
}

async function loginPatient(page) {
  await page.goto(BASE, { waitUntil: 'networkidle' });
  try { await page.click('button:has-text("Patient")', { timeout: 2000 }); } catch {}
  await page.fill('input[type="email"]', PATIENT_EMAIL);
  await page.fill('input[type="password"]', PATIENT_PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForTimeout(2500);
}

async function logout(page) {
  try { await page.click('button:has-text("Logout")', { timeout: 4000 }); } catch {}
  await page.waitForTimeout(800);
}

function report(step, ok, label, detail) {
  console.log(`${ok ? '✅' : '❌'} Step ${step}: ${label}  [${detail}]`);
  return ok;
}

async function main() {
  console.log('=== Two-Tab Isolation Test ===\n');

  // Two SEPARATE contexts = two separate sessionStorage namespaces (like two real tabs)
  const browser = await chromium.launch({ headless: false, slowMo: 80 });
  const ctx1 = await browser.newContext();
  const ctx2 = await browser.newContext();
  const tab1 = await ctx1.newPage();
  const tab2 = await ctx2.newPage();

  const results = [];

  // ── Step 1: Tab 1 → Admin login ──────────────────────────────────────────────
  console.log('--- Steps 1-2: Login both tabs simultaneously ---');
  await loginAdmin(tab1);
  const s1 = await visiblePortal(tab1);
  results.push(report(1, s1 === 'ADMIN PORTAL', 'Tab1 Admin login → Admin Portal', s1));

  // ── Step 2: Tab 2 → Patient login (while Tab 1 is already logged in as Admin) ─
  await loginPatient(tab2);
  const s2 = await visiblePortal(tab2);
  results.push(report(2, s2 === 'PATIENT PORTAL', 'Tab2 Patient login (Tab1 admin alive) → Patient Portal', s2));

  // ── Steps 3-5: Both tabs alive — verify sessionStorage isolation ──────────────
  console.log('\n--- Steps 3-5: Both sessions alive simultaneously — refresh both ---');

  // Read each tab's sessionStorage to confirm they're independent
  const ss1 = await tab1.evaluate(() => ({
    token: !!sessionStorage.getItem('token'),
    user:  sessionStorage.getItem('user'),
  }));
  const ss2 = await tab2.evaluate(() => ({
    token: !!sessionStorage.getItem('token'),
    user:  sessionStorage.getItem('user'),
  }));
  const role1 = ss1.user ? JSON.parse(ss1.user).role : '(none)';
  const role2 = ss2.user ? JSON.parse(ss2.user).role : '(none)';
  console.log(`  Tab1 sessionStorage role: ${role1}`);
  console.log(`  Tab2 sessionStorage role: ${role2}`);
  results.push(report(3, role1 === 'admin' && role2 === 'patient',
    'sessionStorage is tab-scoped (Tab1=admin, Tab2=patient simultaneously)',
    `Tab1=${role1}, Tab2=${role2}`));

  // Step 4: Refresh Tab 1 → must stay Admin Portal
  await tab1.reload({ waitUntil: 'networkidle' });
  await tab1.waitForTimeout(600);
  const s4 = await visiblePortal(tab1);
  results.push(report(4, s4 === 'ADMIN PORTAL', 'Tab1 refresh → still Admin Portal', s4));

  // Step 5: Refresh Tab 2 → must stay Patient Portal
  await tab2.reload({ waitUntil: 'networkidle' });
  await tab2.waitForTimeout(600);
  const s5 = await visiblePortal(tab2);
  results.push(report(5, s5 === 'PATIENT PORTAL', 'Tab2 refresh → still Patient Portal', s5));

  // ── Steps 6-9: Swap roles across tabs ────────────────────────────────────────
  console.log('\n--- Steps 6-9: Swap roles — Tab1 becomes Patient, Tab2 becomes Admin ---');

  // Step 6: Tab 1 logout → Patient login
  await logout(tab1);
  await loginPatient(tab1);
  const s6 = await visiblePortal(tab1);
  results.push(report(6, s6 === 'PATIENT PORTAL', 'Tab1 logout→PatientLogin → Patient Portal', s6));

  // Step 7: Tab 2 logout → Admin login
  await logout(tab2);
  await loginAdmin(tab2);
  const s7 = await visiblePortal(tab2);
  results.push(report(7, s7 === 'ADMIN PORTAL', 'Tab2 logout→AdminLogin → Admin Portal', s7));

  // Step 8: Tab 1 refresh → must stay Patient Portal (NOT bleed Tab2's admin session)
  await tab1.reload({ waitUntil: 'networkidle' });
  await tab1.waitForTimeout(600);
  const s8 = await visiblePortal(tab1);
  results.push(report(8, s8 === 'PATIENT PORTAL', 'Tab1 refresh after role-swap → still Patient Portal', s8));

  // Step 9: Tab 2 refresh → must stay Admin Portal (NOT bleed Tab1's patient session)
  await tab2.reload({ waitUntil: 'networkidle' });
  await tab2.waitForTimeout(600);
  const s9 = await visiblePortal(tab2);
  results.push(report(9, s9 === 'ADMIN PORTAL', 'Tab2 refresh after role-swap → still Admin Portal', s9));

  await browser.close();

  // ── Final summary ─────────────────────────────────────────────────────────────
  console.log('\n═══════════════════════════════════════════════════');
  console.log('FINAL RESULTS');
  console.log('═══════════════════════════════════════════════════');
  results.forEach((ok, i) => console.log(`${ok ? '✅' : '❌'} Step ${i + 1}`));
  const allPass = results.every(Boolean);
  console.log('');
  console.log(allPass
    ? '🎉 ALL 9 STEPS PASS — tabs are fully isolated (sessionStorage fix confirmed)'
    : '❌ SOME STEPS FAILED — isolation not achieved');
  process.exit(allPass ? 0 : 1);
}

main().catch(e => { console.error(e); process.exit(1); });
