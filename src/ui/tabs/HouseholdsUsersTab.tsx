import React, { useState } from 'react';
import { Building2, Home, ShieldCheck, UserPlus, Users } from 'lucide-react';
import type { UserRole } from '../../domain/proxy/DeviceAccessProxy';
import { useHub } from '../HubContext';

export const HouseholdsUsersTab: React.FC = () => {
  const { hub, requestSwitch, notifyFeedback } = useHub();
  const households = hub.getHouseholds();
  const activeHome = hub.getActiveHousehold();
  const activeUser = hub.getActiveUser();
  const rooms = hub.getRooms();

  // New user registration form
  const [userName, setUserName] = useState('');
  const [role, setRole] = useState<UserRole>('Guest');
  const [guestRooms, setGuestRooms] = useState<string[]>([
    rooms[0]?.getId() ?? '',
  ]);

  // New household creation form
  const [homeName, setHomeName] = useState('');
  const [ownerName, setOwnerName] = useState('Omar');

  const handleAddUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!userName.trim()) return;
    const allowed = role === 'Guest' ? guestRooms : rooms.map((r) => r.getId());
    notifyFeedback(hub.registerUser(userName.trim(), role, allowed));
    setUserName('');
  };

  const handleCreateHome = (e: React.FormEvent) => {
    e.preventDefault();
    if (!homeName.trim() || !ownerName.trim()) return;
    const created = hub.createHousehold(homeName.trim(), ownerName.trim());
    notifyFeedback(`Created and switched to household "${created.name}".`);
    setHomeName('');
  };

  return (
    <div className="space-y-6">
      {/* Multi-Home Switcher & Creation */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold flex items-center gap-2">
              <Home className="w-4 h-4 text-blue-700" />
              Households Management ({households.length} Homes)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Supervise one or more homes and manage per-home residents and
              guest rules.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5">
          {households.map((h) => {
            const isCurrent = h.id === activeHome.id;
            return (
              <button
                key={h.id}
                onClick={() => requestSwitch('home', h.id)}
                className={`px-4 py-2 rounded-xl text-xs font-medium flex items-center gap-2 border transition ${
                  isCurrent
                    ? 'bg-blue-600 text-white border-blue-500'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                <Building2 className="w-4 h-4" />
                {h.name} ({h.users.length} users)
              </button>
            );
          })}
        </div>

        {activeUser.role === 'Owner' && <form
          onSubmit={handleCreateHome}
          className="pt-3 border-t border-slate-200 flex flex-wrap gap-2"
        >
          <input
            type="text"
            placeholder="New Household Name (e.g., Alexandria Flat)"
            value={homeName}
            onChange={(e) => setHomeName(e.target.value)}
            className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs flex-1 min-w-[200px]"
          />
          <input
            type="text"
            placeholder="Owner Name"
            value={ownerName}
            onChange={(e) => setOwnerName(e.target.value)}
            className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs"
          />
          <button
            type="submit"
            className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-900"
          >
            + Add Household
          </button>
        </form>}
      </section>

      {/* Household Users & Guest Room Permissions (PROTECTION PROXY) */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-700" />
            Residents, Roles & Guest Room Limits
            <span className="text-xs font-normal text-emerald-700 bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded-full">
              Protection Proxy Pattern
            </span>
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Switch to a Guest account and try controlling devices outside their
            allowed rooms—DeviceAccessProxy blocks unauthorized calls and alerts
            residents.
          </p>
        </div>

        <div className="space-y-3">
          {activeHome.users.map((user) => {
            const isSelected = user.id === activeUser.id;
            const lastOwner = hub.isLastOwner(user.id);

            return (
              <div
                key={user.id}
                className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-4 ${
                  isSelected
                    ? 'bg-blue-100/25 border-blue-500/50'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-slate-900">
                      {user.name}
                    </span>
                    <span
                      className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${
                        user.role === 'Owner'
                          ? 'bg-blue-500/20 text-blue-700'
                          : user.role === 'Member'
                            ? 'bg-emerald-500/20 text-emerald-700'
                            : 'bg-amber-500/20 text-amber-700'
                      }`}
                    >
                      {user.role}
                    </span>
                  </div>

                  {user.role === 'Guest' ? (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="text-xs text-slate-600">
                        Allowed Rooms:
                      </span>
                      {rooms.map((room) => {
                        const permitted = user.allowedRoomIds.includes(
                          room.getId(),
                        );
                        return (
                          <label
                            key={room.getId()}
                            className="flex items-center gap-1.5 text-xs bg-white border border-slate-200 px-2 py-0.5 rounded-md cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={permitted}
                              onChange={() =>
                                notifyFeedback(
                                  hub.toggleGuestRoomPermission(
                                    user.id,
                                    room.getId(),
                                  ),
                                )
                              }
                            />
                            {room.getName()}
                          </label>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-600">
                      {lastOwner
                        ? 'Make another resident an owner before changing this role.'
                        : 'Full access to all rooms.'}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <select
                    aria-label={'Role for ' + user.name}
                    disabled={lastOwner || activeUser.role !== 'Owner'}
                    value={user.role}
                    onChange={(e) =>
                      notifyFeedback(
                        hub.updateUserRole(user.id, e.target.value as UserRole),
                      )
                    }
                    className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                  >
                    <option value="Owner">Owner</option>
                    <option value="Member">Member</option>
                    <option value="Guest">Guest</option>
                  </select>

                  <button
                    onClick={() => requestSwitch('user', user.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {isSelected ? 'Active Session' : 'Act As User'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Add Account Form */}
        <form
          onSubmit={handleAddUser}
          className="pt-4 border-t border-slate-200 space-y-3"
        >
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
            <UserPlus className="w-3.5 h-3.5" />
            Register New Household Account (Requires Owner Role)
          </h3>
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              required
              placeholder="Resident or Guest Name"
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs min-w-[200px]"
            />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs"
            >
              <option value="Owner">Role: Owner</option>
              <option value="Member">Role: Member</option>
              <option value="Guest">Role: Guest (Restricted)</option>
            </select>

            {role === 'Guest' && (
              <div className="flex flex-wrap items-center gap-1.5">
                {rooms.map((r) => (
                  <label
                    key={r.getId()}
                    className="flex items-center gap-1 text-xs bg-slate-50 border border-slate-200 px-2.5 py-1.5 rounded-xl cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={guestRooms.includes(r.getId())}
                      onChange={(e) =>
                        setGuestRooms((prev) =>
                          e.target.checked
                            ? [...prev, r.getId()]
                            : prev.filter((id) => id !== r.getId()),
                        )
                      }
                    />
                    {r.getName()}
                  </label>
                ))}
              </div>
            )}

            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition"
            >
              Create Account
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};
