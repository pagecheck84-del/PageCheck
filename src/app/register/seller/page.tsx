import { Feedback } from "@/app/_components/Feedback";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function SellerRegisterPage({ searchParams }: Props) {
  const params = await searchParams;

  return (
    <main>
      <h1>Create seller account</h1>
      <Feedback params={params} />
      <form method="post" action="/api/auth/register/seller">
        <label>
          Name
          <input name="name" required maxLength={255} autoComplete="name" />
        </label>
        <label>
          Email
          <input name="email" type="email" required autoComplete="email" />
        </label>
        <label>
          Platform
          <select name="platform" required defaultValue="">
            <option value="" disabled>Select a platform</option>
            <option value="instagram">Instagram</option>
            <option value="telegram">Telegram</option>
            <option value="basalam">Basalam</option>
          </select>
        </label>
        <label>
          Store handle
          <input name="handle" required maxLength={255} />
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
        <button type="submit">Register as seller</button>
      </form>
      <p><a href="/login">Already have an account?</a></p>
    </main>
  );
}
