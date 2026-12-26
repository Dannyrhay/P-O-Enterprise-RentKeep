import React, { useEffect, useState } from "react";
import App from "./App";
import Gate, { OPENING_MS } from "./gate/Gate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { subscribeDevice } from "./subscribeDevice";
async function api(path, body) {
  const response = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    cache: "no-store",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    const err = Error(
      response.status === 401
        ? "Sign-in expired or credentials incorrect."
        : result.error || "The shared service is unavailable. Try again.",
    );
    err.status = response.status;
    throw err;
  }
  return response.status === 204 ? null : response.json();
}
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/** The key is 43 characters, so people can check what they pasted. */
function KeyField() {
  const [isShown, setIsShown] = useState(false);
  return (
    <div className="input-label">
      <label htmlFor="sign-in-key">Private sign-in key</label>
      <div className="key-field">
        <Input
          id="sign-in-key"
          name="key"
          type={isShown ? "text" : "password"}
          autoComplete="current-password"
          autoCapitalize="none"
          spellCheck={false}
          required
        />
        <button
          type="button"
          aria-label={isShown ? "Hide key" : "Show key"}
          onClick={() => setIsShown(!isShown)}
        >
          {isShown ? "Hide" : "Show"}
        </button>
      </div>
    </div>
  );
}

export default function RailwayWorkspace() {
  const [workspace, setWorkspace] = useState(null),
    [isOpening, setIsOpening] = useState(true),
    [isChecking, setIsChecking] = useState(false),
    [message, setMessage] = useState("");
  useEffect(() => {
    let active = true;
    api("workspace")
      .then((v) => active && setWorkspace(v))
      .catch((e) => active && e.status !== 401 && setMessage(e.message))
      .finally(() => active && setIsOpening(false));
    return () => {
      active = false;
    };
  }, []);
  async function request(path, body) {
    try {
      return await api(path, body);
    } catch (e) {
      if (e.status === 401) {
        setWorkspace(null);
        setMessage(e.message);
      }
      throw e;
    }
  }
  async function signIn(e) {
    e.preventDefault();
    if (isChecking) return;
    const data = new FormData(e.currentTarget);
    setIsChecking(true);
    setMessage("");
    try {
      await api("login", { email: data.get("email"), key: data.get("key") });
      setIsOpening(true);
      const [opened] = await Promise.allSettled([
        api("workspace"),
        wait(OPENING_MS),
      ]);
      if (opened.status === "rejected") throw opened.reason;
      setWorkspace(opened.value);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setIsChecking(false);
      setIsOpening(false);
    }
  }
  return (
    <Gate
      isReady={Boolean(workspace)}
      isOpening={isOpening}
      title="Welcome back"
      description="Sign in with your administrator email and your private key."
      message={message}
      form={
        <form className="space-y-4" onSubmit={signIn}>
          <label className="input-label">
            Administrator email
            <Input name="email" type="email" autoComplete="username" required />
          </label>
          <KeyField />
          {/* Not disabled: that would drop keyboard focus. */}
          <Button
            size="lg"
            className="w-full aria-disabled:opacity-60"
            aria-disabled={isChecking}
          >
            {isChecking ? "Checking your key…" : "Sign in"}
          </Button>
        </form>
      }
    >
      {workspace && (
        <App
          key={workspace.actor.email}
          live={{
            initial: workspace,
            keySetupUrl: "/key-setup.html",
            api: request,
            registerDevice: (key) => subscribeDevice(key, request),
            signOut: async () => {
              await request("logout", {});
              setWorkspace(null);
              setMessage("");
            },
          }}
        />
      )}
    </Gate>
  );
}
