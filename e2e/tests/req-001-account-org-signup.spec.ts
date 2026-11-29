// REQ-001: account sign-up, login and organisation creation with a trial
// Plan: e2e/specs/req-001-account-org-signup.md · Spec change: openspec/changes/archive/2026-11-23-req-001-account-org-signup
// Every test is tagged with the requirement and the acceptance criterion it proves.
// Expected texts are the screen texts in web/src/app/core/messages.ts; LOGIN_FAILED is the client's own wording.
import { expect, test, type Page } from '@playwright/test';
import { api, logIn, pick, PASSWORD, unique, uniqueEmail } from './helpers/api';

const LOGIN_FAILED = 'ไม่สำเร็จ อีเมลหรือรหัสผ่านไม่ถูกต้อง';

async function fillSignUp(page: Page, o: { name?: string; email?: string; password?: string; phone?: string; consent?: boolean }) {
  await page.goto('/signup');
  if (o.name !== undefined) await page.getByTestId('signup-name').fill(o.name);
  if (o.email !== undefined) await page.getByTestId('signup-email').fill(o.email);
  if (o.password !== undefined) await page.getByTestId('signup-password').fill(o.password);
  if (o.phone !== undefined) await page.getByTestId('signup-phone').fill(o.phone);
  if (o.consent) await page.getByTestId('signup-policy').check();
}

async function chooseOrg(page: Page, name: string) {
  await expect(page).toHaveURL(/\/organizations\/choose$/);
  await page.getByTestId(`choose-${name}`).click();
  await expect(page).toHaveURL(/\/todo$/);
}

/** Todo is the landing page (REQ-005 design T7); the status page heading names the current organisation. */
async function openStatus(page: Page) {
  await page.goto('/status');
  await expect(page).toHaveURL(/\/status$/);
}

test.describe('REQ-001 account sign-up, login and organisation creation', { tag: '@REQ-001' }, () => {
  test('visitor signs up and lands on the no-organisation screen', { tag: '@AC-1' }, async ({ page }) => {
    await fillSignUp(page, { name: 'Somchai', email: uniqueEmail('ac1'), password: PASSWORD, phone: '0812345678', consent: true });
    await page.getByTestId('signup-submit').click();

    await expect(page).toHaveURL(/\/welcome$/);
    await expect(page.getByTestId('create-org')).toBeVisible();
    await expect(page.getByTestId('wait-for-invite')).toBeVisible();
  });

  test('password checklist updates on every keystroke', { tag: '@AC-2' }, async ({ page }) => {
    await page.goto('/signup');
    const rule = (name: string) => page.getByTestId(`rule-${name}`);
    await page.getByTestId('signup-password').fill('abcdefg');

    await expect(rule('lowercase')).toHaveAttribute('data-state', 'pass');
    for (const r of ['minLength', 'uppercase', 'digit', 'symbol']) {
      await expect(rule(r)).toHaveAttribute('data-state', 'fail');
    }
    await expect(rule('lowercase')).toHaveCSS('color', 'rgb(4, 120, 87)'); // green: --color-feedback-success-text
    await expect(rule('uppercase')).toHaveCSS('color', 'rgb(185, 28, 28)'); // red: --color-feedback-danger-text

    await page.getByTestId('signup-password').pressSequentially('A1!');
    for (const r of ['minLength', 'uppercase', 'lowercase', 'digit', 'symbol']) {
      await expect(rule(r)).toHaveAttribute('data-state', 'pass');
    }
  });

  test('password with a non-English letter or a space is rejected', { tag: '@AC-3' }, async ({ page }) => {
    for (const password of ['Abcd123!ก', 'Abcd 123!']) {
      await fillSignUp(page, { name: 'x', email: uniqueEmail('ac3'), password, phone: '0812345678', consent: true });
      await page.getByTestId('signup-submit').click();
      await expect(page.getByTestId('error-password')).toContainText('ตัวอักษรที่ใช้ไม่ได้');
      await expect(page).toHaveURL(/\/signup$/);
    }
  });

  test('phone number is validated for the chosen country code', { tag: '@AC-4' }, async ({ page }) => {
    await fillSignUp(page, { name: 'x', email: uniqueEmail('ac4'), password: PASSWORD, phone: '08123', consent: true });
    await expect(page.getByTestId('signup-phone-country')).toHaveValue('TH');
    await page.getByTestId('signup-submit').click();
    await expect(page.getByTestId('error-phoneNumber')).toHaveText('เบอร์โทรไม่ถูกต้องสำหรับประเทศที่เลือก');
    await expect(page).toHaveURL(/\/signup$/);

    await page.getByTestId('signup-phone-country').selectOption('JP');
    await page.getByTestId('signup-phone').fill('090-1234-5678');
    await page.getByTestId('signup-submit').click();
    await expect(page).toHaveURL(/\/welcome$/);
  });

  test('sign-up without a required field or policy consent is rejected', { tag: '@AC-5' }, async ({ page }) => {
    await fillSignUp(page, { email: uniqueEmail('ac5'), password: PASSWORD, phone: '0812345678', consent: false });
    await page.getByTestId('signup-submit').click();
    await expect(page.getByTestId('error-name')).toHaveText('กรุณากรอกช่องนี้');
    await expect(page.getByTestId('error-acceptedPolicy')).toHaveText('กรุณายอมรับนโยบายความเป็นส่วนตัวและเงื่อนไขการใช้งาน');
    await expect(page).toHaveURL(/\/signup$/);
  });

  test('sign-up with an existing email is rejected', { tag: '@AC-6' }, async ({ page }) => {
    const existing = await api.signUp('ac6');
    await fillSignUp(page, { name: 'Again', email: existing.email, password: PASSWORD, phone: '0812345678', consent: true });
    await page.getByTestId('signup-submit').click();
    await expect(page.getByTestId('form-error')).toHaveText('อีเมลนี้มีบัญชีอยู่แล้ว กรุณาเข้าสู่ระบบแทน');
    await expect(page).toHaveURL(/\/signup$/);
  });

  test('wrong email or password shows one generic message', { tag: '@AC-7' }, async ({ page }) => {
    const account = await api.signUp('ac7');
    await logIn(page, account.email, 'Wrong123!');
    await expect(page.getByTestId('login-error')).toHaveText(LOGIN_FAILED);

    await logIn(page, uniqueEmail('nobody'), PASSWORD);
    await expect(page.getByTestId('login-error')).toHaveText(LOGIN_FAILED);
  });

  test('fifth consecutive wrong password locks the account', { tag: '@AC-8' }, async ({ page }) => {
    // The 5-minute expiry is proved by lockout.test.ts and the [AC-8] database test (the server clock cannot move here).
    const account = await api.signUp('ac8');
    for (let i = 0; i < 5; i++) {
      await logIn(page, account.email, 'Wrong123!');
      await expect(page.getByTestId('login-error')).toHaveText(LOGIN_FAILED);
    }
    await logIn(page, account.email, PASSWORD);
    await expect(page.getByTestId('login-error')).toHaveText(LOGIN_FAILED);
    await expect(page).toHaveURL(/\/login$/);
  });

  test('successful login resets the failed-attempt counter', { tag: '@AC-9' }, async ({ page }) => {
    const account = await api.signUp('ac9');
    const wrong = async () => {
      for (let i = 0; i < 4; i++) {
        await logIn(page, account.email, 'Wrong123!');
        await expect(page.getByTestId('login-error')).toHaveText(LOGIN_FAILED);
      }
    };
    await wrong();
    await logIn(page, account.email, PASSWORD);
    await expect(page).toHaveURL(/\/welcome$/);
    await page.getByTestId('profile-menu').click();
    await page.getByTestId('logout').click();

    await wrong();
    await logIn(page, account.email, PASSWORD);
    await expect(page).toHaveURL(/\/welcome$/);
  });

  test('user in two organisations must choose one and can switch', { tag: '@AC-10' }, async ({ page }) => {
    const account = await api.signUp('ac10');
    const a = await api.createOrg(account, unique('Org A'));
    const b = await api.createOrg(account, unique('Org B'));

    await logIn(page, account.email);
    await expect(page).toHaveURL(/\/organizations\/choose$/);
    await page.goto('/status');
    await expect(page).toHaveURL(/\/organizations\/choose$/);

    await chooseOrg(page, a.name);
    await openStatus(page);
    await expect(page.locator('h1')).toContainText(a.name);

    await pick(page, page.getByTestId('org-switcher'), b.name);
    await page.waitForURL(/\/todo$/); // the switch reloads the app on Todo
    await openStatus(page);
    await expect(page.locator('h1')).toContainText(b.name);
    await expect(page.getByTestId('org-switcher')).toContainText(b.name);
  });

  test('user without an organisation sees create or wait-for-invite', { tag: '@AC-11' }, async ({ page }) => {
    const account = await api.signUp('ac11');
    await logIn(page, account.email);
    await expect(page).toHaveURL(/\/welcome$/);
    await expect(page.getByTestId('create-org')).toBeVisible();
    await expect(page.getByTestId('wait-for-invite')).toHaveText('หรือรอให้แอดมินขององค์กรเชิญคุณเข้าร่วม');

    await page.goto('/status');
    await expect(page).not.toHaveURL(/\/status$/);
  });

  test('first organisation starts a 90-day trial with the chosen package from day 91', { tag: '@AC-12' }, async ({ page }) => {
    const account = await api.signUp('ac12');
    await logIn(page, account.email);
    await page.getByTestId('create-org').click();
    const name = unique('Trial Co');
    await page.getByTestId('org-name').fill(name);
    await page.getByTestId('org-code').fill('trc');
    await page.getByTestId('package-sample-medium').check();
    await page.getByTestId('org-submit').click();

    await expect(page).toHaveURL(/\/todo$/);
    await page.getByTestId('nav-status').click(); // REQ-005 design T7: Todo is the landing page
    await expect(page).toHaveURL(/\/status$/);
    await expect(page.locator('h1')).toContainText(name);
    await expect(page.getByTestId('trial-days-left')).toHaveText('90');
    await expect(page.getByTestId('next-package')).toHaveText('Sample Medium');
  });

  test('second organisation has no trial and its package starts at once', { tag: '@AC-13' }, async ({ page }) => {
    const account = await api.signUp('ac13');
    const first = await api.createOrg(account, unique('First Co'));
    expect(first.trialGranted).toBe(true);

    await logIn(page, account.email);
    await chooseOrg(page, first.name);
    await page.goto('/organizations/new');
    await expect(page.getByTestId('package-sample-large')).toBeVisible();
    // BR-19: no payment details at any step.
    await expect(page.locator('input[autocomplete^="cc-"], input[name*="card" i], input[name*="iban" i]')).toHaveCount(0);
    await page.getByTestId('org-name').fill(unique('Second Co'));
    await page.getByTestId('org-code').fill('SEC');
    await page.getByTestId('package-sample-large').check();
    await page.getByTestId('org-submit').click();

    await expect(page).toHaveURL(/\/todo$/);
    await page.getByTestId('nav-status').click(); // REQ-005 design T7: Todo is the landing page
    await expect(page).toHaveURL(/\/status$/);
    await expect(page.getByTestId('no-trial')).toHaveText('องค์กรนี้ไม่มี Trial');
    await expect(page.getByTestId('current-package')).toHaveText('Sample Large');
  });

  test('the same name and code pair is rejected; another code or case is allowed; ends trimmed', { tag: '@AC-14' }, async ({ page }) => {
    const account = await api.signUp('ac14');
    const name = unique('ABC Co');
    await api.createOrg(account, name, 'sample-small', 'ABC');

    await logIn(page, account.email);
    await expect(page).toHaveURL(/\/organizations\/choose$/); // wait until the session is stored before navigating
    const create = async (orgName: string, code = 'ABC') => {
      await page.goto('/organizations/new');
      await page.getByTestId('org-name').fill(orgName);
      await page.getByTestId('org-code').fill(code);
      await page.getByTestId('package-sample-small').check();
      await page.getByTestId('org-submit').click();
    };

    await create(name);
    await expect(page.getByTestId('form-error')).toHaveText('ชื่อองค์กรกับรหัสคู่นี้ถูกใช้แล้ว');

    await create(`  ${name} `, 'abc'); // SA decision S2: ends are trimmed; the code is stored in capitals
    await expect(page.getByTestId('form-error')).toHaveText('ชื่อองค์กรกับรหัสคู่นี้ถูกใช้แล้ว');

    await create(name, 'ABCD'); // REQ-001 v5 BR-14: the same name with another code is allowed
    await expect(page).toHaveURL(/\/todo$/);

    await create(name.toLowerCase());
    await expect(page).toHaveURL(/\/todo$/);
    await page.getByTestId('nav-status').click(); // REQ-005 design T7: Todo is the landing page
    await expect(page).toHaveURL(/\/status$/);
    await expect(page.locator('h1')).toContainText(name.toLowerCase());
  });

  test('data of another organisation cannot be read', { tag: '@AC-15' }, async () => {
    const accountA = await api.signUp('ac15a');
    const accountB = await api.signUp('ac15b');
    const orgA = await api.createOrg(accountA, unique('Iso A'));
    const orgB = await api.createOrg(accountB, unique('Iso B'));

    const direct = await api.call('GET', `/organizations/${orgA.id}`, undefined, orgB.token);
    expect(direct.status).toBe(403);
    expect(JSON.stringify(direct.body)).not.toContain(orgA.name);

    const choose = await api.call('POST', '/session/organization', { organizationId: orgA.id }, accountB.token);
    expect(choose.status).toBe(403);

    const own = await api.call('GET', `/organizations/${orgB.id}`, undefined, orgB.token);
    expect(own.status).toBe(200);
  });

  test('trial status shows days left and the package for day 91', { tag: '@AC-16' }, async ({ page }) => {
    const account = await api.signUp('ac16');
    const org = await api.createOrg(account, unique('Ten Days Co'), 'sample-medium');
    // The days left are counted in the browser, so move the browser clock 10 days ahead.
    await page.clock.setFixedTime(new Date(Date.now() + 10 * 24 * 60 * 60 * 1000));

    await logIn(page, account.email);
    await chooseOrg(page, org.name);
    await openStatus(page);
    await expect(page.getByTestId('trial-days-left')).toHaveText('80');
    await expect(page.getByTestId('next-package')).toHaveText('Sample Medium');
  });

  test('changing package during trial keeps the trial and moves the start to day 91', { tag: '@AC-17' }, async ({ page }) => {
    const account = await api.signUp('ac17');
    const org = await api.createOrg(account, unique('Change Co'), 'sample-small');
    await logIn(page, account.email);
    await chooseOrg(page, org.name);
    await openStatus(page);

    const daysBefore = await page.getByTestId('trial-days-left').textContent();
    const endBefore = await page.getByTestId('trial-ends').textContent();
    await page.getByTestId('change-package').selectOption('sample-large');
    await page.getByTestId('change-package-submit').click();

    await expect(page.getByTestId('next-package')).toHaveText('Sample Large');
    await expect(page.getByTestId('trial-days-left')).toHaveText(daysBefore!);
    await expect(page.getByTestId('trial-ends')).toHaveText(endBefore!);
  });

  test('sign-up, login and organisation screens switch between Thai and English', { tag: '@AC-18' }, async ({ page }) => {
    const account = await api.signUp('ac18');
    const org = await api.createOrg(account, unique('Lang Co'));

    await page.goto('/signup');
    await pick(page, page.getByTestId('lang-select'), 'English');
    await expect(page.locator('h1')).toHaveText('Create an account');
    await expect(page.getByTestId('rule-minLength')).toContainText('At least 8 characters');
    await page.getByTestId('signup-submit').click();
    await expect(page.getByTestId('error-name')).toHaveText('This field is required');

    await page.goto('/login');
    await expect(page.locator('h1')).toHaveText('Log in');
    await page.getByTestId('login-email').fill(account.email);
    await page.getByTestId('login-password').fill('Wrong123!');
    await page.getByTestId('login-submit').click();
    await expect(page.getByTestId('login-error')).toHaveText('Login failed. The email or password is incorrect.');

    await page.getByTestId('login-password').fill(PASSWORD);
    await page.getByTestId('login-submit').click();
    await expect(page.locator('h1')).toHaveText('Choose an organisation');
    await page.goto('/organizations/new');
    await expect(page.locator('h1')).toHaveText('Create an organisation');

    await pick(page, page.getByTestId('lang-select'), 'ไทย');
    await expect(page.locator('h1')).toHaveText('สร้างองค์กร');
    expect(org.name).toBeTruthy();
  });

  test('the organisation code is 3 to 5 English letters, stored in capitals', { tag: '@AC-19' }, async ({ page }) => {
    const account = await api.signUp('ac19');
    await logIn(page, account.email);
    await page.getByTestId('create-org').click();
    const name = unique('Code Co');
    await page.getByTestId('org-name').fill(name);
    await page.getByTestId('package-sample-small').check();
    for (const bad of ['ab1', 'AB']) {
      await page.getByTestId('org-code').fill(bad);
      await page.getByTestId('org-submit').click();
      await expect(page.getByTestId('error-code')).toHaveText('รหัสองค์กรต้องเป็นตัวอักษรภาษาอังกฤษ 3–5 ตัว');
    }
    // The field holds at most 5 characters (maxlength), so "ABCDEF" cannot be typed; the API refuses it too (db test).
    await page.getByTestId('org-code').fill('abc');
    await page.getByTestId('org-submit').click();
    await expect(page).toHaveURL(/\/todo$/);
    const res = await api.call('GET', '/me/organizations', undefined, account.token);
    expect(res.status).toBe(200);
  });
});
