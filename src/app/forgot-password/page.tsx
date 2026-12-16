import { Feedback } from "@/app/_components/Feedback";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function ForgotPasswordPage({ searchParams }: Props) {
  const params = await searchParams;

  return (
    <main>
      <h1>Reset your password</h1>
      <Feedback params={params} />
      <form method="post" action="/api/auth/forgot-password">
        <label>
          Email
          <input name="email" type="email" required autoComplete="email" />
        </label>
        <button type="submit">Send reset link</button>
      </form>
      <p><a href="/login">Back to login</a></p>
    </main>
  );
}
