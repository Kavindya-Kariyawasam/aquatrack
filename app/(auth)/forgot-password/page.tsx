"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import toast from "react-hot-toast";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Input from "@/components/ui/Input";

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsLoading(true);

    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });

      const data = await response.json();

      if (!response.ok) {
        toast.error(data.error || "Failed to send the code");
        return;
      }

      toast.success("If that email has an account, a code is on its way.", {
        duration: 6000,
      });
      // Kept out of the URL so the address does not end up in logs.
      try {
        sessionStorage.setItem("resetEmail", email);
      } catch {
        // The next page asks for the email anyway.
      }
      router.push("/reset-password");
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center p-4">
      <Card className="w-full max-w-md" hover>
        <h1 className="section-heading mb-2">Forgot Password</h1>
        <p className="text-gray-400 mb-6">
          Enter your account email and we will send you a code to set a new
          password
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

          <Button type="submit" className="w-full" isLoading={isLoading}>
            Send Code
          </Button>
        </form>

        <p className="mt-6 text-sm text-gray-400 text-center">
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
