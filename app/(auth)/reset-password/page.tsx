"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import toast from "react-hot-toast";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Input from "@/components/ui/Input";

export default function ResetPasswordPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    try {
      setEmail(sessionStorage.getItem("resetEmail") || "");
    } catch {
      // Storage can be blocked. The person types their email instead.
    }
  }, []);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsLoading(true);

    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        toast.error(data.error || "Reset failed");
        return;
      }

      try {
        sessionStorage.removeItem("resetEmail");
      } catch {
        // Nothing to clear.
      }
      toast.success("Password updated. You can sign in now.");
      router.push("/login");
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center p-4">
      <Card className="w-full max-w-md" hover>
        <h1 className="section-heading mb-2">Reset Password</h1>
        <p className="text-gray-400 mb-6">
          Enter the 8-digit code from your email. It works for 15 minutes.
        </p>

        <form className="space-y-4" onSubmit={onSubmit}>
          <Input
            label="Email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@uom.lk"
            required
          />
          <Input
            label="Code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="12345678"
            required
          />
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-medium text-gray-300">
                New Password
              </label>
              <button
                type="button"
                className="text-xs text-primary-300 hover:text-primary-200"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <Input
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-label="New password"
              autoComplete="new-password"
              placeholder="Choose a new password"
              required
            />
            <p className="mt-2 text-xs text-slate-500 dark:text-gray-400">
              Use 8 or more characters with an uppercase letter, a lowercase
              letter, a number and a symbol.
            </p>
          </div>

          <Button type="submit" className="w-full" isLoading={isLoading}>
            Update Password
          </Button>
        </form>

        <p className="mt-6 text-sm text-gray-400 text-center">
          No code? Check your spam folder or{" "}
          <Link
            href="/forgot-password"
            className="text-primary-400 hover:text-primary-300"
          >
            send a new one
          </Link>
        </p>

        <p className="mt-3 text-sm text-gray-400 text-center">
          Back to{" "}
          <Link
            href="/login"
            className="text-primary-400 hover:text-primary-300"
          >
            Sign in
          </Link>
        </p>
      </Card>
    </main>
  );
}
