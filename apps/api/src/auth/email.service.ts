import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class EmailService {
  constructor(private readonly config: ConfigService) {}

  async sendOneTimeToken(
    email: string,
    token: string,
    purpose: 'Verify your Pocketwise email' | 'Reset your Pocketwise password',
  ) {
    const apiKey = this.config.get<string>('RESEND_API_KEY');
    const from = this.config.get<string>('EMAIL_FROM');
    if (!apiKey || !from) return false;

    let response: Response;
    try {
      response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [email],
          subject: purpose,
          text: `${purpose}\n\nUse this single-use token in the Pocketwise app:\n${token}\n\nIf you did not request this, ignore this email.`,
        }),
        signal: AbortSignal.timeout(8_000),
      });
    } catch {
      throw new ServiceUnavailableException(
        'Email delivery is temporarily unavailable.',
      );
    }

    if (!response.ok) {
      throw new ServiceUnavailableException(
        'Email delivery is temporarily unavailable.',
      );
    }
    return true;
  }
}
