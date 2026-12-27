"use client";
import { useEffect, useRef } from "react";

// On a narrow screen the planning is wider than the page: it opens on today, with the day before still in view
export default function ShowToday() {
  const mark = useRef(null);
  useEffect(() => {
    const plan = mark.current.closest(".g-plan");
    const day = plan.querySelector(".is-head .is-now");
    if (day) plan.scrollLeft = day.offsetLeft - plan.querySelector(".g-plan-name").offsetWidth - day.offsetWidth;
  }, []);
  return <i ref={mark} hidden />;
}
