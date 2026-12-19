// ============================================================================
// Runnable Scenario Covering All 13 Implemented GoF Design Patterns
// Run via: npm run demo
// ============================================================================

import { SmartHomeFacade } from '../domain/SmartHomeFacade';
import { DEMO_PASSWORD } from '../domain/proxy/ProfileSwitchProxy';
import { BrandBPlugAdapter } from '../domain/adapters/DeviceAdapters';

function check(result: unknown, message: string) {
  if (!result) throw new Error(message);
}

function printHeader(step: number, pattern: string, category: string): void {
  console.log(`\n----------------------------------------------------------------`);
  console.log(`[${step}/13] ${pattern} (${category})`);
  console.log(`----------------------------------------------------------------`);
}

function runAllPatternsDemo(): void {
  console.log('================================================================');
  console.log(' SMART HOME AUTOMATION & ENERGY MANAGEMENT — GoF PATTERNS DEMO  ');
  console.log('================================================================');

  printHeader(1, 'Facade Pattern', 'Structural');
  const hub = SmartHomeFacade.getInstance();
  console.log(`Active Household: ${hub.getActiveHousehold().name}`);
  console.log(`Initial Total Live Power: ${hub.getTotalLiveWatts()}W`);

  check(hub.getTotalLiveWatts() === 3211, 'Initial home power');

  printHeader(2, 'Abstract Factory Pattern', 'Creational');
  const brandBPlug = hub.registerDevice({
    name: 'Gaming Console Plug',
    brand: 'BrandB (Xiaomi)',
    category: 'Plug',
    roomId: 'room-living',
    loadWatts: 180,
  });
  console.log(`Created via BrandBDeviceFactory -> ${brandBPlug.getName()} [${brandBPlug.brand}]`);

  check(brandBPlug instanceof BrandBPlugAdapter && brandBPlug.getLoadWatts() === 180, 'Xiaomi plug');

  printHeader(3, 'Adapter Pattern', 'Structural');
  // Master Bedroom AC uses BrandBVendorThermostat (internal Fahrenheit) adapted to Celsius
  const adaptResult = hub.adjustThermostatTemp('dev-t2', 20);
  console.log(`Adapted Celsius -> Vendor Fahrenheit: ${adaptResult}`);

  check(adaptResult.includes('68°F'), 'Celsius conversion');

  printHeader(4, 'Composite Pattern', 'Structural');
  console.log(`Ground Floor Power BEFORE off: ${hub.findGroupById('floor-ground')?.getPowerUsage()}W`);
  console.log(hub.setComponentPower('floor-ground', false));
  console.log(`Ground Floor Power AFTER off:  ${hub.findGroupById('floor-ground')?.getPowerUsage()}W`);

  check(hub.findGroupById('floor-ground')?.getPowerUsage() === 0, 'Floor shutdown');

  printHeader(5, 'Command Pattern (Scenes, History & Undo)', 'Behavioral');
  console.log(`Undo previous floor action -> ${hub.undoLastCommand()}`);
  check(hub.findGroupById('floor-ground')?.getPowerUsage() === 2203, 'Undo floor shutdown');
  const movie = hub.activateScene('scene-movie');
  console.log(`Execute Macro Scene        -> ${movie}`);
  console.log(`Execution History Entries  -> ${hub.getExecutionHistory().length} recorded`);

  check(movie.includes('6 actions') && hub.getExecutionHistory().length === 4, 'Movie scene and history');

  printHeader(6, 'Protection Proxy Pattern', 'Structural');
  hub.switchActiveUser('user-guest'); // Ali (Guest) only allowed in Living Room
  console.log(`Active User: ${hub.getActiveUser().name} [${hub.getActiveUser().role}]`);
  const allowed = hub.setComponentPower('dev-l1', true);
  console.log(`Guest controls Living Room (Allowed):  ${allowed}`);
  const denied = hub.setComponentPower('dev-l4', false);
  console.log(`Guest controls Master Bedroom (Blocked): ${denied}`);
  check(allowed.includes('turned ON') && denied.includes('Access Denied'), 'Guest room limits');

  check(!hub.switchActiveUser('user-owner') && !hub.switchActiveUser('user-owner', 'wrong')
    && !hub.switchActiveUser('user-member') && !hub.switchHousehold('home-2')
    && hub.getActiveUser().id === 'user-guest', 'Guest must stay Guest');
  console.log('Missing or wrong password -> still Ali (Guest)');
  check(hub.switchActiveUser('user-owner', DEMO_PASSWORD) && hub.getActiveUser().role === 'Owner', 'Owner switch');
  console.log('Correct demo password -> Omar (Owner)');

  printHeader(7, 'State Pattern', 'Behavioral');
  console.log(hub.setDeviceConnectionState('dev-l3', 'Offline'));
  const blocked = hub.setComponentPower('dev-l3', true);
  console.log(`Attempt control while Offline -> ${blocked}`);
  console.log(hub.setDeviceConnectionState('dev-l3', 'Online'));

  check(blocked.includes('Offline') && hub.findDeviceById('dev-l3')?.getStatusName() === 'Online', 'Offline block and reconnect');

  printHeader(8, 'Builder Pattern', 'Creational');
  const rule = hub.createAutomationRule({
    name: 'Turn On Kitchen Light at 18:30',
    scheduleTime: '18:30',
    targetComponentId: 'dev-l3',
    actionType: 'TURN_ON',
  });
  console.log(`Built Rule: "${rule.name}" -> Trigger: ${rule.getTriggerDescription()}`);
  const clock = hub.simulateScheduledTime('18:30');
  console.log(clock);

  check(clock.includes('Executed 1 ') && hub.findDeviceById('dev-l3')?.isOn(), 'Scheduled kitchen light');

  printHeader(9, 'Observer Pattern', 'Behavioral');
  // Living Room AC is turned OFF first, then sensor rises to 32°C -> triggers Auto-Cool rule!
  hub.setComponentPower('dev-t1', false);
  console.log(`Living Room AC isOn before sensor event: ${hub.findDeviceById('dev-t1')?.isOn()}`);
  check(hub.findDeviceById('dev-t1')?.isOn() === false, 'AC should start off');
  console.log(hub.updateSensorReading('dev-s1', 32));
  console.log(`Living Room AC isOn after sensor event:  ${hub.findDeviceById('dev-t1')?.isOn()}`);

  check(hub.findDeviceById('dev-t1')?.isOn(), 'Automatic cooling');

  printHeader(10, 'Chain of Responsibility Pattern', 'Behavioral');
  // Smoke sensor jumps to 65% -> classified as HIGH urgency -> CriticalAlertHandler + safety plug shutoff
  hub.updateSensorReading('dev-s2', 65);
  const latestAlert = hub.getAlerts()[0];
  console.log(
    `Latest Alert: [${latestAlert.urgency}] "${latestAlert.title}" handled by ${latestAlert.handledBy} -> ${latestAlert.routedTo}`
  );

  check(latestAlert.urgency === 'HIGH' && latestAlert.handledBy === 'CriticalAlertHandler' && !hub.getAllDevices().some(d => d.category === 'Plug' && d.isOn()), 'Smoke cutoff');

  printHeader(11, 'Strategy Pattern', 'Behavioral');
  console.log(hub.switchEnergyPolicy('Eco'));
  for (const row of hub.getEnergyComparison()) {
    console.log(
      `  • ${row.policy.padEnd(7)} | ${row.dailyKwh.toFixed(2)} kWh/day | $${row.dailyCostUsd.toFixed(2)}/day | Savings: ${row.savingsPercent}% ${row.isActive ? '<-- ACTIVE' : ''}`
    );
  }

  console.log('\n================================================================');
  check(hub.getEnergyComparison().some(row => row.isActive && row.policy === 'Eco' && row.dailyKwh.toFixed(2) === '21.05'), 'Eco estimate');

  printHeader(12, 'Singleton Pattern', 'Creational');
  if (SmartHomeFacade.getInstance() !== hub) throw new Error('The hub must be shared.');
  console.log('Repeated requests returned the same hub.');

  printHeader(13, 'Prototype Pattern', 'Creational');
  const plugCopy = hub.duplicateDevice(brandBPlug.getId(), 'Second console', 'room-master');
  const sceneCopy = hub.duplicateScene('scene-movie', 'Home cinema');
  const ruleCopy = hub.duplicateAutomationRule(rule.id, 'Late kitchen light', { scheduleTime: '21:00' });
  if (plugCopy.getId() === brandBPlug.getId() || sceneCopy.id === 'scene-movie' ||
      ruleCopy.id === rule.id || ruleCopy.actionCommand === rule.actionCommand ||
      ruleCopy.enabled || ruleCopy.scheduleTime !== '21:00' || rule.scheduleTime !== '18:30') {
    throw new Error('Copies must have independent settings and identities.');
  }
  console.log(plugCopy.getName(), sceneCopy.sceneName, ruleCopy.getTriggerDescription());

  console.log(' ALL 13 GoF DESIGN PATTERNS VERIFIED SUCCESSFULLY!              ');
  console.log('================================================================\n');
}

runAllPatternsDemo();
