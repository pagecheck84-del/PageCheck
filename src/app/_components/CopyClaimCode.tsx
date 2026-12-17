"use client";

import { useState } from "react";

export function CopyClaimCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  async function copyCode() {
    setCopied(false);
    setCopyFailed(false);
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch (error) {
      console.error("Unable to copy the claim verification code", error);
      setCopyFailed(true);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={copyCode}
        className="inline-flex min-h-10 items-center justify-center rounded-xl border border-line bg-white px-4 text-sm font-bold text-ink transition hover:border-primary/40"
      >
        {copied ? "کد کپی شد" : "کپی کد"}
      </button>
      {copyFailed && (
        <p role="alert" className="mt-2 text-sm text-danger">
          کپی خودکار انجام نشد؛ کد را دستی انتخاب و کپی کنید.
        </p>
      )}
    </div>
  );
}
