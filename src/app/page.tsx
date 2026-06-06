import Link from "next/link";
import { Crown, QrCode, ShieldCheck, Smartphone, BarChart3, Users, HeartHandshake } from "lucide-react";

export default function HomePage() {
  return (
    <div className="min-h-screen">
      {/* Nav */}
      <header className="sticky top-4 z-50 mx-auto max-w-5xl px-4">
        <nav className="glass flex items-center justify-between rounded-full px-5 py-3">
          <div className="flex items-center gap-2">
            <div className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-primary to-accent text-primary-foreground shadow-md">
              <Crown className="h-4 w-4" />
            </div>
            <span className="font-display font-bold">TCC</span>
          </div>
          <Link href="/auth" className="rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90">
            Sign in
          </Link>
        </nav>
      </header>

      {/* Hero */}
      <section className="mx-auto max-w-5xl px-4 pt-20 pb-24 text-center">
        <h1 className="text-5xl font-bold leading-tight md:text-6xl">
          Attendance for <span className="gradient-text">The Crowned Church</span>
        </h1>
        <p className="mx-auto mt-6 max-w-xl text-lg text-muted-foreground">
          Members scan a QR code with their phone camera — attendance recorded instantly. No app. No sign-up. No friction.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/auth" className="rounded-full bg-primary px-6 py-3 font-medium text-primary-foreground shadow-lg shadow-primary/30 hover:opacity-90">
            Get started
          </Link>
        </div>

        <div className="mx-auto mt-14 max-w-3xl">
          <div className="glass rounded-3xl p-8">
            <div className="grid gap-6 md:grid-cols-3">
              {[{ k: "1 scan", v: "to mark attendance" }, { k: "100%", v: "free for TCC" }, { k: "0", v: "apps to install" }].map(s => (
                <div key={s.v} className="text-center">
                  <div className="text-4xl font-bold gradient-text">{s.k}</div>
                  <div className="mt-1 text-sm text-muted-foreground">{s.v}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="mx-auto max-w-5xl px-4 py-16">
        <h2 className="text-center text-3xl font-bold">Everything you need</h2>
        <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[
            { icon: QrCode, title: "Session QR codes", desc: "Each service gets a fresh expiring code. Members scan with any camera." },
            { icon: Smartphone, title: "No app needed", desc: "Works straight from the phone camera. Members just scan and submit their name." },
            { icon: ShieldCheck, title: "No duplicates", desc: "One attendance record per person per session, enforced at the database level." },
            { icon: BarChart3, title: "Analytics", desc: "Track growth, attendance trends, and see your best-attended services." },
            { icon: Users, title: "Member profiles", desc: "Name, phone, location, and lodge — all collected on first scan." },
            { icon: HeartHandshake, title: "Always free", desc: "Built as a gift to TCC. No tiers, no upgrades, no ads." },
          ].map(f => (
            <div key={f.title} className="glass rounded-2xl p-5">
              <div className="grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary">
                <f.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-3 font-semibold">{f.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-4xl px-4 py-20">
        <div className="glass rounded-3xl p-12 text-center">
          <Crown className="mx-auto h-10 w-10 text-primary" />
          <h2 className="mt-4 text-4xl font-bold">See you on Sunday.</h2>
          <p className="mx-auto mt-3 max-w-lg text-muted-foreground">Create your admin account and run your first session in under two minutes.</p>
          <Link href="/auth" className="mt-8 inline-block rounded-full bg-primary px-8 py-3.5 font-medium text-primary-foreground shadow-lg shadow-primary/30 hover:opacity-90">
            Create account
          </Link>
        </div>
      </section>

      <footer className="py-10 text-center text-sm text-muted-foreground">
        © {new Date().getFullYear()} The Crowned Church. Built with love for the family.
      </footer>
    </div>
  );
}
