import { Feedback } from "@/app/_components/Feedback";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function RegisterPage({ searchParams }: Props) {
  const params = await searchParams;

  return (
    <main>
      <h1>Create buyer account</h1>
      <Feedback params={params} />
      <form method="post" action="/api/auth/register">
        <label>
          Name
          <input name="name" required maxLength={255} autoComplete="name" />
        </label>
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
            minLength={8}
            autoComplete="new-password"
          />
        </label>
        <label>
          Confirm password
          <input
            name="password_confirmation"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
          />
        </label>
        <button type="submit">Register</button>
      </form>
      <p><a href="/register/seller">Register as a seller</a></p>
      <p><a href="/login">Already have an account?</a></p>
    </main>
  );
}
