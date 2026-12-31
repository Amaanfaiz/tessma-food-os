import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

interface Intent {
  id: string;
  object: 'payment_intent';
  status: string;
  client_secret: string;
  last_payment_error: { code: string } | null;
  [field: string]: unknown;
}

/**
 * The few parts of Stripe that we use, on this computer: no network, no keys, no money. The card's token says what happens:
 * ctoken_ok…, ctoken_decline…, ctoken_bank… (the bank asks the customer first; `answer` is their answer).
 */
export class FakeStripe {
  readonly intents = new Map<string, Intent>();
  readonly refunds: Record<string, string>[] = [];
  /** Everything we sent, to check that no personal details are in it. */
  readonly sent: string[] = [];
  /** Do the work, but lose the answer: the next call to a path that ends like this. */
  loseAnswerOf: string | null = null;
  /** Answer 500 to every call to a path that ends like this. */
  broken: string | null = null;
  private readonly replies = new Map<string, { code: number; body: unknown }>();
  private server!: Server;

  async start(): Promise<{ host: string; port: number; protocol: 'http' }> {
    this.server = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => chunks.push(c));
      req.on('end', () => {
        const text = Buffer.concat(chunks).toString();
        const path = (req.url ?? '').split('?')[0];
        this.sent.push(decodeURIComponent(text));
        if (this.broken && path.endsWith(this.broken)) return void res.writeHead(500, { 'stripe-should-retry': 'false' }).end('{"error":{"type":"api_error"}}');
        const key = req.headers['idempotency-key'] as string | undefined;
        const reply = (key && this.replies.get(key)) || this.handle(req.method ?? '', path, Object.fromEntries(new URLSearchParams(text)));
        if (key) this.replies.set(key, structuredClone(reply));
        if (this.loseAnswerOf && path.endsWith(this.loseAnswerOf)) {
          this.loseAnswerOf = null;
          return void res.writeHead(500, { 'stripe-should-retry': 'false' }).end('{"error":{"type":"api_error"}}');
        }
        res.writeHead(reply.code, { 'content-type': 'application/json' }).end(JSON.stringify(reply.body));
      });
    });
    await new Promise<void>((done) => this.server.listen(0, '127.0.0.1', done));
    return { host: '127.0.0.1', port: (this.server.address() as AddressInfo).port, protocol: 'http' };
  }

  stop(): Promise<void> {
    this.server.closeAllConnections();
    return new Promise((done) => this.server.close(() => done()));
  }

  /** The customer answers their bank. */
  answer(id: string, approve: boolean): void {
    const intent = this.intents.get(id)!;
    intent.status = approve ? 'requires_capture' : 'requires_payment_method';
    if (!approve) intent.last_payment_error = { code: 'payment_intent_authentication_failure' };
  }

  private handle(method: string, path: string, body: Record<string, string>): { code: number; body: unknown } {
    const wrong = (type: string, code: string, status = 400) => ({ code: status, body: { error: { type, code, message: code } } });
    if (path === '/v1/refunds') {
      this.refunds.push(body);
      return { code: 200, body: { id: `re_${this.refunds.length}`, object: 'refund', status: 'succeeded' } };
    }
    const [, , , id, action] = path.split('/');
    if (!id) {
      const made = `pi_${randomUUID().replaceAll('-', '')}`;
      const intent: Intent = { ...body, id: made, object: 'payment_intent', status: 'requires_payment_method', client_secret: `${made}_secret_x`, last_payment_error: null };
      this.intents.set(made, intent);
      return { code: 200, body: intent };
    }
    const intent = this.intents.get(id);
    if (!intent) return wrong('invalid_request_error', 'resource_missing', 404);
    if (method === 'GET') return { code: 200, body: intent };
    const allowed: Record<string, string[]> = {
      confirm: ['requires_payment_method'],
      capture: ['requires_capture'],
      cancel: ['requires_payment_method', 'requires_action', 'requires_capture'],
    };
    if (!allowed[action]?.includes(intent.status)) return wrong('invalid_request_error', 'payment_intent_unexpected_state');
    if (action === 'capture') intent.status = 'succeeded';
    if (action === 'cancel') intent.status = 'canceled';
    if (action === 'confirm') {
      const token = body.confirmation_token;
      if (token.startsWith('ctoken_decline')) {
        intent.last_payment_error = { code: 'card_declined' };
        return wrong('card_error', 'card_declined', 402);
      }
      intent.status = token.startsWith('ctoken_bank') ? 'requires_action' : 'requires_capture';
    }
    return { code: 200, body: intent };
  }
}
