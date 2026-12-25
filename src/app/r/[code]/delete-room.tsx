"use client";

import { useMutation } from "convex/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "../../../../convex/_generated/api";
import { clearSession, errorText } from "@/lib/client";
import { ConfirmDialog } from "../../confirm-dialog";

export function DeleteRoom({ code, token, title }: { code: string; token: string; title: string }) {
  const router = useRouter();
  const remove = useMutation(api.rooms.remove);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");

  async function run() {
    setError("");
    try {
      await remove({ code, token });
      clearSession(code);
      router.push("/");
    } catch (e) {
      setError(errorText(e));
    }
  }

  return (
    <div className="text-center">
      <button type="button" className="text-xs text-muted underline" onClick={() => setConfirming(true)}>
        この会議を削除
      </button>
      {error && (
        <p className="mt-1 text-sm text-x" role="alert">
          {error}
        </p>
      )}
      {confirming && (
        <ConfirmDialog
          title="会議を削除しますか？"
          action="削除する"
          onConfirm={() => void run()}
          onClose={() => setConfirming(false)}
        >
          <p className="rounded-xl border border-line p-3 font-semibold break-words">{title}</p>
          <p>参加者全員の案や承認も含めて削除します。元に戻せません。</p>
        </ConfirmDialog>
      )}
    </div>
  );
}
