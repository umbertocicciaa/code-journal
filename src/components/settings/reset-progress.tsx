"use client";

import { RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useFeedback } from "@/components/feedback/feedback-provider";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { resetProgressAction } from "@/server/actions/settings-actions";

export function ResetProgress() {
  const router = useRouter();
  const feedback = useFeedback();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  function resetProgress() {
    setConfirmOpen(false);
    startTransition(async () => {
      const result = await resetProgressAction();
      if (!result.success) {
        feedback.showError("Unable to reset progress", result.error);
        return;
      }
      feedback.showSuccess(
        "Progress reset",
        "Your kanban is empty and every problem is back to attempting.",
      );
      router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Reset progress</CardTitle>
        <CardDescription>
          Empties the kanban and clears solved counts and review history from
          your stats. Problems, notes, solutions and tags are kept, so problem
          totals and the days you added solutions still appear in stats.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button
          variant="destructive"
          disabled={isPending}
          onClick={() => setConfirmOpen(true)}
        >
          <RotateCcw className="h-4 w-4" />
          {isPending ? "Resetting…" : "Reset progress"}
        </Button>
      </CardContent>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset all progress?</DialogTitle>
            <DialogDescription>
              Every problem goes back to attempting and your review history is
              permanently deleted. To be able to undo this, export your journal
              first; you can then import it with &quot;Overwrite existing
              entries&quot; turned on.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setConfirmOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={resetProgress}>
              Reset progress
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
