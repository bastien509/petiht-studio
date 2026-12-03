# Requirements: Family Archive
Source: `docs/next-features.md`, feature 3. Rules: `.kiro/steering/security.md` 9, 12, 13, 14. EARS notation.
"Archive" = one folder of old photos the user dropped, restored in one batch. "Album" = a group of an archive's photos, by folder or by year. "Share page" = an HTML page with only the photos the user chose.

## FA1 Drop a folder, one total, one confirmation
- FA1.1 The page shall take a whole folder (and its subfolders) of photos, keep only JPG, PNG, GIF and WebP files up to Petiht's 10 MB, and show how many photos it found.
- FA1.2 The page shall show the total before anything is spent: the number of photos times Petiht's price for one restoration (`ai/quick-post/config`), labelled as such.
- FA1.3 When the user presses Restore all, the page shall ask once ("Restore <n> photos for <total> credits?") and start only after that yes.
- FA1.4 If there is no `confirmTotal`, or it is not the count times Petiht's fresh price, then the backend shall start nothing (`CONFIRM_TOTAL_REQUIRED` / `PRICE_CHANGED` with the new total).
- FA1.5 An archive shall have at most 100 photos.

## FA2 Background restore, resumable, no double charge
- FA2.1 The backend shall restore the photos one after the other in the background, each as a normal restore job (its own price check, never retried by itself), and the page shall show progress (done, failed, left).
- FA2.2 When one photo fails, the others shall go on.
- FA2.3 If Petiht's price changes during the batch, then the batch shall stop before the next photo and ask for a new total for the photos left.
- FA2.4 If the user is signed out, out of credits, or Petiht is unreachable, then the batch shall stop and say why; the photos left are not charged.
- FA2.5 When Petiht Studio restarts during a batch, it shall go on where it stopped: a photo whose paid call was answered is polled, never sent again; a photo whose paid call got no answer becomes "check your Petiht gallery" and is never sent again by itself; a photo not yet sent is sent.
- FA2.6 The user may stop a batch; the photo being made finishes, the others wait.
- FA2.7 When the user presses Retry failed, the page shall show the total for the failed photos (count times Petiht's fresh price) and retry only after a yes. Photos marked "check your Petiht gallery" are not retried.

## FA3 Albums and the large viewer
- FA3.1 The page shall group an archive's photos into albums by folder (the subfolder path) or by year (the photo's own date when the file has one, else the file's date).
- FA3.2 The large viewer shall show a restored photo with a before/after slider (the original on one side, the restored photo on the other), usable with the mouse and the keyboard.

## FA4 Family memory video (optional)
- FA4.1 The user may choose 1 to 5 restored photos and make one short video from them with Petiht's `ai/petiht-pro/generate` `feature: "reference"` (`image_url` = the first, `ref_urls` = the others, the fields the Petiht API takes).
- FA4.2 The page shall show Petiht's price for that video and start it only after its own confirmation (`confirm_price`).

## FA5 Share page
- FA5.1 The user may choose photos, give the page a title and each photo a caption, and save it as a Kiro Crew Artifact (HTML) and as a file they can send.
- FA5.2 The share page shall contain only the chosen restored photos (as `data:` images), the title and the captions: no prompt, no Petiht link, no account data, no file path.
- FA5.3 The backend shall save the artifact through Kiro Crew's gateway only with an app token from `POST <gateway>/api/apps/petiht-studio/token`, only after checking `KIROCREW_GATEWAY_ORIGIN_PROOF`, and only to a loopback gateway origin; without them the page shall still offer the file.
- FA5.4 The page shall be at most 20 MB (Kiro Crew's artifact limit is 25 MiB); photos are made smaller when Pillow is there.

## FA6 Tests
- FA6.1 Tests (fake Petiht, fake Kiro Crew gateway) shall show: the total and the refusals; a failed photo does not stop the batch; a price change stops it; a restart resumes without a second paid call; retry asks for the failed photos' total; albums by folder and by year; the memory video's fields and price; the share page holds only what was chosen; the app secret goes only to a proven loopback gateway.
