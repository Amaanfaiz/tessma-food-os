import { hashPassword, verifyPassword } from './password.js';

describe('password hashing', () => {
  it('verifies the right password and rejects a wrong one', async () => {
    const hash = await hashPassword('correct horse battery');
    expect(await verifyPassword('correct horse battery', hash)).toBe(true);
    expect(await verifyPassword('correct horse batterY', hash)).toBe(false);
  });

  it('never stores the password and salts every hash', async () => {
    const a = await hashPassword('same password 123');
    const b = await hashPassword('same password 123');
    expect(a).not.toContain('same password');
    expect(a).not.toBe(b);
    expect(a).toMatch(/^scrypt\$15\$8\$3\$/);
  });

  it('treats malformed stored hashes as no match', async () => {
    for (const bad of ['', 'plain', 'scrypt$15$8$3$$', 'bcrypt$1$2$3$a$b', 'scrypt$99$8$3$YQ==$YQ==']) {
      expect(await verifyPassword('anything long', bad)).toBe(false);
    }
  });
});
