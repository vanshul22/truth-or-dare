/** Serves the built site (out/) on http://127.0.0.1:<port> so tools like Lighthouse can open it.  pnpm serve:build [port] */
import { serveBuild } from "./lib/static-site";

const port = Number(process.argv[2] ?? 4173);
void serveBuild({ dir: "out", port }).then((site) => console.log(`Serving out/ at ${site.url} (Ctrl+C to stop)`));
