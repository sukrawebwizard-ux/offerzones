import { useEffect, useRef, useState } from "react";

import { supabase } from "@/lib/supabase";

export function useRewardDrawRealtime(lotteryId?: string | null, onChange?: () => void) {
  const [version, setVersion] = useState(0);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!lotteryId) return undefined;

    const notify = () => {
      setVersion((current) => current + 1);
      onChangeRef.current?.();
    };

    const channel = supabase
      .channel(`reward-draw-live-${lotteryId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "lotteries", filter: `id=eq.${lotteryId}` },
        notify,
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "lottery_draw_results", filter: `lottery_id=eq.${lotteryId}` },
        notify,
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "lottery_draw_results", filter: `lottery_id=eq.${lotteryId}` },
        notify,
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [lotteryId]);

  return version;
}
