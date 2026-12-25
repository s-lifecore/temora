"use client";

import { useSignInWithGoogle } from "@convex-dev/auth/methods/google/react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import { errorText } from "@/lib/client";

export function GoogleButton({ loading }: { loading: boolean }) {
  const { signIn } = useSignInWithGoogle(api.auth);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <>
      <button
        className="btn w-full"
        disabled={loading || busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            const res = await signIn();
            if (res && "error" in res && res.error) {
              setError("ログインを始められませんでした。少し待ってからもう一度試してください");
              setBusy(false);
            }
          } catch (e) {
            setError(errorText(e));
            setBusy(false);
          }
        }}
      >
        {loading ? "確認中…" : busy ? "Google に移動しています…" : "Google でログイン"}
      </button>
      {error && <p className="text-sm text-x">{error}</p>}
    </>
  );
}
