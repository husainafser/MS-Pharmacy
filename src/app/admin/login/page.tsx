import { redirect } from "next/navigation";
import { LoginForm } from "@/components/admin/login-form";
import { Logo } from "@/components/site/logo";
import { getCurrentStaff } from "@/lib/authorization";

export const metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await getCurrentStaff()) redirect("/admin");
  return (
    <main id="main" className="grid min-h-dvh place-items-center bg-muted/40 px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center"><Logo /></div>
        <div className="rounded-xl border bg-card p-6 shadow-sm sm:p-8">
          <h1 className="font-serif text-2xl font-bold">Staff sign in</h1>
          <p className="mt-1 text-sm text-muted-foreground">For MS Pharma Impex team members only.</p>
          <LoginForm />
        </div>
      </div>
    </main>
  );
}
