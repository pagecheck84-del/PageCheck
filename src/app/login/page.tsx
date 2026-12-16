import { Feedback } from "@/app/_components/Feedback";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function LoginPage({ searchParams }: Props) {
  const params = await searchParams;

  return (
    <main>
      <h1>Log in</h1>
      <Feedback params={params} />
      <form method="post" action="/api/auth/login">
        <label>
          Email
          <input name="email" type="email" required autoComplete="email" />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            required
            autoComplete="current-password"
          />
        </label>
        <button type="submit">Log in</button>
      </form>
      <p><a href="/forgot-password">Forgot password?</a></p>
      <p><a href="/register">Create an account</a></p>
    </main>
  );
}
