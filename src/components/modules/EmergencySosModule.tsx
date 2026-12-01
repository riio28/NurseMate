import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  MapPin,
  PhoneCall,
  Plus,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { useNurseMate } from '../../context/NurseMateContext';
import { ModuleChrome } from '../ModuleChrome';

const FIRST_AID_GUIDES = [
  {
    id: 'cpr',
    title: 'Unresponsive / CPR',
    steps: [
      'Check responsiveness and breathing for no more than 10 seconds.',
      'Call 112 or 108 immediately and put your phone on speaker.',
      'Push hard and fast in the center of the chest: 100–120 compressions per minute, about 5 cm deep.',
      'Allow full chest recoil between compressions until professional responders take over.',
    ],
  },
  {
    id: 'stroke',
    title: 'Stroke (FAST)',
    steps: [
      'Face: Ask the person to smile—does one side droop?',
      'Arms: Ask them to raise both arms—does one drift downward?',
      'Speech: Ask them to repeat a simple sentence—is speech slurred or strange?',
      'Time: Note the exact time symptoms started and call 112 or 108 immediately.',
    ],
  },
  {
    id: 'bleeding',
    title: 'Severe Bleeding',
    steps: [
      'Apply firm, continuous direct pressure onto the wound using a clean cloth or sterile gauze.',
      'Do not remove soaked dressings—layer fresh cloth on top and maintain firm pressure.',
      'Call 112 or 108 if bleeding does not slow or the person feels dizzy, cold, or faint.',
    ],
  },
  {
    id: 'choking',
    title: 'Choking',
    steps: [
      'Ask "Are you choking?" If they cannot speak, cough, or breathe, act immediately.',
      'Deliver 5 firm back blows between the shoulder blades using the heel of your hand.',
      'Follow with 5 inward-and-upward abdominal thrusts just above the navel; repeat and call 112/108.',
    ],
  },
];

export function EmergencySosModule() {
  const { workspace, addContact, deleteContact, updateProfile } = useNurseMate();

  const [sosConfirmOpen, setSosConfirmOpen] = useState(false);
  const [locationConsent, setLocationConsent] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lon: number; accuracy: number } | null>(null);
  const [locError, setLocError] = useState('');
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [activeGuideId, setActiveGuideId] = useState('cpr');

  // Add Contact state
  const [showAddContact, setShowAddContact] = useState(false);
  const [cName, setCName] = useState('');
  const [cRel, setCRel] = useState('Family');
  const [cPhone, setCPhone] = useState('');

  // Editable Emergency Card
  const [editingCard, setEditingCard] = useState(false);
  const [bloodType, setBloodType] = useState(workspace.user?.bloodType ?? 'O+');
  const [allergies, setAllergies] = useState(workspace.user?.allergies ?? 'None reported');
  const [emergencyNotes, setEmergencyNotes] = useState(
    workspace.user?.emergencyNotes ?? 'Prefers calm verbal updates before procedures.',
  );

  const primaryContact = workspace.contacts.find((c) => c.isPrimary) ?? workspace.contacts[0];

  const handleShareLocation = () => {
    if (!navigator.geolocation) {
      setLocError('Geolocation is unavailable on this device.');
      return;
    }
    setLocError('');
    setLocationConsent(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lon: Number(pos.coords.longitude.toFixed(5)),
          accuracy: Math.round(pos.coords.accuracy),
        });
      },
      () => {
        setLocationConsent(false);
        setLocError('Location access was denied. Enable GPS permission in browser settings.');
      },
      { enableHighAccuracy: true, timeout: 9000 },
    );
  };

  const buildEmergencySummary = () => {
    const meds =
      workspace.medications.length > 0
        ? workspace.medications.map((m) => `${m.name} (${m.dosage})`).join(', ')
        : 'None listed';
    const locLine = coords
      ? `GPS Location: https://www.openstreetmap.org/?mlat=${coords.lat}&mlon=${coords.lon}#map=17/${coords.lat}/${coords.lon} (±${coords.accuracy}m)`
      : 'GPS Location: Not shared';
    return [
      `NURSEMATE EMERGENCY CARD`,
      `Name: ${workspace.user?.name ?? 'Guest Patient'}`,
      `Blood Type: ${bloodType} | Allergies: ${allergies}`,
      `Active Medications: ${meds}`,
      `Notes: ${emergencyNotes}`,
      locLine,
    ].join('\n');
  };

  const copySummary = async () => {
    try {
      await navigator.clipboard.writeText(buildEmergencySummary());
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 3000);
    } catch {
      setLocError('Clipboard copy unavailable.');
    }
  };

  const handleSaveCard = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateProfile({ bloodType, allergies, emergencyNotes });
    setEditingCard(false);
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim() || !cPhone.trim()) return;
    await addContact({
      name: cName.trim(),
      relationship: cRel.trim() || 'Emergency Contact',
      phone: cPhone.trim(),
      isPrimary: workspace.contacts.length === 0,
    });
    setCName('');
    setCPhone('');
    setShowAddContact(false);
  };

  const activeGuide = FIRST_AID_GUIDES.find((g) => g.id === activeGuideId) ?? FIRST_AID_GUIDES[0];

  return (
    <div className="min-h-screen bg-[#111413] text-[#F6F3EC]">
      <ModuleChrome
        title="Emergency SOS"
        subtitle="Immediate 112 / 108 access, consent-based GPS & medical emergency card"
        theme="emergency"
      />

      <div className="mx-auto max-w-[1440px] space-y-8 px-6 py-8 md:px-12">
        {/* TOP EMERGENCY ACTION STAGE */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Primary SOS Trigger & Direct Dial Shortcuts */}
          <div className="flex flex-col justify-between gap-6 rounded-3xl border border-[#EF4444]/35 bg-[#1B1314] p-6 sm:p-8 lg:col-span-7">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#FCA5A5]">
                Immediate Safety Controls
              </p>
              <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-white">
                Need Urgent Help Right Now?
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#F6F3EC]/80">
                NurseMate never places simulated calls. Use the direct dial shortcuts below or
                confirm SOS to review real call, SMS, and GPS sharing options.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <a
                href="tel:112"
                className="flex min-h-[64px] items-center justify-between rounded-2xl bg-[#DC2626] px-6 py-4 text-white transition-colors hover:bg-[#B91C1C]"
              >
                <div>
                  <span className="block text-xs font-medium opacity-90">National Emergency</span>
                  <span className="font-mono-data text-2xl font-bold tabular-nums">Call 112</span>
                </div>
                <PhoneCall className="h-6 w-6 shrink-0" />
              </a>

              <a
                href="tel:108"
                className="flex min-h-[64px] items-center justify-between rounded-2xl border border-[#EF4444]/50 bg-[#2A1617] px-6 py-4 text-white transition-colors hover:bg-[#3A1C1E]"
              >
                <div>
                  <span className="block text-xs font-medium text-[#FCA5A5]">Medical Ambulance</span>
                  <span className="font-mono-data text-2xl font-bold tabular-nums">Call 108</span>
                </div>
                <PhoneCall className="h-6 w-6 shrink-0 text-[#FCA5A5]" />
              </a>
            </div>

            <button
              type="button"
              onClick={() => setSosConfirmOpen(true)}
              className="flex min-h-[68px] w-full items-center justify-center gap-3 rounded-2xl border-2 border-[#EF4444] bg-[#EF4444]/15 px-6 py-4 font-display text-lg font-semibold text-white transition-colors hover:bg-[#DC2626] cursor-pointer"
            >
              <ShieldAlert className="h-6 w-6" />
              Open SOS Confirmation & Contact Dispatch
            </button>
          </div>

          {/* Consent-Based Location Sharing */}
          <div className="flex flex-col justify-between gap-5 rounded-3xl border border-[#F6F3EC]/12 bg-[#181C1A] p-6 sm:p-8 lg:col-span-5">
            <div>
              <div className="flex items-center gap-2 text-xs font-medium text-[#9CB3A6]">
                <MapPin className="h-4 w-4 text-[#B8F135]" />
                <span>Location Sharing (Consent Required)</span>
              </div>
              <h3 className="mt-2 font-display text-2xl font-semibold">Your GPS Coordinates</h3>
              <p className="mt-1 text-xs leading-relaxed text-[#F6F3EC]/70">
                Your location is never accessed automatically. Grant one-time consent to prepare
                accurate coordinates for first responders or family.
              </p>
            </div>

            {coords ? (
              <div className="rounded-2xl border border-[#B8F135]/40 bg-[#132A22] p-4 text-xs">
                <p className="font-semibold text-[#B8F135]">Location ready to share</p>
                <p className="mt-1 font-mono-data text-sm text-white tabular-nums">
                  {coords.lat}, {coords.lon}
                </p>
                <p className="mt-0.5 text-[#9CB3A6]">Accuracy ±{coords.accuracy} meters</p>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-[#F6F3EC]/20 p-4 text-xs text-[#9CB3A6]">
                {locationConsent
                  ? 'Acquiring GPS signal...'
                  : 'GPS sharing is currently off. Tap below to consent and capture coordinates.'}
              </div>
            )}

            {locError ? (
              <p role="alert" className="text-xs text-[#FCA5A5]">
                {locError}
              </p>
            ) : null}

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleShareLocation}
                className="flex-1 min-h-[44px] rounded-xl bg-[#F6F3EC] px-4 py-2.5 text-xs font-semibold text-[#111413] hover:bg-[#B8F135] cursor-pointer"
              >
                {coords ? 'Refresh Coordinates' : 'Consent & Capture GPS'}
              </button>
              <button
                type="button"
                onClick={() => void copySummary()}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#F6F3EC]/25 px-4 py-2.5 text-xs font-semibold text-[#F6F3EC] hover:border-[#B8F135] cursor-pointer"
              >
                {copiedSummary ? <Check className="h-3.5 w-3.5 text-[#B8F135]" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedSummary ? 'Copied Card' : 'Copy Card & GPS'}
              </button>
            </div>
          </div>
        </section>

        {/* PATIENT EMERGENCY CARD & CONTACTS */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-3xl border border-[#F6F3EC]/12 bg-[#181C1A] p-6 sm:p-8 lg:col-span-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[#9CB3A6]">First-Responder Summary</p>
                <h3 className="mt-1 font-display text-2xl font-semibold">Patient Emergency Card</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingCard((v) => !v)}
                className="rounded-lg border border-[#F6F3EC]/20 px-3 py-1.5 text-xs font-semibold hover:border-[#B8F135] cursor-pointer"
              >
                {editingCard ? 'Cancel' : 'Edit Info'}
              </button>
            </div>

            {editingCard ? (
              <form onSubmit={handleSaveCard} className="mt-5 space-y-3 text-sm">
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1 text-xs">
                    <span className="text-[#9CB3A6]">Blood Type</span>
                    <input
                      type="text"
                      value={bloodType}
                      onChange={(e) => setBloodType(e.target.value)}
                      className="w-full rounded-lg border border-[#F6F3EC]/15 bg-[#111413] px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="text-[#9CB3A6]">Allergies</span>
                    <input
                      type="text"
                      value={allergies}
                      onChange={(e) => setAllergies(e.target.value)}
                      className="w-full rounded-lg border border-[#F6F3EC]/15 bg-[#111413] px-3 py-2 text-sm"
                    />
                  </label>
                </div>
                <label className="block space-y-1 text-xs">
                  <span className="text-[#9CB3A6]">Critical Medical Notes</span>
                  <textarea
                    rows={2}
                    value={emergencyNotes}
                    onChange={(e) => setEmergencyNotes(e.target.value)}
                    className="w-full rounded-lg border border-[#F6F3EC]/15 bg-[#111413] px-3 py-2 text-sm"
                  />
                </label>
                <button
                  type="submit"
                  className="rounded-lg bg-[#B8F135] px-4 py-2 text-xs font-semibold text-[#111413] cursor-pointer"
                >
                  Save Emergency Card
                </button>
              </form>
            ) : (
              <dl className="mt-5 space-y-3 text-sm">
                <div className="flex justify-between border-b border-[#F6F3EC]/10 pb-2.5">
                  <dt className="text-[#9CB3A6]">Patient</dt>
                  <dd className="font-semibold">{workspace.user?.name ?? 'Guest Patient'}</dd>
                </div>
                <div className="flex justify-between border-b border-[#F6F3EC]/10 pb-2.5">
                  <dt className="text-[#9CB3A6]">Blood Type</dt>
                  <dd className="font-mono-data font-semibold text-[#B8F135]">{bloodType}</dd>
                </div>
                <div className="flex justify-between border-b border-[#F6F3EC]/10 pb-2.5">
                  <dt className="text-[#9CB3A6]">Allergies</dt>
                  <dd>{allergies}</dd>
                </div>
                <div className="border-b border-[#F6F3EC]/10 pb-2.5">
                  <dt className="text-[#9CB3A6]">Active Medications</dt>
                  <dd className="mt-1 text-xs text-[#F6F3EC]/85">
                    {workspace.medications.length > 0
                      ? workspace.medications.map((m) => `${m.name} (${m.dosage})`).join(' · ')
                      : 'None listed'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#9CB3A6]">Emergency Notes</dt>
                  <dd className="mt-1 text-xs text-[#F6F3EC]/85">{emergencyNotes}</dd>
                </div>
              </dl>
            )}
          </div>

          {/* Emergency Contacts */}
          <div className="rounded-3xl border border-[#F6F3EC]/12 bg-[#181C1A] p-6 sm:p-8 lg:col-span-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[#9CB3A6]">Trusted Network</p>
                <h3 className="mt-1 font-display text-2xl font-semibold">Emergency Contacts</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddContact(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#F6F3EC] px-3.5 py-2 text-xs font-semibold text-[#111413] hover:bg-[#B8F135] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Contact
              </button>
            </div>

            <div className="mt-5 divide-y divide-[#F6F3EC]/10">
              {workspace.contacts.map((contact) => (
                <div
                  key={contact.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                >
                  <div>
                    <p className="font-semibold text-[#F6F3EC]">
                      {contact.name}{' '}
                      {contact.isPrimary ? (
                        <span className="ml-2 text-xs font-medium text-[#B8F135]">Primary</span>
                      ) : null}
                    </p>
                    <p className="text-xs text-[#9CB3A6]">
                      {contact.relationship} ·{' '}
                      <span className="font-mono-data tabular-nums">{contact.phone}</span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <a
                      href={`tel:${contact.phone.replace(/[^+\d]/g, '')}`}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#132A22] px-3.5 py-2 text-xs font-semibold text-[#B8F135] hover:bg-[#1B3B2F]"
                    >
                      <PhoneCall className="h-3.5 w-3.5" />
                      Call
                    </a>
                    <button
                      type="button"
                      onClick={() => void deleteContact(contact.id)}
                      aria-label={`Remove ${contact.name}`}
                      className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#F6F3EC]/15 text-[#9CB3A6] hover:border-[#EF4444] hover:text-[#FCA5A5] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* EMERGENCY INSTRUCTIONS */}
        <section className="rounded-3xl border border-[#F6F3EC]/12 bg-[#181C1A] p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#9CB3A6]">Offline-Ready Reference</p>
              <h3 className="mt-1 font-display text-2xl font-semibold">Emergency Instructions</h3>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {FIRST_AID_GUIDES.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setActiveGuideId(g.id)}
                  className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    activeGuideId === g.id
                      ? 'bg-[#EF4444] text-white'
                      : 'border border-[#F6F3EC]/15 text-[#F6F3EC]/80 hover:border-[#F6F3EC]/40'
                  }`}
                >
                  {g.title}
                </button>
              ))}
            </div>
          </div>

          <ol className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
            {activeGuide.steps.map((step, i) => (
              <li
                key={step}
                className="flex items-start gap-3 rounded-2xl border border-[#F6F3EC]/10 bg-[#111413] p-4 text-sm leading-relaxed"
              >
                <span className="font-mono-data text-xs font-semibold text-[#EF4444] tabular-nums">
                  0{i + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      {/* SOS CONFIRMATION MODAL */}
      {sosConfirmOpen ? (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 px-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sos-confirm-title"
        >
          <div className="relative w-full max-w-lg rounded-3xl border border-[#EF4444]/40 bg-[#181414] p-6 text-[#F6F3EC] sm:p-8">
            <button
              type="button"
              onClick={() => setSosConfirmOpen(false)}
              aria-label="Cancel SOS dialog"
              className="absolute right-5 top-5 rounded-lg p-2 text-[#F6F3EC]/70 hover:bg-[#F6F3EC]/10"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#FCA5A5]">
              <AlertTriangle className="h-4 w-4 text-[#EF4444]" />
              <span>Confirm Real Emergency Action</span>
            </div>
            <h3 id="sos-confirm-title" className="mt-2 font-display text-2xl font-semibold">
              Choose Immediate Action
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#F6F3EC]/80">
              Confirming below initiates real device actions using your phone dialer, SMS, or
              clipboard. NurseMate does not simulate emergency dispatch.
            </p>

            <div className="mt-6 space-y-3">
              <a
                href="tel:112"
                className="flex min-h-[52px] w-full items-center justify-between rounded-xl bg-[#DC2626] px-5 py-3 text-sm font-semibold text-white hover:bg-[#B91C1C]"
              >
                <span>Dial 112 (Emergency Services)</span>
                <PhoneCall className="h-4 w-4" />
              </a>

              <a
                href="tel:108"
                className="flex min-h-[52px] w-full items-center justify-between rounded-xl border border-[#EF4444]/50 bg-[#2A1617] px-5 py-3 text-sm font-semibold text-white"
              >
                <span>Dial 108 (Ambulance / EMS)</span>
                <PhoneCall className="h-4 w-4" />
              </a>

              {primaryContact ? (
                <a
                  href={`sms:${primaryContact.phone.replace(/[^+\d]/g, '')}?body=${encodeURIComponent(
                    buildEmergencySummary(),
                  )}`}
                  className="flex min-h-[52px] w-full items-center justify-between rounded-xl border border-[#F6F3EC]/25 bg-[#111413] px-5 py-3 text-sm font-semibold text-[#F6F3EC] hover:border-[#B8F135]"
                >
                  <span>Text Emergency Card to {primaryContact.name}</span>
                  <span className="font-mono-data text-xs text-[#9CB3A6]">SMS</span>
                </a>
              ) : null}

              <button
                type="button"
                onClick={() => void copySummary()}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#F6F3EC]/20 px-5 py-3 text-xs font-semibold text-[#F6F3EC] hover:border-[#B8F135] cursor-pointer"
              >
                <Copy className="h-4 w-4" />
                {copiedSummary ? 'Emergency Card & GPS Copied' : 'Copy Medical Card & GPS'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* ADD CONTACT MODAL */}
      {showAddContact ? (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/75 px-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleAddContact}
            className="relative w-full max-w-md space-y-4 rounded-2xl border border-[#F6F3EC]/15 bg-[#181C1A] p-6 text-[#F6F3EC]"
          >
            <button
              type="button"
              onClick={() => setShowAddContact(false)}
              aria-label="Close add contact"
              className="absolute right-4 top-4 rounded-lg p-1.5 text-[#F6F3EC]/70 hover:bg-[#F6F3EC]/10"
            >
              <X className="h-4 w-4" />
            </button>
            <h3 className="font-display text-xl font-semibold">Add Emergency Contact</h3>
            <input
              type="text"
              required
              value={cName}
              onChange={(e) => setCName(e.target.value)}
              placeholder="Contact full name"
              className="w-full rounded-lg border border-[#F6F3EC]/15 bg-[#111413] px-3 py-2.5 text-sm"
            />
            <input
              type="text"
              value={cRel}
              onChange={(e) => setCRel(e.target.value)}
              placeholder="Relationship (e.g. Spouse, Caregiver)"
              className="w-full rounded-lg border border-[#F6F3EC]/15 bg-[#111413] px-3 py-2.5 text-sm"
            />
            <input
              type="tel"
              required
              value={cPhone}
              onChange={(e) => setCPhone(e.target.value)}
              placeholder="Phone number (e.g. +91 98450 11200)"
              className="w-full rounded-lg border border-[#F6F3EC]/15 bg-[#111413] px-3 py-2.5 text-sm"
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-[#B8F135] py-2.5 text-sm font-semibold text-[#111413] cursor-pointer"
            >
              Save Contact
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
