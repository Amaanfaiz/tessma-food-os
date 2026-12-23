import { Module } from '@nestjs/common';
import { LoginThrottle } from '../auth/login-throttle.js';
import { CustomerGuard } from './customer.guard.js';
import { CustomerAccountController, CustomerSignInController } from './customers.controller.js';
import { CustomersService } from './customers.service.js';

@Module({
  controllers: [CustomerSignInController, CustomerAccountController],
  // Its own throttle: failed customer sign-ins never block a member of staff with the same email.
  providers: [CustomersService, CustomerGuard, { provide: LoginThrottle, useFactory: () => new LoginThrottle() }],
  exports: [CustomersService],
})
export class CustomersModule {}
