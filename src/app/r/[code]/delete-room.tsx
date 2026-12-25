"use client";

import { useMutation } from "convex/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "../../../../convex/_generated/api";
import { clearSession, errorText } from "@/lib/client";

export function DeleteRoom({ code, token }: { code: string; token: string }) {
  const router = useRouter();
  const remove = useMutation(api.rooms.remove);
  const [error, setError] = useState("");
  return (
    <div className="text-center">
      <button
        type="button"
        className="text-xs text-muted underline"
        onClick={async () => {
          if (!window.confirm("この会議を、参加者全員の案や承認も含めて削除します。元に戻せません。削除しますか？"))
            return;
          setError("");
          try {
            await remove({ code, token });
            clearSession(code);
            router.push("/");
          } catch (e) {
            setError(errorText(e));
          }
        }}
      >
        この会議を削除
      </button>
      {error && <p className="mt-1 text-sm text-x">{error}</p>}
    </div>
  );
}
