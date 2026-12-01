"use client";

import { useEffect, useState } from "react";

export default function ThemeToggle() {
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const initial = mq.matches ? "light" : "dark";
    setTheme(initial);
    document.documentElement.dataset.theme = initial;
  }, []);

  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
  };

  return (
    <button
      className="toggle"
      onClick={toggle}
      aria-label={theme === "dark" ? "passa al tema chiaro" : "passa al tema scuro"}
      title={theme === "dark" ? "tema chiaro" : "tema scuro"}
    >
      {theme === "dark" ? "☀" : "☾"}
    </button>
  );
}
