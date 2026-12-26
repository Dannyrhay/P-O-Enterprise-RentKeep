import { subscribeDevice } from "./subscribeDevice";
import React, { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import App from "./App";
import Gate from "./gate/Gate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const configured = Boolean(
  import.meta.env.VITE_SUPABASE_URL &&
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
);
let client;
function auth() {
  if (
    !import.meta.env.VITE_SUPABASE_URL ||
    !import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  )
    throw Error("Live sign-in has not been configured for this site.");
  return (client ??= createClient(
    import.meta.env.VITE_SUPABASE_URL,
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  ));
}
async function api(path, body) {
  const {
    data: { session },
  } = await auth().auth.getSession();
  if (!session) throw Error("Sign in again to continue.");
  const response = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + session.access_token,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  if (!response.headers.get("content-type")?.includes("application/json"))
    throw Error("Shared records service is unavailable.");
  const result = await response.json();
  if (!response.ok)
    throw Object.assign(Error(result.error || "Request failed."), {
      status: response.status,
    });
  return result;
}
export const registerDevice = (key) => subscribeDevice(key, api);
const LOAD_LIMIT_MS = 30_000;
const isOwnWorkspace = (workspace, session) =>
  workspace.actor.email === session.user.email?.toLowerCase();

/** A stuck request must end, or the lights would stay on with no way out. */
function loadWorkspace() {
  let timer;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(
      () => reject(Error("The shared records took too long. Try again later.")),
      LOAD_LIMIT_MS,
    );
  });
  return Promise.race([api("workspace"), limit]).finally(() =>
    clearTimeout(timer),
  );
}

export default function LiveWorkspace() {
  const [preview, setPreview] = useState(false),
    [sending, setSending] = useState(false);
  const [session, setSession] = useState(null),
    [workspace, setWorkspace] = useState(null),
    [message, setMessage] = useState(""),
    [loadError, setLoadError] = useState(""),
    [boot, setBoot] = useState(true);
  useEffect(() => {
    let subscription;
    try {
      subscription = auth().auth.onAuthStateChange((_, s) => {
        setSession(s);
        if (!s) setWorkspace(null);
        setBoot(false);
      }).data.subscription;
    } catch (e) {
      setMessage(e.message);
      setBoot(false);
    }
    return () => subscription?.unsubscribe();
  }, []);
  useEffect(() => {
    if (!session) return;
    let disposed = false;
    setMessage("");
    setLoadError("");
    loadWorkspace()
      .then((v) => {
        if (disposed) return;
        if (!isOwnWorkspace(v, session))
          throw Error("This sign-in does not match the shared records.");
        setWorkspace(v);
      })
      .catch((e) => {
        if (!disposed) setLoadError(e.message);
      });
    return () => {
      disposed = true;
    };
  }, [session?.user?.id]);
  if (!configured)
    return (
      <Gate
        isReady={preview}
        title="Welcome to RentKeep"
        description="Shared sign-in is not set up yet. You can look around with made-up records on this device."
        form={
          <Button onClick={() => setPreview(true)}>
            Explore fictional demo
          </Button>
        }
      >
        <App />
      </Gate>
    );
  const isReady = Boolean(
    workspace && session && isOwnWorkspace(workspace, session),
  );
  return (
    <Gate
      isReady={isReady}
      isOpening={boot || Boolean(session && !loadError)}
      title="Welcome back"
      description={
        session
          ? "Your shared records could not be opened."
          : "Use your administrator email. We will send you a sign-in link."
      }
      message={session ? loadError : message}
      messageRole="status"
      form={session ? (
        <Button onClick={() => auth().auth.signOut()}>Sign out</Button>
      ) : (
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const email = new FormData(e.currentTarget).get("email");
            setSending(true);
            try {
              const { error } = await auth().auth.signInWithOtp({
                email,
                options: {
                  shouldCreateUser: false,
                  emailRedirectTo: location.origin,
                },
              });
              if (error) throw error;
              setMessage("Check your email for your sign-in link.");
            } catch {
              setMessage(
                "Sign-in could not be started. Check the address and workspace configuration.",
              );
            } finally {
              setSending(false);
            }
          }}
        >
          <label className="input-label">
            Administrator email
            <Input name="email" type="email" autoComplete="email" required />
          </label>
          <Button type="submit" size="lg" className="w-full" disabled={sending}>
            {sending ? "Sending…" : "Send sign-in link"}
          </Button>
        </form>
      )}
    >
      {isReady && (
        <App
          key={session.user.id}
          live={{
            initial: workspace,
            api,
            signOut: () => auth().auth.signOut(),
            registerDevice,
          }}
        />
      )}
    </Gate>
  );
}
