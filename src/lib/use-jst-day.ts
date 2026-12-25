"use client";

import { useEffect, useState } from "react";
import { jstDay, untilNextJstDay } from "./time";

export function useJstDay() {
  const [today, setToday] = useState(() => jstDay());
  useEffect(() => {
    const update = () => setToday(jstDay());
    const timer = setTimeout(update, untilNextJstDay() + 500);
    // スリープ中はタイマーが止まるので、画面に戻ったときにも確かめる
    document.addEventListener("visibilitychange", update);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [today]);
  return today;
}
