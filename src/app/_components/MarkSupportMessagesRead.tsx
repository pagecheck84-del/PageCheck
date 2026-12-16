"use client";

import { useEffect } from "react";

export function MarkSupportMessagesRead({ ticketId }: { ticketId: number }) {
  useEffect(() => {
    const controller = new AbortController();

    async function markRead() {
      try {
        const response = await fetch(`/api/support/${ticketId}/read`, {
          method: "POST",
          credentials: "same-origin",
          signal: controller.signal,
        });
        if (!response.ok) {
          console.error(`Unable to mark support ticket read: ${response.status}`);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          console.error("Unable to mark support ticket read", error);
        }
      }
    }

    void markRead();
    return () => controller.abort();
  }, [ticketId]);

  return null;
}
