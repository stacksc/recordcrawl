import { useQuery } from "@tanstack/react-query";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { connectUrl, useAccount } from "../lib/account";
import { api } from "../lib/api";

const nav = ({ isActive }: { isActive: boolean }) => `transition hover:text-white ${isActive ? "text-white" : "text-zinc-400"}`;

export function Layout() {
  const stats = useQuery({ queryKey: ["stats"], queryFn: api.stats });
  const acct = useAccount();
  const home = useLocation().pathname === "/";
  const hasAuctions = !!stats.data?.auctions;
  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip">
      <a href="#main" className="sr-only z-50 rounded bg-amber-300 px-3 py-2 text-sm font-semibold text-black focus:not-sr-only focus:absolute focus:left-2 focus:top-2">Skip to content</a>
      <div role="navigation" aria-label="Collect &amp; Crawl" className="border-b border-white/5 bg-black/30 text-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-1.5">
          <a className="text-zinc-400 transition hover:text-white" href="https://collectandcrawl.cloud/?from=recordcrawl.cloud">← Collect &amp; Crawl home</a>
          <span className="flex gap-4"><a className="text-zinc-400 transition hover:text-white" href="https://collectandcrawl.cloud/feedback?from=recordcrawl.cloud">Feedback</a><a className="text-amber-300 transition hover:text-amber-200" href="https://collectandcrawl.cloud/collection.html">My collection</a></span>
        </div>
      </div>
      <header className="relative z-20">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <Link to="/" className="flex shrink-0 items-center gap-2 font-semibold tracking-tight"><span className="vinyl" style={{ "--s": "24px", "--spin": "5s" } as React.CSSProperties} aria-hidden><span className="vinyl-disc"><span className="vinyl-label" /></span><span className="vinyl-sheen" /></span> RecordCrawl</Link>
          <nav className="flex gap-4 whitespace-nowrap text-sm sm:gap-6">
            <NavLink className={nav} to="/search"><span className="sm:hidden">Shows</span><span className="hidden sm:inline">{hasAuctions ? "Find shows & auctions" : "Find shows"}</span></NavLink>
            <NavLink className={nav} to="/sources">Sources</NavLink>
            <a className="text-zinc-400 transition hover:text-white" href={acct.connected ? "https://collectandcrawl.cloud/collection.html" : connectUrl}>{acct.connected ? "My account" : "Sign in"}</a>
          </nav>
        </div>
      </header>
      {home && <div className="vinyl vinyl-hero hidden 2xl:block" aria-hidden><span className="vinyl-disc"><span className="vinyl-label" /></span><span className="vinyl-sheen" /></div>}
      <main id="main" className="relative z-10 mx-auto w-full max-w-6xl flex-1 px-4 py-6"><Outlet /></main>
      <footer className="mx-auto max-w-3xl px-4 py-8 text-center text-sm text-zinc-500">
        RecordCrawl lists where record fairs and music-collector shows{hasAuctions ? " and auctions" : ""} are. <Link className="text-zinc-400 underline" to="/sources">Sources</Link>. <a className="text-zinc-400 underline" href="https://collectandcrawl.cloud/feedback?kind=suggest&from=recordcrawl.cloud">Suggest a show</a>. It doesn't sell anything. An account is optional (it just saves your ZIP and starred shows). No ads or tracking scripts. We count page visits without cookies or personal data (your browser keeps the date of your last visit on your own device, never sent to us, so we can tell new from returning), and "Use my location" is used only to find nearby shows. Dates change: confirm with the organizer before you go.
      </footer>
    </div>
  );
}
