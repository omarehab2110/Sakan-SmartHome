# Smart Home Automation & Energy Management System

Start with [the presentation guide](START-HERE.txt), [the illustrated matrix and UML](docs/Sakan.pdf) or open Sakan-Demo.html locally. The classroom password for Owner and Member switches is `Sakan42`. Reload restores the simulated Owner session.

A pure TypeScript + React desktop/web application demonstrating **13 integrated Gang of Four (GoF) Design Patterns** across all three categories (**Creational**, **Structural**, and **Behavioral**) using clean, simulated in-memory smart devices.

## Quick Commands

```bash
# 1. Run the terminal scenario demonstrating all 13 GoF patterns step-by-step
npm run demo

# 2. Start the interactive Web GUI dashboard
npm run dev

# 3. Type-check and build production bundle
npm run build
```

## Project Documentation Deliverables
- **UML Class Diagram:** [`docs/uml-class-diagram.md`](docs/uml-class-diagram.md)
- **Design Patterns Matrix & Trade-offs:** [`docs/patterns-matrix.md`](docs/patterns-matrix.md)
- **Runnable Scenario Covering Every Pattern:** [`src/scenarios/demoScenario.ts`](src/scenarios/demoScenario.ts)

## Clean Domain Architecture (`src/domain/`)
All 13 GoF patterns are implemented in pure, framework-free TypeScript OOP classes:
1. **Abstract Factory** (`src/domain/factories/DeviceFactories.ts`) — Multi-vendor device creation (`BrandA` & `BrandB`)
2. **Builder** (`src/domain/builder/AutomationRuleBuilder.ts`) — Step-by-step `AutomationRule` construction
3. **Adapter** (`src/domain/adapters/DeviceAdapters.ts`) — Unifying incompatible vendor device classes & units (°F ↔ °C)
4. **Composite** (`src/domain/composite/DeviceComposite.ts`) — `Home -> Floors -> Rooms -> Nested Groups -> Devices` tree
5. **Protection Proxy** (`src/domain/proxy/DeviceAccessProxy.ts`) — `Owner / Member / Guest` room-level access enforcement
6. **Facade** (`src/domain/SmartHomeFacade.ts`) — Unified entry point coordinating all 6 modules
7. **Command** (`src/domain/commands/Commands.ts`) — Device actions, MacroCommand Scenes (*Good Night*, *Away*), History & Undo
8. **Observer** (`src/domain/observer/Observer.ts`) — Live sensor event subscriptions to rules & alert monitors
9. **Strategy** (`src/domain/strategy/EnergyStrategy.ts`) — Runtime-swappable `Comfort`, `Eco`, and `Away` energy policies & comparator
10. **Chain of Responsibility** (`src/domain/chain/AlertChain.ts`) — Urgency escalation pipeline (`Info -> Warning -> Critical + Auto Shutoff`)
11. **State** (`src/domain/states/DeviceState.ts`) — `Online`, `Offline`, and `Fault` device lifecycle behavior
12. **Singleton** (`src/domain/SmartHomeFacade.ts`) — `SmartHomeFacade.getInstance()` returns one in-memory hub per runtime.
13. **Prototype** — Use **Duplicate** in Devices, Rooms or Automations to copy a device into a room, select actions for a new scene, or adjust a trigger for a disabled rule. Each command execution has its own undo data.
