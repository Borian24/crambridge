import { useEffect, useState } from "react";

const API_URL = import.meta.env.VITE_API_URL;

type Health =
  | { state: "loading" }
  | { state: "ok"; status: string }
  | { state: "error" };

export default function App() {
  const [health, setHealth] = useState<Health>({ state: "loading" });

  async function checkHealth() {
    setHealth({ state: "loading" });
    try {
      const res = await fetch(`${API_URL}/health`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setHealth({ state: "ok", status: data.status });
    } catch {
      setHealth({ state: "error" });
    }
  }

  useEffect(() => {
    checkHealth();
  }, []);

  return (
    <main>
      <h1>Crambridge – dev</h1>
      {health.state === "loading" && <p>Checking API…</p>}
      {health.state === "ok" && <p>API status: {health.status}</p>}
      {health.state === "error" && (
        <p>
          Cannot reach the API. Make sure the backend is running.{" "}
          <button onClick={checkHealth}>Retry</button>
        </p>
      )}
    </main>
  );
}