import { useState, type FormEvent } from "react";
import { ArrowDownRight, ArrowRight, ArrowUpRight, CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, Menu, Sparkles, Users, X } from "lucide-react";
import "./remiseafterhours.css";

const week = [
  { day: "MON", date: "14", shifts: [{ name: "Mara", time: "08:00", tone: "rose" }, { name: "Jules", time: "16:00", tone: "blue" }] },
  { day: "TUE", date: "15", shifts: [{ name: "Theo", time: "10:00", tone: "gold" }, { name: "Mara", time: "17:00", tone: "rose" }] },
  { day: "WED", date: "16", shifts: [{ name: "Jules", time: "08:00", tone: "blue" }] },
  { day: "THU", date: "17", shifts: [{ name: "Mara", time: "09:00", tone: "rose" }, { name: "Theo", time: "16:00", tone: "gold" }] },
  { day: "FRI", date: "18", shifts: [{ name: "Jules", time: "11:00", tone: "blue" }, { name: "Mara", time: "18:00", tone: "rose" }] },
];

export default function RemiseAfterHours() {
  const [showInvite, setShowInvite] = useState(false);
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (email.trim()) {
      setSent(true);
      setEmail("");
    }
  }

  return (
    <div className="ra-shell">
      <header className="ra-header">
        <a className="ra-brand" href="#top" aria-label="ReMise home">
          <span className="ra-mark">R<span>.</span></span>
          <span>ReMise<span className="ra-brand-dot">.</span></span>
        </a>
        <nav className={`ra-nav ${menuOpen ? "ra-nav-open" : ""}`} aria-label="Main navigation">
          <a href="#rhythm" onClick={() => setMenuOpen(false)}>The rhythm</a>
          <a href="#method" onClick={() => setMenuOpen(false)}>How it works</a>
          <button className="ra-nav-cta" onClick={() => setShowInvite(true)}>Make a little room <ArrowUpRight size={15} /></button>
        </nav>
        <button className="ra-menu" aria-label={menuOpen ? "Close menu" : "Open menu"} onClick={() => setMenuOpen(!menuOpen)}>
          {menuOpen ? <X size={19} /> : <Menu size={19} />}
        </button>
      </header>

      <main id="top">
        <section className="ra-hero">
          <div className="ra-copy">
            <div className="ra-kicker"><span className="ra-kicker-line" /> FOR THE PEOPLE BEHIND THE PASS</div>
            <h1>Your week,<br /><em>in good</em><br />order.</h1>
            <p className="ra-intro">A little less back-and-forth. A lot more time for the good stuff. Scheduling for the places that run on people.</p>
            <div className="ra-actions">
              <button className="ra-button" onClick={() => setShowInvite(true)}>Set the table <ArrowRight size={16} /></button>
              <a className="ra-text-link" href="#rhythm">Take a look <ArrowDownRight size={16} /></a>
            </div>
            <div className="ra-proof"><span className="ra-proof-stars">✳</span><span>MADE FOR REAL SHOPS, REAL SHIFTS, REAL LIFE.</span></div>
          </div>

          <div className="ra-art" id="rhythm">
            <div className="ra-art-caption"><span>THE WEEKLY POUR</span><span>VOL. 04 — APRIL</span></div>
            <div className="ra-calendar">
              <div className="ra-cal-head">
                <div><span className="ra-overline">A CLEARER KIND OF BUSY</span><h2>Week at a glance</h2></div>
                <div className="ra-cal-arrows"><button aria-label="Previous week"><ChevronLeft size={16} /></button><button aria-label="Next week"><ChevronRight size={16} /></button></div>
              </div>
              <div className="ra-days">
                {week.map((column, index) => (
                  <div className={`ra-day ${index === 4 ? "ra-friday" : ""}`} key={column.day}>
                    <div className="ra-day-label">{column.day}</div>
                    <div className="ra-day-date">{column.date}</div>
                    <div className="ra-shift-list">
                      {column.shifts.map((shift) => (
                        <div className={`ra-shift ra-${shift.tone}`} key={`${column.day}-${shift.name}`}>
                          <span className="ra-shift-time">{shift.time}</span><span className="ra-shift-name">{shift.name}</span>
                        </div>
                      ))}
                    </div>
                    {column.shifts.length === 1 && <div className="ra-empty-slot">room to breathe</div>}
                  </div>
                ))}
              </div>
              <div className="ra-cal-foot"><span><span className="ra-live-dot" /> 12 SHIFTS · 3 PEOPLE · ALL COVERED</span><span>LOOKING GOOD <Check size={13} /></span></div>
            </div>
            <div className="ra-note"><span className="ra-note-star">✳</span><span>Every shift in its<br />right place.</span></div>
            <div className="ra-stamp">A BETTER<br />SERVICE</div>
          </div>
        </section>

        <section className="ra-ribbon" id="method">
          <div className="ra-ribbon-top"><span>01 / 03 — A GOOD WEEK STARTS HERE</span><span>KEEP THE HOUSE IN ORDER <ArrowDownRight size={14} /></span></div>
          <div className="ra-ribbon-main">
            <h2>Less chasing.<br /><em>More together.</em></h2>
            <p>Good service starts long before doors open. ReMise gives your team one clear place to see the plan, share what works, and get on with the day.</p>
          </div>
          <div className="ra-features">
            <article><span className="ra-feature-num">01</span><CalendarDays size={19} /><h3>See the whole week</h3><p>Build the plan once. Know what’s covered before the first coffee.</p></article>
            <article><span className="ra-feature-num">02</span><Users size={19} /><h3>Keep your people close</h3><p>Availability and shift swaps, out of the group chat and in good hands.</p></article>
            <article><span className="ra-feature-num">03</span><Clock3 size={19} /><h3>Everyone knows when</h3><p>Publish the schedule and let the team get back to what they do best.</p></article>
          </div>
        </section>

        <section className="ra-last">
          <div><span className="ra-overline">FOR THE NEXT SERVICE</span><h2>Make room for a better week.</h2></div>
          <button className="ra-button ra-button-light" onClick={() => setShowInvite(true)}>Come on in <ArrowUpRight size={16} /></button>
        </section>
      </main>
      <footer className="ra-footer"><a className="ra-brand" href="#top"><span className="ra-mark">R<span>.</span></span><span>ReMise<span className="ra-brand-dot">.</span></span></a><span>THE WEEK, A LITTLE MORE IN SYNC.</span><span>© REMISE — MADE FOR THE FLOOR</span></footer>

      {showInvite && <div className="ra-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) { setShowInvite(false); setSent(false); } }}>
        <section className="ra-modal" role="dialog" aria-modal="true" aria-labelledby="ra-modal-title">
          <button className="ra-modal-close" aria-label="Close dialog" onClick={() => { setShowInvite(false); setSent(false); }}><X size={18} /></button>
          <span className="ra-overline">A PLACE FOR YOUR PEOPLE</span>
          <h2 id="ra-modal-title">{sent ? "Lovely. We'll be in touch." : "Come on in."}</h2>
          {sent ? <p className="ra-modal-copy">Your invitation is on its way. Here’s to a better week.</p> : <>
            <p className="ra-modal-copy">Leave your email and we’ll save you a seat at the table.</p>
            <form onSubmit={invite}><label htmlFor="ra-email">Work email</label><input id="ra-email" type="email" required placeholder="you@yourplace.com" value={email} onChange={(event) => setEmail(event.target.value)} /><button className="ra-button" type="submit">Save my seat <ArrowRight size={15} /></button></form>
          </>}
        </section>
      </div>}
      <div className="ra-spark" aria-hidden="true"><Sparkles size={14} /></div>
    </div>
  );
}
