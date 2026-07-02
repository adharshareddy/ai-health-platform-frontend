/**
 * verify_race.mjs — 5-repetition headless race-condition stress test.
 *
 * Runs Admin→refresh and Patient→refresh checks 5 times each in a tight loop.
 * Headless mode (no DevTools overhead) is the condition that EXPOSES the race.
 *
 * Each repetition:
 *   1. Admin login → refresh → assert Admin Portal
 *   2. Admin logout
 *   3. Patient login → refresh → assert Patient Portal
 *   4. Patient logout
 *
 * A real race condition will fail some, but not all, repetitions.
 */

import { chromium } from 'playwright';

const BASE            = 'http://localhost:5173';
const ADMIN_EMAIL     = 'testadmin@debug.com';
const ADMIN_PASSWORD  = 'debugpass';
const ADMIN_CODE      = 'AIHEALTH@ADMIN2024';
const PATIENT_EMAIL   = 'testpatient@debug.com';
const PATIENT_PASSWORD = 'debugpass';

const REPS = 5;

async function visiblePortal(page) {
  const txt = await page.evaluate(() => document.body.innerText.slice(0, 400));
  if (txt.includes('Admin Portal'))   return 'ADMIN PORTAL';
  if (txt.includes('Patient Portal')) return 'PATIENT PORTAL';
  if (txt.includes('Doctor Portal'))  return 'DOCTOR PORTAL';
  if (txt.includes('Sign in') || txt.includes('Sign In')) return 'LOGIN PAGE';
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
  await page.waitForTimeout(800);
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
  await page.waitForTimeout(600);
}

async function main() {
  console.log('=== Race-Condition Stress Test (5 repetitions, HEADLESS) ===\n');
  console.log(`Admin:   ${ADMIN_EMAIL}`);
  console.log(`Patient: ${PATIENT_EMAIL}`);
  console.log('');

  // headless: true — no DevTools overhead, replicates the bug-triggering condition
  const browser = await chromium.launch({ headless: true });

  const adminResults   = [];
  const patientResults = [];

  for (let rep = 1; rep <= REPS; rep++) {
    console.log(`── Rep ${rep}/${REPS} ────────────────────────────────────`);

    const ctx  = await browser.newContext();
    const page = await ctx.newPage();

    // Start clean
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await clearSession(page);

    // ── Admin login → refresh ──────────────────────────────────────
    await loginAdmin(page);
    const beforeAdmin = await visiblePortal(page);
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    const afterAdmin = await visiblePortal(page);
    const adminOk = afterAdmin === 'ADMIN PORTAL';
    adminResults.push(adminOk);
    console.log(`  Admin  before-refresh: ${beforeAdmin}`);
    console.log(`  Admin  after-refresh:  ${afterAdmin}  → ${adminOk ? '✅' : '❌'}`);

    // ── Admin logout → Patient login → refresh ─────────────────────
    await logout(page);
    await loginPatient(page);
    const beforePatient = await visiblePortal(page);
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    const afterPatient = await visiblePortal(page);
    const patientOk = afterPatient === 'PATIENT PORTAL';
    patientResults.push(patientOk);
    console.log(`  Patient before-refresh: ${beforePatient}`);
    console.log(`  Patient after-refresh:  ${afterPatient}  → ${patientOk ? '✅' : '❌'}`);

    await logout(page);
    await ctx.close();
    console.log('');
  }

  await browser.close();

  // ── Summary ──────────────────────────────────────────────────────
  console.log('═══════════════════════════════════════════════════');
  console.log('FINAL RESULTS (5/5 required for a confident PASS)');
  console.log('═══════════════════════════════════════════════════');
  console.log('');
  for (let i = 0; i < REPS; i++) {
    const a = adminResults[i]   ? '✅' : '❌';
    const p = patientResults[i] ? '✅' : '❌';
    console.log(`  Rep ${i + 1}:  Admin→refresh ${a}   Patient→refresh ${p}`);
  }
  console.log('');
  const adminAll   = adminResults.every(Boolean);
  const patientAll = patientResults.every(Boolean);
  const allPass    = adminAll && patientAll;
  console.log(`Admin   (${adminResults.filter(Boolean).length}/5):   ${adminAll   ? 'ALL PASS' : 'SOME FAILED'}`);
  console.log(`Patient (${patientResults.filter(Boolean).length}/5): ${patientAll ? 'ALL PASS' : 'SOME FAILED'}`);
  console.log('');
  console.log(allPass ? '🎉 ALL 10 CHECKS PASS — no race condition detected' : '❌ RACE CONDITION DETECTED — some checks failed');
  process.exit(allPass ? 0 : 1);
}

main().catch(e => { console.error(e); process.exit(1); });
