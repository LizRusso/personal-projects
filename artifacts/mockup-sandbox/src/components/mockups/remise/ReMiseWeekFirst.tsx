import { useState, type FormEvent } from "react";
import { ArrowDown, ArrowRight, ArrowUpRight, CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, Menu, Users, X } from "lucide-react";
import "./remiseweekfirst.css";

const baseDays = [
  { name: "MON", date: 14, shifts: [{ person: "Mara", role: "Open", time: "08:00–14:00", tone: "sage" }, { person: "Theo", role: "Close", time: "15:00–21:00", tone: "sand" }] },
  { name: "TUE", date: 15, shifts: [{ person: "Jules", role: "Open", time: "08:00–14:00", tone: "blue" }, { person: "Mara", role: "Close", time: "15:00–21:00", tone: "sage" }] },
  { name: "WED", date: 16, shifts: [{ person: "Theo", role: "Mid", time: "10:00–17:00", tone: "sand" }] },
  { name: "THU", date: 17, shifts: [{ person: "Mara", role: "Open", time: "08:00–14:00", tone: "sage" }, { person: "Jules", role: "Close", time: "15:00–21:00", tone: "blue" }] },
  { name: "FRI", date: 18, shifts: [{ person: "Jules", role: "Open", time: "08:00–14:00", tone: "blue" }, { person: "Theo", role: "Close", time: "15:00–21:00", tone: "sand" }] },
];

const features = [
  { number: "01", icon: CalendarDays, title: "See the whole week", copy: "Build shifts in one calm, clear view. Know what’s covered before Monday comes around." },
  { number: "02", icon: Users, title: "Keep your people close", copy: "Invite your team, check availability, and get requests out of the group chat." },
  { number: "03", icon: Clock3, title: "Everyone knows when", copy: "Publish the plan and give your team one reliable place to check what’s next." },
];

export default function ReMiseWeekFirst() {
  const [weekOffset, setWeekOffset] = useState(0);
  const [showInvite, setShowInvite] = useState(false);
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const days = baseDays.map((day) => ({ ...day, date: ((day.date - 1 + weekOffset * 7 + 31) % 31) + 1 }));

  function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (email.trim()) {
      setSent(true);
      setEmail("");
    }
  }

  function closeInvite() {
    setShowInvite(false);
    setSent(false);
  }

  return (
    <div className="rw-page">
      <header className="rw-header">
        <a className="rw-brand" href="#top" aria-label="ReMise home">
          <span className="rw-mark">R<span>.</span></span>
          <span>ReMise<span className="rw-dot">.</span></span>
        </a>
        <div className="rw-header-note"><span className="rw-live" /> THE WEEK, A LITTLE MORE IN SYNC</div>
        <nav className={`rw-nav ${menuOpen ? "rw-nav-open" : ""}`} aria-label="Main navigation">
          <a href="#week" onClick={() => setMenuOpen(false)}>The week</a>
          <a href="#how" onClick={() => setMenuOpen(false)}>How it works</a>
          <button className="rw-nav-cta" onClick={() => { setShowInvite(true); setMenuOpen(false); }}>Get started <ArrowUpRight size={15} /></button>
        </nav>
        <button className="rw-menu" aria-label={menuOpen ? "Close menu" : "Open menu"} onClick={() => setMenuOpen(!menuOpen)}>
          {menuOpen ? <X size={19} /> : <Menu size={19} />}
        </button>
      </header>

      <main id="top">
        <section className="rw-intro">
          <div className="rw-intro-meta"><span>GOOD PLANS MAKE GOOD DAYS</span><span>FOR THE PLACES THAT KNOW YOUR NAME</span></div>
          <div className="rw-title-row">
            <h1>Your shifts,<br /><em>en place.</em></h1>
            <div className="rw-intro-side">
              <p>Schedules that work like your shop does. ReMise keeps the plan clear for the people running the place and the people who make it work.</p>
              <button className="rw-primary" onClick={() => setShowInvite(true)}>Start scheduling <ArrowRight size={16} /></button>
            </div>
          </div>
          <a className="rw-scroll" href="#week"><span>TAKE A LOOK AT THE WEEK</span><ArrowDown size={14} /></a>
        </section>

        <section className="rw-planner" id="week">
          <div className="rw-planner-top">
            <div className="rw-planner-title">
              <span className="rw-eyebrow">WEEK AT A GLANCE <i /></span>
              <h2>Your shop, covered.</h2>
              <p>Everyone’s week, in one place.</p>
            </div>
            <div className="rw-week-controls">
              <span>APRIL {weekOffset === 0 ? "14 — 18" : `${days[0].date} — ${days[4].date}`}</span>
              <button aria-label="Previous week" onClick={() => setWeekOffset((value) => value - 1)}><ChevronLeft size={17} /></button>
              <button aria-label="Next week" onClick={() => setWeekOffset((value) => value + 1)}><ChevronRight size={17} /></button>
            </div>
          </div>
          <div className="rw-days">
            {days.map((day, index) => (
              <article className={`rw-day ${index === 4 ? "rw-friday" : ""}`} key={day.name}>
                <div className="rw-day-head"><span>{day.name}</span><strong>{day.date}</strong></div>
                <div className="rw-shifts">
                  {day.shifts.map((shift) => (
                    <div className={`rw-shift rw-${shift.tone}`} key={`${day.name}-${shift.person}`}>
                      <div className="rw-shift-top"><span>{shift.role}</span><span className="rw-person">{shift.person.slice(0, 1)}</span></div>
                      <strong>{shift.person}</strong>
                      <small>{shift.time}</small>
                    </div>
                  ))}
                  {day.shifts.length === 1 && <div className="rw-open-space"><span>ROOM TO BREATHE</span><i /></div>}
                </div>
              </article>
            ))}
          </div>
          <div className="rw-board-foot">
            <div><span className="rw-board-status" /><strong>Looking good</strong><span>12 shifts · 3 people · all covered</span></div>
            <a href="#how">A clearer kind of busy <ArrowDown size={13} /></a>
          </div>
        </section>

        <section className="rw-story" id="how">
          <div className="rw-story-lead">
            <span className="rw-eyebrow">BUILT FOR THE EVERYDAY</span>
            <h2>Good shifts<br />make <em>good days.</em></h2>
            <p>The best schedule is the one nobody has to chase. One clear place to share the plan, keep your people close, and get on with the day.</p>
          </div>
          <div className="rw-feature-list">
            {features.map(({ number, icon: Icon, title, copy }) => (
              <article className="rw-feature" key={number}>
                <span className="rw-feature-number">{number}</span>
                <span className="rw-feature-icon"><Icon size={19} /></span>
                <div><h3>{title}</h3><p>{copy}</p></div>
                <ArrowUpRight className="rw-feature-arrow" size={17} />
              </article>
            ))}
          </div>
        </section>

        <section className="rw-final">
          <div><span className="rw-eyebrow">A BETTER WEEK STARTS HERE</span><h2>Spend less time sorting.<br /><em>More time open.</em></h2></div>
          <button className="rw-final-button" onClick={() => setShowInvite(true)}>Create your account <ArrowUpRight size={17} /></button>
          <span className="rw-final-index">REMISE / 01—03</span>
        </section>
      </main>

      <footer className="rw-footer">
        <a className="rw-brand" href="#top"><span className="rw-mark">R<span>.</span></span><span>ReMise<span className="rw-dot">.</span></span></a>
        <span>THE WEEK, A LITTLE MORE IN SYNC.</span>
        <span>MADE FOR REAL-WORLD TEAMS</span>
      </footer>

      {showInvite && <div className="rw-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeInvite(); }}>
        <section className="rw-modal" role="dialog" aria-modal="true" aria-labelledby="rw-modal-title">
          <button className="rw-modal-close" aria-label="Close dialog" onClick={closeInvite}><X size={18} /></button>
          <span className="rw-eyebrow">A PLACE FOR YOUR PEOPLE</span>
          <h2 id="rw-modal-title">{sent ? "Lovely. We'll be in touch." : "Come on in."}</h2>
          {sent ? <p className="rw-modal-copy">Your invitation is on its way. Here’s to a better week.</p> : <>
            <p className="rw-modal-copy">Leave your email and we’ll save you a seat at the table.</p>
            <form onSubmit={invite}>
              <label htmlFor="rw-email">Work email</label>
              <input id="rw-email" type="email" required placeholder="you@yourplace.com" value={email} onChange={(event) => setEmail(event.target.value)} />
              <button className="rw-primary" type="submit">Save my seat <ArrowRight size={15} /></button>
            </form>
          </>}
        </section>
      </div>}
      <span className="rw-check" aria-hidden="true"><Check size={13} /></span>
    </div>
  );
}
