import { DEMO_PASSWORD } from '../domain/proxy/ProfileSwitchProxy';
import type { IThermostatDevice } from '../domain/composite/IDeviceComponent';
// Run with node_modules/.bin/tsx src/scenarios/catalogChecks.ts
import { SmartHomeFacade } from '../domain/SmartHomeFacade';
import { productFor } from '../domain/Catalog';

function check(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}
const hub = SmartHomeFacade.getInstance();
for (const home of hub.getHouseholds()) {
  if (!hub.switchHousehold(home.id, DEMO_PASSWORD)) throw new Error("Switch failed");
  const owner = hub.getActiveUser();
  for (const role of ['Member', 'Guest'] as const) {
    hub.updateUserRole(owner.id, role);
    check(owner.role === 'Owner', 'Cannot demote the last owner');
  }
  const successor = home.users[1];
  hub.updateUserRole(successor.id, 'Owner');
  hub.updateUserRole(owner.id, 'Member');
  check(
    owner.role === 'Member' && successor.role === 'Owner',
    'Ownership transfer failed',
  );
  if (!hub.switchActiveUser(successor.id, DEMO_PASSWORD)) throw new Error("Switch failed");
  hub.updateUserRole(successor.id, 'Guest');
  check(successor.role === 'Owner', 'A successor must also be protected');
}
if (!hub.switchHousehold('home-1', DEMO_PASSWORD)) throw new Error("Switch failed");
const floor = hub.createFloor('Upstairs');
check(floor, 'Cannot create floor');
const room = hub.createRoom(floor.getId(), 'Office');
check(room, 'Cannot create room');
const brand = hub.addBrand('Studio');
check(brand && !hub.addBrand(' studio '), 'Brand uniqueness failed');
for (const base of hub.getDeviceTypes().slice()) {
  const product = hub.addDeviceType('Custom ' + base.name, base);
  check(product, 'Cannot create type');
  const d = hub.registerDevice({
    roomId: room.getId(),
    name: product.name,
    brand: brand.name,
    category: product.category,
    product,
    sensorKind: product.sensorKind,
  });
  check(
    d.brand === brand.name &&
      productFor(d) === product &&
      room.getDevices().includes(d),
    'Device details lost',
  );
}
for (const scene of ['scene-goodnight', 'scene-away']) {
  hub.activateScene(scene);
  check(
    hub.findDeviceById('dev-fridge')?.isOn(),
    'Scene turned off the refrigerator',
  );
}
hub.switchEnergyPolicy('Away');
check(
  hub.findDeviceById('dev-fridge')?.isOn(),
  'Away policy turned off the refrigerator',
);
console.log('Ownership, catalog, places and refrigerator checks passed.');

// Cover both vendor units, including the Fahrenheit conversion at each endpoint.
for (const id of ['dev-t1', 'dev-t2']) {
  const ac = hub.findDeviceById(id) as IThermostatDevice;
  hub.setComponentPower(id, true);
  let previous = Infinity;
  for (let temperature = 16; temperature <= 45; temperature++) {
    hub.adjustThermostatTemp(id, temperature);
    check(ac.getTemperatureCelsius() === temperature, 'AC target mismatch');
    const watts = ac.getPowerUsage();
    check(temperature <= 37 ? watts < previous : watts > previous, 'Unexpected AC power curve');
    previous = watts;
  }
  hub.adjustThermostatTemp(id, 46);
  check(ac.getTemperatureCelsius() === 45, 'AC exceeded maximum');
  hub.adjustThermostatTemp(id, 15);
  check(ac.getTemperatureCelsius() === 16, 'AC below minimum');
}

const scene = hub.createCustomScene('Reading time', '', [
  { componentId: 'dev-t1', celsius: 37 },
  { componentId: 'dev-l1', brightness: 35 },
]);
const initialWatts = hub.getTotalLiveWatts();
hub.activateScene(scene.id);
check(hub.getTotalLiveWatts() !== initialWatts, 'Custom scene did not apply');
hub.activateScene(scene.id);
hub.undoLastCommand();
hub.undoLastCommand();
check(hub.getTotalLiveWatts() === initialWatts, 'Scene undo lost the original settings');
console.log('AC limits, power curves and multi-action scene undo passed.');
