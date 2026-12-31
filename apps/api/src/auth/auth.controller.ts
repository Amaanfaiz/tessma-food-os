import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { AuthService, type MeDto } from './auth.service.js';
import type { AuthContext, StaffUserDto } from './auth.types.js';
import { CurrentAuth, Public, TemporaryPasswordOk } from './decorators.js';
import { PASSWORD_MAX, PASSWORD_MIN } from './password.js';

const signInSchema = z.object({
  email: z.string().trim().max(254, 'Email is too long.').pipe(z.email('Enter a valid email address.')),
  // Only a length cap here (stops huge inputs to the hash); strength rules apply when passwords are set.
  password: z.string().min(1, 'Enter your password.').max(PASSWORD_MAX, 'Password is too long.'),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password.').max(PASSWORD_MAX, 'Password is too long.'),
  newPassword: z
    .string()
    .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters.`)
    .max(PASSWORD_MAX, `Use ${PASSWORD_MAX} characters or fewer.`),
});

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** Exchanges email + password for a session token (12 hours). */
  @Public()
  @Post('sign-in')
  @HttpCode(HttpStatus.OK)
  async signIn(
    @Body({ schema: signInSchema }) body: z.infer<typeof signInSchema>,
  ): Promise<{ data: { token: string; expiresAt: string; user: StaffUserDto & { mustChangePassword: boolean } } }> {
    const result = await this.auth.signIn(body.email, body.password);
    return { data: { ...result, expiresAt: result.expiresAt.toISOString() } };
  }

  /** Ends the current session. */
  @ApiBearerAuth()
  @TemporaryPasswordOk()
  @Post('sign-out')
  @HttpCode(HttpStatus.NO_CONTENT)
  async signOut(@CurrentAuth() auth: AuthContext): Promise<void> {
    await this.auth.signOut(auth);
  }

  /** Changes your own password and signs you out everywhere else. */
  @ApiBearerAuth()
  @TemporaryPasswordOk()
  @Post('change-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  async changePassword(
    @CurrentAuth() auth: AuthContext,
    @Body({ schema: changePasswordSchema }) body: z.infer<typeof changePasswordSchema>,
  ): Promise<void> {
    await this.auth.changePassword(auth, body.currentPassword, body.newPassword);
  }

  /** The signed-in member of staff and their organisation. */
  @ApiBearerAuth()
  @TemporaryPasswordOk()
  @Get('me')
  async me(@CurrentAuth() auth: AuthContext): Promise<{ data: MeDto }> {
    return { data: await this.auth.me(auth) };
  }
}
