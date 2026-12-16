import { Feedback } from "@/app/_components/Feedback";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function VerifyEmailPage({ searchParams }: Props) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : "";

  return (
    <main>
      <h1>Verify your email</h1>
      <Feedback params={params} />
      <form method="post" action="/api/auth/verify-email">
        <input type="hidden" name="token" value={token} />
        <button type="submit" disabled={!token}>Verify email</button>
      </form>
      <form method="post" action="/api/auth/resend-verification">
        <button type="submit">Resend verification link</button>
      </form>
      <p><a href="/profile">Return to profile</a></p>
    </main>
  );
}
