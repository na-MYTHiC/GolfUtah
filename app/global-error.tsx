"use client";

import { PAGE } from "@/lib/theme";

/** When even the layout broke, so none of the app's styles can be assumed. */
export default function AppError() {
  return (
    <html lang="en">
      <body
        style={{
          background: PAGE, color: "#f5f5f6", colorScheme: "dark",
          font: "1.125rem/1.5 system-ui", textAlign: "center", padding: "30vh 1.5rem",
        }}
      >
        <h1 style={{ fontSize: "1.375rem" }}>Something went wrong</h1>
        <p>Your starred courses and rounds are still saved.</p>
        <button
          type="button"
          onClick={() => location.reload()}
          style={{
            background: "#dc143c", color: "#ffffff", border: 0, borderRadius: "0.5rem",
            font: "inherit", fontWeight: 700, padding: "0.75rem 1.25rem",
          }}
        >
          Reload
        </button>
      </body>
    </html>
  );
}
