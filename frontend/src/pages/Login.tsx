import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ErrorNote } from "@/components/feedback";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";

export default function Login() {
  const queries = useQueryClient();
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const login = useMutation({
    mutationFn: () => api("/login", { method: "POST", body: { name, password } }),
    onSuccess: () => queries.resetQueries(),
  });
  const submit = (e: FormEvent) => { e.preventDefault(); login.mutate(); };

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-sm p-6">
        <div className="mb-5 flex items-center gap-3">
          <ShieldCheck className="size-8 text-accent" />
          <div>
            <h1 className="text-base font-bold">AI Prompt Injection Firewall</h1>
            <p className="text-muted">Sign in to the security console</p>
          </div>
        </div>
        <form onSubmit={submit} className="space-y-3">
          <label className="block space-y-1">
            <span className="text-muted">Admin name</span>
            <Input className="w-full" value={name} onChange={(e) => setName(e.target.value)} autoComplete="username" autoFocus required />
          </label>
          <label className="block space-y-1">
            <span className="text-muted">Password</span>
            <Input className="w-full" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
          </label>
          <ErrorNote error={login.error} />
          <Button type="submit" className="w-full" disabled={login.isPending}>{login.isPending ? "Signing in…" : "Sign in"}</Button>
          <p className="text-center text-xs text-muted">All changes are written to the audit log.</p>
        </form>
      </Card>
    </div>
  );
}
