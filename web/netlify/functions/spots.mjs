import { checkPass } from "../../lib/auth.mjs";
// GET /api/spots: every spot with the photo that's live right now, plus any seasonal options.
import { SPOTS, getItem } from "../../lib/webflow.mjs";
import options from "../../options.json" with { type: "json" };
import { getStore } from "@netlify/blobs";
import { aiAvailable } from "../../lib/describe.mjs";

export default async (req) => {
  const denied = checkPass(req); if (denied) return denied;
  try {
    const item = await getItem();
    const fd = item.fieldData || {};
    let history = {};
    try {
      const store = getStore("history");
      const all = await store.get("log", { type: "json" });
      if (all) for (const h of all) (history[h.key] ||= []).push(h);
    } catch {}
    const spots = SPOTS.spots.map((s) => ({
      ...s,
      current: fd[s.field_slug] || null,
      options: options.options[s.key] || [],
      previous: (history[s.key] || []).at(-1)?.previous || null,
    }));
    return Response.json({ spots, lastPublished: item.lastPublished, ai: aiAvailable() });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500 });
  }
};

export const config = { path: "/api/spots" };
