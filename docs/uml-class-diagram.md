# UML Class Diagram — Smart Home Automation & Energy Management System

This document provides the **full architectural UML Class Diagram** showing the major components, relationships, and concrete participants across all **13 implemented GoF Design Patterns** (4 Creational, 4 Structural, 5 Behavioral).

---

## 1. Complete Integrated UML Class Diagram

```mermaid
classDiagram
    %% ==================== FACADE ====================
    class SmartHomeFacade {
        -instance: SmartHomeFacade$
        -SmartHomeFacade()
        +getInstance() SmartHomeFacade$
        +duplicateDevice(id, name, roomId) ISmartDevice
        +duplicateScene(id, name, actions) SceneMacroCommand
        +duplicateAutomationRule(id, name, changes) AutomationRule
        -eventBus: EventSubject
        -factories: Map~BrandName, IDeviceFactory~
        -invoker: CommandInvoker
        -alertMonitor: AlertMonitor
        +registerDevice(params) ISmartDevice
        +setComponentPower(id, turnOn) string
        +createCustomScene(name, summary, actions) SceneMacroCommand
        +activateScene(sceneId) string
        +createAutomationRule(params) AutomationRule
        +updateSensorReading(sensorId, val) string
        +switchEnergyPolicy(policy) string
    }

    %% ==================== COMPOSITE & PROXY ====================
    class IDeviceComponent {
        <<interface>>
        +getId() string
        +getName() string
        +turnOn() string
        +turnOff() string
        +getPowerUsage() number
        +getDevices() ISmartDevice[]
    }

    class DeviceGroup {
        -children: IDeviceComponent[]
        +level: GroupLevel
        +add(component: IDeviceComponent) void
        +remove(id: string) void
        +turnOn() string
        +turnOff() string
        +getPowerUsage() number
    }

    class DeviceAccessProxy {
        -realComponent: IDeviceComponent
        -getActiveUser() UserAccount
        +canControl() AccessDecision
        +turnOn() string
        +turnOff() string
    }

    class ISmartDevice {
        <<interface>>
        +clone(id, name, roomId) ISmartDevice
        +brand: BrandName
        +category: DeviceCategory
        +isOn() boolean
        +getStatusName() DeviceStatusName
        +setState(state: IDeviceState) void
    }

    class BaseDevice {
        <<abstract>>
        #state: IDeviceState
        #eventBus: EventSubject
        +turnOn() string
        +turnOff() string
        +setState(state: IDeviceState) void
    }

    IDeviceComponent <|.. DeviceGroup
    IDeviceComponent <|.. DeviceAccessProxy
    IDeviceComponent <|-- ISmartDevice
    ISmartDevice <|.. BaseDevice
    DeviceGroup o-- IDeviceComponent : children
    DeviceAccessProxy --> IDeviceComponent : protects

    class ProfileSwitch {
        <<interface>>
        +switchTo(target, password) boolean
    }
    class ProfileSwitchProxy
    class realSwitch {
        <<object>>
    }
    ProfileSwitch <|.. realSwitch
    ProfileSwitch <|.. ProfileSwitchProxy
    ProfileSwitchProxy --> ProfileSwitch : delegates
    SmartHomeFacade ..> ProfileSwitchProxy : guards profile changes
    DeviceAccessProxy ..> UserAccount : checks room access

    %% ==================== STATE ====================
    class IDeviceState {
        <<interface>>
        +getStatusName() DeviceStatusName
        +turnOn(device: ISmartDevice) string
        +turnOff(device: ISmartDevice) string
    }
    class OnlineState
    class OfflineState
    class FaultState

    IDeviceState <|.. OnlineState
    IDeviceState <|.. OfflineState
    IDeviceState <|.. FaultState
    BaseDevice *-- IDeviceState : currentState

    %% ==================== ABSTRACT FACTORY & ADAPTER ====================
    class IDeviceFactory {
        <<interface>>
        +createLight(id, name, roomId) ILightDevice
        +createThermostat(id, name, roomId) IThermostatDevice
        +createPlug(id, name, roomId) IPlugDevice
        +createSensor(id, name, roomId, kind) ISensorDevice
    }
    class BrandADeviceFactory
    class BrandBDeviceFactory

    IDeviceFactory <|.. BrandADeviceFactory
    IDeviceFactory <|.. BrandBDeviceFactory

    class BrandALightAdapter {
        -vendorLight: BrandAVendorLight
    }
    class BrandBThermostatAdapter {
        -vendorThermo: BrandBVendorThermostat
        +setTemperatureCelsius(c) string
    }
    class BrandAVendorLight {
        +switchLight(on: boolean) void
        +setDimPercent(p: number) void
    }
    class BrandBVendorThermostat {
        +toggleRunning(flag: boolean) void
        +setFahrenheit(f: number) void
    }
    class SensorDeviceAdapter {
        -vendorSensor: VendorSensorUnit
        +updateReading(val: number) string
    }

    class ILightDevice {
        <<interface>>
    }
    ISmartDevice <|-- ILightDevice
    BaseDevice <|-- BrandALightAdapter
    ILightDevice <|.. BrandALightAdapter
    BrandALightAdapter --> BrandAVendorLight : adapts
    BrandADeviceFactory ..> BrandALightAdapter : creates
    BaseDevice <|-- BrandBLightAdapter
    ILightDevice <|.. BrandBLightAdapter
    BrandBLightAdapter --> BrandBVendorLight : adapts
    BrandBDeviceFactory ..> BrandBLightAdapter : creates
    class IThermostatDevice {
        <<interface>>
    }
    ISmartDevice <|-- IThermostatDevice
    BaseDevice <|-- BrandAThermostatAdapter
    IThermostatDevice <|.. BrandAThermostatAdapter
    BrandAThermostatAdapter --> BrandAVendorThermostat : adapts
    BrandADeviceFactory ..> BrandAThermostatAdapter : creates
    BaseDevice <|-- BrandBThermostatAdapter
    IThermostatDevice <|.. BrandBThermostatAdapter
    BrandBThermostatAdapter --> BrandBVendorThermostat : adapts
    BrandBDeviceFactory ..> BrandBThermostatAdapter : creates
    class IPlugDevice {
        <<interface>>
    }
    ISmartDevice <|-- IPlugDevice
    BaseDevice <|-- BrandAPlugAdapter
    IPlugDevice <|.. BrandAPlugAdapter
    BrandAPlugAdapter --> BrandAVendorPlug : adapts
    BrandADeviceFactory ..> BrandAPlugAdapter : creates
    BaseDevice <|-- BrandBPlugAdapter
    IPlugDevice <|.. BrandBPlugAdapter
    BrandBPlugAdapter --> BrandBVendorPlug : adapts
    BrandBDeviceFactory ..> BrandBPlugAdapter : creates
    class ISensorDevice {
        <<interface>>
    }
    ISmartDevice <|-- ISensorDevice
    BaseDevice <|-- SensorDeviceAdapter
    ISensorDevice <|.. SensorDeviceAdapter
    SensorDeviceAdapter --> VendorSensorUnit : adapts
    BrandADeviceFactory ..> SensorDeviceAdapter : creates
    BrandBDeviceFactory ..> SensorDeviceAdapter : creates

    %% ==================== COMMAND ====================
    class ICommand {
        <<interface>>
        +clone() ICommand
        +execute() string
        +undo() string
        +getDescription() string
    }
    class TurnOnCommand
    class TurnOffCommand
    class SetBrightnessCommand
    class SetTemperatureCommand
    class SceneMacroCommand {
        -commands: ICommand[]
        +execute() string
        +undo() string
    }
    class CommandInvoker {
        -history: ExecutionRecord[]
        -undoStack: ICommand[]
        +executeCommand(cmd: ICommand, actor: string) ExecutionRecord
        +undoLast(actor: string) ExecutionRecord
    }

    ICommand <|.. TurnOnCommand
    ICommand <|.. TurnOffCommand
    ICommand <|.. SetBrightnessCommand
    ICommand <|.. SetTemperatureCommand
    ICommand <|.. SceneMacroCommand
    SceneMacroCommand o-- ICommand : subCommands
    CommandInvoker --> ICommand : invokes
    TurnOnCommand --> IDeviceComponent : receiver

    %% ==================== BUILDER ====================
    class AutomationRule {
        +clone(id, name, changes) AutomationRule
        +name: string
        +sensorCondition: SensorCondition
        +scheduleTime: string
        +actionCommand: ICommand
        +matchesSensorEvent(e) boolean
    }
    class AutomationRuleBuilder {
        +setName(name) AutomationRuleBuilder
        +whenSensor(id, name, op, val) AutomationRuleBuilder
        +onDailySchedule(time) AutomationRuleBuilder
        +thenExecute(cmd) AutomationRuleBuilder
        +build() AutomationRule
    }
    class AutomationEngine {
        -rules: AutomationRule[]
        +update(event: SmartHomeEvent) void
        +triggerScheduledTime(time) number
    }

    AutomationRule --> ICommand : action
    AutomationRuleBuilder ..> AutomationRule : builds
    AutomationEngine o-- AutomationRule
    AutomationEngine --> CommandInvoker : dispatches

    %% ==================== OBSERVER & CHAIN OF RESPONSIBILITY ====================
    class ISubject {
        <<interface>>
        +subscribe(obs: IObserver) void
        +notify(event: SmartHomeEvent) void
    }
    class EventSubject
    class IObserver {
        <<interface>>
        +update(event: SmartHomeEvent) void
    }

    ISubject <|.. EventSubject
    class engineRouter {
        <<object>>
    }
    IObserver <|.. engineRouter
    EventSubject --> engineRouter : notifies
    engineRouter --> AutomationEngine : forwards
    engineRouter --> AlertMonitor : forwards
    IObserver <|.. AutomationEngine
    IObserver <|.. AlertMonitor
    BaseDevice --> EventSubject : publishes

    class AlertMonitor {
        -headHandler: AlertHandler
        +update(event: SmartHomeEvent) void
        +raiseAlert(urgency, title, details) AlertRecord
    }
    class AlertHandler {
        <<abstract>>
        #nextHandler: AlertHandler
        +setNext(h: AlertHandler) AlertHandler
        +handle(urgency, title, details) AlertRecord
    }
    class InfoAlertHandler
    class WarningAlertHandler
    class CriticalAlertHandler

    AlertMonitor --> AlertHandler : starts chain
    AlertHandler <|-- InfoAlertHandler
    AlertHandler <|-- WarningAlertHandler
    AlertHandler <|-- CriticalAlertHandler
    AlertHandler --> AlertHandler : nextHandler

    %% ==================== STRATEGY ====================
    class IEnergyStrategy {
        <<interface>>
        +applyPolicy(devices: ISmartDevice[]) string
        +estimateDailyKwh(devices: ISmartDevice[]) number
    }
    class EnergyStrategy {
        <<abstract>>
        #setting(device) Setting
    }
    class ComfortEnergyStrategy
    class EcoEnergyStrategy
    class AwayEnergyStrategy
    class EnergyManager {
        -activeStrategy: IEnergyStrategy
        +setStrategy(name, devices) string
        +comparePolicies(devices) PolicyComparisonRow[]
    }

    IEnergyStrategy <|.. EnergyStrategy
    EnergyStrategy <|-- ComfortEnergyStrategy
    EnergyStrategy <|-- EcoEnergyStrategy
    EnergyStrategy <|-- AwayEnergyStrategy
    EnergyManager o-- IEnergyStrategy : activeStrategy

    %% ==================== FACADE LINKS ====================
    SmartHomeFacade --> IDeviceFactory
    SmartHomeFacade --> DeviceGroup
    SmartHomeFacade --> DeviceAccessProxy
    SmartHomeFacade --> CommandInvoker
    SmartHomeFacade --> AutomationRuleBuilder
    SmartHomeFacade --> AlertMonitor
    SmartHomeFacade --> EnergyManager
```

---

## 2. Pattern Participants Quick Reference

| # | GoF Pattern | Category | Source File | Concrete Participants |
| :- | :--- | :--- | :--- | :--- |
| 1 | **Abstract Factory** | Creational | `src/domain/factories/DeviceFactories.ts` | `IDeviceFactory`, `BrandADeviceFactory`, `BrandBDeviceFactory` |
| 2 | **Builder** | Creational | `src/domain/builder/AutomationRuleBuilder.ts` | `AutomationRuleBuilder`, `AutomationRule` |
| 3 | **Adapter** | Structural | `src/domain/adapters/DeviceAdapters.ts` | `BrandALightAdapter`, `BrandBLightAdapter`, `BrandAThermostatAdapter`, `BrandBThermostatAdapter`, `BrandAPlugAdapter`, `BrandBPlugAdapter`, `SensorDeviceAdapter` + Adaptees in `VendorDevices.ts` |
| 4 | **Composite** | Structural | `src/domain/composite/DeviceComposite.ts` | `IDeviceComponent`, `DeviceGroup` (Home/Floor/Room/Group), `BaseDevice` |
| 5 | **Proxy (Protection)** | Structural | `src/domain/proxy/DeviceAccessProxy.ts` | `ProfileSwitchProxy`, `ProfileSwitch`, `DeviceAccessProxy`, `IDeviceComponent`, `UserAccount` |
| 6 | **Facade** | Structural | `src/domain/SmartHomeFacade.ts` | `SmartHomeFacade` |
| 7 | **Command** | Behavioral | `src/domain/commands/Commands.ts` | `ICommand`, `TurnOnCommand`, `TurnOffCommand`, `SetBrightnessCommand`, `SetTemperatureCommand`, `SceneMacroCommand`, `CommandInvoker` |
| 8 | **Observer** | Behavioral | `src/domain/observer/Observer.ts` | `ISubject`, `EventSubject`, `IObserver`, `AutomationEngine`, `AlertMonitor` |
| 9 | **Strategy** | Behavioral | `src/domain/strategy/EnergyStrategy.ts` | `IEnergyStrategy`, `ComfortEnergyStrategy`, `EcoEnergyStrategy`, `AwayEnergyStrategy`, `EnergyManager` |
| 10 | **Chain of Responsibility** | Behavioral | `src/domain/chain/AlertChain.ts` | `AlertHandler`, `InfoAlertHandler`, `WarningAlertHandler`, `CriticalAlertHandler` |
| 11 | **State** | Behavioral | `src/domain/states/DeviceState.ts` | `IDeviceState`, `OnlineState`, `OfflineState`, `FaultState` |
| 12 | **Singleton** | Creational | `src/domain/SmartHomeFacade.ts` | `SmartHomeFacade.getInstance()` |
| 13 | **Prototype** | Creational | `src/domain/commands/Commands.ts`, `src/domain/builder/AutomationRuleBuilder.ts`, `src/domain/composite/DeviceComposite.ts` | `ICommand`, `SceneMacroCommand`, `AutomationRule`, `BaseDevice` |
