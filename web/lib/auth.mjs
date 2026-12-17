// Every API call needs the passcode set in Netlify (SITE_PASSCODE). Fails closed if it isn't set.
import crypto from "node:crypto";
export function checkPass(req) {
  const want = process.env.SITE_PASSCODE;
  if (!want) return Response.json({ error: "This site is locked until SITE_PASSCODE is set in Netlify.", locked: true }, { status: 503 });
  const got = req.headers.get("x-passcode") || "";
  const a = Buffer.from(got), b = Buffer.from(want);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return Response.json({ error: "Wrong passcode.", needPass: true }, { status: 401 });
  return null;
}
