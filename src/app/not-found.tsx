import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-4 px-4">
      <h1 className="font-display text-2xl font-semibold">Page not found</h1>
      <Link href="/pos/login" className="inline-flex min-h-11 items-center font-semibold text-violet">
        Go to sign in
      </Link>
    </main>
  );
}
