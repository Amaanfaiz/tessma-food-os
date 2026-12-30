import { expectedTime } from './expected-time.js';

const at = (time: string) => new Date(`2026-12-15T${time}:00.000Z`);
const iso = (time: string) => at(time).toISOString();
const one = (time: string) => ({ from: iso(time), until: iso(time) });
const order = { status: 'preparing' as const, collectionAt: at('18:30'), promisedAt: null, arrival: null, readyAt: null };

describe('when an order should be ready', () => {
  it('keeps the promise until it is missed, then moves in steps, and gives up after half an hour', () => {
    expect(expectedTime(order, at('18:30'))).toEqual({ ...one('18:30'), late: false, was: null });
    expect(expectedTime(order, at('18:31'))).toEqual({ ...one('18:40'), late: false, was: one('18:30') });
    expect(expectedTime(order, at('18:40'))).toMatchObject(one('18:40'));
    expect(expectedTime(order, at('18:41'))).toMatchObject(one('18:50'));
    expect(expectedTime(order, at('19:00'))).toMatchObject({ ...one('19:00'), late: false });
    expect(expectedTime(order, at('19:01'))).toMatchObject({ late: true, was: one('18:30') });
  });

  it('remembers the first promise when staff gave it another time', () => {
    expect(expectedTime({ ...order, collectionAt: at('18:50'), promisedAt: at('18:30') }, at('18:35'))).toEqual({ ...one('18:50'), late: false, was: one('18:30') });
  });

  it('is gone once the order is ready to collect, or cancelled', () => {
    expect(expectedTime({ ...order, status: 'ready' }, at('18:20'))).toBeNull();
    expect(expectedTime({ ...order, status: 'cancelled' }, at('18:20'))).toBeNull();
  });

  it('a delivery arrives as much later as the kitchen was, and does not jump back once it is cooked', () => {
    const arrival = { from: iso('18:45'), until: iso('19:00') };
    const moved = { from: iso('18:55'), until: iso('19:10') };
    expect(expectedTime({ ...order, arrival }, at('18:34'))).toEqual({ ...moved, late: false, was: arrival });
    const ready = { ...order, status: 'out_for_delivery' as const, arrival, readyAt: iso('18:36') };
    expect(expectedTime(ready, at('19:05'))).toEqual({ ...moved, late: false, was: arrival });
    expect(expectedTime(ready, at('19:11'))).toMatchObject({ late: true });
    expect(expectedTime({ ...ready, readyAt: iso('18:20') }, at('18:50'))).toEqual({ ...arrival, late: false, was: null });
  });
});
