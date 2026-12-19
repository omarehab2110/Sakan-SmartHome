import { ProfileSwitchProxy } from './proxy/ProfileSwitchProxy';
import { AC, BRIGHTNESS, PLUG_WATTS, inRange } from './DeviceLimits';
import { brands, products, type Brand, type Product } from './Catalog';
// ============================================================================
// GoF Pattern: FACADE (Structural)
// Purpose: Provides a single, simple interface over all Smart Home subsystems
//          (Factories, Adapters, Composite hierarchy, Proxy permissions,
//          Commands/Scenes, Rule Builder, Observer events, Alert Chain, and
//          Energy Strategies) for both the React GUI and CLI demo scenarios.
// ============================================================================

import {
  AutomationEngine,
  AutomationRule,
  AutomationRuleBuilder,
  type ComparisonOperator,
} from './builder/AutomationRuleBuilder';
import {
  AlertMonitor,
  type AlertRecord,
  type AlertUrgency,
} from './chain/AlertChain';
import {
  CommandInvoker,
  SceneMacroCommand,
  SetBrightnessCommand,
  SetTemperatureCommand,
  TurnOffCommand,
  TurnOnCommand,
  type ExecutionRecord,
  type ICommand,
} from './commands/Commands';
import { DeviceGroup } from './composite/DeviceComposite';
import type {
  BrandName,
  DeviceCategory,
  IDeviceComponent,
  ILightDevice,
  ISensorDevice,
  ISmartDevice,
  IThermostatDevice,
  SensorKind,
} from './composite/IDeviceComponent';
import {
  BrandADeviceFactory,
  BrandBDeviceFactory,
  type IDeviceFactory,
} from './factories/DeviceFactories';
import { EventSubject, type IObserver } from './observer/Observer';
import {
  DeviceAccessProxy,
  type Household,
  type UserAccount,
  type UserRole,
} from './proxy/DeviceAccessProxy';
import {
  FaultState,
  OfflineState,
  OnlineState,
  type DeviceStatusName,
} from './states/DeviceState';
import {
  EnergyManager,
  type EnergyPolicyName,
  type PolicyComparisonRow,
} from './strategy/EnergyStrategy';

export type SceneAction =
  | { componentId: string; turnOn: boolean }
  | { componentId: string; brightness: number }
  | { componentId: string; celsius: number };

export interface HouseholdContext {
  household: Household;
  activeUserId: string;
  homeGroup: DeviceGroup; // Composite root (Home -> Floors -> Rooms -> Groups/Devices)
  scenes: SceneMacroCommand[];
  automationEngine: AutomationEngine;
  energyManager: EnergyManager;
  invoker: CommandInvoker;
  alertMonitor: AlertMonitor;
}

export class SmartHomeFacade {
  // Singleton: all providers in this runtime share one hub and its subscriptions.
  private static instance: SmartHomeFacade | undefined;

  public static getInstance(): SmartHomeFacade {
    return (SmartHomeFacade.instance ??= new SmartHomeFacade());
  }

  private nextCopyId = 1;
  private readonly eventBus = new EventSubject();
  private readonly factories = new Map<string, IDeviceFactory>();
  private readonly brandList = [...brands];
  private readonly types = [...products];
  getBrands(): readonly Brand[] {
    return this.brandList;
  }
  getDeviceTypes(): readonly Product[] {
    return this.types;
  }

  addBrand(name: string, logo?: string) {
    name = name.trim();
    if (
      !name ||
      this.brandList.some((b) => b.name.toLowerCase() === name.toLowerCase())
    )
      return null;
    const brand = { name, logo };
    this.brandList.push(brand);
    // Custom brands use the simulator's standard Celsius / percentage controls.
    this.factories.set(name, new BrandADeviceFactory(this.eventBus, name));
    this.notifyUI();
    return brand;
  }

  addDeviceType(name: string, base: Product, photo?: string) {
    name = name.trim();
    if (
      !name ||
      !this.types.includes(base) ||
      this.types.some((t) => t.name.toLowerCase() === name.toLowerCase())
    )
      return null;
    const type = { ...base, name, photo: photo || base.photo };
    this.types.push(type);
    this.notifyUI();
    return type;
  }

  isLastOwner(id: string) {
    const owners = this.getActiveHousehold().users.filter(
      (u) => u.role === 'Owner',
    );
    return owners.length === 1 && owners[0].id === id;
  }
  private nextSceneId = 1;

  private get invoker(): CommandInvoker {
    return this.getCurrentContext().invoker;
  }

  private get alertMonitor(): AlertMonitor {
    return this.getCurrentContext().alertMonitor;
  }

  private homes: HouseholdContext[] = [];
  private activeHomeId = '';
  private uiListeners: Array<() => void> = [];
  private patternTrace: string[] = [];

  private constructor() {
    for (const { name } of this.brandList) {
      this.factories.set(
        name,
        name === 'Xiaomi'
          ? new BrandBDeviceFactory(this.eventBus)
          : new BrandADeviceFactory(this.eventBus, name),
      );
    }

    // Route events only to the active home, including its alert history.
    const engineRouter: IObserver = {
      update: (event) => {
        const ctx = this.getCurrentContext();
        if (!ctx) return;
        ctx.alertMonitor.update(event);
        ctx.automationEngine.update(event);
        this.notifyUI();
      },
    };
    this.eventBus.subscribe(engineRouter);

    this.seedDefaultHomes();
  }

  private householdServices(root: DeviceGroup) {
    const invoker = new CommandInvoker();
    const alertMonitor = new AlertMonitor(() => {
      for (const device of root.getDevices()) {
        if (device.category === 'Plug' && device.isOn()) device.turnOff();
      }
      this.recordTrace('[Chain of Responsibility] Critical alert requested a plug shutoff.');
    });
    return { invoker, alertMonitor, automationEngine: new AutomationEngine(invoker) };
  }

  // ---- UI Subscription Helper ----
  public onChange(listener: () => void): () => void {
    this.uiListeners.push(listener);
    return () => {
      this.uiListeners = this.uiListeners.filter((l) => l !== listener);
    };
  }

  private notifyUI(): void {
    this.uiListeners.forEach((fn) => fn());
  }

  private recordTrace(entry: string): void {
    const time = new Date().toLocaleTimeString();
    this.patternTrace.unshift(`${time} — ${entry}`);
    if (this.patternTrace.length > 40) this.patternTrace.pop();
  }

  public getPatternTrace(): string[] {
    return this.patternTrace;
  }

  // ---- Module 1: Households & Users (PROXY) ----
  public getHouseholds(): Household[] {
    return this.homes.map((h) => h.household);
  }

  public getActiveHousehold(): Household {
    return this.getCurrentContext().household;
  }

  public switchHousehold(householdId: string, password?: string): boolean {
    const home = this.homes.find(h => h.household.id === householdId);
    return !!home && this.selectProfile(home, home.activeUserId, password);
  }

  private selectProfile(home: HouseholdContext, id: string, password?: string): boolean {
    const target = home.household.users.find(user => user.id === id);
    if (!target) return false;
    if (home === this.getCurrentContext() && this.getActiveUser().id === id) return true;

    const change = new ProfileSwitchProxy({
      switchTo: user => {
        this.activeHomeId = home.household.id;
        home.activeUserId = user.id;
        this.recordTrace(`[Proxy] ${user.name} (${user.role}) in ${home.household.name}.`);
        this.notifyUI();
        return true;
      },
    });
    return change.switchTo(target, password);
  }

  public createHousehold(name: string, ownerName: string): Household {
    if (this.getActiveUser().role !== 'Owner') throw new Error('Only owners can create homes.');
    const id = `home-${Date.now()}`;
    const room1 = new DeviceGroup(
      `room-${Date.now()}-1`,
      'Main Living Room',
      'Room',
    );
    const floor1 = new DeviceGroup(
      `floor-${Date.now()}-1`,
      'Ground Floor',
      'Floor',
    );
    floor1.add(room1);

    const homeRoot = new DeviceGroup(id, name, 'Home');
    homeRoot.add(floor1);

    const owner: UserAccount = {
      id: `user-${Date.now()}`,
      name: ownerName,
      role: 'Owner',
      allowedRoomIds: [room1.getId()],
    };

    const ctx: HouseholdContext = {
      household: { id, name, users: [owner] },
      activeUserId: owner.id,
      homeGroup: homeRoot,
      scenes: [],
      ...this.householdServices(homeRoot),
      energyManager: new EnergyManager(),
    };

    // Add one starter light via Abstract Factory
    const starterLight = this.factories
      .get('Philips')!
      .createLight(`dev-${Date.now()}`, 'Main Lamp', room1.getId());
    room1.add(starterLight);

    this.homes.push(ctx);
    this.activeHomeId = id;
    this.recordTrace(
      `[Facade -> Composite] Created new household "${name}" with owner "${ownerName}".`,
    );
    this.notifyUI();
    return ctx.household;
  }

  public getActiveUser(): UserAccount {
    const ctx = this.getCurrentContext();
    return (
      ctx.household.users.find((u) => u.id === ctx.activeUserId) ??
      ctx.household.users[0]
    );
  }

  public switchActiveUser(userId: string, password?: string): boolean {
    return this.selectProfile(this.getCurrentContext(), userId, password);
  }

  public registerUser(
    name: string,
    role: UserRole,
    allowedRoomIds: string[],
  ): string {
    const actor = this.getActiveUser();
    if (actor.role !== 'Owner') {
      return `Only an Owner can register new household users (current role: ${actor.role}).`;
    }
    const ctx = this.getCurrentContext();
    const newUser: UserAccount = {
      id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name,
      role,
      allowedRoomIds,
    };
    ctx.household.users.push(newUser);
    this.recordTrace(
      `[Proxy] Owner registered user "${name}" with role ${role}.`,
    );
    this.notifyUI();
    return `User "${name}" (${role}) added to ${ctx.household.name}.`;
  }

  public updateUserRole(userId: string, newRole: UserRole): string {
    const actor = this.getActiveUser();
    if (actor.role !== 'Owner') {
      return `Only an Owner can change user roles.`;
    }
    const ctx = this.getCurrentContext();
    const target = ctx.household.users.find((u) => u.id === userId);
    if (!target) return 'User not found.';
    if (newRole !== 'Owner' && this.isLastOwner(userId)) {
      return 'Every household needs an owner. Make another resident an owner first.';
    }
    target.role = newRole;
    this.recordTrace(`[Proxy] Updated "${target.name}" role to ${newRole}.`);
    this.notifyUI();
    return `Updated ${target.name} to ${newRole}.`;
  }

  public toggleGuestRoomPermission(userId: string, roomId: string): string {
    const actor = this.getActiveUser();
    if (actor.role !== 'Owner') {
      return `Only an Owner can edit Guest room permissions.`;
    }
    const ctx = this.getCurrentContext();
    const target = ctx.household.users.find((u) => u.id === userId);
    if (!target) return 'User not found.';

    if (target.allowedRoomIds.includes(roomId)) {
      target.allowedRoomIds = target.allowedRoomIds.filter(
        (id) => id !== roomId,
      );
    } else {
      target.allowedRoomIds = [...target.allowedRoomIds, roomId];
    }
    this.recordTrace(
      `[Proxy] Updated Guest room whitelist for "${target.name}".`,
    );
    this.notifyUI();
    return `Updated allowed rooms for ${target.name}.`;
  }

  // Wraps any component (Device, Group, Room, Floor) in a Protection Proxy
  private wrapWithProxy(component: IDeviceComponent): DeviceAccessProxy {
    return new DeviceAccessProxy(
      component,
      () => this.getActiveUser(),
      this.eventBus,
    );
  }

  // ---- Module 2: Device Catalog & Integration (ABSTRACT FACTORY, ADAPTER, STATE) ----
  public registerDevice(params: {
    name: string;
    brand: BrandName;
    category: DeviceCategory;
    roomId: string;
    product?: Product;
    sensorKind?: SensorKind;
    loadWatts?: number;
  }): ISmartDevice {
    if (params.product && params.product.category !== params.category)
      throw new Error('Device controls must match the selected type.');
    const legacy =
      params.brand === 'BrandA (Philips)'
        ? 'Philips'
        : params.brand === 'BrandB (Xiaomi)'
          ? 'Xiaomi'
          : params.brand;
    const factory =
      this.factories.get(params.brand) ?? this.factories.get(legacy);
    if (!factory || !this.getRooms().some((r) => r.getId() === params.roomId))
      throw new Error('Choose a valid brand and room.');
    const id = `dev-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    let device: ISmartDevice;

    const kind =
      params.product?.sensorKind ?? params.sensorKind ?? 'Temperature';
    if (params.category === 'Light') {
      device = factory.createLight(id, params.name, params.roomId);
    } else if (params.category === 'Thermostat') {
      device = factory.createThermostat(id, params.name, params.roomId);
    } else if (params.category === 'Plug') {
      const watts = params.loadWatts ?? params.product?.watts ?? 200;
      if (!inRange(watts, PLUG_WATTS)) throw new RangeError('Load must be between 1 and 3000 W.');
      device = factory.createPlug(id, params.name, params.roomId, watts);
    } else {
      device = factory.createSensor(
        id,
        params.name,
        params.roomId,
        kind,
        kind === 'Power' ? 450 : kind === 'Smoke' ? 0 : 24,
      );
    }

    device.product = params.product;
    const room = this.findGroupById(params.roomId);
    if (room) {
      room.add(device);
    }
    this.recordTrace(
      `[Abstract Factory -> Adapter -> Composite] Registered ${params.brand} ${params.category} "${params.name}".`,
    );
    this.notifyUI();
    return device;
  }

  public duplicateDevice(deviceId: string, name: string, roomId: string): ISmartDevice {
    const source = this.findDeviceById(deviceId);
    const room = this.getRooms().find((candidate) => candidate.getId() === roomId);
    if (!source || !room || !name.trim()) throw new Error('Choose a device, name and room.');

    const copy = source.clone(`dev-copy-${this.nextCopyId++}`, name.trim(), roomId);
    room.add(copy);
    this.recordTrace(`[Prototype] Copied device "${source.getName()}" to "${copy.getName()}".`);
    this.notifyUI();
    return copy;
  }

  public setDeviceConnectionState(
    deviceId: string,
    status: DeviceStatusName,
  ): string {
    const device = this.findDeviceById(deviceId);
    if (!device) return 'Device not found.';

    if (status === 'Online') device.setState(new OnlineState());
    else if (status === 'Offline') device.setState(new OfflineState());
    else device.setState(new FaultState());

    this.recordTrace(
      `[State -> Observer] "${device.getName()}" transitioned to ${status}State.`,
    );
    this.notifyUI();
    return `${device.getName()} is now ${status}.`;
  }

  public adjustLightBrightness(deviceId: string, brightness: number): string {
    const dev = this.findDeviceById(deviceId);
    if (!dev || dev.category !== 'Light') return 'Light not found.';
    const proxy = this.wrapWithProxy(dev);
    const cmd = new SetBrightnessCommand(
      dev as ILightDevice,
      brightness,
      proxy,
    );
    const rec = this.invoker.executeCommand(cmd, this.getActiveUser().name);
    this.recordTrace(
      `[Proxy -> Command -> Adapter] ${this.getActiveUser().name}: ${rec.result}`,
    );
    this.notifyUI();
    return rec.result;
  }

  public adjustThermostatTemp(deviceId: string, celsius: number): string {
    const dev = this.findDeviceById(deviceId);
    if (!dev || dev.category !== 'Thermostat') return 'Thermostat not found.';
    const proxy = this.wrapWithProxy(dev);
    const cmd = new SetTemperatureCommand(
      dev as IThermostatDevice,
      celsius,
      proxy,
    );
    const rec = this.invoker.executeCommand(cmd, this.getActiveUser().name);
    this.recordTrace(
      `[Proxy -> Command -> Adapter] ${this.getActiveUser().name}: ${rec.result}`,
    );
    this.notifyUI();
    return rec.result;
  }

  // ---- Module 3: Rooms, Groups & Scenes (COMPOSITE & COMMAND) ----
  public getHomeHierarchy(): DeviceGroup {
    return this.getCurrentContext().homeGroup;
  }

  public getFloors(): DeviceGroup[] {
    return this.getHomeHierarchy()
      .getChildren()
      .filter(
        (c): c is DeviceGroup =>
          c instanceof DeviceGroup && c.level === 'Floor',
      );
  }

  public getRooms(): DeviceGroup[] {
    return this.getFloors().flatMap((floor) =>
      floor
        .getChildren()
        .filter(
          (c): c is DeviceGroup =>
            c instanceof DeviceGroup && c.level === 'Room',
        ),
    );
  }

  public getAllDevices(): ISmartDevice[] {
    return this.getHomeHierarchy().getDevices();
  }

  public getSensors(): ISensorDevice[] {
    return this.getAllDevices().filter(
      (d): d is ISensorDevice => d.category === 'Sensor',
    );
  }

  private nextPlaceId = 1;
  public createFloor(name: string) {
    name = name.trim();
    if (
      !name ||
      this.getFloors().some(
        (f) => f.getName().toLowerCase() === name.toLowerCase(),
      )
    )
      return null;
    const floor = new DeviceGroup(
      'floor-added-' + this.nextPlaceId++,
      name,
      'Floor',
    );
    this.getHomeHierarchy().add(floor);
    this.recordTrace('[Composite] Added floor ' + name);
    this.notifyUI();
    return floor;
  }
  public createRoom(floorId: string, roomName: string): DeviceGroup | null {
    const floor = this.findGroupById(floorId);
    roomName = roomName.trim();
    if (
      !floor ||
      floor.level !== 'Floor' ||
      !roomName ||
      this.getRooms().some(
        (r) => r.getName().toLowerCase() === roomName.toLowerCase(),
      )
    )
      return null;
    const room = new DeviceGroup(
      'room-added-' + this.nextPlaceId++,
      roomName,
      'Room',
    );
    floor.add(room);
    this.recordTrace(
      `[Composite] Added Room "${roomName}" under "${floor.getName()}".`,
    );
    this.notifyUI();
    return room;
  }

  public createNestedDeviceGroup(
    roomId: string,
    groupName: string,
    deviceIds: string[],
  ): DeviceGroup | null {
    const room = this.findGroupById(roomId);
    if (!room) return null;

    const subGroup = new DeviceGroup(`grp-${Date.now()}`, groupName, 'Group');
    for (const devId of deviceIds) {
      const dev = room
        .getChildren()
        .find((c) => c.getId() === devId && !(c instanceof DeviceGroup));
      if (dev) {
        room.remove(devId);
        subGroup.add(dev);
      }
    }
    room.add(subGroup);
    this.recordTrace(
      `[Composite] Created nested group "${groupName}" with ${deviceIds.length} device(s) inside "${room.getName()}".`,
    );
    this.notifyUI();
    return subGroup;
  }

  public setComponentPower(componentId: string, turnOn: boolean): string {
    const comp =
      this.findGroupById(componentId) ?? this.findDeviceById(componentId);
    if (!comp) return 'Target not found.';

    const proxy = this.wrapWithProxy(comp);
    const cmd: ICommand = turnOn
      ? new TurnOnCommand(proxy)
      : new TurnOffCommand(proxy);

    const rec = this.invoker.executeCommand(cmd, this.getActiveUser().name);
    this.recordTrace(
      `[Proxy -> Command -> Composite/State] ${this.getActiveUser().name}: ${rec.result}`,
    );
    this.notifyUI();
    return rec.result;
  }

  public getScenes(): SceneMacroCommand[] {
    return this.getCurrentContext().scenes;
  }

  private validateSceneName(name: string): void {
    if (!name.trim()) throw new Error('Enter a scene name.');
    if (this.getScenes().some(scene => scene.sceneName.toLowerCase() === name.trim().toLowerCase())) {
      throw new Error('A scene with that name already exists.');
    }
  }

  public duplicateScene(sceneId: string, name: string, actions?: boolean[]): SceneMacroCommand {
    const scene = this.getScenes().find((candidate) => candidate.id === sceneId);
    if (!scene) throw new Error('Choose a scene.');
    this.validateSceneName(name);

    const copy = scene.clone(`scene-copy-${this.nextCopyId++}`, name.trim(), actions);
    this.getCurrentContext().scenes.push(copy);
    this.recordTrace(`[Prototype] Copied scene "${scene.sceneName}" to "${copy.sceneName}".`);
    this.notifyUI();
    return copy;
  }

  public activateScene(sceneId: string): string {
    const scene = this.getScenes().find((s) => s.id === sceneId);
    if (!scene) return 'Scene not found.';

    const rec = this.invoker.executeCommand(scene, this.getActiveUser().name);
    this.recordTrace(
      `[Command (MacroCommand) -> Proxy] ${this.getActiveUser().name}: ${rec.result}`,
    );
    this.notifyUI();
    return rec.result;
  }

  public createCustomScene(
    name: string,
    summary: string,
    actions: SceneAction[],
  ): SceneMacroCommand {
    name = name.trim();
    this.validateSceneName(name);
    if (!actions.length) throw new Error('Add at least one action.');

    const commands: ICommand[] = [];
    const descriptions: string[] = [];
    for (const action of actions) {
      const device = this.findDeviceById(action.componentId);
      const target = device ?? this.findGroupById(action.componentId);
      if (!target || !target.getDevices().length) throw new Error('Choose a target with at least one device.');
      const proxy = this.wrapWithProxy(target);
      const label = target.getName();

      if ('brightness' in action) {
        if (device?.category !== 'Light' || !inRange(action.brightness, BRIGHTNESS)) {
          throw new Error('Select a light and a brightness between 10% and 100%.');
        }
        commands.push(new TurnOnCommand(proxy),
          new SetBrightnessCommand(device as ILightDevice, action.brightness, proxy));
        descriptions.push(`${label} at ${action.brightness}%`);
      } else if ('celsius' in action) {
        if (device?.category !== 'Thermostat' || !inRange(action.celsius, AC)) {
          throw new Error(`Select an AC and a temperature from ${AC.min} to ${AC.max}°C.`);
        }
        commands.push(new TurnOnCommand(proxy),
          new SetTemperatureCommand(device as IThermostatDevice, action.celsius, proxy));
        descriptions.push(`${label} at ${action.celsius}°C`);
      } else {
        commands.push(action.turnOn ? new TurnOnCommand(proxy) : new TurnOffCommand(proxy));
        descriptions.push(`${label} ${action.turnOn ? 'on' : 'off'}`);
      }
    }

    const scene = new SceneMacroCommand(
      `scene-custom-${this.nextSceneId++}`, name, summary.trim() || descriptions.join(' · '), commands,
    );
    this.getCurrentContext().scenes.push(scene);
    this.recordTrace(
      `[Command] Created custom Scene "${name}" with ${commands.length} actions.`,
    );
    this.notifyUI();
    return scene;
  }

  // ---- Module 4: Automation Rules, Schedules & History (BUILDER & COMMAND) ----
  public getAutomationRules(): AutomationRule[] {
    return this.getCurrentContext().automationEngine.getRules();
  }

  public createAutomationRule(params: {
    name: string;
    sensorId?: string;
    operator?: ComparisonOperator;
    threshold?: number;
    scheduleTime?: string;
    targetComponentId: string;
    actionType: 'TURN_ON' | 'TURN_OFF';
  }): AutomationRule {
    const target =
      this.findGroupById(params.targetComponentId) ??
      this.findDeviceById(params.targetComponentId);
    if (!target) throw new Error('Target device or group not found.');

    const cmd: ICommand =
      params.actionType === 'TURN_ON'
        ? new TurnOnCommand(target)
        : new TurnOffCommand(target);

    const builder = new AutomationRuleBuilder()
      .setId(`rule-${Date.now()}`)
      .setName(params.name)
      .thenExecute(cmd);

    if (params.sensorId && params.operator && params.threshold !== undefined) {
      const sensor = this.findDeviceById(params.sensorId);
      builder.whenSensor(
        params.sensorId,
        sensor?.getName() ?? 'Sensor',
        params.operator,
        params.threshold,
      );
    }

    if (params.scheduleTime) {
      builder.onDailySchedule(params.scheduleTime);
    }

    const rule = builder.build();
    this.getCurrentContext().automationEngine.addRule(rule);
    this.recordTrace(
      `[Builder] Built and registered AutomationRule "${rule.name}".`,
    );
    this.notifyUI();
    return rule;
  }

  public duplicateAutomationRule(
    ruleId: string,
    name: string,
    changes: { threshold?: number; scheduleTime?: string } = {},
  ): AutomationRule {
    const rule = this.getAutomationRules().find((candidate) => candidate.id === ruleId);
    if (!rule || !name.trim()) throw new Error('Choose a rule and enter a name.');

    const copy = rule.clone(`rule-copy-${this.nextCopyId++}`, name.trim(), changes);
    this.getCurrentContext().automationEngine.addRule(copy);
    this.recordTrace(`[Prototype] Copied rule "${rule.name}" to "${copy.name}" (disabled).`);
    this.notifyUI();
    return copy;
  }

  public toggleAutomationRule(ruleId: string): void {
    this.getCurrentContext().automationEngine.toggleRule(ruleId);
    this.recordTrace(`[Facade] Toggled automation rule ${ruleId}.`);
    this.notifyUI();
  }

  public deleteAutomationRule(ruleId: string): void {
    this.getCurrentContext().automationEngine.removeRule(ruleId);
    this.notifyUI();
  }

  public simulateScheduledTime(timeHHMM: string): string {
    const count =
      this.getCurrentContext().automationEngine.triggerScheduledTime(timeHHMM);
    this.recordTrace(
      `[Command] Simulated clock at ${timeHHMM} -> ${count} scheduled rule(s) executed.`,
    );
    this.notifyUI();
    return count > 0
      ? `Clock ${timeHHMM}: Executed ${count} scheduled rule(s).`
      : `Clock ${timeHHMM}: No active rules scheduled for this time.`;
  }

  public getExecutionHistory(): ExecutionRecord[] {
    return this.invoker.getHistory();
  }

  public canUndo(): boolean {
    const user = this.getActiveUser();
    return this.invoker.canUndo(user.role === 'Guest' ? user.allowedRoomIds : undefined);
  }

  public undoLastCommand(): string {
    if (!this.canUndo()) return 'No command available to undo.';
    const rec = this.invoker.undoLast(this.getActiveUser().name);
    if (!rec) return 'No command available to undo.';
    this.recordTrace(
      `[Command] ${this.getActiveUser().name} executed UNDO: ${rec.result}`,
    );
    this.notifyUI();
    return rec.result;
  }

  // ---- Module 5: Monitoring, Live Sensors & Alert Escalation (OBSERVER & CHAIN OF RESPONSIBILITY) ----
  public updateSensorReading(sensorId: string, newValue: number): string {
    const dev = this.findDeviceById(sensorId);
    if (!dev || dev.category !== 'Sensor') return 'Sensor not found.';
    const result = (dev as ISensorDevice).updateReading(newValue);
    this.recordTrace(`[Observer -> AutomationEngine & AlertChain] ${result}`);
    this.notifyUI();
    return result;
  }

  public getAlerts(): AlertRecord[] {
    return this.alertMonitor.getAlerts();
  }

  public triggerManualAlert(
    urgency: AlertUrgency,
    title: string,
    details: string,
  ): AlertRecord {
    const alert = this.alertMonitor.raiseAlert(urgency, title, details);
    this.recordTrace(
      `[Chain of Responsibility] Routed ${urgency} alert via ${alert.handledBy} -> ${alert.routedTo}.`,
    );
    this.notifyUI();
    return alert;
  }

  public clearAlerts(): void {
    this.alertMonitor.clearAlerts();
    this.notifyUI();
  }

  // ---- Module 6: Energy Policies & Reporting (STRATEGY) ----
  public getActiveEnergyPolicy(): EnergyPolicyName {
    return this.getCurrentContext().energyManager.getActiveStrategy().name;
  }

  public switchEnergyPolicy(policy: EnergyPolicyName): string {
    const actor = this.getActiveUser();
    if (actor.role === 'Guest') {
      const msg = `Access Denied: Guest "${actor.name}" cannot change home-wide Energy Policy.`;
      this.alertMonitor.raiseAlert('MEDIUM', 'Restricted Guest Attempt', msg);
      this.notifyUI();
      return msg;
    }

    const ctx = this.getCurrentContext();
    const result = ctx.energyManager.setStrategy(policy, this.getAllDevices());
    this.recordTrace(
      `[Strategy -> Composite] Switched to ${policy}Strategy: ${result}`,
    );
    this.notifyUI();
    return result;
  }

  public getEnergyComparison(): PolicyComparisonRow[] {
    const ctx = this.getCurrentContext();
    return ctx.energyManager.comparePolicies(this.getAllDevices());
  }

  public getTotalLiveWatts(): number {
    return this.getHomeHierarchy().getPowerUsage();
  }

  // ---- Lookup Helpers ----
  private getCurrentContext(): HouseholdContext {
    return (
      this.homes.find((h) => h.household.id === this.activeHomeId) ??
      this.homes[0]
    );
  }

  public findGroupById(groupId: string): DeviceGroup | null {
    const search = (group: DeviceGroup): DeviceGroup | null => {
      if (group.getId() === groupId) return group;
      for (const child of group.getChildren()) {
        if (child instanceof DeviceGroup) {
          const match = search(child);
          if (match) return match;
        }
      }
      return null;
    };
    return search(this.getHomeHierarchy());
  }

  public findDeviceById(deviceId: string): ISmartDevice | undefined {
    return this.getAllDevices().find((d) => d.getId() === deviceId);
  }

  // ---- Seed Clean Realistic Demo Data ----
  private seedDefaultHomes(): void {
    // === HOME 1: Main Family Villa ===
    const home1Root = new DeviceGroup('home-1', 'Cairo Family Villa', 'Home');
    const groundFloor = new DeviceGroup(
      'floor-ground',
      'Ground Floor',
      'Floor',
    );
    const firstFloor = new DeviceGroup('floor-first', 'First Floor', 'Floor');

    const livingRoom = new DeviceGroup('room-living', 'Living Room', 'Room');
    const kitchen = new DeviceGroup('room-kitchen', 'Kitchen', 'Room');
    const masterBedroom = new DeviceGroup(
      'room-master',
      'Master Bedroom',
      'Room',
    );

    groundFloor.add(livingRoom);
    groundFloor.add(kitchen);
    firstFloor.add(masterBedroom);
    home1Root.add(groundFloor);
    home1Root.add(firstFloor);

    const brandA = this.factories.get('Philips')!;
    const brandB = this.factories.get('Xiaomi')!;

    // Nested group inside Living Room ("Ceiling Lights Group")
    const ceilingLightsGroup = new DeviceGroup(
      'grp-living-lights',
      'Living Room Lamps',
      'Group',
    );
    const mainLight = brandA.createLight(
      'dev-l1',
      'Table Lamp',
      livingRoom.getId(),
    );
    const tvWallLight = brandB.createLight(
      'dev-l2',
      'Mood Light',
      livingRoom.getId(),
    );
    ceilingLightsGroup.add(mainLight);
    ceilingLightsGroup.add(tvWallLight);

    const samsung = this.factories.get('Samsung')!;
    const livingAC = samsung.createThermostat(
      'dev-t1',
      'Air Conditioner',
      livingRoom.getId(),
    );
    const livingTempSensor = brandB.createSensor(
      'dev-s1',
      'Room Thermometer',
      livingRoom.getId(),
      'Temperature',
      25,
    );
    const tv = samsung.createPlug(
      'dev-tv',
      'Smart TV',
      livingRoom.getId(),
      110,
    );
    const fridge = samsung.createPlug(
      'dev-fridge',
      'Refrigerator',
      kitchen.getId(),
      150,
    );
    tv.product = products.find((p) => p.name === 'Television');
    fridge.product = products.find((p) => p.name === 'Refrigerator');
    tvWallLight.product = products.find((p) => p.name === 'Mood light');
    livingRoom.add(ceilingLightsGroup);
    livingRoom.add(tv);
    kitchen.add(fridge);
    livingRoom.add(livingAC);
    livingRoom.add(livingTempSensor);

    // Kitchen devices
    const kitchenLight = brandA.createLight(
      'dev-l3',
      'Kitchen Lamp',
      kitchen.getId(),
    );
    const kettlePlug = brandB.createPlug(
      'dev-p1',
      'Smart Plug',
      kitchen.getId(),
      450,
    );
    const smokeSensor = brandA.createSensor(
      'dev-s2',
      'Smoke Alarm',
      kitchen.getId(),
      'Smoke',
      5,
    );
    const powerSensor = brandB.createSensor(
      'dev-s3',
      'Energy Meter',
      kitchen.getId(),
      'Power',
      1150,
    );
    kitchen.add(kitchenLight);
    kitchen.add(kettlePlug);
    kitchen.add(smokeSensor);
    kitchen.add(powerSensor);

    // Master Bedroom devices (BrandB Thermostat uses Fahrenheit internally -> Adapted!)
    const bedroomLight = brandB.createLight(
      'dev-l4',
      'Bedside Lamp',
      masterBedroom.getId(),
    );
    const bedroomAC = brandB.createThermostat(
      'dev-t2',
      'Bedroom AC',
      masterBedroom.getId(),
    );
    bedroomLight.product = products.find((p) => p.name === 'Bedside lamp');
    kitchenLight.product = products.find((p) => p.name === 'Floor lamp');
    masterBedroom.add(bedroomLight);
    masterBedroom.add(bedroomAC);

    const usersHome1: UserAccount[] = [
      {
        id: 'user-owner',
        name: 'Omar',
        role: 'Owner',
        allowedRoomIds: ['room-living', 'room-kitchen', 'room-master'],
      },
      {
        id: 'user-member',
        name: 'Sara',
        role: 'Member',
        allowedRoomIds: ['room-living', 'room-kitchen', 'room-master'],
      },
      {
        id: 'user-guest',
        name: 'Ali',
        role: 'Guest',
        allowedRoomIds: ['room-living'], // Restricted strictly to Living Room!
      },
    ];

    const services = this.householdServices(home1Root);

    // Pre-built rules via BUILDER
    const hotRoomRule = new AutomationRuleBuilder()
      .setId('rule-1')
      .setName('Auto-Cool Living Room (> 29°C)')
      .whenSensor(livingTempSensor.getId(), livingTempSensor.getName(), '>', 29)
      .thenExecute(new TurnOnCommand(livingAC))
      .build();

    const midnightLightsOffRule = new AutomationRuleBuilder()
      .setId('rule-2')
      .setName('Living Room Lamps Off (23:00)')
      .onDailySchedule('23:00')
      .thenExecute(new TurnOffCommand(ceilingLightsGroup))
      .build();

    services.automationEngine.addRule(hotRoomRule);
    services.automationEngine.addRule(midnightLightsOffRule);

    const ctx1: HouseholdContext = {
      household: {
        id: 'home-1',
        name: 'Sakan My Lovely Home',
        users: usersHome1,
      },
      activeUserId: 'user-owner',
      homeGroup: home1Root,
      scenes: [],
      ...services,
      energyManager: new EnergyManager(),
    };

    this.homes.push(ctx1);
    this.activeHomeId = 'home-1';

    // Pre-built Scenes (MacroCommands using Proxies so Guest permissions still apply!)
    ctx1.scenes.push(
      new SceneMacroCommand(
        'scene-goodnight',
        'Good Night',
        'Switches off downstairs lamps, TV and smart plug, dims Bedside Lamp to 25%, sets Bedroom AC to 24°C.',
        [
          new TurnOffCommand(this.wrapWithProxy(ceilingLightsGroup)),
          new TurnOffCommand(this.wrapWithProxy(kitchenLight)),
          new TurnOffCommand(this.wrapWithProxy(kettlePlug)),
          new TurnOffCommand(this.wrapWithProxy(tv)),
          new TurnOnCommand(this.wrapWithProxy(bedroomLight)),
          new SetBrightnessCommand(
            bedroomLight,
            25,
            this.wrapWithProxy(bedroomLight),
          ),
          new TurnOnCommand(this.wrapWithProxy(bedroomAC)),
          new SetTemperatureCommand(
            bedroomAC,
            24,
            this.wrapWithProxy(bedroomAC),
          ),
        ],
      ),
      new SceneMacroCommand(
        'scene-away',
        'Away Mode',
        'Switches off lamps, the TV and smart plug. Keeps the refrigerator running.',
        [
          new TurnOffCommand(this.wrapWithProxy(ceilingLightsGroup)),
          new TurnOffCommand(this.wrapWithProxy(kitchenLight)),
          new TurnOffCommand(this.wrapWithProxy(kettlePlug)),
          new TurnOffCommand(this.wrapWithProxy(bedroomLight)),
          new TurnOffCommand(this.wrapWithProxy(tv)),
          new SetTemperatureCommand(livingAC, 27, this.wrapWithProxy(livingAC)),
        ],
      ),
      new SceneMacroCommand(
        'scene-movie',
        'Movie Night',
        'Turns on the TV, dims the lamps to 20% and cools Living Room AC to 21°C.',
        [
          new TurnOnCommand(this.wrapWithProxy(ceilingLightsGroup)),
          new TurnOnCommand(this.wrapWithProxy(tv)),
          new SetBrightnessCommand(
            mainLight,
            20,
            this.wrapWithProxy(mainLight),
          ),
          new SetBrightnessCommand(
            tvWallLight,
            20,
            this.wrapWithProxy(tvWallLight),
          ),
          new TurnOnCommand(this.wrapWithProxy(livingAC)),
          new SetTemperatureCommand(livingAC, 21, this.wrapWithProxy(livingAC)),
        ],
      ),
    );

    // === HOME 2: Coastal Vacation Home (demonstrates multi-home management) ===
    const home2Root = new DeviceGroup('home-2', 'North Coast Chalet', 'Home');
    const chaletFloor = new DeviceGroup('floor-chalet', 'Main Level', 'Floor');
    const loungeRoom = new DeviceGroup(
      'room-lounge',
      'Sea View Lounge',
      'Room',
    );
    chaletFloor.add(loungeRoom);
    home2Root.add(chaletFloor);

    loungeRoom.add(
      brandA.createLight('dev-c1', 'Patio Lamp', loungeRoom.getId()),
    );
    loungeRoom.add(
      brandB.createThermostat('dev-c2', 'Lounge AC', loungeRoom.getId()),
    );

    const ctx2: HouseholdContext = {
      household: {
        id: 'home-2',
        name: 'Sakan Villa',
        users: [
          {
            id: 'user-c-owner',
            name: 'Omar',
            role: 'Owner',
            allowedRoomIds: ['room-lounge'],
          },
          {
            id: 'user-c-guest',
            name: 'Ramy',
            role: 'Guest',
            allowedRoomIds: ['room-lounge'],
          },
        ],
      },
      activeUserId: 'user-c-owner',
      homeGroup: home2Root,
      scenes: [],
      ...this.householdServices(home2Root),
      energyManager: new EnergyManager(),
    };
    this.homes.push(ctx2);

    this.recordTrace(
      '[Singleton + Facade] Shared hub initialized with 2 households and 13 GoF patterns.',
    );
  }
}
