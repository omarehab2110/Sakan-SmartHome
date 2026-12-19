import { DEMO_PASSWORD } from '../domain/proxy/ProfileSwitchProxy';
import { SmartHomeFacade } from '../domain/SmartHomeFacade';
import {
  ACTIVE_HOURS,
  ratedWatts,
  type EnergyPolicyName,
} from '../domain/strategy/EnergyStrategy';
import type {
  IThermostatDevice,
  ILightDevice,
} from '../domain/composite/IDeviceComponent';

const hub = SmartHomeFacade.getInstance();
function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message);
}

const settings = () =>
  JSON.stringify(
    hub.getAllDevices().map((d) => [d.getSummary(), d.getPowerUsage()]),
  );
const forecast = () =>
  JSON.stringify(hub.getEnergyComparison().map(({ isActive, ...row }) => row));
const scale = () => hub.getAllDevices().reduce((w, d) => w + ratedWatts(d), 0);
const initial = settings(),
  baseline = forecast(),
  rating = scale();
check(initial === settings(), 'Preview changed the devices');
function apply(policy: EnergyPolicyName) {
  const preview = hub
    .getEnergyComparison()
    .find((row) => row.policy === policy)!;
  hub.switchEnergyPolicy(policy);
  check(hub.getActiveEnergyPolicy() === policy, 'Policy did not change');
  check(
    (hub.getTotalLiveWatts() * ACTIVE_HOURS) / 1000 === preview.dailyKwh,
    'Preview mismatch for ' + policy,
  );
  check(
    hub.getRooms().reduce((w, r) => w + r.getPowerUsage(), 0) ===
      hub.getTotalLiveWatts(),
    'Room total mismatch',
  );
  return settings();
}
const policies = ['Comfort', 'Eco', 'Away'] as const;
const outcomes = new Map<EnergyPolicyName, string>();
for (const from of policies) {
  for (const to of policies) {
    apply(from);
    const after = apply(to);
    check(
      !outcomes.has(to) || after === outcomes.get(to),
      from + ' changed the result of ' + to,
    );
    outcomes.set(to, after);
    check(
      forecast() === baseline,
      'Forecast changed after ' + from + ' to ' + to,
    );
    check(rating === scale(), 'Bar scale changed after ' + to);
    check(hub.findDeviceById('dev-fridge')!.isOn(), 'Refrigerator lost power');
    check(
      hub.getAllDevices().every((d) => d.getPowerUsage() <= ratedWatts(d)),
      'Bar exceeded scale',
    );
  }
}
console.log('All policy pairs passed. Default home daily estimates', baseline);
apply('Comfort');
hub.setComponentPower('dev-tv', false);
hub.adjustThermostatTemp('dev-t1', 37);
hub.adjustLightBrightness('dev-l1', 22);
hub.setDeviceConnectionState('dev-t2', 'Offline');
const manual = forecast();
apply('Away');
apply('Comfort');
apply('Eco');
check(
  !hub.findDeviceById('dev-tv')!.isOn(),
  'Manually disabled TV was restored',
);
check(
  (
    hub.findDeviceById('dev-t1') as IThermostatDevice
  ).getTemperatureCelsius() === 37,
  'Efficient temperature lost',
);
check(
  (hub.findDeviceById('dev-l1') as ILightDevice).getBrightness() === 22,
  'Dim light lost',
);
check(
  hub.findDeviceById('dev-t2')!.getPowerUsage() === 0,
  'Counted offline AC',
);
check(manual === forecast(), 'Manual settings changed after switching');
if (!hub.switchHousehold('home-2', DEMO_PASSWORD)) throw new Error("Switch failed");
apply('Away');
apply('Eco');
if (!hub.switchHousehold('home-1', DEMO_PASSWORD)) throw new Error("Switch failed");
check(forecast() === manual, 'Policy history crossed households');
console.log('Manual settings, offline devices and household isolation passed.');
