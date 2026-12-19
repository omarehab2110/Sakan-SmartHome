"use strict";

// src/domain/proxy/ProfileSwitchProxy.ts
var DEMO_PASSWORD = "Sakan42";
var ProfileSwitchProxy = class {
  constructor(realSwitch) {
    this.realSwitch = realSwitch;
  }
  realSwitch;
  switchTo(target, password) {
    if (target.role !== "Guest" && password !== DEMO_PASSWORD) return false;
    return this.realSwitch.switchTo(target);
  }
};

// src/domain/DeviceLimits.ts
var AC = { min: 16, max: 45, lowestPower: 37 };
var BRIGHTNESS = { min: 10, max: 100 };
var PLUG_WATTS = { min: 1, max: 3e3 };
function inRange(value, range) {
  return Number.isInteger(value) && value >= range.min && value <= range.max;
}
function acWatts(celsius, baseWatts, wattsPerDegree) {
  return baseWatts + Math.abs(celsius - AC.lowestPower) * wattsPerDegree;
}

// src/domain/Catalog.ts
var products = [
  { name: "Air conditioner", category: "Thermostat", photo: "/sakan/ac2.jpg" },
  {
    name: "Refrigerator",
    category: "Plug",
    watts: 150,
    keepPowered: true,
    photo: "/sakan/shop4.jpg"
  },
  { name: "Table lamp", category: "Light", photo: "/sakan/lamp3.jpg" },
  { name: "Television", category: "Plug", watts: 110, photo: "/sakan/tv4.jpg" },
  { name: "Floor lamp", category: "Light", photo: "/sakan/floor1.jpg" },
  { name: "Mood light", category: "Light", photo: "/sakan/lamp1.jpg" },
  { name: "Bedside lamp", category: "Light", photo: "/sakan/lamp2.jpg" },
  {
    name: "Smart plug",
    category: "Plug",
    watts: 250,
    photo: "/haven/SP-EUC01.png"
  },
  {
    name: "Thermometer",
    category: "Sensor",
    sensorKind: "Temperature",
    photo: "/sakan/temperature.png"
  },
  {
    name: "Smoke alarm",
    category: "Sensor",
    sensorKind: "Smoke",
    photo: "/haven/SMART-SMOKE10.png"
  },
  {
    name: "Energy meter",
    category: "Sensor",
    sensorKind: "Power",
    photo: "/sakan/meter2.png"
  }
];
var brands = [
  { name: "Philips", logo: "/sakan/philips.svg" },
  { name: "Xiaomi", logo: "/sakan/mi.svg" },
  { name: "Samsung", logo: "/sakan/samsung.svg" }
];

// src/domain/builder/AutomationRuleBuilder.ts
var AutomationRule = class _AutomationRule {
  constructor(id, name, sensorCondition, scheduleTime, actionCommand, actionSummary, enabled = true) {
    this.id = id;
    this.name = name;
    this.sensorCondition = sensorCondition;
    this.scheduleTime = scheduleTime;
    this.actionCommand = actionCommand;
    this.actionSummary = actionSummary;
    this.enabled = enabled;
  }
  id;
  name;
  sensorCondition;
  scheduleTime;
  actionCommand;
  actionSummary;
  enabled;
  // Prototype: copy the trigger and action, keeping the same device targets.
  clone(id, name, changes = {}) {
    const condition = this.sensorCondition && { ...this.sensorCondition };
    if (condition && changes.threshold !== void 0) {
      if (!Number.isFinite(changes.threshold)) throw new Error("Enter a valid threshold.");
      condition.threshold = changes.threshold;
    }
    const time = this.scheduleTime ? changes.scheduleTime ?? this.scheduleTime : null;
    if (time !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      throw new Error("Enter a valid daily time.");
    }
    return new _AutomationRule(
      id,
      name,
      condition,
      time,
      this.actionCommand.clone(),
      this.actionSummary,
      false
    );
  }
  matchesSensorEvent(event) {
    if (!this.enabled || !this.sensorCondition) return false;
    if (event.type !== "SENSOR_UPDATED" || event.sourceId !== this.sensorCondition.sensorId) {
      return false;
    }
    if (event.value === void 0) return false;
    const { operator, threshold } = this.sensorCondition;
    if (operator === ">") return event.value > threshold;
    if (operator === ">=") return event.value >= threshold;
    return event.value < threshold;
  }
  matchesSchedule(timeHHMM) {
    return this.enabled && this.scheduleTime === timeHHMM;
  }
  getTriggerDescription() {
    const parts = [];
    if (this.sensorCondition) {
      parts.push(
        `When ${this.sensorCondition.sensorName} ${this.sensorCondition.operator} ${this.sensorCondition.threshold}`
      );
    }
    if (this.scheduleTime) {
      parts.push(`Daily at ${this.scheduleTime}`);
    }
    return parts.join(" OR ") || "Manual Trigger";
  }
};
var AutomationRuleBuilder = class {
  id = `rule-${Date.now()}`;
  name = "Untitled Rule";
  sensorCondition = null;
  scheduleTime = null;
  actionCommand = null;
  actionSummary = "";
  enabled = true;
  setId(id) {
    this.id = id;
    return this;
  }
  setName(name) {
    this.name = name;
    return this;
  }
  whenSensor(sensorId, sensorName, operator, threshold) {
    this.sensorCondition = { sensorId, sensorName, operator, threshold };
    return this;
  }
  onDailySchedule(timeHHMM) {
    this.scheduleTime = timeHHMM;
    return this;
  }
  thenExecute(command, summary) {
    this.actionCommand = command;
    this.actionSummary = summary ?? command.getDescription();
    return this;
  }
  setEnabled(enabled) {
    this.enabled = enabled;
    return this;
  }
  build() {
    if (!this.actionCommand) {
      throw new Error("AutomationRuleBuilder requires an actionCommand before build().");
    }
    if (!this.sensorCondition && !this.scheduleTime) {
      throw new Error("AutomationRuleBuilder requires a sensor condition or schedule time.");
    }
    return new AutomationRule(
      this.id,
      this.name,
      this.sensorCondition,
      this.scheduleTime,
      this.actionCommand,
      this.actionSummary,
      this.enabled
    );
  }
};
var AutomationEngine = class {
  constructor(invoker) {
    this.invoker = invoker;
  }
  invoker;
  rules = [];
  addRule(rule) {
    this.rules.push(rule);
  }
  removeRule(ruleId) {
    this.rules = this.rules.filter((r) => r.id !== ruleId);
  }
  toggleRule(ruleId) {
    const rule = this.rules.find((r) => r.id === ruleId);
    if (rule) rule.enabled = !rule.enabled;
  }
  getRules() {
    return this.rules;
  }
  update(event) {
    if (event.type !== "SENSOR_UPDATED") return;
    for (const rule of this.rules) {
      if (rule.matchesSensorEvent(event)) {
        this.invoker.executeCommand(rule.actionCommand, `Auto Rule: "${rule.name}"`);
      }
    }
  }
  triggerScheduledTime(timeHHMM) {
    let executedCount = 0;
    for (const rule of this.rules) {
      if (rule.matchesSchedule(timeHHMM)) {
        this.invoker.executeCommand(
          rule.actionCommand,
          `Schedule (${timeHHMM}): "${rule.name}"`
        );
        executedCount++;
      }
    }
    return executedCount;
  }
};

// src/domain/chain/AlertChain.ts
var AlertHandler = class {
  nextHandler = null;
  setNext(handler) {
    this.nextHandler = handler;
    return handler;
  }
  handle(urgency, title, details) {
    if (this.canHandle(urgency)) {
      return this.process(urgency, title, details);
    }
    if (this.nextHandler) {
      return this.nextHandler.handle(urgency, title, details);
    }
    return {
      id: `alert-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      urgency,
      title,
      details,
      handledBy: "FallbackHandler",
      routedTo: "System Log",
      timestamp: (/* @__PURE__ */ new Date()).toLocaleTimeString()
    };
  }
};
var InfoAlertHandler = class extends AlertHandler {
  canHandle(urgency) {
    return urgency === "LOW";
  }
  process(urgency, title, details) {
    return {
      id: `alert-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      urgency,
      title,
      details,
      handledBy: "InfoAlertHandler",
      routedTo: "Activity Feed (Normal)",
      timestamp: (/* @__PURE__ */ new Date()).toLocaleTimeString()
    };
  }
};
var WarningAlertHandler = class extends AlertHandler {
  canHandle(urgency) {
    return urgency === "MEDIUM";
  }
  process(urgency, title, details) {
    return {
      id: `alert-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      urgency,
      title,
      details,
      handledBy: "WarningAlertHandler",
      routedTo: "Household Residents Banner",
      timestamp: (/* @__PURE__ */ new Date()).toLocaleTimeString()
    };
  }
};
var CriticalAlertHandler = class extends AlertHandler {
  constructor(onCriticalEmergency) {
    super();
    this.onCriticalEmergency = onCriticalEmergency;
  }
  onCriticalEmergency;
  canHandle(urgency) {
    return urgency === "HIGH";
  }
  process(urgency, title, details) {
    if (this.onCriticalEmergency) {
      this.onCriticalEmergency();
    }
    return {
      id: `alert-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      urgency,
      title,
      details: `${details} [Emergency safety cutoff triggered]`,
      handledBy: "CriticalAlertHandler",
      routedTo: "Owner Urgent Escalation + Safety Cutoff",
      timestamp: (/* @__PURE__ */ new Date()).toLocaleTimeString()
    };
  }
};
var AlertMonitor = class {
  alerts = [];
  headHandler;
  constructor(onCriticalEmergency) {
    const info = new InfoAlertHandler();
    const warning = new WarningAlertHandler();
    const critical = new CriticalAlertHandler(onCriticalEmergency);
    info.setNext(warning).setNext(critical);
    this.headHandler = info;
  }
  raiseAlert(urgency, title, details) {
    const record = this.headHandler.handle(urgency, title, details);
    this.alerts.unshift(record);
    return record;
  }
  getAlerts() {
    return this.alerts;
  }
  clearAlerts() {
    this.alerts = [];
  }
  update(event) {
    if (event.type === "ACCESS_DENIED") {
      this.raiseAlert("MEDIUM", "Restricted Guest Attempt", event.message);
      return;
    }
    if (event.type === "DEVICE_FAULT") {
      this.raiseAlert("HIGH", `Device Fault: ${event.sourceName}`, event.message);
      return;
    }
    if (event.type === "SENSOR_UPDATED" && event.value !== void 0) {
      if (event.sensorKind === "Smoke") {
        if (event.value >= 50) {
          this.raiseAlert(
            "HIGH",
            "Critical Smoke Alert!",
            `${event.sourceName} detected ${event.value}% smoke density.`
          );
        } else if (event.value >= 20) {
          this.raiseAlert(
            "MEDIUM",
            "Elevated Smoke Warning",
            `${event.sourceName} detected ${event.value}% smoke.`
          );
        }
      } else if (event.sensorKind === "Temperature") {
        if (event.value >= 38) {
          this.raiseAlert(
            "HIGH",
            "Extreme Heat Danger",
            `${event.sourceName} reached ${event.value}\xB0C.`
          );
        } else if (event.value >= 30) {
          this.raiseAlert(
            "MEDIUM",
            "High Room Temperature",
            `${event.sourceName} reached ${event.value}\xB0C.`
          );
        } else {
          this.raiseAlert("LOW", "Sensor Check-in", event.message);
        }
      } else if (event.sensorKind === "Power") {
        if (event.value >= 3e3) {
          this.raiseAlert(
            "HIGH",
            "Power Overload Spike!",
            `${event.sourceName} measured ${event.value}W load.`
          );
        } else if (event.value >= 1800) {
          this.raiseAlert(
            "MEDIUM",
            "High Power Usage",
            `${event.sourceName} measured ${event.value}W.`
          );
        } else {
          this.raiseAlert("LOW", "Power Reading Updated", event.message);
        }
      }
    }
  }
};

// src/domain/commands/Commands.ts
function failed(result) {
  return /^(Access Denied|Blocked|Fault Error)/.test(result);
}
var TurnOnCommand = class _TurnOnCommand {
  constructor(target) {
    this.target = target;
  }
  target;
  wasAllowed = false;
  previousStates = /* @__PURE__ */ new Map();
  clone() {
    return new _TurnOnCommand(this.target);
  }
  execute() {
    this.previousStates.clear();
    for (const dev of this.target.getDevices()) {
      if (dev.getStatusName() === "Online") this.previousStates.set(dev.getId(), dev.isOn());
    }
    const result = this.target.turnOn();
    this.wasAllowed = !failed(result);
    return result;
  }
  getUndoDevices() {
    if (!this.wasAllowed) return [];
    return this.target.getDevices().filter((device) => this.previousStates.has(device.getId()));
  }
  undo() {
    if (!this.wasAllowed) return "Nothing to undo.";
    for (const dev of this.getUndoDevices()) {
      const wasOn = this.previousStates.get(dev.getId());
      if (wasOn === false) dev.turnOff();
    }
    return `Undid Turn ON for "${this.target.getName()}".`;
  }
  getDescription() {
    return `Turn ON "${this.target.getName()}"`;
  }
};
var TurnOffCommand = class _TurnOffCommand {
  constructor(target) {
    this.target = target;
  }
  target;
  wasAllowed = false;
  previousStates = /* @__PURE__ */ new Map();
  clone() {
    return new _TurnOffCommand(this.target);
  }
  execute() {
    this.previousStates.clear();
    for (const dev of this.target.getDevices()) {
      if (dev.getStatusName() === "Online") this.previousStates.set(dev.getId(), dev.isOn());
    }
    const result = this.target.turnOff();
    this.wasAllowed = !failed(result);
    return result;
  }
  getUndoDevices() {
    if (!this.wasAllowed) return [];
    return this.target.getDevices().filter((device) => this.previousStates.has(device.getId()));
  }
  undo() {
    if (!this.wasAllowed) return "Nothing to undo.";
    for (const dev of this.getUndoDevices()) {
      const wasOn = this.previousStates.get(dev.getId());
      if (wasOn === true) dev.turnOn();
    }
    return `Undid Turn OFF for "${this.target.getName()}".`;
  }
  getDescription() {
    return `Turn OFF "${this.target.getName()}"`;
  }
};
var SetBrightnessCommand = class _SetBrightnessCommand {
  constructor(light, newBrightness, proxy) {
    this.light = light;
    this.newBrightness = newBrightness;
    this.proxy = proxy;
    this.previousBrightness = light.getBrightness();
  }
  light;
  newBrightness;
  proxy;
  previousBrightness;
  wasAllowed = false;
  clone() {
    return new _SetBrightnessCommand(this.light, this.newBrightness, this.proxy);
  }
  execute() {
    this.previousBrightness = this.light.getBrightness();
    const run = () => this.light.setBrightness(this.newBrightness);
    const result = this.proxy ? this.proxy.executeAuthorizedAction(run) : run();
    this.wasAllowed = !failed(result);
    return result;
  }
  undo() {
    if (!this.wasAllowed) return `Nothing to undo.`;
    return this.light.setBrightness(this.previousBrightness);
  }
  getUndoDevices() {
    return this.wasAllowed ? [this.light] : [];
  }
  getDescription() {
    return `Set "${this.light.getName()}" brightness to ${this.newBrightness}%`;
  }
};
var SetTemperatureCommand = class _SetTemperatureCommand {
  constructor(thermostat, newTempCelsius, proxy) {
    this.thermostat = thermostat;
    this.newTempCelsius = newTempCelsius;
    this.proxy = proxy;
    this.previousTemp = thermostat.getTemperatureCelsius();
  }
  thermostat;
  newTempCelsius;
  proxy;
  previousTemp;
  wasAllowed = false;
  clone() {
    return new _SetTemperatureCommand(this.thermostat, this.newTempCelsius, this.proxy);
  }
  execute() {
    this.previousTemp = this.thermostat.getTemperatureCelsius();
    const run = () => this.thermostat.setTemperatureCelsius(this.newTempCelsius);
    const result = this.proxy ? this.proxy.executeAuthorizedAction(run) : run();
    this.wasAllowed = !failed(result);
    return result;
  }
  undo() {
    if (!this.wasAllowed) return `Nothing to undo.`;
    return this.thermostat.setTemperatureCelsius(this.previousTemp);
  }
  getUndoDevices() {
    return this.wasAllowed ? [this.thermostat] : [];
  }
  getDescription() {
    return `Set "${this.thermostat.getName()}" target to ${this.newTempCelsius}\xB0C`;
  }
};
var SceneMacroCommand = class _SceneMacroCommand {
  constructor(id, sceneName, summary, commands) {
    this.id = id;
    this.sceneName = sceneName;
    this.summary = summary;
    this.commands = commands;
  }
  id;
  sceneName;
  summary;
  commands;
  execute() {
    const results = this.commands.map((cmd) => cmd.execute());
    const failures = results.filter(failed);
    if (!results.length) return "Blocked: This scene has no actions.";
    if (failures.length === results.length) return failures[0];
    const issue = failures[0] ?? results.find((result) => result.startsWith("Partial:"));
    if (issue) return `Scene "${this.sceneName}" ran with skipped actions. ${issue}`;
    return `Activated Scene "${this.sceneName}" (${this.commands.length} actions applied).`;
  }
  undo() {
    for (let i = this.commands.length - 1; i >= 0; i--) {
      this.commands[i].undo();
    }
    return `Reverted Scene "${this.sceneName}" back to previous settings.`;
  }
  getDescription() {
    return `Activate Scene: "${this.sceneName}"`;
  }
  getUndoDevices() {
    return this.commands.flatMap((command) => command.getUndoDevices());
  }
  getActionDescriptions() {
    return this.commands.map((command) => command.getDescription());
  }
  clone(id = this.id, name = this.sceneName, actions) {
    if (actions && (actions.length !== this.commands.length || !actions.some(Boolean))) {
      throw new Error("Select at least one scene action.");
    }
    const selected = this.commands.filter((_, index) => !actions || actions[index]);
    const summary = selected.length === this.commands.length ? this.summary : selected.map((command) => command.getDescription()).join(" \xB7 ");
    return new _SceneMacroCommand(id, name, summary, selected.map((command) => command.clone()));
  }
  getActionCount() {
    return this.commands.length;
  }
};
var CommandInvoker = class {
  history = [];
  undoStack = [];
  executeCommand(command, triggeredBy) {
    const execution = command.clone();
    const result = execution.execute();
    const record = {
      id: `cmd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: (/* @__PURE__ */ new Date()).toLocaleTimeString(),
      triggeredBy,
      description: command.getDescription(),
      result
    };
    this.history.unshift(record);
    if (!failed(result) && execution.getUndoDevices().length) {
      this.undoStack.push(execution);
    }
    return record;
  }
  undoLast(triggeredBy) {
    if (!this.canUndo()) return null;
    const lastCmd = this.undoStack.pop();
    if (!lastCmd) return null;
    const result = lastCmd.undo();
    const record = {
      id: `undo-${Date.now()}`,
      timestamp: (/* @__PURE__ */ new Date()).toLocaleTimeString(),
      triggeredBy,
      description: `UNDO: ${lastCmd.getDescription()}`,
      result
    };
    this.history.unshift(record);
    return record;
  }
  getHistory() {
    return this.history;
  }
  canUndo(allowedRoomIds) {
    const last = this.undoStack[this.undoStack.length - 1];
    return !!last && last.getUndoDevices().every(
      (device) => device.getStatusName() === "Online" && (!allowedRoomIds || allowedRoomIds.includes(device.roomId))
    );
  }
};

// src/domain/states/DeviceState.ts
var OnlineState = class {
  getStatusName() {
    return "Online";
  }
  turnOn(device) {
    device.performTurnOn();
    return `${device.getName()} turned ON.`;
  }
  turnOff(device) {
    device.performTurnOff();
    return `${device.getName()} turned OFF.`;
  }
};
var OfflineState = class {
  getStatusName() {
    return "Offline";
  }
  turnOn(device) {
    return `Blocked: ${device.getName()} is currently Offline.`;
  }
  turnOff(device) {
    return `Blocked: ${device.getName()} is currently Offline.`;
  }
};
var FaultState = class {
  getStatusName() {
    return "Fault";
  }
  turnOn(device) {
    return `Fault Error: ${device.getName()} has a hardware fault. Reset fault first.`;
  }
  turnOff(device) {
    device.performTurnOff();
    return `${device.getName()} emergency power-off applied (still in Fault state).`;
  }
};

// src/domain/composite/DeviceComposite.ts
var BaseDevice = class {
  constructor(id, name, brand, category, roomId, eventBus) {
    this.id = id;
    this.name = name;
    this.brand = brand;
    this.category = category;
    this.roomId = roomId;
    this.eventBus = eventBus;
  }
  id;
  name;
  brand;
  category;
  roomId;
  eventBus;
  product;
  state = new OnlineState();
  getId() {
    return this.id;
  }
  getName() {
    return this.name;
  }
  getStatusName() {
    return this.state.getStatusName();
  }
  setState(newState) {
    this.state = newState;
    const status = newState.getStatusName();
    this.eventBus.notify({
      type: status === "Fault" ? "DEVICE_FAULT" : "DEVICE_CHANGED",
      sourceId: this.id,
      sourceName: this.name,
      roomId: this.roomId,
      message: `${this.name} status changed to ${status}.`,
      timestamp: (/* @__PURE__ */ new Date()).toLocaleTimeString()
    });
  }
  turnOn() {
    const result = this.state.turnOn(this);
    this.notifyChange(result);
    return result;
  }
  turnOff() {
    const result = this.state.turnOff(this);
    this.notifyChange(result);
    return result;
  }
  getDevices() {
    return [this];
  }
  notifyChange(message) {
    this.eventBus.notify({
      type: "DEVICE_CHANGED",
      sourceId: this.id,
      sourceName: this.name,
      roomId: this.roomId,
      message,
      timestamp: (/* @__PURE__ */ new Date()).toLocaleTimeString()
    });
  }
  // Prototype: copy vendor settings and catalog data into a new online device.
  clone(id, name, roomId) {
    const copy = this.copyDevice(id, name, roomId);
    if (this.product) copy.product = { ...this.product };
    return copy;
  }
};
var DeviceGroup = class {
  constructor(id, name, level) {
    this.id = id;
    this.name = name;
    this.level = level;
  }
  id;
  name;
  level;
  children = [];
  getId() {
    return this.id;
  }
  getName() {
    return this.name;
  }
  add(component) {
    this.children.push(component);
  }
  remove(componentId) {
    this.children = this.children.filter((c) => c.getId() !== componentId);
  }
  getChildren() {
    return this.children;
  }
  turnOn() {
    return this.setPower(true);
  }
  turnOff() {
    return this.setPower(false);
  }
  setPower(on) {
    const devices = this.getDevices();
    const available = devices.filter(
      (d) => d.getStatusName() === "Online" || !on && d.getStatusName() === "Fault"
    ).length;
    if (!available) return `Blocked: No available devices in "${this.name}".`;
    this.children.forEach((child) => on ? child.turnOn() : child.turnOff());
    if (available < devices.length) {
      return `Partial: ${available} of ${devices.length} devices responded in "${this.name}".`;
    }
    return `Turned ${on ? "ON" : "OFF"} all devices in ${this.level} "${this.name}".`;
  }
  getPowerUsage() {
    return this.children.reduce((sum, child) => sum + child.getPowerUsage(), 0);
  }
  getDevices() {
    return this.children.flatMap((child) => child.getDevices());
  }
};

// src/domain/adapters/VendorDevices.ts
var BrandAVendorLight = class {
  active = false;
  dimPercent = 100;
  switchLight(turnOn) {
    this.active = turnOn;
  }
  setDimPercent(percent) {
    this.dimPercent = Math.max(0, Math.min(100, percent));
  }
};
var BrandAVendorThermostat = class {
  coolingActive = true;
  targetCelsius = 22;
  setUnitPower(on) {
    this.coolingActive = on;
  }
  writeCelsius(c) {
    this.targetCelsius = c;
  }
};
var BrandAVendorPlug = class {
  connected = false;
  applianceWatts = 150;
  connectPower() {
    this.connected = true;
  }
  cutPower() {
    this.connected = false;
  }
};
var BrandBVendorLight = class {
  lampCode = 0;
  brightnessStep = 80;
  writeLampCode(code) {
    this.lampCode = code;
  }
  writeBrightness(step) {
    this.brightnessStep = Math.max(0, Math.min(100, step));
  }
};
var BrandBVendorThermostat = class {
  // Uses Fahrenheit instead of Celsius!
  runningFlag = true;
  targetFahrenheit = 72;
  toggleRunning(flag) {
    this.runningFlag = flag;
  }
  setFahrenheit(f) {
    this.targetFahrenheit = f;
  }
};
var BrandBVendorPlug = class {
  stateText = "OFF";
  drawWatts = 200;
  applyStateText(text) {
    this.stateText = text;
  }
};
var VendorSensorUnit = class {
  enabled = true;
  currentValue;
  constructor(initialValue) {
    this.currentValue = initialValue;
  }
  setSensorEnabled(flag) {
    this.enabled = flag;
  }
  recordValue(val) {
    this.currentValue = val;
  }
};

// src/domain/adapters/DeviceAdapters.ts
var BrandALightAdapter = class _BrandALightAdapter extends BaseDevice {
  constructor(id, name, roomId, eventBus, vendorLight, brand = "Philips") {
    super(id, name, brand, "Light", roomId, eventBus);
    this.vendorLight = vendorLight;
  }
  vendorLight;
  copyDevice(id, name, roomId) {
    const vendor = Object.assign(new BrandAVendorLight(), this.vendorLight);
    return new _BrandALightAdapter(id, name, roomId, this.eventBus, vendor, this.brand);
  }
  isOn() {
    return this.vendorLight.active;
  }
  performTurnOn() {
    this.vendorLight.switchLight(true);
  }
  performTurnOff() {
    this.vendorLight.switchLight(false);
  }
  getBrightness() {
    return this.vendorLight.dimPercent;
  }
  setBrightness(level) {
    if (!inRange(level, BRIGHTNESS)) return "Blocked: Brightness must be between 10% and 100%.";
    if (this.getStatusName() !== "Online") {
      return `Blocked: Cannot dim ${this.name}: Device is ${this.getStatusName()}.`;
    }
    this.vendorLight.setDimPercent(level);
    const msg = `${this.name} brightness set to ${this.vendorLight.dimPercent}%.`;
    this.notifyChange(msg);
    return msg;
  }
  getPowerUsage() {
    if (!this.isOn() || this.getStatusName() !== "Online") return 0;
    return this.wattsAtBrightness(this.getBrightness());
  }
  wattsAtBrightness(level) {
    return Math.round(12 * level / 100);
  }
  getSummary() {
    return this.isOn() ? `ON \u2022 ${this.getBrightness()}% Brightness` : "OFF";
  }
};
var BrandBLightAdapter = class _BrandBLightAdapter extends BaseDevice {
  constructor(id, name, roomId, eventBus, vendorLight) {
    super(id, name, "Xiaomi", "Light", roomId, eventBus);
    this.vendorLight = vendorLight;
  }
  vendorLight;
  copyDevice(id, name, roomId) {
    const vendor = Object.assign(new BrandBVendorLight(), this.vendorLight);
    return new _BrandBLightAdapter(id, name, roomId, this.eventBus, vendor);
  }
  isOn() {
    return this.vendorLight.lampCode === 1;
  }
  performTurnOn() {
    this.vendorLight.writeLampCode(1);
  }
  performTurnOff() {
    this.vendorLight.writeLampCode(0);
  }
  getBrightness() {
    return this.vendorLight.brightnessStep;
  }
  setBrightness(level) {
    if (!inRange(level, BRIGHTNESS)) return "Blocked: Brightness must be between 10% and 100%.";
    if (this.getStatusName() !== "Online") {
      return `Blocked: Cannot dim ${this.name}: Device is ${this.getStatusName()}.`;
    }
    this.vendorLight.writeBrightness(level);
    const msg = `${this.name} brightness set to ${this.vendorLight.brightnessStep}%.`;
    this.notifyChange(msg);
    return msg;
  }
  getPowerUsage() {
    if (!this.isOn() || this.getStatusName() !== "Online") return 0;
    return this.wattsAtBrightness(this.getBrightness());
  }
  wattsAtBrightness(level) {
    return Math.round(10 * level / 100);
  }
  getSummary() {
    return this.isOn() ? `ON \u2022 ${this.getBrightness()}% Brightness` : "OFF";
  }
};
var BrandAThermostatAdapter = class _BrandAThermostatAdapter extends BaseDevice {
  constructor(id, name, roomId, eventBus, vendorThermo, brand = "Philips") {
    super(id, name, brand, "Thermostat", roomId, eventBus);
    this.vendorThermo = vendorThermo;
  }
  vendorThermo;
  copyDevice(id, name, roomId) {
    const vendor = Object.assign(new BrandAVendorThermostat(), this.vendorThermo);
    return new _BrandAThermostatAdapter(id, name, roomId, this.eventBus, vendor, this.brand);
  }
  isOn() {
    return this.vendorThermo.coolingActive;
  }
  performTurnOn() {
    this.vendorThermo.setUnitPower(true);
  }
  performTurnOff() {
    this.vendorThermo.setUnitPower(false);
  }
  getTemperatureCelsius() {
    return this.vendorThermo.targetCelsius;
  }
  setTemperatureCelsius(celsius) {
    if (!Number.isFinite(celsius)) return "Blocked: Invalid temperature.";
    celsius = Math.max(AC.min, Math.min(AC.max, Math.round(celsius)));
    if (this.getStatusName() !== "Online") {
      return `Blocked: Cannot adjust ${this.name}: Device is ${this.getStatusName()}.`;
    }
    this.vendorThermo.writeCelsius(celsius);
    const msg = `${this.name} target set to ${celsius}\xB0C.`;
    this.notifyChange(msg);
    return msg;
  }
  getPowerUsage() {
    if (!this.isOn() || this.getStatusName() !== "Online") return 0;
    return this.wattsAtTemperature(this.getTemperatureCelsius());
  }
  wattsAtTemperature(celsius) {
    return acWatts(celsius, 300, 65);
  }
  getSummary() {
    return this.isOn() ? `ON \u2022 Target ${this.getTemperatureCelsius()}\xB0C` : "OFF";
  }
};
var BrandBThermostatAdapter = class _BrandBThermostatAdapter extends BaseDevice {
  constructor(id, name, roomId, eventBus, vendorThermo) {
    super(id, name, "Xiaomi", "Thermostat", roomId, eventBus);
    this.vendorThermo = vendorThermo;
  }
  vendorThermo;
  copyDevice(id, name, roomId) {
    const vendor = Object.assign(new BrandBVendorThermostat(), this.vendorThermo);
    return new _BrandBThermostatAdapter(id, name, roomId, this.eventBus, vendor);
  }
  isOn() {
    return this.vendorThermo.runningFlag;
  }
  performTurnOn() {
    this.vendorThermo.toggleRunning(true);
  }
  performTurnOff() {
    this.vendorThermo.toggleRunning(false);
  }
  // Adapts internal Fahrenheit to standard system Celsius!
  getTemperatureCelsius() {
    return Math.round((this.vendorThermo.targetFahrenheit - 32) * 5 / 9);
  }
  setTemperatureCelsius(celsius) {
    if (!Number.isFinite(celsius)) return "Blocked: Invalid temperature.";
    celsius = Math.max(AC.min, Math.min(AC.max, Math.round(celsius)));
    if (this.getStatusName() !== "Online") {
      return `Blocked: Cannot adjust ${this.name}: Device is ${this.getStatusName()}.`;
    }
    const fahrenheit = Math.round(celsius * 9 / 5 + 32);
    this.vendorThermo.setFahrenheit(fahrenheit);
    const msg = `${this.name} target set to ${celsius}\xB0C (adapted to ${fahrenheit}\xB0F).`;
    this.notifyChange(msg);
    return msg;
  }
  getPowerUsage() {
    if (!this.isOn() || this.getStatusName() !== "Online") return 0;
    return this.wattsAtTemperature(this.getTemperatureCelsius());
  }
  wattsAtTemperature(celsius) {
    return acWatts(celsius, 280, 60);
  }
  getSummary() {
    return this.isOn() ? `ON \u2022 Target ${this.getTemperatureCelsius()}\xB0C` : "OFF";
  }
};
var BrandAPlugAdapter = class _BrandAPlugAdapter extends BaseDevice {
  constructor(id, name, roomId, eventBus, vendorPlug, brand = "Philips") {
    super(id, name, brand, "Plug", roomId, eventBus);
    this.vendorPlug = vendorPlug;
  }
  vendorPlug;
  copyDevice(id, name, roomId) {
    const vendor = Object.assign(new BrandAVendorPlug(), this.vendorPlug);
    return new _BrandAPlugAdapter(id, name, roomId, this.eventBus, vendor, this.brand);
  }
  isOn() {
    return this.vendorPlug.connected;
  }
  performTurnOn() {
    this.vendorPlug.connectPower();
  }
  performTurnOff() {
    this.vendorPlug.cutPower();
  }
  getLoadWatts() {
    return this.vendorPlug.applianceWatts;
  }
  setLoadWatts(watts) {
    if (!inRange(watts, PLUG_WATTS)) throw new RangeError("Load must be between 1 and 3000 W.");
    this.vendorPlug.applianceWatts = watts;
  }
  getPowerUsage() {
    if (!this.isOn() || this.getStatusName() !== "Online") return 0;
    return this.vendorPlug.applianceWatts;
  }
  getSummary() {
    return this.isOn() ? `ON \u2022 Drawing ${this.getPowerUsage()}W` : "OFF \u2022 0W";
  }
};
var BrandBPlugAdapter = class _BrandBPlugAdapter extends BaseDevice {
  constructor(id, name, roomId, eventBus, vendorPlug) {
    super(id, name, "Xiaomi", "Plug", roomId, eventBus);
    this.vendorPlug = vendorPlug;
  }
  vendorPlug;
  copyDevice(id, name, roomId) {
    const vendor = Object.assign(new BrandBVendorPlug(), this.vendorPlug);
    return new _BrandBPlugAdapter(id, name, roomId, this.eventBus, vendor);
  }
  isOn() {
    return this.vendorPlug.stateText === "ON";
  }
  performTurnOn() {
    this.vendorPlug.applyStateText("ON");
  }
  performTurnOff() {
    this.vendorPlug.applyStateText("OFF");
  }
  getLoadWatts() {
    return this.vendorPlug.drawWatts;
  }
  setLoadWatts(watts) {
    if (!inRange(watts, PLUG_WATTS)) throw new RangeError("Load must be between 1 and 3000 W.");
    this.vendorPlug.drawWatts = watts;
  }
  getPowerUsage() {
    if (!this.isOn() || this.getStatusName() !== "Online") return 0;
    return this.vendorPlug.drawWatts;
  }
  getSummary() {
    return this.isOn() ? `ON \u2022 Drawing ${this.getPowerUsage()}W` : "OFF \u2022 0W";
  }
};
var SensorDeviceAdapter = class _SensorDeviceAdapter extends BaseDevice {
  constructor(id, name, brand, roomId, sensorKind, eventBus, vendorSensor) {
    super(id, name, brand, "Sensor", roomId, eventBus);
    this.sensorKind = sensorKind;
    this.vendorSensor = vendorSensor;
  }
  sensorKind;
  vendorSensor;
  copyDevice(id, name, roomId) {
    const vendor = new VendorSensorUnit(this.getReading());
    vendor.setSensorEnabled(this.isOn());
    return new _SensorDeviceAdapter(id, name, this.brand, roomId, this.sensorKind, this.eventBus, vendor);
  }
  isOn() {
    return this.vendorSensor.enabled;
  }
  performTurnOn() {
    this.vendorSensor.setSensorEnabled(true);
  }
  performTurnOff() {
    this.vendorSensor.setSensorEnabled(false);
  }
  getSensorKind() {
    return this.sensorKind;
  }
  getReading() {
    return this.vendorSensor.currentValue;
  }
  updateReading(value) {
    if (!Number.isFinite(value) || this.sensorKind === "Smoke" && (value < 0 || value > 100) || this.sensorKind === "Power" && value < 0) {
      return "Blocked: Invalid sensor reading.";
    }
    if (!this.isOn() || this.getStatusName() !== "Online") {
      return `Sensor ${this.name} is inactive or ${this.getStatusName()}.`;
    }
    this.vendorSensor.recordValue(value);
    const unit = this.sensorKind === "Temperature" ? "\xB0C" : this.sensorKind === "Power" ? "W" : "% Smoke";
    const message = `${this.name} reported ${value}${unit}.`;
    this.eventBus.notify({
      type: "SENSOR_UPDATED",
      sourceId: this.id,
      sourceName: this.name,
      roomId: this.roomId,
      sensorKind: this.sensorKind,
      value,
      message,
      timestamp: (/* @__PURE__ */ new Date()).toLocaleTimeString()
    });
    return message;
  }
  getPowerUsage() {
    return this.isOn() && this.getStatusName() === "Online" ? 2 : 0;
  }
  getSummary() {
    const unit = this.sensorKind === "Temperature" ? "\xB0C" : this.sensorKind === "Power" ? "W" : "% Smoke";
    return this.isOn() ? `Reading: ${this.getReading()}${unit}` : "Sensor Disabled";
  }
};

// src/domain/factories/DeviceFactories.ts
var BrandADeviceFactory = class {
  constructor(eventBus, brandName = "Philips") {
    this.eventBus = eventBus;
    this.brandName = brandName;
  }
  eventBus;
  brandName;
  createLight(id, name, roomId) {
    const raw = new BrandAVendorLight();
    raw.switchLight(true);
    return new BrandALightAdapter(id, name, roomId, this.eventBus, raw, this.brandName);
  }
  createThermostat(id, name, roomId) {
    const raw = new BrandAVendorThermostat();
    return new BrandAThermostatAdapter(id, name, roomId, this.eventBus, raw, this.brandName);
  }
  createPlug(id, name, roomId, loadWatts = 180) {
    const raw = new BrandAVendorPlug();
    raw.applianceWatts = loadWatts;
    raw.connectPower();
    return new BrandAPlugAdapter(id, name, roomId, this.eventBus, raw, this.brandName);
  }
  createSensor(id, name, roomId, kind, initialValue = 24) {
    const raw = new VendorSensorUnit(initialValue);
    return new SensorDeviceAdapter(
      id,
      name,
      this.brandName,
      roomId,
      kind,
      this.eventBus,
      raw
    );
  }
};
var BrandBDeviceFactory = class {
  constructor(eventBus) {
    this.eventBus = eventBus;
  }
  eventBus;
  brandName = "Xiaomi";
  createLight(id, name, roomId) {
    const raw = new BrandBVendorLight();
    raw.writeLampCode(1);
    return new BrandBLightAdapter(id, name, roomId, this.eventBus, raw);
  }
  createThermostat(id, name, roomId) {
    const raw = new BrandBVendorThermostat();
    return new BrandBThermostatAdapter(id, name, roomId, this.eventBus, raw);
  }
  createPlug(id, name, roomId, loadWatts = 250) {
    const raw = new BrandBVendorPlug();
    raw.drawWatts = loadWatts;
    raw.applyStateText("ON");
    return new BrandBPlugAdapter(id, name, roomId, this.eventBus, raw);
  }
  createSensor(id, name, roomId, kind, initialValue = 24) {
    const raw = new VendorSensorUnit(initialValue);
    return new SensorDeviceAdapter(
      id,
      name,
      this.brandName,
      roomId,
      kind,
      this.eventBus,
      raw
    );
  }
};

// src/domain/observer/Observer.ts
var EventSubject = class {
  observers = [];
  subscribe(observer) {
    if (!this.observers.includes(observer)) {
      this.observers.push(observer);
    }
  }
  unsubscribe(observer) {
    this.observers = this.observers.filter((obs) => obs !== observer);
  }
  notify(event) {
    for (const observer of this.observers) {
      observer.update(event);
    }
  }
};

// src/domain/proxy/DeviceAccessProxy.ts
var DeviceAccessProxy = class {
  constructor(realComponent, getActiveUser, eventBus) {
    this.realComponent = realComponent;
    this.getActiveUser = getActiveUser;
    this.eventBus = eventBus;
  }
  realComponent;
  getActiveUser;
  eventBus;
  getId() {
    return this.realComponent.getId();
  }
  getName() {
    return this.realComponent.getName();
  }
  canControl() {
    const user = this.getActiveUser();
    if (user.role === "Owner" || user.role === "Member") {
      return { allowed: true };
    }
    const targetDevices = this.realComponent.getDevices();
    const unauthorizedDevice = targetDevices.find(
      (d) => !user.allowedRoomIds.includes(d.roomId)
    );
    if (unauthorizedDevice) {
      const reason = `Access Denied: Guest "${user.name}" cannot control "${this.realComponent.getName()}".`;
      this.eventBus.notify({
        type: "ACCESS_DENIED",
        sourceId: this.getId(),
        sourceName: this.getName(),
        message: reason,
        timestamp: (/* @__PURE__ */ new Date()).toLocaleTimeString()
      });
      return { allowed: false, reason };
    }
    return { allowed: true };
  }
  turnOn() {
    const check2 = this.canControl();
    if (!check2.allowed) return check2.reason;
    return this.realComponent.turnOn();
  }
  turnOff() {
    const check2 = this.canControl();
    if (!check2.allowed) return check2.reason;
    return this.realComponent.turnOff();
  }
  executeAuthorizedAction(action) {
    const check2 = this.canControl();
    if (!check2.allowed) return check2.reason;
    return action();
  }
  getPowerUsage() {
    return this.realComponent.getPowerUsage();
  }
  getDevices() {
    return this.realComponent.getDevices();
  }
};

// src/domain/strategy/EnergyStrategy.ts
var ACTIVE_HOURS = 10;
var RATE_PER_KWH = 0.15;
function read(device) {
  const on = device.isOn();
  if (device.category === "Light")
    return { on, brightness: device.getBrightness() };
  if (device.category === "Thermostat")
    return {
      on,
      celsius: device.getTemperatureCelsius()
    };
  return { on };
}
function equal(a, b) {
  return a.on === b.on && a.brightness === b.brightness && a.celsius === b.celsius;
}
function expectedWatts(device, target) {
  if (!target.on) return 0;
  if (target.brightness !== void 0)
    return device.wattsAtBrightness(target.brightness);
  if (target.celsius !== void 0)
    return device.wattsAtTemperature(target.celsius);
  return device.getLoadWatts();
}
var EnergyStrategy = class {
  constructor(history = /* @__PURE__ */ new WeakMap()) {
    this.history = history;
  }
  history;
  // A policy change is reversible. Manual and scene edits become the new
  // reference for that device only. Previews never write to this history.
  plan(device) {
    if (device.getStatusName() !== "Online" || device.category === "Sensor" || device.product?.keepPowered)
      return;
    const current = read(device);
    const previous = this.history.get(device);
    const reference = previous && equal(previous.applied, current) ? previous.reference : current;
    return { current, reference, target: this.setting(reference) };
  }
  applyPolicy(devices) {
    for (const device of devices) {
      const plan = this.plan(device);
      if (!plan) continue;
      const { current, reference, target } = plan;
      if (target.on !== current.on) {
        if (target.on) device.turnOn();
        else device.turnOff();
      }
      if (target.on && target.brightness !== void 0 && target.brightness !== current.brightness) {
        device.setBrightness(target.brightness);
      }
      if (target.on && target.celsius !== void 0 && target.celsius !== current.celsius) {
        device.setTemperatureCelsius(target.celsius);
      }
      this.history.set(device, { reference, applied: read(device) });
    }
    return `Applied ${this.name}. ${this.description}`;
  }
  estimateDailyKwh(devices) {
    const watts = devices.reduce((sum, device) => {
      const plan = this.plan(device);
      return sum + (plan ? expectedWatts(device, plan.target) : device.getPowerUsage());
    }, 0);
    return watts * ACTIVE_HOURS / 1e3;
  }
};
var ComfortEnergyStrategy = class extends EnergyStrategy {
  name = "Comfort";
  description = "Turns lights up to 100% and sets AC units to 21\xB0C. Restores saved plug states.";
  setting(base) {
    if (base.brightness !== void 0) return { on: true, brightness: 100 };
    if (base.celsius !== void 0) return { on: true, celsius: 21 };
    return base;
  }
};
function efficientAC(base, celsius) {
  if (base.on && base.celsius !== void 0 && Math.abs(base.celsius - AC.lowestPower) > Math.abs(celsius - AC.lowestPower)) {
    return { on: true, celsius };
  }
  return base;
}
var EcoEnergyStrategy = class extends EnergyStrategy {
  name = "Eco";
  description = "Caps lights at 65%, targets 25\xB0C when it saves power and restores saved plug states.";
  setting(base) {
    if (base.brightness !== void 0)
      return { ...base, brightness: Math.min(base.brightness, 65) };
    return efficientAC(base, 25);
  }
};
var AwayEnergyStrategy = class extends EnergyStrategy {
  name = "Away";
  description = "Switches off lights and nonessential plugs. Targets 28\xB0C when it saves power.";
  setting(base) {
    return base.celsius === void 0 ? { on: false } : efficientAC(base, 28);
  }
};
var EnergyManager = class {
  history = /* @__PURE__ */ new WeakMap();
  strategies = {
    Comfort: new ComfortEnergyStrategy(this.history),
    Eco: new EcoEnergyStrategy(this.history),
    Away: new AwayEnergyStrategy(this.history)
  };
  activeStrategy = this.strategies.Comfort;
  getActiveStrategy() {
    return this.activeStrategy;
  }
  setStrategy(policyName, devices) {
    this.activeStrategy = this.strategies[policyName];
    return this.activeStrategy.applyPolicy(devices);
  }
  comparePolicies(devices) {
    const comfortKwh = this.strategies.Comfort.estimateDailyKwh(devices);
    return Object.values(this.strategies).map((strategy) => {
      const dailyKwh = strategy.estimateDailyKwh(devices);
      return {
        policy: strategy.name,
        description: strategy.description,
        dailyKwh,
        dailyCostUsd: Math.round(dailyKwh * RATE_PER_KWH * 100) / 100,
        savingsPercent: comfortKwh ? Math.round(100 * (1 - dailyKwh / comfortKwh)) : 0,
        isActive: strategy === this.activeStrategy
      };
    });
  }
};

// src/domain/SmartHomeFacade.ts
var SmartHomeFacade = class _SmartHomeFacade {
  // Singleton: all providers in this runtime share one hub and its subscriptions.
  static instance;
  static getInstance() {
    return _SmartHomeFacade.instance ??= new _SmartHomeFacade();
  }
  nextCopyId = 1;
  eventBus = new EventSubject();
  factories = /* @__PURE__ */ new Map();
  brandList = [...brands];
  types = [...products];
  getBrands() {
    return this.brandList;
  }
  getDeviceTypes() {
    return this.types;
  }
  addBrand(name, logo) {
    name = name.trim();
    if (!name || this.brandList.some((b) => b.name.toLowerCase() === name.toLowerCase()))
      return null;
    const brand = { name, logo };
    this.brandList.push(brand);
    this.factories.set(name, new BrandADeviceFactory(this.eventBus, name));
    this.notifyUI();
    return brand;
  }
  addDeviceType(name, base, photo) {
    name = name.trim();
    if (!name || !this.types.includes(base) || this.types.some((t) => t.name.toLowerCase() === name.toLowerCase()))
      return null;
    const type = { ...base, name, photo: photo || base.photo };
    this.types.push(type);
    this.notifyUI();
    return type;
  }
  isLastOwner(id) {
    const owners = this.getActiveHousehold().users.filter(
      (u) => u.role === "Owner"
    );
    return owners.length === 1 && owners[0].id === id;
  }
  nextSceneId = 1;
  get invoker() {
    return this.getCurrentContext().invoker;
  }
  get alertMonitor() {
    return this.getCurrentContext().alertMonitor;
  }
  homes = [];
  activeHomeId = "";
  uiListeners = [];
  patternTrace = [];
  constructor() {
    for (const { name } of this.brandList) {
      this.factories.set(
        name,
        name === "Xiaomi" ? new BrandBDeviceFactory(this.eventBus) : new BrandADeviceFactory(this.eventBus, name)
      );
    }
    const engineRouter = {
      update: (event) => {
        const ctx = this.getCurrentContext();
        if (!ctx) return;
        ctx.alertMonitor.update(event);
        ctx.automationEngine.update(event);
        this.notifyUI();
      }
    };
    this.eventBus.subscribe(engineRouter);
    this.seedDefaultHomes();
  }
  householdServices(root) {
    const invoker = new CommandInvoker();
    const alertMonitor = new AlertMonitor(() => {
      for (const device of root.getDevices()) {
        if (device.category === "Plug" && device.isOn()) device.turnOff();
      }
      this.recordTrace("[Chain of Responsibility] Critical alert requested a plug shutoff.");
    });
    return { invoker, alertMonitor, automationEngine: new AutomationEngine(invoker) };
  }
  // ---- UI Subscription Helper ----
  onChange(listener) {
    this.uiListeners.push(listener);
    return () => {
      this.uiListeners = this.uiListeners.filter((l) => l !== listener);
    };
  }
  notifyUI() {
    this.uiListeners.forEach((fn) => fn());
  }
  recordTrace(entry) {
    const time = (/* @__PURE__ */ new Date()).toLocaleTimeString();
    this.patternTrace.unshift(`${time} \u2014 ${entry}`);
    if (this.patternTrace.length > 40) this.patternTrace.pop();
  }
  getPatternTrace() {
    return this.patternTrace;
  }
  // ---- Module 1: Households & Users (PROXY) ----
  getHouseholds() {
    return this.homes.map((h) => h.household);
  }
  getActiveHousehold() {
    return this.getCurrentContext().household;
  }
  switchHousehold(householdId, password) {
    const home = this.homes.find((h) => h.household.id === householdId);
    return !!home && this.selectProfile(home, home.activeUserId, password);
  }
  selectProfile(home, id, password) {
    const target = home.household.users.find((user) => user.id === id);
    if (!target) return false;
    if (home === this.getCurrentContext() && this.getActiveUser().id === id) return true;
    const change = new ProfileSwitchProxy({
      switchTo: (user) => {
        this.activeHomeId = home.household.id;
        home.activeUserId = user.id;
        this.recordTrace(`[Proxy] ${user.name} (${user.role}) in ${home.household.name}.`);
        this.notifyUI();
        return true;
      }
    });
    return change.switchTo(target, password);
  }
  createHousehold(name, ownerName) {
    if (this.getActiveUser().role !== "Owner") throw new Error("Only owners can create homes.");
    const id = `home-${Date.now()}`;
    const room1 = new DeviceGroup(
      `room-${Date.now()}-1`,
      "Main Living Room",
      "Room"
    );
    const floor1 = new DeviceGroup(
      `floor-${Date.now()}-1`,
      "Ground Floor",
      "Floor"
    );
    floor1.add(room1);
    const homeRoot = new DeviceGroup(id, name, "Home");
    homeRoot.add(floor1);
    const owner = {
      id: `user-${Date.now()}`,
      name: ownerName,
      role: "Owner",
      allowedRoomIds: [room1.getId()]
    };
    const ctx = {
      household: { id, name, users: [owner] },
      activeUserId: owner.id,
      homeGroup: homeRoot,
      scenes: [],
      ...this.householdServices(homeRoot),
      energyManager: new EnergyManager()
    };
    const starterLight = this.factories.get("Philips").createLight(`dev-${Date.now()}`, "Main Lamp", room1.getId());
    room1.add(starterLight);
    this.homes.push(ctx);
    this.activeHomeId = id;
    this.recordTrace(
      `[Facade -> Composite] Created new household "${name}" with owner "${ownerName}".`
    );
    this.notifyUI();
    return ctx.household;
  }
  getActiveUser() {
    const ctx = this.getCurrentContext();
    return ctx.household.users.find((u) => u.id === ctx.activeUserId) ?? ctx.household.users[0];
  }
  switchActiveUser(userId, password) {
    return this.selectProfile(this.getCurrentContext(), userId, password);
  }
  registerUser(name, role, allowedRoomIds) {
    const actor = this.getActiveUser();
    if (actor.role !== "Owner") {
      return `Only an Owner can register new household users (current role: ${actor.role}).`;
    }
    const ctx = this.getCurrentContext();
    const newUser = {
      id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name,
      role,
      allowedRoomIds
    };
    ctx.household.users.push(newUser);
    this.recordTrace(
      `[Proxy] Owner registered user "${name}" with role ${role}.`
    );
    this.notifyUI();
    return `User "${name}" (${role}) added to ${ctx.household.name}.`;
  }
  updateUserRole(userId, newRole) {
    const actor = this.getActiveUser();
    if (actor.role !== "Owner") {
      return `Only an Owner can change user roles.`;
    }
    const ctx = this.getCurrentContext();
    const target = ctx.household.users.find((u) => u.id === userId);
    if (!target) return "User not found.";
    if (newRole !== "Owner" && this.isLastOwner(userId)) {
      return "Every household needs an owner. Make another resident an owner first.";
    }
    target.role = newRole;
    this.recordTrace(`[Proxy] Updated "${target.name}" role to ${newRole}.`);
    this.notifyUI();
    return `Updated ${target.name} to ${newRole}.`;
  }
  toggleGuestRoomPermission(userId, roomId) {
    const actor = this.getActiveUser();
    if (actor.role !== "Owner") {
      return `Only an Owner can edit Guest room permissions.`;
    }
    const ctx = this.getCurrentContext();
    const target = ctx.household.users.find((u) => u.id === userId);
    if (!target) return "User not found.";
    if (target.allowedRoomIds.includes(roomId)) {
      target.allowedRoomIds = target.allowedRoomIds.filter(
        (id) => id !== roomId
      );
    } else {
      target.allowedRoomIds = [...target.allowedRoomIds, roomId];
    }
    this.recordTrace(
      `[Proxy] Updated Guest room whitelist for "${target.name}".`
    );
    this.notifyUI();
    return `Updated allowed rooms for ${target.name}.`;
  }
  // Wraps any component (Device, Group, Room, Floor) in a Protection Proxy
  wrapWithProxy(component) {
    return new DeviceAccessProxy(
      component,
      () => this.getActiveUser(),
      this.eventBus
    );
  }
  // ---- Module 2: Device Catalog & Integration (ABSTRACT FACTORY, ADAPTER, STATE) ----
  registerDevice(params) {
    if (params.product && params.product.category !== params.category)
      throw new Error("Device controls must match the selected type.");
    const legacy = params.brand === "BrandA (Philips)" ? "Philips" : params.brand === "BrandB (Xiaomi)" ? "Xiaomi" : params.brand;
    const factory = this.factories.get(params.brand) ?? this.factories.get(legacy);
    if (!factory || !this.getRooms().some((r) => r.getId() === params.roomId))
      throw new Error("Choose a valid brand and room.");
    const id = `dev-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    let device;
    const kind = params.product?.sensorKind ?? params.sensorKind ?? "Temperature";
    if (params.category === "Light") {
      device = factory.createLight(id, params.name, params.roomId);
    } else if (params.category === "Thermostat") {
      device = factory.createThermostat(id, params.name, params.roomId);
    } else if (params.category === "Plug") {
      const watts = params.loadWatts ?? params.product?.watts ?? 200;
      if (!inRange(watts, PLUG_WATTS)) throw new RangeError("Load must be between 1 and 3000 W.");
      device = factory.createPlug(id, params.name, params.roomId, watts);
    } else {
      device = factory.createSensor(
        id,
        params.name,
        params.roomId,
        kind,
        kind === "Power" ? 450 : kind === "Smoke" ? 0 : 24
      );
    }
    device.product = params.product;
    const room = this.findGroupById(params.roomId);
    if (room) {
      room.add(device);
    }
    this.recordTrace(
      `[Abstract Factory -> Adapter -> Composite] Registered ${params.brand} ${params.category} "${params.name}".`
    );
    this.notifyUI();
    return device;
  }
  duplicateDevice(deviceId, name, roomId) {
    const source = this.findDeviceById(deviceId);
    const room = this.getRooms().find((candidate) => candidate.getId() === roomId);
    if (!source || !room || !name.trim()) throw new Error("Choose a device, name and room.");
    const copy = source.clone(`dev-copy-${this.nextCopyId++}`, name.trim(), roomId);
    room.add(copy);
    this.recordTrace(`[Prototype] Copied device "${source.getName()}" to "${copy.getName()}".`);
    this.notifyUI();
    return copy;
  }
  setDeviceConnectionState(deviceId, status) {
    const device = this.findDeviceById(deviceId);
    if (!device) return "Device not found.";
    if (status === "Online") device.setState(new OnlineState());
    else if (status === "Offline") device.setState(new OfflineState());
    else device.setState(new FaultState());
    this.recordTrace(
      `[State -> Observer] "${device.getName()}" transitioned to ${status}State.`
    );
    this.notifyUI();
    return `${device.getName()} is now ${status}.`;
  }
  adjustLightBrightness(deviceId, brightness) {
    const dev = this.findDeviceById(deviceId);
    if (!dev || dev.category !== "Light") return "Light not found.";
    const proxy = this.wrapWithProxy(dev);
    const cmd = new SetBrightnessCommand(
      dev,
      brightness,
      proxy
    );
    const rec = this.invoker.executeCommand(cmd, this.getActiveUser().name);
    this.recordTrace(
      `[Proxy -> Command -> Adapter] ${this.getActiveUser().name}: ${rec.result}`
    );
    this.notifyUI();
    return rec.result;
  }
  adjustThermostatTemp(deviceId, celsius) {
    const dev = this.findDeviceById(deviceId);
    if (!dev || dev.category !== "Thermostat") return "Thermostat not found.";
    const proxy = this.wrapWithProxy(dev);
    const cmd = new SetTemperatureCommand(
      dev,
      celsius,
      proxy
    );
    const rec = this.invoker.executeCommand(cmd, this.getActiveUser().name);
    this.recordTrace(
      `[Proxy -> Command -> Adapter] ${this.getActiveUser().name}: ${rec.result}`
    );
    this.notifyUI();
    return rec.result;
  }
  // ---- Module 3: Rooms, Groups & Scenes (COMPOSITE & COMMAND) ----
  getHomeHierarchy() {
    return this.getCurrentContext().homeGroup;
  }
  getFloors() {
    return this.getHomeHierarchy().getChildren().filter(
      (c) => c instanceof DeviceGroup && c.level === "Floor"
    );
  }
  getRooms() {
    return this.getFloors().flatMap(
      (floor) => floor.getChildren().filter(
        (c) => c instanceof DeviceGroup && c.level === "Room"
      )
    );
  }
  getAllDevices() {
    return this.getHomeHierarchy().getDevices();
  }
  getSensors() {
    return this.getAllDevices().filter(
      (d) => d.category === "Sensor"
    );
  }
  nextPlaceId = 1;
  createFloor(name) {
    name = name.trim();
    if (!name || this.getFloors().some(
      (f) => f.getName().toLowerCase() === name.toLowerCase()
    ))
      return null;
    const floor = new DeviceGroup(
      "floor-added-" + this.nextPlaceId++,
      name,
      "Floor"
    );
    this.getHomeHierarchy().add(floor);
    this.recordTrace("[Composite] Added floor " + name);
    this.notifyUI();
    return floor;
  }
  createRoom(floorId, roomName) {
    const floor = this.findGroupById(floorId);
    roomName = roomName.trim();
    if (!floor || floor.level !== "Floor" || !roomName || this.getRooms().some(
      (r) => r.getName().toLowerCase() === roomName.toLowerCase()
    ))
      return null;
    const room = new DeviceGroup(
      "room-added-" + this.nextPlaceId++,
      roomName,
      "Room"
    );
    floor.add(room);
    this.recordTrace(
      `[Composite] Added Room "${roomName}" under "${floor.getName()}".`
    );
    this.notifyUI();
    return room;
  }
  createNestedDeviceGroup(roomId, groupName, deviceIds) {
    const room = this.findGroupById(roomId);
    if (!room) return null;
    const subGroup = new DeviceGroup(`grp-${Date.now()}`, groupName, "Group");
    for (const devId of deviceIds) {
      const dev = room.getChildren().find((c) => c.getId() === devId && !(c instanceof DeviceGroup));
      if (dev) {
        room.remove(devId);
        subGroup.add(dev);
      }
    }
    room.add(subGroup);
    this.recordTrace(
      `[Composite] Created nested group "${groupName}" with ${deviceIds.length} device(s) inside "${room.getName()}".`
    );
    this.notifyUI();
    return subGroup;
  }
  setComponentPower(componentId, turnOn) {
    const comp = this.findGroupById(componentId) ?? this.findDeviceById(componentId);
    if (!comp) return "Target not found.";
    const proxy = this.wrapWithProxy(comp);
    const cmd = turnOn ? new TurnOnCommand(proxy) : new TurnOffCommand(proxy);
    const rec = this.invoker.executeCommand(cmd, this.getActiveUser().name);
    this.recordTrace(
      `[Proxy -> Command -> Composite/State] ${this.getActiveUser().name}: ${rec.result}`
    );
    this.notifyUI();
    return rec.result;
  }
  getScenes() {
    return this.getCurrentContext().scenes;
  }
  validateSceneName(name) {
    if (!name.trim()) throw new Error("Enter a scene name.");
    if (this.getScenes().some((scene) => scene.sceneName.toLowerCase() === name.trim().toLowerCase())) {
      throw new Error("A scene with that name already exists.");
    }
  }
  duplicateScene(sceneId, name, actions) {
    const scene = this.getScenes().find((candidate) => candidate.id === sceneId);
    if (!scene) throw new Error("Choose a scene.");
    this.validateSceneName(name);
    const copy = scene.clone(`scene-copy-${this.nextCopyId++}`, name.trim(), actions);
    this.getCurrentContext().scenes.push(copy);
    this.recordTrace(`[Prototype] Copied scene "${scene.sceneName}" to "${copy.sceneName}".`);
    this.notifyUI();
    return copy;
  }
  activateScene(sceneId) {
    const scene = this.getScenes().find((s) => s.id === sceneId);
    if (!scene) return "Scene not found.";
    const rec = this.invoker.executeCommand(scene, this.getActiveUser().name);
    this.recordTrace(
      `[Command (MacroCommand) -> Proxy] ${this.getActiveUser().name}: ${rec.result}`
    );
    this.notifyUI();
    return rec.result;
  }
  createCustomScene(name, summary, actions) {
    name = name.trim();
    this.validateSceneName(name);
    if (!actions.length) throw new Error("Add at least one action.");
    const commands = [];
    const descriptions = [];
    for (const action of actions) {
      const device = this.findDeviceById(action.componentId);
      const target = device ?? this.findGroupById(action.componentId);
      if (!target || !target.getDevices().length) throw new Error("Choose a target with at least one device.");
      const proxy = this.wrapWithProxy(target);
      const label = target.getName();
      if ("brightness" in action) {
        if (device?.category !== "Light" || !inRange(action.brightness, BRIGHTNESS)) {
          throw new Error("Select a light and a brightness between 10% and 100%.");
        }
        commands.push(
          new TurnOnCommand(proxy),
          new SetBrightnessCommand(device, action.brightness, proxy)
        );
        descriptions.push(`${label} at ${action.brightness}%`);
      } else if ("celsius" in action) {
        if (device?.category !== "Thermostat" || !inRange(action.celsius, AC)) {
          throw new Error(`Select an AC and a temperature from ${AC.min} to ${AC.max}\xB0C.`);
        }
        commands.push(
          new TurnOnCommand(proxy),
          new SetTemperatureCommand(device, action.celsius, proxy)
        );
        descriptions.push(`${label} at ${action.celsius}\xB0C`);
      } else {
        commands.push(action.turnOn ? new TurnOnCommand(proxy) : new TurnOffCommand(proxy));
        descriptions.push(`${label} ${action.turnOn ? "on" : "off"}`);
      }
    }
    const scene = new SceneMacroCommand(
      `scene-custom-${this.nextSceneId++}`,
      name,
      summary.trim() || descriptions.join(" \xB7 "),
      commands
    );
    this.getCurrentContext().scenes.push(scene);
    this.recordTrace(
      `[Command] Created custom Scene "${name}" with ${commands.length} actions.`
    );
    this.notifyUI();
    return scene;
  }
  // ---- Module 4: Automation Rules, Schedules & History (BUILDER & COMMAND) ----
  getAutomationRules() {
    return this.getCurrentContext().automationEngine.getRules();
  }
  createAutomationRule(params) {
    const target = this.findGroupById(params.targetComponentId) ?? this.findDeviceById(params.targetComponentId);
    if (!target) throw new Error("Target device or group not found.");
    const cmd = params.actionType === "TURN_ON" ? new TurnOnCommand(target) : new TurnOffCommand(target);
    const builder = new AutomationRuleBuilder().setId(`rule-${Date.now()}`).setName(params.name).thenExecute(cmd);
    if (params.sensorId && params.operator && params.threshold !== void 0) {
      const sensor = this.findDeviceById(params.sensorId);
      builder.whenSensor(
        params.sensorId,
        sensor?.getName() ?? "Sensor",
        params.operator,
        params.threshold
      );
    }
    if (params.scheduleTime) {
      builder.onDailySchedule(params.scheduleTime);
    }
    const rule = builder.build();
    this.getCurrentContext().automationEngine.addRule(rule);
    this.recordTrace(
      `[Builder] Built and registered AutomationRule "${rule.name}".`
    );
    this.notifyUI();
    return rule;
  }
  duplicateAutomationRule(ruleId, name, changes = {}) {
    const rule = this.getAutomationRules().find((candidate) => candidate.id === ruleId);
    if (!rule || !name.trim()) throw new Error("Choose a rule and enter a name.");
    const copy = rule.clone(`rule-copy-${this.nextCopyId++}`, name.trim(), changes);
    this.getCurrentContext().automationEngine.addRule(copy);
    this.recordTrace(`[Prototype] Copied rule "${rule.name}" to "${copy.name}" (disabled).`);
    this.notifyUI();
    return copy;
  }
  toggleAutomationRule(ruleId) {
    this.getCurrentContext().automationEngine.toggleRule(ruleId);
    this.recordTrace(`[Facade] Toggled automation rule ${ruleId}.`);
    this.notifyUI();
  }
  deleteAutomationRule(ruleId) {
    this.getCurrentContext().automationEngine.removeRule(ruleId);
    this.notifyUI();
  }
  simulateScheduledTime(timeHHMM) {
    const count = this.getCurrentContext().automationEngine.triggerScheduledTime(timeHHMM);
    this.recordTrace(
      `[Command] Simulated clock at ${timeHHMM} -> ${count} scheduled rule(s) executed.`
    );
    this.notifyUI();
    return count > 0 ? `Clock ${timeHHMM}: Executed ${count} scheduled rule(s).` : `Clock ${timeHHMM}: No active rules scheduled for this time.`;
  }
  getExecutionHistory() {
    return this.invoker.getHistory();
  }
  canUndo() {
    const user = this.getActiveUser();
    return this.invoker.canUndo(user.role === "Guest" ? user.allowedRoomIds : void 0);
  }
  undoLastCommand() {
    if (!this.canUndo()) return "No command available to undo.";
    const rec = this.invoker.undoLast(this.getActiveUser().name);
    if (!rec) return "No command available to undo.";
    this.recordTrace(
      `[Command] ${this.getActiveUser().name} executed UNDO: ${rec.result}`
    );
    this.notifyUI();
    return rec.result;
  }
  // ---- Module 5: Monitoring, Live Sensors & Alert Escalation (OBSERVER & CHAIN OF RESPONSIBILITY) ----
  updateSensorReading(sensorId, newValue) {
    const dev = this.findDeviceById(sensorId);
    if (!dev || dev.category !== "Sensor") return "Sensor not found.";
    const result = dev.updateReading(newValue);
    this.recordTrace(`[Observer -> AutomationEngine & AlertChain] ${result}`);
    this.notifyUI();
    return result;
  }
  getAlerts() {
    return this.alertMonitor.getAlerts();
  }
  triggerManualAlert(urgency, title, details) {
    const alert = this.alertMonitor.raiseAlert(urgency, title, details);
    this.recordTrace(
      `[Chain of Responsibility] Routed ${urgency} alert via ${alert.handledBy} -> ${alert.routedTo}.`
    );
    this.notifyUI();
    return alert;
  }
  clearAlerts() {
    this.alertMonitor.clearAlerts();
    this.notifyUI();
  }
  // ---- Module 6: Energy Policies & Reporting (STRATEGY) ----
  getActiveEnergyPolicy() {
    return this.getCurrentContext().energyManager.getActiveStrategy().name;
  }
  switchEnergyPolicy(policy) {
    const actor = this.getActiveUser();
    if (actor.role === "Guest") {
      const msg = `Access Denied: Guest "${actor.name}" cannot change home-wide Energy Policy.`;
      this.alertMonitor.raiseAlert("MEDIUM", "Restricted Guest Attempt", msg);
      this.notifyUI();
      return msg;
    }
    const ctx = this.getCurrentContext();
    const result = ctx.energyManager.setStrategy(policy, this.getAllDevices());
    this.recordTrace(
      `[Strategy -> Composite] Switched to ${policy}Strategy: ${result}`
    );
    this.notifyUI();
    return result;
  }
  getEnergyComparison() {
    const ctx = this.getCurrentContext();
    return ctx.energyManager.comparePolicies(this.getAllDevices());
  }
  getTotalLiveWatts() {
    return this.getHomeHierarchy().getPowerUsage();
  }
  // ---- Lookup Helpers ----
  getCurrentContext() {
    return this.homes.find((h) => h.household.id === this.activeHomeId) ?? this.homes[0];
  }
  findGroupById(groupId) {
    const search = (group) => {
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
  findDeviceById(deviceId) {
    return this.getAllDevices().find((d) => d.getId() === deviceId);
  }
  // ---- Seed Clean Realistic Demo Data ----
  seedDefaultHomes() {
    const home1Root = new DeviceGroup("home-1", "Cairo Family Villa", "Home");
    const groundFloor = new DeviceGroup(
      "floor-ground",
      "Ground Floor",
      "Floor"
    );
    const firstFloor = new DeviceGroup("floor-first", "First Floor", "Floor");
    const livingRoom = new DeviceGroup("room-living", "Living Room", "Room");
    const kitchen = new DeviceGroup("room-kitchen", "Kitchen", "Room");
    const masterBedroom = new DeviceGroup(
      "room-master",
      "Master Bedroom",
      "Room"
    );
    groundFloor.add(livingRoom);
    groundFloor.add(kitchen);
    firstFloor.add(masterBedroom);
    home1Root.add(groundFloor);
    home1Root.add(firstFloor);
    const brandA = this.factories.get("Philips");
    const brandB = this.factories.get("Xiaomi");
    const ceilingLightsGroup = new DeviceGroup(
      "grp-living-lights",
      "Living Room Lamps",
      "Group"
    );
    const mainLight = brandA.createLight(
      "dev-l1",
      "Table Lamp",
      livingRoom.getId()
    );
    const tvWallLight = brandB.createLight(
      "dev-l2",
      "Mood Light",
      livingRoom.getId()
    );
    ceilingLightsGroup.add(mainLight);
    ceilingLightsGroup.add(tvWallLight);
    const samsung = this.factories.get("Samsung");
    const livingAC = samsung.createThermostat(
      "dev-t1",
      "Air Conditioner",
      livingRoom.getId()
    );
    const livingTempSensor = brandB.createSensor(
      "dev-s1",
      "Room Thermometer",
      livingRoom.getId(),
      "Temperature",
      25
    );
    const tv = samsung.createPlug(
      "dev-tv",
      "Smart TV",
      livingRoom.getId(),
      110
    );
    const fridge = samsung.createPlug(
      "dev-fridge",
      "Refrigerator",
      kitchen.getId(),
      150
    );
    tv.product = products.find((p) => p.name === "Television");
    fridge.product = products.find((p) => p.name === "Refrigerator");
    tvWallLight.product = products.find((p) => p.name === "Mood light");
    livingRoom.add(ceilingLightsGroup);
    livingRoom.add(tv);
    kitchen.add(fridge);
    livingRoom.add(livingAC);
    livingRoom.add(livingTempSensor);
    const kitchenLight = brandA.createLight(
      "dev-l3",
      "Kitchen Lamp",
      kitchen.getId()
    );
    const kettlePlug = brandB.createPlug(
      "dev-p1",
      "Smart Plug",
      kitchen.getId(),
      450
    );
    const smokeSensor = brandA.createSensor(
      "dev-s2",
      "Smoke Alarm",
      kitchen.getId(),
      "Smoke",
      5
    );
    const powerSensor = brandB.createSensor(
      "dev-s3",
      "Energy Meter",
      kitchen.getId(),
      "Power",
      1150
    );
    kitchen.add(kitchenLight);
    kitchen.add(kettlePlug);
    kitchen.add(smokeSensor);
    kitchen.add(powerSensor);
    const bedroomLight = brandB.createLight(
      "dev-l4",
      "Bedside Lamp",
      masterBedroom.getId()
    );
    const bedroomAC = brandB.createThermostat(
      "dev-t2",
      "Bedroom AC",
      masterBedroom.getId()
    );
    bedroomLight.product = products.find((p) => p.name === "Bedside lamp");
    kitchenLight.product = products.find((p) => p.name === "Floor lamp");
    masterBedroom.add(bedroomLight);
    masterBedroom.add(bedroomAC);
    const usersHome1 = [
      {
        id: "user-owner",
        name: "Omar",
        role: "Owner",
        allowedRoomIds: ["room-living", "room-kitchen", "room-master"]
      },
      {
        id: "user-member",
        name: "Sara",
        role: "Member",
        allowedRoomIds: ["room-living", "room-kitchen", "room-master"]
      },
      {
        id: "user-guest",
        name: "Ali",
        role: "Guest",
        allowedRoomIds: ["room-living"]
        // Restricted strictly to Living Room!
      }
    ];
    const services = this.householdServices(home1Root);
    const hotRoomRule = new AutomationRuleBuilder().setId("rule-1").setName("Auto-Cool Living Room (> 29\xB0C)").whenSensor(livingTempSensor.getId(), livingTempSensor.getName(), ">", 29).thenExecute(new TurnOnCommand(livingAC)).build();
    const midnightLightsOffRule = new AutomationRuleBuilder().setId("rule-2").setName("Living Room Lamps Off (23:00)").onDailySchedule("23:00").thenExecute(new TurnOffCommand(ceilingLightsGroup)).build();
    services.automationEngine.addRule(hotRoomRule);
    services.automationEngine.addRule(midnightLightsOffRule);
    const ctx1 = {
      household: {
        id: "home-1",
        name: "Sakan My Lovely Home",
        users: usersHome1
      },
      activeUserId: "user-owner",
      homeGroup: home1Root,
      scenes: [],
      ...services,
      energyManager: new EnergyManager()
    };
    this.homes.push(ctx1);
    this.activeHomeId = "home-1";
    ctx1.scenes.push(
      new SceneMacroCommand(
        "scene-goodnight",
        "Good Night",
        "Switches off downstairs lamps, TV and smart plug, dims Bedside Lamp to 25%, sets Bedroom AC to 24\xB0C.",
        [
          new TurnOffCommand(this.wrapWithProxy(ceilingLightsGroup)),
          new TurnOffCommand(this.wrapWithProxy(kitchenLight)),
          new TurnOffCommand(this.wrapWithProxy(kettlePlug)),
          new TurnOffCommand(this.wrapWithProxy(tv)),
          new TurnOnCommand(this.wrapWithProxy(bedroomLight)),
          new SetBrightnessCommand(
            bedroomLight,
            25,
            this.wrapWithProxy(bedroomLight)
          ),
          new TurnOnCommand(this.wrapWithProxy(bedroomAC)),
          new SetTemperatureCommand(
            bedroomAC,
            24,
            this.wrapWithProxy(bedroomAC)
          )
        ]
      ),
      new SceneMacroCommand(
        "scene-away",
        "Away Mode",
        "Switches off lamps, the TV and smart plug. Keeps the refrigerator running.",
        [
          new TurnOffCommand(this.wrapWithProxy(ceilingLightsGroup)),
          new TurnOffCommand(this.wrapWithProxy(kitchenLight)),
          new TurnOffCommand(this.wrapWithProxy(kettlePlug)),
          new TurnOffCommand(this.wrapWithProxy(bedroomLight)),
          new TurnOffCommand(this.wrapWithProxy(tv)),
          new SetTemperatureCommand(livingAC, 27, this.wrapWithProxy(livingAC))
        ]
      ),
      new SceneMacroCommand(
        "scene-movie",
        "Movie Night",
        "Turns on the TV, dims the lamps to 20% and cools Living Room AC to 21\xB0C.",
        [
          new TurnOnCommand(this.wrapWithProxy(ceilingLightsGroup)),
          new TurnOnCommand(this.wrapWithProxy(tv)),
          new SetBrightnessCommand(
            mainLight,
            20,
            this.wrapWithProxy(mainLight)
          ),
          new SetBrightnessCommand(
            tvWallLight,
            20,
            this.wrapWithProxy(tvWallLight)
          ),
          new TurnOnCommand(this.wrapWithProxy(livingAC)),
          new SetTemperatureCommand(livingAC, 21, this.wrapWithProxy(livingAC))
        ]
      )
    );
    const home2Root = new DeviceGroup("home-2", "North Coast Chalet", "Home");
    const chaletFloor = new DeviceGroup("floor-chalet", "Main Level", "Floor");
    const loungeRoom = new DeviceGroup(
      "room-lounge",
      "Sea View Lounge",
      "Room"
    );
    chaletFloor.add(loungeRoom);
    home2Root.add(chaletFloor);
    loungeRoom.add(
      brandA.createLight("dev-c1", "Patio Lamp", loungeRoom.getId())
    );
    loungeRoom.add(
      brandB.createThermostat("dev-c2", "Lounge AC", loungeRoom.getId())
    );
    const ctx2 = {
      household: {
        id: "home-2",
        name: "Sakan Villa",
        users: [
          {
            id: "user-c-owner",
            name: "Omar",
            role: "Owner",
            allowedRoomIds: ["room-lounge"]
          },
          {
            id: "user-c-guest",
            name: "Ramy",
            role: "Guest",
            allowedRoomIds: ["room-lounge"]
          }
        ]
      },
      activeUserId: "user-c-owner",
      homeGroup: home2Root,
      scenes: [],
      ...this.householdServices(home2Root),
      energyManager: new EnergyManager()
    };
    this.homes.push(ctx2);
    this.recordTrace(
      "[Singleton + Facade] Shared hub initialized with 2 households and 13 GoF patterns."
    );
  }
};

// src/scenarios/demoScenario.ts
function check(result, message) {
  if (!result) throw new Error(message);
}
function printHeader(step, pattern, category) {
  console.log(`
----------------------------------------------------------------`);
  console.log(`[${step}/13] ${pattern} (${category})`);
  console.log(`----------------------------------------------------------------`);
}
function runAllPatternsDemo() {
  console.log("================================================================");
  console.log(" SMART HOME AUTOMATION & ENERGY MANAGEMENT \u2014 GoF PATTERNS DEMO  ");
  console.log("================================================================");
  printHeader(1, "Facade Pattern", "Structural");
  const hub = SmartHomeFacade.getInstance();
  console.log(`Active Household: ${hub.getActiveHousehold().name}`);
  console.log(`Initial Total Live Power: ${hub.getTotalLiveWatts()}W`);
  check(hub.getTotalLiveWatts() === 3211, "Initial home power");
  printHeader(2, "Abstract Factory Pattern", "Creational");
  const brandBPlug = hub.registerDevice({
    name: "Gaming Console Plug",
    brand: "BrandB (Xiaomi)",
    category: "Plug",
    roomId: "room-living",
    loadWatts: 180
  });
  console.log(`Created via BrandBDeviceFactory -> ${brandBPlug.getName()} [${brandBPlug.brand}]`);
  check(brandBPlug instanceof BrandBPlugAdapter && brandBPlug.getLoadWatts() === 180, "Xiaomi plug");
  printHeader(3, "Adapter Pattern", "Structural");
  const adaptResult = hub.adjustThermostatTemp("dev-t2", 20);
  console.log(`Adapted Celsius -> Vendor Fahrenheit: ${adaptResult}`);
  check(adaptResult.includes("68\xB0F"), "Celsius conversion");
  printHeader(4, "Composite Pattern", "Structural");
  console.log(`Ground Floor Power BEFORE off: ${hub.findGroupById("floor-ground")?.getPowerUsage()}W`);
  console.log(hub.setComponentPower("floor-ground", false));
  console.log(`Ground Floor Power AFTER off:  ${hub.findGroupById("floor-ground")?.getPowerUsage()}W`);
  check(hub.findGroupById("floor-ground")?.getPowerUsage() === 0, "Floor shutdown");
  printHeader(5, "Command Pattern (Scenes, History & Undo)", "Behavioral");
  console.log(`Undo previous floor action -> ${hub.undoLastCommand()}`);
  check(hub.findGroupById("floor-ground")?.getPowerUsage() === 2203, "Undo floor shutdown");
  const movie = hub.activateScene("scene-movie");
  console.log(`Execute Macro Scene        -> ${movie}`);
  console.log(`Execution History Entries  -> ${hub.getExecutionHistory().length} recorded`);
  check(movie.includes("6 actions") && hub.getExecutionHistory().length === 4, "Movie scene and history");
  printHeader(6, "Protection Proxy Pattern", "Structural");
  hub.switchActiveUser("user-guest");
  console.log(`Active User: ${hub.getActiveUser().name} [${hub.getActiveUser().role}]`);
  const allowed = hub.setComponentPower("dev-l1", true);
  console.log(`Guest controls Living Room (Allowed):  ${allowed}`);
  const denied = hub.setComponentPower("dev-l4", false);
  console.log(`Guest controls Master Bedroom (Blocked): ${denied}`);
  check(allowed.includes("turned ON") && denied.includes("Access Denied"), "Guest room limits");
  check(!hub.switchActiveUser("user-owner") && !hub.switchActiveUser("user-owner", "wrong") && !hub.switchActiveUser("user-member") && !hub.switchHousehold("home-2") && hub.getActiveUser().id === "user-guest", "Guest must stay Guest");
  console.log("Missing or wrong password -> still Ali (Guest)");
  check(hub.switchActiveUser("user-owner", DEMO_PASSWORD) && hub.getActiveUser().role === "Owner", "Owner switch");
  console.log("Correct demo password -> Omar (Owner)");
  printHeader(7, "State Pattern", "Behavioral");
  console.log(hub.setDeviceConnectionState("dev-l3", "Offline"));
  const blocked = hub.setComponentPower("dev-l3", true);
  console.log(`Attempt control while Offline -> ${blocked}`);
  console.log(hub.setDeviceConnectionState("dev-l3", "Online"));
  check(blocked.includes("Offline") && hub.findDeviceById("dev-l3")?.getStatusName() === "Online", "Offline block and reconnect");
  printHeader(8, "Builder Pattern", "Creational");
  const rule = hub.createAutomationRule({
    name: "Turn On Kitchen Light at 18:30",
    scheduleTime: "18:30",
    targetComponentId: "dev-l3",
    actionType: "TURN_ON"
  });
  console.log(`Built Rule: "${rule.name}" -> Trigger: ${rule.getTriggerDescription()}`);
  const clock = hub.simulateScheduledTime("18:30");
  console.log(clock);
  check(clock.includes("Executed 1 ") && hub.findDeviceById("dev-l3")?.isOn(), "Scheduled kitchen light");
  printHeader(9, "Observer Pattern", "Behavioral");
  hub.setComponentPower("dev-t1", false);
  console.log(`Living Room AC isOn before sensor event: ${hub.findDeviceById("dev-t1")?.isOn()}`);
  check(hub.findDeviceById("dev-t1")?.isOn() === false, "AC should start off");
  console.log(hub.updateSensorReading("dev-s1", 32));
  console.log(`Living Room AC isOn after sensor event:  ${hub.findDeviceById("dev-t1")?.isOn()}`);
  check(hub.findDeviceById("dev-t1")?.isOn(), "Automatic cooling");
  printHeader(10, "Chain of Responsibility Pattern", "Behavioral");
  hub.updateSensorReading("dev-s2", 65);
  const latestAlert = hub.getAlerts()[0];
  console.log(
    `Latest Alert: [${latestAlert.urgency}] "${latestAlert.title}" handled by ${latestAlert.handledBy} -> ${latestAlert.routedTo}`
  );
  check(latestAlert.urgency === "HIGH" && latestAlert.handledBy === "CriticalAlertHandler" && !hub.getAllDevices().some((d) => d.category === "Plug" && d.isOn()), "Smoke cutoff");
  printHeader(11, "Strategy Pattern", "Behavioral");
  console.log(hub.switchEnergyPolicy("Eco"));
  for (const row of hub.getEnergyComparison()) {
    console.log(
      `  \u2022 ${row.policy.padEnd(7)} | ${row.dailyKwh.toFixed(2)} kWh/day | $${row.dailyCostUsd.toFixed(2)}/day | Savings: ${row.savingsPercent}% ${row.isActive ? "<-- ACTIVE" : ""}`
    );
  }
  console.log("\n================================================================");
  check(hub.getEnergyComparison().some((row) => row.isActive && row.policy === "Eco" && row.dailyKwh.toFixed(2) === "21.05"), "Eco estimate");
  printHeader(12, "Singleton Pattern", "Creational");
  if (SmartHomeFacade.getInstance() !== hub) throw new Error("The hub must be shared.");
  console.log("Repeated requests returned the same hub.");
  printHeader(13, "Prototype Pattern", "Creational");
  const plugCopy = hub.duplicateDevice(brandBPlug.getId(), "Second console", "room-master");
  const sceneCopy = hub.duplicateScene("scene-movie", "Home cinema");
  const ruleCopy = hub.duplicateAutomationRule(rule.id, "Late kitchen light", { scheduleTime: "21:00" });
  if (plugCopy.getId() === brandBPlug.getId() || sceneCopy.id === "scene-movie" || ruleCopy.id === rule.id || ruleCopy.actionCommand === rule.actionCommand || ruleCopy.enabled || ruleCopy.scheduleTime !== "21:00" || rule.scheduleTime !== "18:30") {
    throw new Error("Copies must have independent settings and identities.");
  }
  console.log(plugCopy.getName(), sceneCopy.sceneName, ruleCopy.getTriggerDescription());
  console.log(" ALL 13 GoF DESIGN PATTERNS VERIFIED SUCCESSFULLY!              ");
  console.log("================================================================\n");
}
runAllPatternsDemo();
