"use client";

import { useCallback } from "react";
import { useBoard } from "@/context/BoardContext";
import { useToast } from "@/components/ui/toast";

/**
 * Provede změnu hned a nabídne "Vrátit" - místo otravných potvrzovacích oken.
 * Vrácení obnoví stav dat těsně před akcí.
 */
export function useUndoable() {
  const { getSnapshot, replaceBoardData } = useBoard();
  const { toast } = useToast();

  return useCallback(
    (title: string, action: () => void, description?: string) => {
      const snapshot = getSnapshot();
      action();
      toast({
        title,
        description,
        action: { label: "Vrátit", onClick: () => replaceBoardData(snapshot) },
      });
    },
    [getSnapshot, replaceBoardData, toast]
  );
}
