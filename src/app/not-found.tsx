import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-lg flex-col justify-center px-4 py-24 text-center">
      <h1 className="section-title">Not found</h1>
      <p className="section-lead mt-4">This page is not in the archive.</p>
      <Link href="/" className="btn btn-primary mt-8 self-center">
        Return home
      </Link>
    </main>
  );
}