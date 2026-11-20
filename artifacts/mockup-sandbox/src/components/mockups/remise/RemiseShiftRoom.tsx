import { useMemo, useState, type FormEvent } from "react";
import { ArrowDownRight, ArrowUpRight, Bell, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, CirclePlus, Clock3, Coffee, MoreHorizontal, Send, SlidersHorizontal, Sparkles, Users, X } from "lucide-react";

const days = [
  { key: "MON", date: 14, label: "Monday" },
  { key: "TUE", date: 15, label: "Tuesday" },
  { key: "WED", date: 16, label: "Wednesday" },
  { key: "THU", date: 17, label: "Thursday" },
  { key: "FRI", date: 18, label: "Friday" },
];

const initialShifts = [
  { id: 1, day: "MON", start: "07:00", end: "13:00", name: "Mara Chen", initials: "MC", role: "Bar lead", tone: "coral", note: "Open · till 2" },
  { id: 2, day: "MON", start: "08:30", end: "14:30", name: "Theo Martin", initials: "TM", role: "Floor", tone: "sage", note: "Counter + floor" },
  { id: 3, day: "MON", start: "12:00", end: "18:00", name: "Jules Park", initials: "JP", role: "Barista", tone: "blue", note: "Close" },
  { id: 4, day: "MON", start: "15:00", end: "20:00", name: "Mara Chen", initials: "MC", role: "Bar lead", tone: "coral", note: "Evening service" },
  { id: 5, day: "TUE", start: "07:00", end: "13:00", name: "Jules Park", initials: "JP", role: "Barista", tone: "blue", note: "Open" },
  { id: 6, day: "TUE", start: "10:00", end: "16:00", name: "Theo Martin", initials: "TM", role: "Floor", tone: "sage", note: "Counter + floor" },
  { id: 7, day: "WED", start: "08:00", end: "14:00", name: "Mara Chen", initials: "MC", role: "Bar lead", tone: "coral", note: "Open · till 2" },
  { id: 8, day: "WED", start: "13:00", end: "19:00", name: "Jules Park", initials: "JP", role: "Barista", tone: "blue", note: "Close" },
  { id: 9, day: "THU", start: "07:00", end: "13:00", name: "Theo Martin", initials: "TM", role: "Floor", tone: "sage", note: "Open" },
  { id: 10, day: "THU", start: "12:00", end: "18:00", name: "Mara Chen", initials: "MC", role: "Bar lead", tone: "coral", note: "Evening service" },
  { id: 11, day: "FRI", start: "08:00", end: "14:00", name: "Jules Park", initials: "JP", role: "Barista", tone: "blue", note: "Open" },
  { id: 12, day: "FRI", start: "14:00", end: "20:00", name: "Theo Martin", initials: "TM", role: "Floor", tone: "sage", note: "Close" },
];

const requests = [
  { id: 1, initials: "JP", who: "Jules Park", shift: "Wed, 16 · 13:00–19:00", reason: "Appointment came up", tone: "blue" },
  { id: 2, initials: "TM", who: "Theo Martin", shift: "Fri, 18 · 14:00–20:00", reason: "Looking to swap", tone: "sage" },
];

const ink = "#263630";
const muted = "#78837c";
const line = "#e5e7dc";

export default function RemiseShiftRoom() {
  const [activeDay, setActiveDay] = useState("MON");
  const [filter, setFilter] = useState("Everyone");
  const [shifts, setShifts] = useState(initialShifts);
  const [covered, setCovered] = useState<number[]>([]);
  const [published, setPublished] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState("");
  const [newStart, setNewStart] = useState("09:00");
  const [newEnd, setNewEnd] = useState("15:00");
  const [toast, setToast] = useState("");

  const currentDay = days.find((day) => day.key === activeDay) ?? days[0];
  const visibleShifts = useMemo(
    () => shifts.filter((shift) => shift.day === activeDay && (filter === "Everyone" || shift.role === filter)),
    [shifts, activeDay, filter],
  );

  function notify(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  }

  function addShift(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newName.trim()) return;
    const initials = newName.trim().split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
    setShifts((current) => [...current, { id: Date.now(), day: activeDay, start: newStart, end: newEnd, name: newName.trim(), initials, role: "Barista", tone: "blue", note: "New shift" }]);
    setNewName("");
    setShowAdd(false);
    notify("Shift added to the week.");
  }

  function resolveRequest(id: number, name: string) {
    setCovered((current) => [...current, id]);
    notify(`${name} is on the coverage list.`);
  }

  return (
    <div className="min-h-[100dvh] w-full overflow-x-hidden" style={{ background: "#f6f5ee", color: ink, fontFamily: "'DM Sans', 'Trebuchet MS', sans-serif" }}>
      <header className="flex h-[76px] items-center justify-between border-b px-5 md:px-10" style={{ background: "#fbfaf5", borderColor: line }}>
        <div className="flex items-center gap-10">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl text-lg font-bold" style={{ background: ink, color: "#f5cda9", fontFamily: "Georgia, serif" }}>r.</span>
            <span className="text-[19px] font-semibold tracking-[-0.06em]">ReMise<span style={{ color: "#d47b5e" }}>.</span></span>
          </div>
          <div className="hidden items-center gap-2 border-l pl-8 md:flex" style={{ borderColor: line }}>
            <span className="grid h-8 w-8 place-items-center rounded-full text-xs font-bold" style={{ background: "#e9d8c9", color: "#775947" }}>P</span>
            <span className="text-sm font-medium">Penny’s Counter</span>
            <ChevronDown size={14} style={{ color: muted }} />
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden text-right sm:block"><div className="text-xs font-medium">Good morning, Penny</div><div className="mt-0.5 text-[10px] uppercase tracking-[.16em]" style={{ color: muted }}>The week is taking shape</div></div>
          <button className="relative grid h-10 w-10 place-items-center rounded-full border" style={{ borderColor: line, background: "#fffefa" }} aria-label="Notifications" onClick={() => notify("You’re all caught up.")}>
            <Bell size={17} /><i className="absolute right-[9px] top-[8px] h-1.5 w-1.5 rounded-full" style={{ background: "#d47b5e" }} />
          </button>
          <span className="grid h-10 w-10 place-items-center rounded-full text-xs font-semibold" style={{ background: "#dce6d9", color: "#4b6654" }}>PS</span>
        </div>
      </header>

      <main className="mx-auto max-w-[1500px] px-4 pb-12 pt-8 md:px-10 md:pt-11">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-5">
          <div>
            <div className="mb-3 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.2em]" style={{ color: "#9b7661" }}><span className="h-px w-6" style={{ background: "#d47b5e" }} /> The floor plan <span style={{ color: "#b0b4aa" }}> / </span> 14—18 April</div>
            <h1 className="text-[34px] leading-none tracking-[-.055em] md:text-[45px]" style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontWeight: 400 }}>A good week, <em style={{ color: "#b86c50" }}>well covered.</em></h1>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setPublished(!published)} className="flex h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold transition-colors" style={{ background: published ? "#dce9db" : ink, color: published ? "#3d6548" : "#fffaf1" }}>
              {published ? <><Check size={15} /> Published</> : <>Share the week <ArrowUpRight size={15} /></>}
            </button>
            <button onClick={() => setShowAdd(true)} className="grid h-11 w-11 place-items-center rounded-full border" aria-label="Add a shift" style={{ background: "#fffefa", borderColor: line }}><CirclePlus size={19} /></button>
          </div>
        </div>

        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex max-w-full items-center gap-1 overflow-x-auto rounded-full p-1" style={{ background: "#eaeae1" }}>
            <button className="grid h-9 w-9 shrink-0 place-items-center rounded-full" aria-label="Previous week" onClick={() => notify("Showing the week of 14 April.")}><ChevronLeft size={16} /></button>
            {days.map((day) => <button key={day.key} onClick={() => setActiveDay(day.key)} className="flex min-w-[76px] shrink-0 flex-col items-center justify-center rounded-full px-3 py-1.5 transition-colors" style={{ background: activeDay === day.key ? ink : "transparent", color: activeDay === day.key ? "#fffaf1" : muted }}>
              <span className="text-[9px] font-semibold tracking-[.16em]">{day.key}</span><span className="text-sm font-semibold">{day.date}</span>
            </button>)}
            <button className="grid h-9 w-9 shrink-0 place-items-center rounded-full" aria-label="Next week" onClick={() => notify("Showing the week of 14 April.")}><ChevronRight size={16} /></button>
          </div>
          <div className="flex items-center gap-2">
            <SlidersHorizontal size={15} style={{ color: muted }} />
            <select value={filter} onChange={(event) => setFilter(event.target.value)} className="h-10 rounded-full border px-4 text-xs font-medium outline-none" style={{ borderColor: line, background: "#fbfaf5", color: ink }}>
              <option>Everyone</option><option>Bar lead</option><option>Barista</option><option>Floor</option>
            </select>
            <button onClick={() => notify("Schedule view preferences")} className="hidden h-10 items-center gap-2 rounded-full border px-4 text-xs font-medium sm:flex" style={{ borderColor: line, background: "#fbfaf5" }}><CalendarDays size={14} /> Week view</button>
          </div>
        </div>

        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_330px]">
          <section className="overflow-hidden rounded-[22px] border" style={{ borderColor: line, background: "#fbfaf5" }}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4 md:px-7" style={{ borderColor: line }}>
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 place-items-center rounded-full" style={{ background: "#f4e6d9", color: "#a96b4f" }}><Coffee size={17} /></div>
                <div><h2 className="text-lg font-medium tracking-[-.04em]" style={{ fontFamily: "Georgia, serif" }}>{currentDay.label}, 14 April</h2><p className="text-[11px]" style={{ color: muted }}>Penny’s Counter · Front of house</p></div>
              </div>
              <span className="flex items-center gap-2 rounded-full px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[.12em]" style={{ background: "#e7eee4", color: "#58725d" }}><span className="h-1.5 w-1.5 rounded-full" style={{ background: "#7b9a78" }} /> Service covered</span>
            </div>
            <div className="divide-y px-4 md:px-7" style={{ borderColor: "#eeeee7" }}>
              <div className="flex items-center justify-between py-3 text-[9px] font-semibold uppercase tracking-[.16em]" style={{ color: "#a0a69d" }}><span>Shift / team member</span><span className="hidden sm:block">Service notes</span></div>
              {visibleShifts.length > 0 ? visibleShifts.map((shift) => {
                const tones: Record<string, { bg: string; edge: string; avatar: string }> = {
                  coral: { bg: "#f6e6dc", edge: "#d58262", avatar: "#e9c2ab" },
                  sage: { bg: "#e7ede2", edge: "#789276", avatar: "#cbd8c5" },
                  blue: { bg: "#e5ebee", edge: "#7792a0", avatar: "#c7d7dc" },
                };
                const palette = tones[shift.tone];
                return <article key={shift.id} className="flex min-h-[76px] items-center justify-between gap-3 py-3">
                  <div className="flex min-w-0 items-center gap-3 md:gap-4">
                    <div className="w-[72px] shrink-0 text-[11px] font-semibold tabular-nums md:w-[94px]" style={{ color: "#59675f" }}>{shift.start}<span className="mx-1 text-[#aab0a8]">—</span>{shift.end}</div>
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-[10px] font-bold" style={{ background: palette.avatar, color: ink }}>{shift.initials}</span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 text-xs font-semibold md:text-sm"><span className="truncate">{shift.name}</span><span className="rounded-full px-2 py-0.5 text-[9px] font-medium" style={{ background: palette.bg, color: "#53635a" }}>{shift.role}</span></div>
                      <div className="mt-1 flex items-center gap-1.5 text-[10px]" style={{ color: "#78837c" }}><Clock3 size={11} /> {shift.note}</div>
                    </div>
                  </div>
                  <div className="hidden min-w-[130px] items-center gap-2 md:flex"><span className="h-1.5 flex-1 overflow-hidden rounded-full" style={{ background: "#eeeee7" }}><span className="block h-full w-3/4 rounded-full" style={{ background: palette.edge }} /></span><span className="text-[9px] tabular-nums" style={{ color: "#8b948b" }}>6h</span></div>
                  <button onClick={() => notify(`Options for ${shift.name}'s shift`)} className="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-[#efeee6]" aria-label={`More options for ${shift.name}`}><MoreHorizontal size={17} /></button>
                </article>;
              }) : <div className="grid min-h-[220px] place-items-center"><div className="text-center"><div className="mx-auto mb-2 grid h-10 w-10 place-items-center rounded-full" style={{ background: "#f2eee3" }}><Sparkles size={17} style={{ color: "#a96b4f" }} /></div><p className="text-sm font-medium">A little room in the day</p><p className="mt-1 text-xs" style={{ color: muted }}>No shifts match this view.</p></div></div>}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-4 md:px-7" style={{ borderColor: line }}>
              <div className="flex items-center gap-2 text-[10px] font-medium" style={{ color: muted }}><Users size={14} /> 3 people · {shifts.filter((shift) => shift.day === activeDay).length} shifts · 18h coverage</div>
              <button onClick={() => setShowAdd(true)} className="flex items-center gap-2 text-xs font-semibold" style={{ color: "#a86448" }}><CirclePlus size={15} /> Add a shift</button>
            </div>
          </section>

          <aside className="space-y-5">
            <section className="rounded-[22px] border p-5 md:p-6" style={{ borderColor: line, background: "#fbfaf5" }}>
              <div className="mb-5 flex items-start justify-between">
                <div><span className="text-[9px] font-semibold uppercase tracking-[.2em]" style={{ color: "#a46e55" }}>The coverage desk</span><h2 className="mt-1 text-[23px] tracking-[-.05em]" style={{ fontFamily: "Georgia, serif", fontWeight: 400 }}>A hand, perhaps?</h2></div>
                <span className="grid h-8 min-w-8 place-items-center rounded-full px-2 text-xs font-semibold" style={{ background: "#f5e4d9", color: "#a85e43" }}>{requests.filter((request) => !covered.includes(request.id)).length}</span>
              </div>
              <div className="space-y-3">
                {requests.map((request) => covered.includes(request.id) ? null : <article key={request.id} className="rounded-2xl border p-4" style={{ borderColor: "#ebe9df", background: "#fffefa" }}>
                  <div className="flex items-center gap-2.5">
                    <span className="grid h-9 w-9 place-items-center rounded-full text-[10px] font-bold" style={{ background: request.tone === "blue" ? "#c7d7dc" : "#cbd8c5", color: ink }}>{request.initials}</span>
                    <div><div className="text-xs font-semibold">{request.who}</div><div className="mt-0.5 text-[10px]" style={{ color: muted }}>{request.reason}</div></div>
                  </div>
                  <div className="my-3 flex items-center gap-2 border-y py-2.5 text-[10px] font-medium tabular-nums" style={{ borderColor: "#f0efe9", color: "#59675f" }}><Clock3 size={12} /> {request.shift}</div>
                  <button onClick={() => resolveRequest(request.id, request.who)} className="flex h-9 w-full items-center justify-center gap-2 rounded-full text-[11px] font-semibold" style={{ background: "#e6eee3", color: "#45654b" }}>I can cover <ArrowUpRight size={13} /></button>
                </article>)}
                {requests.every((request) => covered.includes(request.id)) && <div className="rounded-2xl px-4 py-6 text-center" style={{ background: "#edf1e8" }}><Check className="mx-auto mb-2" size={19} style={{ color: "#66826b" }} /><p className="text-sm font-medium">Everyone’s got a hand.</p><p className="mt-1 text-[10px]" style={{ color: muted }}>The coverage desk is clear.</p></div>}
              </div>
              <button onClick={() => notify("Your team has been nudged about open shifts.")} className="mt-4 flex w-full items-center justify-center gap-2 rounded-full border py-2.5 text-[11px] font-medium" style={{ borderColor: line, color: "#67736d" }}><Send size={13} /> Nudge the team</button>
            </section>
            <section className="relative overflow-hidden rounded-[22px] p-5 md:p-6" style={{ background: "#e8e5d7" }}>
              <div className="absolute -right-6 -top-8 h-28 w-28 rounded-full border" style={{ borderColor: "rgba(88,102,86,.15)" }} />
              <div className="absolute -right-1 -top-2 h-16 w-16 rounded-full border" style={{ borderColor: "rgba(88,102,86,.15)" }} />
              <span className="relative text-[9px] font-semibold uppercase tracking-[.18em]" style={{ color: "#7d8068" }}>A little heads-up</span>
              <h3 className="relative mt-2 text-[21px] leading-tight tracking-[-.04em]" style={{ fontFamily: "Georgia, serif", fontWeight: 400 }}>Friday could use<br />one more pair of hands.</h3>
              <p className="relative mt-2 max-w-[230px] text-[11px] leading-relaxed" style={{ color: "#69736a" }}>The dinner rush is usually busiest around 5. Ask around before it gets lively.</p>
              <button onClick={() => notify("A note is ready to send to your team.")} className="relative mt-4 flex items-center gap-2 text-[11px] font-semibold" style={{ color: "#586e59" }}>Ask the team <ArrowDownRight size={14} /></button>
            </section>
          </aside>
        </div>
        <div className="mt-6 flex items-center justify-between border-t pt-4 text-[9px] uppercase tracking-[.16em]" style={{ borderColor: line, color: "#90988e" }}><span>Built for the people behind the pass</span><span className="hidden items-center gap-1.5 sm:flex"><span className="h-1.5 w-1.5 rounded-full" style={{ background: published ? "#78a17a" : "#d5a071" }} /> {published ? "Your team can see this week" : "Only you can see this draft"}</span></div>
      </main>

      {showAdd && <div className="fixed inset-0 z-20 grid place-items-center bg-[#202a25]/35 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowAdd(false); }}>
        <section className="w-full max-w-[420px] rounded-[24px] p-6 shadow-2xl" style={{ background: "#fbfaf5" }}>
          <div className="mb-5 flex items-start justify-between"><div><span className="text-[9px] font-semibold uppercase tracking-[.2em]" style={{ color: "#a46e55" }}>Set the table</span><h2 className="mt-1 text-2xl" style={{ fontFamily: "Georgia, serif" }}>Add a shift</h2></div><button aria-label="Close" onClick={() => setShowAdd(false)} className="grid h-9 w-9 place-items-center rounded-full" style={{ background: "#efeee6" }}><X size={16} /></button></div>
          <form onSubmit={addShift} className="space-y-4">
            <label className="block text-xs font-medium">Team member<input required value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="Name" className="mt-1.5 h-11 w-full rounded-xl border px-3 text-sm outline-none" style={{ background: "#fffefa", borderColor: line, color: ink }} /></label>
            <div className="grid grid-cols-2 gap-3"><label className="text-xs font-medium">Starts<input type="time" value={newStart} onChange={(event) => setNewStart(event.target.value)} className="mt-1.5 h-11 w-full rounded-xl border px-3 text-sm outline-none" style={{ background: "#fffefa", borderColor: line }} /></label><label className="text-xs font-medium">Ends<input type="time" value={newEnd} onChange={(event) => setNewEnd(event.target.value)} className="mt-1.5 h-11 w-full rounded-xl border px-3 text-sm outline-none" style={{ background: "#fffefa", borderColor: line }} /></label></div>
            <p className="text-[11px]" style={{ color: muted }}>Adding to {currentDay.label}, 14 April.</p>
            <button type="submit" className="flex h-11 w-full items-center justify-center gap-2 rounded-full text-sm font-semibold" style={{ background: ink, color: "#fffaf1" }}>Add to the week <ArrowUpRight size={15} /></button>
          </form>
        </section>
      </div>}
      {toast && <div role="status" className="fixed bottom-5 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full px-5 py-3 text-xs font-medium shadow-xl" style={{ background: ink, color: "#fffaf1" }}><Check size={14} style={{ color: "#b7c9ad" }} />{toast}</div>}
    </div>
  );
}
