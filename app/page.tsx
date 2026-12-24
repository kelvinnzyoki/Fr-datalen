"use client";
import { useState } from "react";

interface Contact {
  name: string | null;
  original: string;
  normalized: string | null;
  status: "valid_ke" | "international" | "invalid";
  sightings: number;
  firstSeenSeconds: number;
  sameNameAsAnotherNumber: boolean;
}

const LABEL = { valid_ke: "Kenyan", international: "International", invalid: "Invalid" };
const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export default function Home() {
  const [key, setKey] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [rows, setRows] = useState<Contact[] | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");

  const isVideo = file?.type.startsWith("video/");

  function choose(f: File | null) {
    if (preview) URL.revokeObjectURL(preview);
    setFile(f);
    setPreview(f ? URL.createObjectURL(f) : "");
    setRows(null);
    setError("");
  }

  function send() {
    if (!file) return;
    setError("");
    setRows(null);
    setProgress(0);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/extract`);
    xhr.setRequestHeader("x-api-key", key.trim());
    xhr.upload.onprogress = (e) => setProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onerror = () => {
      setProgress(null);
      setError("Couldn't reach the server. Check the backend URL and FRONTEND_URL, or try a shorter clip.");
    };
    xhr.onload = () => {
      setProgress(null);
      try {
        const body = JSON.parse(xhr.responseText);
        if (xhr.status === 200) setRows(body.records);
        else setError(body.error);
      } catch {
        setError(`Server error ${xhr.status}. Try a shorter clip.`);
      }
    };
    const form = new FormData();
    form.append("file", file);
    xhr.send(form);
  }

  function rename(index: number, name: string) {
    setRows((r) => r!.map((c, i) => (i === index ? { ...c, name } : c)));
  }

  const shown = (rows ?? [])
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => filter === "all" || c.status === filter)
    .filter(({ c }) => `${c.name} ${c.original} ${c.normalized}`.toLowerCase().includes(query.toLowerCase()));

  function download() {
    const cell = (v: string) => `"${(/^[=@\-\t\r]/.test(v) ? "'" + v : v).replace(/"/g, '""')}"`;
    const lines = shown.map(({ c }) =>
      [c.name ?? "", c.original, c.normalized ?? "", LABEL[c.status]].map(cell).join(","));
    const url = URL.createObjectURL(
      new Blob([["Name,Original,Normalized,Status", ...lines].join("\r\n")], { type: "text/csv" }));
    Object.assign(document.createElement("a"), { href: url, download: "contacts.csv" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <main>
      <h1>DataLens AI</h1>
      <p>Turn a screen recording or photo of a contact list into a clean table.</p>

      <label>Access key
        <input type="password" value={key} onChange={(e) => setKey(e.target.value)} />
      </label>
      <label>Video or image
        <input type="file" accept=".mp4,.mov,.avi,.mkv,.webm,.jpg,.jpeg,.png,.webp,.bmp"
          onChange={(e) => choose(e.target.files?.[0] ?? null)} />
      </label>
      {preview && (isVideo
        ? <video id="source" src={preview} controls playsInline />
        : <img id="source" src={preview} alt="Uploaded file" />)}
      <button onClick={send} disabled={!file || !key || progress !== null}>
        {progress === null ? "Extract contacts" : progress < 100 ? `Uploading ${progress}%` : "Reading the file…"}
      </button>
      {error && <p role="alert">{error}</p>}

      {rows && (
        <section>
          <h2>{rows.length} contacts, {rows.filter((r) => r.status === "valid_ke").length} Kenyan</h2>
          <input aria-label="Search" placeholder="Search name or number" value={query}
            onChange={(e) => setQuery(e.target.value)} />
          <select aria-label="Status" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">All numbers</option>
            {Object.entries(LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <ul>
            {shown.map(({ c, i }) => (
              <li key={i}>
                <input aria-label="Name" value={c.name ?? ""} placeholder="Add name"
                  onChange={(e) => rename(i, e.target.value)} />
                <strong>{c.normalized ?? c.original}</strong>
                <small>
                  {LABEL[c.status]}. Seen {c.sightings} times.
                  {c.sameNameAsAnotherNumber && " Same name on another number."}
                </small>
                {isVideo && (
                  <button className="link" onClick={() => {
                    const v = document.getElementById("source") as HTMLVideoElement;
                    v.currentTime = c.firstSeenSeconds;
                    v.scrollIntoView({ behavior: "smooth" });
                  }}>View at {time(c.firstSeenSeconds)}</button>
                )}
              </li>
            ))}
          </ul>
          {shown.length === 0 && <p>No contacts match. Clear the search or try a clearer file.</p>}
          <button onClick={download} disabled={!shown.length}>Download {shown.length} as CSV</button>
        </section>
      )}
    </main>
  );
}
