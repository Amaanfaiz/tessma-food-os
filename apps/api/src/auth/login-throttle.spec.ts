import { LoginThrottle, MAX_FAILURES, WINDOW_MS } from './login-throttle.js';

describe('LoginThrottle', () => {
  let time: number;
  let throttle: LoginThrottle;
  beforeEach(() => {
    time = 1_000_000;
    throttle = new LoginThrottle(() => time);
  });
  const fail = (n: number, key = 'a@example.test') => {
    for (let i = 0; i < n; i++) throttle.recordFailure(key);
  };

  it(`allows ${MAX_FAILURES - 1} failures, blocks after ${MAX_FAILURES}`, () => {
    fail(MAX_FAILURES - 1);
    expect(throttle.retryAfterMs('a@example.test')).toBe(0);
    fail(1);
    expect(throttle.retryAfterMs('a@example.test')).toBe(WINDOW_MS);
  });

  it('unblocks when the window ends', () => {
    fail(MAX_FAILURES);
    time += WINDOW_MS - 1;
    expect(throttle.retryAfterMs('a@example.test')).toBe(1);
    time += 1;
    expect(throttle.retryAfterMs('a@example.test')).toBe(0);
  });

  it('counts each email separately and resets on success', () => {
    fail(MAX_FAILURES);
    expect(throttle.retryAfterMs('b@example.test')).toBe(0);
    fail(MAX_FAILURES - 1, 'b@example.test');
    throttle.recordSuccess('b@example.test');
    fail(1, 'b@example.test');
    expect(throttle.retryAfterMs('b@example.test')).toBe(0);
  });
});
