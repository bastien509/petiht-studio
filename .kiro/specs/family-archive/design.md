# Design: Family Archive

## Flow
```
page: folder input (webkitdirectory) → each photo POST /api/photos (existing, ≤ 10 MB, magic bytes)
      POST /api/archives {name, groupBy, items:[{photoId, relPath, lastModified, aspect}]}  → data/archives/ar-<id>.json
      POST /api/archives/<id>/quote → {count, unit, total, label: "<n> × Petiht's price"}
      POST /api/archives/<id>/start {confirmTotal} → re-quote; total == n × fresh unit? → status running
backend thread (owner "server"): one photo at a time
      item waiting → restore job (JobManager, confirm_price = unit) → done | failed | unknown
      PRICE_CHANGED → status "price-changed" (asks again for the photos left)
      NOT_SIGNED_IN / NOT_CONFIGURED / NOT_ENOUGH_CREDITS / PETIHT_UNREACHABLE → status "stopped" (reason)
restart: Studio.resume() → jobs.resume_all() then archives.resume_all() (see FA2.5)
```

## Petiht calls
| Purpose | Endpoint | Fields (read in the Petiht source) |
|---|---|---|
| Restore price / restore | existing restore job | `ai/quick-post/config`, `ai/goat/upload`, `ai/quick-post/generate`, `ai/goat/status` |
| Memory video | `POST ai/petiht-pro/generate` | `{feature: "reference", prompt, image_url, ref_urls: [≤ 4], duration, aspect_ratio, resolution}`; `image_url` and `ref_urls` must be the user's own uploads (`_ppvIsOwnUpload`): the restored photos' Petiht URLs are. Price: `ai/telenovela/config` (the same `video_credits_omni_flash_i2v_cost_vc` table). Poll `ai/petiht-pro/status`. |

## Data
`data/archives/ar-<16 hex>.json`:
```
{id, name, groupBy: folder|date, prompt, createdAt, status: new|running|stopping|stopped|price-changed|done|partly-done,
 unit, confirmedTotal, reason, items: [{n, photoId, name, relPath, date, album, aspect,
   state: waiting|working|done|failed|unknown, jobId, creationId, error, attempts}],
 memory: {jobId, creationId, state, items} | null, share: {slug, file, savedAt, count} | null}
```
Album: by folder = the relative folder path (`Fanmi/1985/x.jpg` → `Fanmi / 1985`; a photo at the top → the archive name); by date = the year of EXIF `DateTimeOriginal` (Pillow, when present) else of `lastModified`, else "Unknown date".

Restart (FA2.5), per item `working` with a job: the job layer already polls a job whose generation id is known, turns a sent-but-unanswered paid call into `unknown`, and fails a job that never sent its paid call with `INTERRUPTED` (nothing charged). The archive maps: done → done, unknown → unknown (never re-sent), failed `INTERRUPTED` without `paidSent` → waiting again (it was never charged), other failures → failed.

## Share page (rule 14)
`studio/share.py`: builds one self-contained HTML page: `<h1>` title, an optional intro, one `<figure>` per chosen photo (`<img src="data:image/jpeg;base64,…" alt=caption>` + `<figcaption>`). Photos are re-encoded to JPEG ≤ 1600 px (quality 85) with Pillow; without Pillow the restored file is embedded as it is. Inline CSS only (the artifact frame allows `style-src 'unsafe-inline'; img-src data: blob:`). Total ≤ 20 MB, else `TOO_LARGE`. No prompt, Petiht URL, username, file path or id.

`studio/gateway.py` `Gateway`: reads `KIROCREW_GATEWAY_ORIGIN`, `KIROCREW_PROXY_SECRET`, `KIROCREW_GATEWAY_ORIGIN_PROOF`; usable only if the origin is `http://127.0.0.1|localhost|[::1]:<port>` and `hmac(secret, origin) == proof` (constant-time). Token: `POST <origin>/api/apps/petiht-studio/token` header `X-App-Secret` → `{token, expires_in}` (cached until 60 s before it ends). Save: `POST <origin>/api/artifacts?token=…` `{name, content, kind: "html", slug, tags, description}`; on 409 (slug exists) `PATCH <origin>/api/artifacts/<slug>?token=…` `{name, content, tags, description}`. `app.json` `permissions.api` gains `/api/artifacts`. The secret and token are never logged or returned.
Missing interface: an artifact lives on this computer; a public link for relatives abroad needs Kiro Crew's publishing setup, which this edition has no provider for. Closest supported way: the same page as a file (`data/exports/<name>.html`) the user can send.

## Routes
`GET/POST /api/archives`, `GET /api/archives/<id>`, `POST …/quote`, `…/start`, `…/stop`, `…/retry/quote`, `…/retry`, `…/delete`, `GET …/items/<n>/before`, `POST …/memory/quote`, `…/memory`, `…/share`, `GET …/share/file`.

## Page
`ui/src/archive.tsx`: folder drop, group by (folder / year), total card (`TotalConfirm` from Content Crew, labelled "<n> × Petiht's price"), progress, albums with tiles, Retry failed (own total), Stop; tiles open the `Lightbox` with a before/after slider (`BeforeAfter`: a range input over two stacked images, arrow keys move it); choose photos for the memory video (1-5, own price confirmation) and the share page (title, captions, Save as artifact, Download the page).
