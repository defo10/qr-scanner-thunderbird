// Lives inside the closed shadow root: the mail's CSS cannot reach the panel
// and the panel's CSS cannot leak into the mail.
export const overlayStyles = `
:host { all: initial; }
[hidden] { display: none !important; }
.panel, .badge {
  --fg: #1f2328; --muted: #6e7781; --faint: #8c959f; --bg: #ffffff; --border: #d1d9e0; --hover: #eff2f5;
  --accent: #0969da; --accent-bg: #ddf4ff;
  font: 13px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif;
  color: var(--fg);
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 8px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.18);
}
@media (prefers-color-scheme: dark) {
  .panel, .badge {
    --fg: #e6edf3; --muted: #9198a1; --faint: #6e7681; --bg: #1c2128; --border: #3d444d; --hover: #262c36;
    --accent: #4493f8; --accent-bg: #12263f;
  }
}
.panel {
  position: relative;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  width: max-content;
  min-width: 240px;
  max-width: min(480px, 90vw);
  max-height: 80vh;
  overflow: hidden;
}
.panel.sized { max-width: none; max-height: none; }
header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 4px 4px 10px;
  border-bottom: 1px solid var(--border);
}
.count { flex: 1; font-weight: 600; }
button {
  font: inherit;
  color: inherit;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 4px;
  padding: 2px 8px;
  cursor: pointer;
}
button:hover { background: var(--hover); }
button:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.spinner {
  width: 12px;
  height: 12px;
  border: 2px solid var(--border);
  border-top-color: var(--accent);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}
@keyframes spin { to { transform: rotate(360deg); } }
.list, .errors, .included { list-style: none; margin: 0; padding: 0; }
.list { flex: 1 1 auto; min-height: 0; overflow: auto; }
.group { border-bottom: 1px solid var(--border); }
.entry {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 1px 8px;
  padding: 6px 10px;
}
.location { overflow-wrap: anywhere; }
.detail {
  display: flex;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
  font-size: 11px;
  color: var(--faint);
}
.format { flex: none; }
.value {
  flex: 1 1 auto;
  min-width: 0;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.value b { font-weight: 700; color: var(--muted); }
.actions {
  grid-column: 2;
  grid-row: 1 / span 2;
  align-self: center;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.copy { border-color: var(--border); white-space: nowrap; }
.tag {
  flex: none;
  padding: 0 4px;
  border: 1px solid var(--border);
  border-radius: 3px;
  font-size: 10px;
  text-transform: uppercase;
}
.included-toggle { margin: -2px 0 4px 6px; padding: 0 4px; font-size: 11px; color: var(--muted); }
.included { margin: 0 0 6px 16px; border-left: 2px solid var(--border); }
.errors { flex: none; padding: 4px 10px 6px; font-size: 11px; color: var(--muted); }
.resize-handle {
  position: absolute;
  left: 0;
  bottom: 0;
  width: 14px;
  height: 14px;
  cursor: nesw-resize;
  touch-action: none;
  background: linear-gradient(225deg, transparent 45%, var(--faint) 45%, var(--faint) 55%, transparent 55%,
    transparent 70%, var(--faint) 70%, var(--faint) 80%, transparent 80%);
}
.badge { padding: 4px 10px; font-weight: 600; color: var(--muted); }
.badge.found {
  color: var(--accent);
  background: var(--accent-bg);
  border-color: var(--accent);
  animation: found 1.2s ease-out 1;
}
@keyframes found {
  0% { box-shadow: 0 0 0 0 var(--accent); }
  100% { box-shadow: 0 0 0 8px transparent; }
}
@media (prefers-reduced-motion: reduce) {
  .badge.found, .spinner { animation: none; }
}
`;
