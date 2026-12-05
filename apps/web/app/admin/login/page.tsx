import { LoginForm } from "./login-form";
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ expired?: string; passwordChanged?: string }>;
}) {
  const parameters = await searchParams;
  return (
    <LoginForm
      expired={parameters.expired === "1"}
      passwordChanged={parameters.passwordChanged === "1"}
    />
  );
}
