import Link from "next/link";
import { Logo } from "@/components/pos/ui";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-5 px-4 py-10">
      <div className="w-full max-w-[22rem]">
        <Logo className="h-auto w-full" sizes="(max-width: 640px) 88vw, 352px" />
      </div>
      <div>
        <h1 className="font-display text-2xl font-semibold text-plum">Point of sale</h1>
        <p className="mt-2 text-sm leading-6 text-muted">
          Sign in for Los Baños, Masapang, and Bay. The public website and CMS stay separate and unchanged.
        </p>
      </div>
      <Link
        href="/pos/login"
        className="inline-flex min-h-11 items-center justify-center rounded-lg bg-violet px-4 text-sm font-semibold text-white"
      >
        Staff sign in
      </Link>
    </main>
  );
}
