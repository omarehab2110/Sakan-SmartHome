# Sakan pattern matrix

Run `npm ci` once, then `npm run demo`. The checks share one home and run in order. See [the illustrated UML](Sakan.pdf).

| Pattern | Design problem | Participating classes | Scenario and expected result | Benefit and trade-off |
| --- | --- | --- | --- | --- |
| Facade | The dashboard needs one way to reach home services. | SmartHomeFacade, HouseholdContext | Read the active home. Its devices draw 3,211 W in total. | Fewer calls in the UI. The hub can grow large. |
| Abstract Factory | Each brand needs a matching set of devices. | IDeviceFactory, BrandADeviceFactory, BrandBDeviceFactory | Register a 180 W Xiaomi plug. Brand B creates a BrandBPlugAdapter. | Brand code stays together. New device types affect both factories. |
| Adapter | One AC expects Fahrenheit. Users enter Celsius. | IThermostatDevice, BrandBThermostatAdapter, BrandBVendorThermostat | Set the bedroom AC to 20°C. The adapter sends 68°F to the vendor. | One unit for users. Each vendor needs translation code. |
| Composite | One button should work on a lamp or a floor. | IDeviceComponent, DeviceGroup, ISmartDevice, BaseDevice | Switch off the ground floor. Its total falls from 2,203 W to 0 W. | One operation covers the tree. Some devices may fail separately. |
| Command | Scenes need history and undo. | ICommand, CommandInvoker, SceneMacroCommand, TurnOffCommand, TurnOnCommand | Undo restores 2,203 W. Movie Night runs six actions. History has four entries. | Reusable actions. Undo needs a saved state for each run. |
| Protection Proxy | Guests have room limits. Switching profiles needs a check too. | DeviceAccessProxy, IDeviceComponent, UserAccount, ProfileSwitchProxy, ProfileSwitch | Ali can use the table lamp but the bedside lamp is blocked. A wrong password keeps Ali active. The right one selects Omar. | Checks stay together. Every protected call must use the proxy. |
| State | Offline devices must reject power commands. | BaseDevice, IDeviceState, OnlineState, OfflineState, FaultState | Disconnect the kitchen lamp. Power on is blocked. Reconnect it. | Clear rules per status. Each status needs a class. |
| Builder | A rule needs a trigger and an action. | AutomationRuleBuilder, AutomationRule, AutomationEngine | Build a daily kitchen light rule. At 18:30 one rule runs and the lamp turns on. | Steps are easy to read. Validation waits until build(). |
| Observer | One reading matters to alerts and rules. | EventSubject, IObserver, engineRouter, AlertMonitor, AutomationEngine | Turn off the AC. Send 32°C. The rule above 29°C turns cooling back on. | Sensors need no listener details. Event order can be hard to trace. |
| Chain of Responsibility | Alerts need different responses by severity. | AlertHandler, InfoAlertHandler, WarningAlertHandler, CriticalAlertHandler | Send 65% smoke. The critical handler takes the HIGH alert and requests plug shutdown. | Handlers can change separately. Their order matters. |
| Strategy | Compare energy policies on the same home. | EnergyManager, IEnergyStrategy, ComfortEnergyStrategy, EcoEnergyStrategy, AwayEnergyStrategy | Apply Eco. After the smoke cutoff, Eco estimates 21.05 kWh/day. Compare Comfort and Away. | Policies are swappable. A fair comparison needs the same starting conditions. |
| Singleton | Two callers need the same live home. | SmartHomeFacade.getInstance(), HubProvider | Request the hub again. Both references point to the same object. | One shared state. Earlier steps affect later tests. |
| Prototype | Reuse settings while keeping copies independent. | BaseDevice, BrandBPlugAdapter, ICommand, SceneMacroCommand, AutomationRule | Copy a plug, scene and rule. The new rule is disabled at 21:00. The original stays at 18:30. | Less repeat setup. Nested actions also need copies. |

The local simulator starts as Omar. In People choose Ali, then Omar. Cancel or enter a wrong password to stay Ali. Use `Sakan42` to return to Omar. Owners and Members share this classroom password. Reload resets the simulation. The browser has all the code and data, so this is not production authentication.
