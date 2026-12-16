// Microsoft links: SharePoint and OneDrive sharing links are turned into downloads, and a sign-in wall is reported plainly.
import assert from "node:assert/strict";
import { sheetSource, fetchSheet } from "../supabase/functions/_shared/sheet.js";

const sp = "https://obbservonline-my.sharepoint.com/:x:/g/personal/project2_obbserv_com/cQraZ4RTweZsSp4yaIVbet_jEgUD44KtK45LUcQYqiW?e=AbC123";
const s = sheetSource(sp);
assert.equal(s.kind, "file"); assert.ok(s.ms);
assert.equal(new URL(s.url).searchParams.get("download"), "1"); assert.equal(new URL(s.url).searchParams.get("e"), "AbC123", "the share key is kept");
assert.equal(sheetSource("https://contoso.sharepoint.com/:w:/s/Team/EaBcD?e=x").kind, "file");
const od = sheetSource("https://1drv.ms/w/s!AmXyZ123");
assert.ok(od.url.startsWith("https://api.onedrive.com/v1.0/shares/u!"));
assert.equal(od.url, "https://api.onedrive.com/v1.0/shares/u!" + Buffer.from("https://1drv.ms/w/s!AmXyZ123").toString("base64url") + "/root/content");
assert.equal(sheetSource("https://contoso.sharepoint.com/:f:/s/Team/Fold?e=1").kind, "folder");


// A download that redirects within SharePoint is followed; one that sends to a Microsoft sign-in is a clear message.
var route = (map) => { globalThis.fetch = async (u) => { const h = map(String(u)); return new Response(h.body || null, { status: h.status, headers: h.headers || {} }); }; };
route((u) => /download=1/.test(u) && !/download\.aspx/.test(u) ? { status: 302, headers: { location: "https://obbservonline-my.sharepoint.com/personal/x/_layouts/15/download.aspx?UniqueId=1" } }
  : { status: 200, body: "PK\u0003\u0004fake", headers: { "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "content-disposition": 'attachment; filename="MoM Nov.xlsx"' } });
let r = await fetchSheet({ url: sp });
assert.equal(r.status, 200); assert.equal(r.body.name, "MoM Nov.xlsx"); assert.ok(r.body.base64.length > 4);
route(() => ({ status: 302, headers: { location: "https://login.microsoftonline.com/common/oauth2/authorize?x=1" } }));
r = await fetchSheet({ url: sp });
assert.equal(r.status, 403); assert.match(r.body.error, /Anyone with the link can view/);
route(() => ({ status: 302, headers: { location: "https://evil.example/file" } }));
assert.equal((await fetchSheet({ url: sp })).status, 502, "a redirect off Microsoft's hosts is not followed");
assert.match((await fetchSheet({ url: "https://example.com/x" })).body.error, /SharePoint or OneDrive/);
// The new personal OneDrive link: the 1drv.ms link inside "redeem" is tried first, then the link itself, then direct downloads.
const nl = "https://onedrive.live.com/:p:/g/personal/44C8D3B3EDE0C244/IQDbbyzSLA-jTJwEwNknnNIgASGeFa4I3ppL5ymGSH6oBlA?rtime=uHkmVYxb30g&redeem=aHR0cHM6Ly8xZHJ2Lm1zL3AvYy80NEM4RDNCM0VERTBDMjQ0L0lRRGJieXpTTEEtalRKd0V3Tmtubk5JZ0FTR2VGYTRJM3BwTDV5bUdTSDZvQmxBP2U9OVRPN1U0";
const ns = sheetSource(nl), shortLink = "https://1drv.ms/p/c/44C8D3B3EDE0C244/IQDbbyzSLA-jTJwEwNknnNIgASGeFa4I3ppL5ymGSH6oBlA?e=9TO7U4";
assert.equal(ns.url, "https://api.onedrive.com/v1.0/shares/u!" + Buffer.from(shortLink).toString("base64url") + "/root/content");
assert.equal(ns.alt.length, 3); assert.ok(ns.alt[1].startsWith("https://1drv.ms/") && /download=1/.test(ns.alt[1]));
// When the shares API refuses, the next way is tried and its file is used.
route((u) => /api\.onedrive\.com/.test(u) ? { status: 401, body: "{}" } : /1drv\.ms/.test(u) ? { status: 302, headers: { location: "https://my.microsoftpersonalcontent.com/personal/x/_layouts/52/download.aspx?id=1" } }
  : /microsoftpersonalcontent/.test(u) ? { status: 200, body: "PK\u0003\u0004deck", headers: { "content-type": "application/vnd.openxmlformats-officedocument.presentationml.presentation", "content-disposition": 'attachment; filename="Standard.pptx"' } } : { status: 404 });
const got = await fetchSheet({ url: nl }); assert.equal(got.status, 200, JSON.stringify(got.body)); assert.equal(got.body.name, "Standard.pptx");
console.log("Microsoft link tests passed.");
