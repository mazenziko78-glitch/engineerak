// Engineerak Worker entry.
// - /api/tutor  -> AI tutor (Workers AI)
// - everything else -> the static Next.js export (ASSETS binding)
//
// If your project already has a Worker entry file, copy the two lines that
// route /api/tutor into its fetch handler instead of replacing it.
import { handleTutor } from "./tutor.js";
import { handleTranslate } from "./translate.js";

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);

    if (pathname === "/api/tutor") {
      return handleTutor(request, env);
    }

    if (pathname === "/api/translate") {
      return handleTranslate(request, env);
    }

    if (env.ASSETS) return env.ASSETS.fetch(request);
    return new Response("Not found", { status: 404 });
  },
};
