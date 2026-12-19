import React, { createContext, useContext, useEffect, useState } from 'react';
import { SmartHomeFacade } from '../domain/SmartHomeFacade';

interface HubContextValue {
  hub: SmartHomeFacade;
  requestSwitch: (type: 'user' | 'home', id: string) => void;
  version: number;
  feedback: string | null;
  notifyFeedback: (msg: string) => void;
}

const HubContext = createContext<HubContextValue | null>(null);

export const HubProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const hub = SmartHomeFacade.getInstance();
  const [version, setVersion] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    return hub.onChange(() => {
      setVersion((v) => v + 1);
    });
  }, [hub]);

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 4500);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  const notifyFeedback = (msg: string) => {
    setFeedback(msg);
  };

  const [pending, setPending] = useState<((password: string) => boolean) | null>(null);
  const [failed, setFailed] = useState(false);
  const requestSwitch: HubContextValue['requestSwitch'] = (type, id) => {
    const attempt = (password?: string) => type === 'user'
      ? hub.switchActiveUser(id, password)
      : hub.switchHousehold(id, password);
    if (!attempt()) {
      setFailed(false);
      setPending(() => attempt);
    }
  };

  return (
    <HubContext.Provider value={{ hub, version, feedback, notifyFeedback, requestSwitch }}>
      {children}
      {pending && (
        <dialog ref={el => { if (el && !el.open) el.showModal(); }}
          onCancel={() => setPending(null)}
          aria-labelledby="password-title" className="m-auto rounded-2xl p-6 shadow-xl backdrop:bg-black/50">
          <form className="space-y-4" onSubmit={event => {
            event.preventDefault();
            const input = event.currentTarget.elements.namedItem('password') as HTMLInputElement;
            if (pending(input.value)) setPending(null);
            else { setFailed(true); input.select(); }
          }}>
            <h2 id="password-title" className="font-bold text-lg">Switch profile</h2>
            <label className="block text-sm">Owner or Member demo password
              <input type="password" autoComplete="off" name="password" required
                className="mt-2 block w-full rounded-lg border p-2" />
            </label>
            {failed && <p role="alert" className="text-sm text-red-700">Incorrect password. Profile unchanged.</p>}
            <div className="flex justify-end gap-4">
              <button type="button" onClick={() => setPending(null)}>Cancel</button>
              <button className="bg-blue-700 text-white rounded-lg px-4 py-2">Switch</button>
            </div>
          </form>
        </dialog>
      )}
    </HubContext.Provider>
  );
};

export function useHub(): HubContextValue {
  const ctx = useContext(HubContext);
  if (!ctx) throw new Error('useHub must be used within HubProvider');
  return ctx;
}

