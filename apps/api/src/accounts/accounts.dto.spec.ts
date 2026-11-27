import { validateSync } from 'class-validator';
import { CreateAccountDto } from './accounts.dto';

describe('CreateAccountDto SMS scan settings', () => {
  const validAccount = {
    name: 'Main bank',
    type: 'BANK',
    smsScanningEnabled: true,
    smsScanMode: 'SINCE_LAST_SCAN',
  };

  it.each([60, 129600])('accepts a history of %i minutes', (minutes) => {
    const dto = Object.assign(new CreateAccountDto(), {
      ...validAccount,
      smsHistoryMinutes: minutes,
    });

    expect(validateSync(dto)).toHaveLength(0);
  });

  it.each([59, 129601, 60.5])(
    'rejects invalid history %s minutes',
    (minutes) => {
      const dto = Object.assign(new CreateAccountDto(), {
        ...validAccount,
        smsHistoryMinutes: minutes,
      });

      expect(
        validateSync(dto).some(
          (error) => error.property === 'smsHistoryMinutes',
        ),
      ).toBe(true);
    },
  );
});
