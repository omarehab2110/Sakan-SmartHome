import { Landscape } from './ui/Landscape';
import { usePageJourney } from './ui/usePageJourney';
import './ui/journey.css';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  ChevronRight,
  Bell,
  Code2,
  Cpu,
  House,
  LayoutDashboard,
  Users,
  Workflow,
  Zap,
  ChevronDown,
  PanelsTopLeft,
  X,
  Menu,
} from 'lucide-react';
import { HubProvider, useHub } from './ui/HubContext';
import { AutomationTab } from './ui/tabs/AutomationTab';
import { DeviceCatalogTab } from './ui/tabs/DeviceCatalogTab';
import { EnergyTab } from './ui/tabs/EnergyTab';
import { HouseholdsUsersTab } from './ui/tabs/HouseholdsUsersTab';
import { MonitoringAlertsTab } from './ui/tabs/MonitoringAlertsTab';
import { RoomsScenesTab } from './ui/tabs/RoomsScenesTab';
import { Dashboard } from './ui/Dashboard';

const pages = [
  ['Home', LayoutDashboard, Dashboard],
  ['Rooms', PanelsTopLeft, RoomsScenesTab],
  ['Devices', Cpu, DeviceCatalogTab],
  ['Automations', Workflow, AutomationTab],
  ['Monitoring', Activity, MonitoringAlertsTab],
  ['Energy', Zap, EnergyTab],
  ['People', Users, HouseholdsUsersTab],
] as const;

function Shell() {
  const { hub, requestSwitch, feedback, notifyFeedback } = useHub();
  const { page, menu, open, log, toggle, visit, visited } = usePageJourney(
    pages.length,
  );
  const home = hub.getActiveHousehold(),
    user = hub.getActiveUser(),
    alerts = hub.getAlerts().length;
  const name = user.name.split(' (')[0];
  const [title, Icon] = pages[page];
  const next = pages[page + 1];
  const count = (n: number, unit: string) =>
    n + ' ' + unit + (n === 1 ? '' : 's');
  const details = [
    () => [],
    () => [
      count(hub.getRooms().length, 'room'),
      count(hub.getScenes().length, 'scene'),
    ],
    () => [
      count(hub.getAllDevices().length, 'device'),
      hub.getAllDevices().filter((d) => d.getStatusName() === 'Online').length +
        ' online',
    ],
    () => [
      count(hub.getAutomationRules().length, 'rule'),
      count(hub.getExecutionHistory().length, 'execution'),
    ],
    () => [count(hub.getSensors().length, 'sensor'), count(alerts, 'alert')],
    () => [
      hub.getTotalLiveWatts() + ' W live',
      hub.getActiveEnergyPolicy() + ' policy',
    ],
    () => [
      count(home.users.length, 'resident'),
      count(hub.getHouseholds().length, 'home'),
    ],
  ][page]();
  return (
    <div
      data-chapter={page}
      className="shell"
      onKeyDown={(e) => {
        if (e.key === 'Escape') open(false);
      }}
    >
      <div className="workspace">
        <header>
          <div className="topbar">
            <button className="logo" onClick={() => visit(0)}>
              <img src="/sakan-mark.svg" alt="" width="42" height="42" />
              Sakan
            </button>
            <nav className={menu ? 'shown' : ''} aria-label="Main">
              {pages.map(([label, Icon], i) => (
                <button
                  key={label}
                  aria-current={page === i ? 'page' : undefined}
                  onClick={() => visit(i)}
                >
                  <Icon size={17} />
                  {label}
                </button>
              ))}
            </nav>
            <label className="chooser homeChoice">
              <House size={17} />
              <span>{home.name}</span>
              <ChevronDown size={15} />
              <select
                aria-label="Household"
                value={home.id}
                onChange={(e) => requestSwitch('home', e.target.value)}
              >
                {hub.getHouseholds().map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="bell"
              aria-label={alerts + ' alerts'}
              onClick={() => visit(4)}
            >
              <Bell size={20} />
              {alerts > 0 && <b>{alerts}</b>}
            </button>
            <label className="chooser profile">
              <strong>{name[0]}</strong>
              <span>
                {name}
                <em>{user.role}</em>
              </span>
              <ChevronDown size={15} />
              <select
                aria-label="Active user"
                value={user.id}
                onChange={(e) => requestSwitch('user', e.target.value)}
              >
                {home.users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name.split(' (')[0]} · {u.role}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="mobile"
              aria-expanded={menu}
              aria-label="Navigation"
              onClick={() => open(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
          <div className="read-progress" aria-hidden="true" />
        </header>
        <main>
          <div key={page} className={page ? 'chapter-banner' : 'row pageTitle'}>
            {!!page && <Landscape page={page} />}
            <div className="chapter-heading">
              {!!page && (
                <div className="chapter-place">
                  <Icon size={16} /> {home.name}
                </div>
              )}
              <h1 tabIndex={-1}>{page === 0 ? 'Home overview' : title}</h1>
              {!!page && (
                <div className="chapter-data">
                  {details.map((detail) => (
                    <span key={detail}>{detail}</span>
                  ))}
                </div>
              )}
            </div>
            <button
              className="link pattern-toggle"
              aria-expanded={log}
              onClick={() => toggle(!log)}
            >
              <Code2 size={17} /> Pattern log
            </button>
          </div>
          {log && (
            <section className="trace">
              <button
                className="float-right"
                aria-label="Close log"
                onClick={() => toggle(false)}
              >
                <X size={18} />
              </button>
              <h2>GoF pattern log</h2>
              <div>
                {hub.getPatternTrace().map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
              </div>
            </section>
          )}
          {/* Retain drafts in the three inline forms while scrolling between chapters. */}
          {pages.map(([, , Page], i) => {
            const keepDraft = [1, 3, 6].includes(i) && visited.includes(i);
            if (i !== page && !keepDraft) return null;
            return (
              <div
                hidden={i !== page}
                key={home.id + '-' + user.id + '-' + i}
                className="page"
              >
                <Page navigate={visit} />
              </div>
            );
          })}
          <footer className="page-end">
            {page > 0 && (
              <button
                className="chapter-prev"
                aria-label={'Previous page, ' + pages[page - 1][0]}
                onClick={() => visit(page - 1)}
              >
                <ArrowUp size={18} />
                <span>{pages[page - 1][0]}</span>
              </button>
            )}
            <button
              className="chapter-next"
              data-chapter={next ? page + 1 : 0}
              onClick={() => visit(next ? page + 1 : 0)}
            >
              {next ? <ArrowDown size={19} /> : <ArrowUp size={19} />}
              <span>{next ? 'Next page' : 'Back to start'}</span>
              <strong>{next?.[0] ?? 'Home'}</strong>
              <ChevronRight size={17} />
            </button>
          </footer>
        </main>
      </div>
      {feedback && (
        <div role="status" className="toast">
          {feedback}
          <button aria-label="Dismiss" onClick={() => notifyFeedback('')}>
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
export const App = () => (
  <HubProvider>
    <Shell />
  </HubProvider>
);
export default App;
