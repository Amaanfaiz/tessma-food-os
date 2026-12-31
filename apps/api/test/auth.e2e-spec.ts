import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { hashSessionToken } from '../src/auth/session-token.js';
import { MAX_FAILURES } from '../src/auth/login-throttle.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.js';
import { createStaff, createTenant, deleteTenant, signIn, type TestStaff } from './fixtures.js';

describe('staff sign-in and sessions (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let tenantId: string;
  let admin: TestStaff;

  const http = () => request(app.getHttpServer());
  const me = (token?: string) => {
    const req = http().get('/v1/auth/me');
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };
  const INVALID = { error: { code: 'invalid_credentials', message: 'Email or password is incorrect.' } };
  const UNAUTHENTICATED = { error: { code: 'unauthenticated', message: 'Sign in to continue.' } };

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    tenantId = (await createTenant(prisma, 'auth', [])).tenant.id;
    admin = await createStaff(prisma, tenantId, 'admin');
  });

  afterAll(async () => {
    if (tenantId) await deleteTenant(prisma, tenantId);
    await app.close();
  });

  it('signs in and returns a 12-hour session without secrets', async () => {
    const before = Date.now();
    const res = await http().post('/v1/auth/sign-in').send({ email: admin.email, password: admin.password }).expect(200);
    const { token, expiresAt, user } = res.body.data;
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(new Date(expiresAt).getTime() - before).toBeGreaterThan(11.9 * 3_600_000);
    expect(user).toEqual({ id: admin.id, name: 'Test admin', email: admin.email, role: 'admin', mustChangePassword: false });
    expect(JSON.stringify(res.body)).not.toContain('scrypt');

    // Only the hash of the token is stored.
    const stored = await prisma.staffSession.findMany({ where: { userId: admin.id } });
    expect(stored.some((s) => s.tokenHash === hashSessionToken(token))).toBe(true);
    expect(stored.some((s) => s.tokenHash === token)).toBe(false);

    const audit = await prisma.auditEvent.findFirst({ where: { tenantId, actorUserId: admin.id, action: 'auth.sign_in' } });
    expect(audit).not.toBeNull();
  });

  it('accepts the email in any case and with spaces', async () => {
    await http().post('/v1/auth/sign-in').send({ email: `  ${admin.email.toUpperCase()} `, password: admin.password }).expect(200);
  });

  it('gives the same answer for a wrong password, an unknown email and a deactivated account', async () => {
    const wrong = await http().post('/v1/auth/sign-in').send({ email: admin.email, password: 'wrong password!' }).expect(401);
    const unknown = await http().post('/v1/auth/sign-in').send({ email: 'nobody@example.test', password: 'whatever123' }).expect(401);
    const inactive = await createStaff(prisma, tenantId, 'kitchen');
    await prisma.staffUser.update({ where: { id: inactive.id }, data: { isActive: false } });
    const off = await http().post('/v1/auth/sign-in').send({ email: inactive.email, password: inactive.password }).expect(401);
    expect(wrong.body).toEqual(INVALID);
    expect(unknown.body).toEqual(INVALID);
    expect(off.body).toEqual(INVALID);
  });

  it('400 validation_failed for a missing password or a malformed email', async () => {
    const res = await http().post('/v1/auth/sign-in').send({ email: 'not-an-email' }).expect(400);
    expect(res.body.error.code).toBe('validation_failed');
    expect(res.body.error.details.map((d: { path: string }) => d.path).sort()).toEqual(['email', 'password']);
  });

  it(`blocks an email after ${MAX_FAILURES} failures, even with the right password`, async () => {
    const victim = await createStaff(prisma, tenantId, 'kitchen');
    for (let i = 0; i < MAX_FAILURES; i++) {
      await http().post('/v1/auth/sign-in').send({ email: victim.email, password: `guess-${i}` }).expect(401);
    }
    const res = await http().post('/v1/auth/sign-in').send({ email: victim.email, password: victim.password }).expect(429);
    expect(res.body.error.code).toBe('too_many_attempts');
    // Other accounts are unaffected.
    await http().post('/v1/auth/sign-in').send({ email: admin.email, password: admin.password }).expect(200);
  });

  describe('GET /v1/auth/me', () => {
    it('returns the user and their organisation', async () => {
      const token = await signIn(app, admin);
      const res = await me(token).expect(200);
      expect(res.body.data.user).toMatchObject({ id: admin.id, role: 'admin' });
      expect(res.body.data.tenant.id).toBe(tenantId);
    });

    it('401 without a token, with a malformed one and with an unknown one', async () => {
      expect((await me().expect(401)).body).toEqual(UNAUTHENTICATED);
      expect((await me('abc').expect(401)).body).toEqual(UNAUTHENTICATED);
      expect((await me('A'.repeat(43)).expect(401)).body).toEqual(UNAUTHENTICATED);
      await http().get('/v1/auth/me').set('Authorization', 'Basic dXNlcjpwYXNz').expect(401);
    });

    it('401 once the session has expired', async () => {
      const token = await signIn(app, admin);
      await prisma.staffSession.update({ where: { tokenHash: hashSessionToken(token) }, data: { expiresAt: new Date(Date.now() - 1000) } });
      await me(token).expect(401);
    });

    it('401 after sign-out, and other sessions keep working', async () => {
      const token = await signIn(app, admin);
      const other = await signIn(app, admin);
      await http().post('/v1/auth/sign-out').set('Authorization', `Bearer ${token}`).expect(204);
      await me(token).expect(401);
      await me(other).expect(200);
      expect(await prisma.staffSession.count({ where: { tokenHash: hashSessionToken(token) } })).toBe(0);
    });

    it('401 for an existing session once the account is deactivated', async () => {
      const kitchen = await createStaff(prisma, tenantId, 'kitchen');
      const token = await signIn(app, kitchen);
      await me(token).expect(200);
      await prisma.staffUser.update({ where: { id: kitchen.id }, data: { isActive: false } });
      await me(token).expect(401);
    });
  });

  it('health stays public', async () => {
    await http().get('/health').expect(200);
  });
});
