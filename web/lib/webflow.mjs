// Talks to Webflow with the site token stored in Netlify (WEBFLOW_TOKEN).
import crypto from "node:crypto";
import spotsFile from "../spots.json" with { type: "json" };

const API = "https://api.webflow.com/v2";
export const SPOTS = spotsFile;

function token() {
  const t = process.env.WEBFLOW_TOKEN;
  if (!t) throw new Error("WEBFLOW_TOKEN is not set in Netlify.");
  return t;
}

async function wf(path, opts = {}) {
  const res = await fetch(API + path, {
    ...opts,
    headers: {
      authorization: `Bearer ${token()}`,
      accept: "application/json",
      ...(opts.body ? { "content-type": "application/json" } : {}),
      ...(opts.headers || {}),
    },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Webflow ${res.status} on ${path}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : {};
}

export async function getItem() {
  const { collection_id, item_id } = SPOTS;
  return wf(`/collections/${collection_id}/items/${item_id}`);
}

// Upload bytes as a Webflow asset and return { id, url }.
export async function uploadAsset(buffer, fileName) {
  const fileHash = crypto.createHash("md5").update(buffer).digest("hex");
  const meta = await wf(`/sites/${SPOTS.site_id}/assets`, {
    method: "POST",
    body: JSON.stringify({ fileName, fileHash }),
  });
  const form = new FormData();
  for (const [k, v] of Object.entries(meta.uploadDetails)) form.append(k, v);
  form.append("file", new Blob([buffer], { type: "image/avif" }), fileName);
  const s3 = await fetch(meta.uploadUrl, { method: "POST", body: form });
  if (s3.status !== 201 && s3.status !== 204 && s3.status !== 200) {
    throw new Error(`Upload to Webflow storage failed (${s3.status}).`);
  }
  return { id: meta.id, url: meta.hostedUrl || meta.assetUrl };
}

// Point one spot's CMS image field at a new image and publish it live.
export async function setSpotPhoto(fieldSlug, image) {
  const { collection_id, item_id } = SPOTS;
  await wf(`/collections/${collection_id}/items/${item_id}`, {
    method: "PATCH",
    body: JSON.stringify({ isDraft: false, fieldData: { [fieldSlug]: image } }),
  });
  await wf(`/collections/${collection_id}/items/publish`, {
    method: "POST",
    body: JSON.stringify({ itemIds: [item_id] }),
  });
}
