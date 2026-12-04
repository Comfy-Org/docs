// Agent handoff for Comfy Router pages, the docs version of the agent-handoff
// button on router.comfy.org (comfy-website apps/website/src/components/agent-handoff).
// The prompt is the children: a fenced text block written in the MDX, so it stays
// in the page's HTML and its .md export for search engines and agents. The buttons
// open it in Claude Code or Codex, unsent, or copy it.

export const AgentHandoff = ({ children }) => {
  const [status, setStatus] = useState("");

  const promptText = (e) => {
    const box = e.currentTarget.closest("[data-agent-handoff]");
    const pre = box && box.querySelector("pre");
    return pre ? pre.textContent.trim() : "";
  };

  const copyText = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (err) {
      return false;
    }
  };

  const flash = (msg) => {
    setStatus(msg);
    setTimeout(() => setStatus(""), 4000);
  };

  // The desktop apps don't always fill the composer from the link, so copy the
  // prompt first and tell the reader to paste it.
  const open = async (e, app) => {
    const text = promptText(e);
    const ok = text ? await copyText(text) : false;
    const q = encodeURIComponent(text);
    window.location.href = app === "claude" ? `claude://code/new?q=${q}` : `codex://new?prompt=${q}`;
    const name = app === "claude" ? "Claude" : "Codex";
    flash(ok ? `Prompt copied. Paste it into ${name}.` : `Opened ${name}. Copy the prompt below and paste it there.`);
  };

  const copy = async (e) => {
    const text = promptText(e);
    const ok = text ? await copyText(text) : false;
    flash(ok ? "Prompt copied." : "Copy the prompt below.");
  };

  const btn =
    "inline-flex items-center rounded-md border border-gray-200 dark:border-white/10 px-2.5 py-1 text-xs font-medium text-gray-700 dark:text-gray-200 hover:border-gray-400 dark:hover:border-white/30 cursor-pointer bg-transparent";

  return (
    <div data-agent-handoff className="mt-3 not-prose">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={btn} title="Copy this prompt and open Claude" onClick={(e) => open(e, "claude")}>
          Open in Claude
        </button>
        <button type="button" className={btn} title="Copy this prompt and open Codex" onClick={(e) => open(e, "codex")}>
          Open in Codex
        </button>
        <button type="button" className={btn} onClick={copy}>
          Copy prompt
        </button>
        {status && <span role="status" className="text-xs text-gray-500 dark:text-gray-400">{status}</span>}
      </div>
      <details className="mt-2">
        <summary className="cursor-pointer text-xs text-gray-500 dark:text-gray-400">Show prompt</summary>
        <div className="prose dark:prose-invert">{children}</div>
      </details>
    </div>
  );
};
