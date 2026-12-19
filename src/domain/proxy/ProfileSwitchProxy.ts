import type { UserAccount } from './DeviceAccessProxy';

// Classroom simulation only. This shared value ships with the browser app.
export const DEMO_PASSWORD = 'Sakan42';

export interface ProfileSwitch {
  switchTo(target: UserAccount, password?: string): boolean;
}

export class ProfileSwitchProxy implements ProfileSwitch {
  constructor(private readonly realSwitch: ProfileSwitch) {}

  switchTo(target: UserAccount, password?: string): boolean {
    if (target.role !== 'Guest' && password !== DEMO_PASSWORD) return false;
    return this.realSwitch.switchTo(target);
  }
}
