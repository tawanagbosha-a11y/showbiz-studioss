"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

export function ModalDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>Open modal</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Before we start">
        <p className="text-muted">
          Modals use the native dialog element: Esc closes it, focus is trapped, and focus returns to the button.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button onClick={() => setOpen(false)}>Got it</Button>
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
        </div>
      </Modal>
    </>
  );
}
