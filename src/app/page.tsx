import Link from "next/link";

export default function HomePage() {
  return (
    <main>
      <h1>PageCheck</h1>
      <nav aria-label="Account">
        <Link href="/login">Log in</Link>{" "}
        <Link href="/register">Create buyer account</Link>{" "}
        <Link href="/register/seller">Create seller account</Link>{" "}
        <Link href="/profile">Profile</Link>{" "}
        <Link href="/support">Support</Link>
      </nav>
    </main>
  );
}
