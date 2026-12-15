import { Injectable } from '@nestjs/common';

/** The current time, injectable so tests can choose it. */
@Injectable()
export class Clock {
  now(): Date {
    return new Date();
  }
}
