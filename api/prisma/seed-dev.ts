// Local development account: test@test.com, admin of "Test Org" (code TEST).
// Development only: never run against production. It goes through the running API, so the password is
// hashed, the trial starts and row-level security applies exactly as for a real sign-up.
// The password is the e2e test password (e2e/tests/helpers/api.ts). Running it again is safe.
//
//   npm run dev            (in another terminal)
//   npm run db:seed:dev

const API_URL = process.env.API_URL ?? `http://localhost:${process.env.PORT ?? 3100}`;
const ACCOUNT = { name: 'Test Admin', email: 'test@test.com', password: 'Abcd123!', phoneCountry: 'TH', phoneNumber: '0812345678' };
const ORGANIZATION = { name: 'Test Org', code: 'TEST', packageCode: 'sample-small' };

if (process.env.NODE_ENV === 'production') {
  console.error('seed-dev refuses to run with NODE_ENV=production.');
  process.exit(1);
}

async function call(method: string, path: string, body?: unknown, token?: string): Promise<{ status: number; body: any }> {
  const res = await fetch(API_URL + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

async function main() {
  const ready = await fetch(`${API_URL}/ready`).catch(() => null);
  if (!ready?.ok) throw new Error(`API is not running at ${API_URL}. Start it with "npm run dev" first.`);

  let token: string;
  const signUp = await call('POST', '/accounts', { ...ACCOUNT, acceptedPolicy: true });
  if (signUp.status === 201) {
    token = signUp.body.token;
    console.log(`Created account ${ACCOUNT.email}.`);
  } else if (signUp.status === 409) {
    const login = await call('POST', '/session', { email: ACCOUNT.email, password: ACCOUNT.password });
    if (login.status !== 200) throw new Error(`${ACCOUNT.email} exists but logging in failed (${login.status}).`);
    token = login.body.token;
    console.log(`Account ${ACCOUNT.email} already exists.`);
  } else {
    throw new Error(`Sign-up failed (${signUp.status}): ${JSON.stringify(signUp.body)}`);
  }

  const orgs = await call('GET', '/me/organizations', undefined, token);
  if (orgs.body.organizations?.length) {
    console.log(`${ACCOUNT.email} already belongs to an organisation; nothing to create.`);
    return;
  }
  const created = await call('POST', '/organizations', ORGANIZATION, token);
  if (created.status !== 201) throw new Error(`Creating the organisation failed (${created.status}): ${JSON.stringify(created.body)}`);
  console.log(`Created organisation "${ORGANIZATION.name}" (${ORGANIZATION.code}); ${ACCOUNT.email} is its admin.`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
