import { activeLocale, useAppApi, useChatLauncher } from "@kirocrew/app-sdk";
import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowLeft, ArrowRight, BookOpen, Bot, Brush, CalendarClock, CalendarDays, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Clapperboard, Cloud, Coins, Copy, Crown, Download, ExternalLink, Film, FolderOpen, HardDrive, Image, ImagePlus, Images, ListChecks, Loader2, LogIn, LogOut, MailCheck, Maximize2, Pause, PenLine, Pencil, Play, Plus, RefreshCw, RotateCw, Save, Send, Settings, ShieldCheck, Smartphone, Sparkles, Square, Trash2, UserPlus, UserRound, Users, Wallet, Wand2, X, Zap } from "lucide-react";
import { Fragment, jsx, jsxs } from "react/jsx-runtime";
// src/api.ts
var API_BASE = "/apps/petiht-studio/api";
var StudioError = class extends Error {
	code;
	extra;
	constructor(code, message, extra = {}) {
		super(message);
		this.code = code;
		this.extra = extra;
	}
};
/** The backend's `{error, code, extra}` from a refusal, whatever shape the host gives it in. */
function toStudioError(e) {
	if (e instanceof StudioError) return e;
	const body = e?.body;
	if (typeof body === "string") try {
		const parsed = JSON.parse(body);
		return new StudioError(parsed.code ?? "ERROR", parsed.error ?? body.slice(0, 200), parsed.extra ?? {});
	} catch {
		return new StudioError("ERROR", body.slice(0, 200));
	}
	if (e instanceof TypeError) return new StudioError("BACKEND_UNREACHABLE", e.message);
	return new StudioError("ERROR", e instanceof Error ? e.message : String(e));
}
function fileToBase64(file) {
	return new Promise((resolve, reject) => {
		const r = new FileReader();
		r.onload = () => resolve(String(r.result).split(",", 2)[1] ?? "");
		r.onerror = () => reject(r.error);
		r.readAsDataURL(file);
	});
}
function studioApi(api) {
	const post = async (path, body) => {
		try {
			return await api.request(`${API_BASE}${path}`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(body)
			});
		} catch (e) {
			throw toStudioError(e);
		}
	};
	const get = async (path) => {
		try {
			return await api.get(`${API_BASE}${path}`);
		} catch (e) {
			throw toStudioError(e);
		}
	};
	/**
	* Media bytes through the SDK's signed `raw()` (published AppApi; HTTP errors throw
	* AppApiError with the body). A 202 counts as success for fetch, so it is checked
	* here: the backend is still fetching the file from Petiht (MEDIA_PREPARING).
	*/
	const blobUrl = async (path, signal) => {
		try {
			const res = api.raw ? await api.raw(`${API_BASE}${path}`, { signal }) : await fetch(`${API_BASE}${path}`, {
				credentials: "same-origin",
				signal
			});
			if (res.status === 202) {
				await res.body?.cancel();
				throw new StudioError("MEDIA_PREPARING", "still fetching from Petiht");
			}
			if (!res.ok) throw Object.assign(/* @__PURE__ */ new Error(`HTTP ${res.status}`), { body: await res.text() });
			return URL.createObjectURL(await res.blob());
		} catch (e) {
			if (e?.name === "AbortError") throw e;
			throw toStudioError(e);
		}
	};
	return {
		status: () => get("/status"),
		saveSettings: (s) => post("/settings", s),
		forgetKeys: () => post("/settings/forget-keys", {}),
		signIn: (usernameEmail, password) => post("/signin", {
			usernameEmail,
			password
		}),
		twoFactor: (code) => post("/signin/two-factor", { code }),
		signOut: () => post("/signout", {}),
		signUp: (f) => post("/signup", f),
		activate: (code) => post("/signup/activate", { code }),
		resendActivation: () => post("/signup/resend", {}),
		credits: () => get("/credits"),
		portal: (to) => post("/portal", { to }),
		accountPlan: () => get("/account/plan"),
		route: (text) => post("/route", { text }),
		addPhoto: async (file) => post("/photos", {
			name: file.name,
			dataBase64: await fileToBase64(file)
		}),
		quote: (tool, options = {}, count = 1) => post("/quote", {
			tool,
			options,
			count
		}),
		startJob: (tool, spec, confirmPrice) => post("/jobs", {
			tool,
			spec,
			confirmPrice
		}),
		job: (id) => get(`/jobs/${encodeURIComponent(id)}`),
		jobs: () => get("/jobs"),
		creations: (filter) => get(`/creations?filter=${encodeURIComponent(filter)}`),
		/** A small preview (JPEG thumbnail, or a video's poster) of a local or Petiht gallery item. */
		thumbUrl: (id, signal) => blobUrl(`/media/${encodeURIComponent(id)}/thumb`, signal),
		/** The full photo or video, local or cached from Petiht by the backend. */
		fullUrl: (id, signal) => blobUrl(`/media/${encodeURIComponent(id)}/full`, signal),
		keepCopy: (id) => post(`/creations/${encodeURIComponent(id)}/download`, {}),
		deleteLocal: (id) => post(`/creations/${encodeURIComponent(id)}/delete-local`, {}),
		openFolder: (id) => post("/creations/open-folder", id ? { id } : {}),
		brandkit: () => get("/brandkit"),
		saveBrandkit: (b) => post("/brandkit", b),
		logoUrl: () => blobUrl("/brandkit/logo"),
		/** A cast photo or episode video Petiht returned, fetched and cached by the backend (never loaded directly). */
		urlMedia: (url, which, signal) => blobUrl(`/media-url/${which}?u=${encodeURIComponent(url)}`, signal),
		skills: () => get("/skills"),
		createPlan: (b) => post("/plans", b),
		plans: () => get("/plans"),
		plan: (id) => get(`/plans/${encodeURIComponent(id)}`),
		updatePlanItem: (id, n, fields) => post(`/plans/${encodeURIComponent(id)}/items/${n}`, fields),
		removePlanItem: (id, n) => post(`/plans/${encodeURIComponent(id)}/items/${n}/remove`, {}),
		quotePlan: (id) => post(`/plans/${encodeURIComponent(id)}/quote`, {}),
		makePlan: (id, confirmTotal) => post(`/plans/${encodeURIComponent(id)}/make`, { confirmTotal }),
		drafts: () => get("/drafts"),
		editDraft: (id, caption) => post(`/drafts/${encodeURIComponent(id)}`, { caption }),
		previewDraft: (id) => post(`/drafts/${encodeURIComponent(id)}/preview`, {}),
		postDraft: (id) => post(`/drafts/${encodeURIComponent(id)}/post`, { confirm: true }),
		deleteDraft: (id) => post(`/drafts/${encodeURIComponent(id)}/delete`, {}),
		archives: () => get("/archives"),
		archive: (id) => get(`/archives/${encodeURIComponent(id)}`),
		createArchive: (b) => post("/archives", b),
		groupArchive: (id, groupBy) => post(`/archives/${encodeURIComponent(id)}/group`, { groupBy }),
		quoteArchive: (id) => post(`/archives/${encodeURIComponent(id)}/quote`, {}),
		startArchive: (id, confirmTotal) => post(`/archives/${encodeURIComponent(id)}/start`, { confirmTotal }),
		stopArchive: (id) => post(`/archives/${encodeURIComponent(id)}/stop`, {}),
		retryQuoteArchive: (id) => post(`/archives/${encodeURIComponent(id)}/retry/quote`, {}),
		retryArchive: (id, confirmTotal) => post(`/archives/${encodeURIComponent(id)}/retry`, { confirmTotal }),
		deleteArchive: (id) => post(`/archives/${encodeURIComponent(id)}/delete`, {}),
		beforeUrl: (id, n, signal) => blobUrl(`/archives/${encodeURIComponent(id)}/items/${n}/before`, signal),
		memoryQuote: (id, items) => post(`/archives/${encodeURIComponent(id)}/memory/quote`, { items }),
		makeMemory: (id, items, confirmPrice) => post(`/archives/${encodeURIComponent(id)}/memory`, {
			items,
			confirmPrice
		}),
		shareArchive: (id, b) => post(`/archives/${encodeURIComponent(id)}/share`, b),
		shareFileUrl: (id) => blobUrl(`/archives/${encodeURIComponent(id)}/share/file`),
		rooms: () => get("/rooms"),
		room: (id) => get(`/rooms/${encodeURIComponent(id)}`),
		createRoom: (seriesId, duration, resolution) => post("/rooms", {
			seriesId,
			duration,
			resolution
		}),
		saveBible: (id, b) => post(`/rooms/${encodeURIComponent(id)}/bible`, b),
		saveOutline: (id, n, f) => post(`/rooms/${encodeURIComponent(id)}/outlines/${n}`, f),
		checkRoom: (id) => post(`/rooms/${encodeURIComponent(id)}/check`, {}),
		writeRoom: (id, episodes) => post(`/rooms/${encodeURIComponent(id)}/write`, episodes ? { episodes } : {}),
		quoteSeason: (id) => post(`/rooms/${encodeURIComponent(id)}/season/quote`, {}),
		makeSeason: (id, confirmTotal) => post(`/rooms/${encodeURIComponent(id)}/season/make`, { confirmTotal }),
		stopSeason: (id) => post(`/rooms/${encodeURIComponent(id)}/season/stop`, {}),
		seasonPage: (id, b) => post(`/rooms/${encodeURIComponent(id)}/page`, b),
		seasonPageUrl: (id) => blobUrl(`/rooms/${encodeURIComponent(id)}/page/file`),
		schedules: () => get("/schedules"),
		quoteSchedule: (schedule) => post("/schedules/quote", { schedule }),
		createSchedule: (schedule, confirmPrice) => post("/schedules", {
			schedule,
			confirmPrice
		}),
		updateSchedule: (id, changes) => post(`/schedules/${encodeURIComponent(id)}`, { changes }),
		quoteSavedSchedule: (id) => post(`/schedules/${encodeURIComponent(id)}/quote`, {}),
		runSchedule: (id, confirmPrice) => post(`/schedules/${encodeURIComponent(id)}/run`, { confirmPrice }),
		deleteSchedule: (id) => post(`/schedules/${encodeURIComponent(id)}/delete`, {}),
		tnConfig: () => get("/telenovela/config"),
		tnSeries: () => get("/telenovela/series"),
		tnSeriesGet: (id) => post("/telenovela/series-get", { id }),
		tnSeriesSave: (title, setting, id) => post("/telenovela/series-save", id ? {
			id,
			title,
			setting
		} : {
			title,
			setting
		}),
		tnSeriesDelete: (id) => post("/telenovela/series-delete", { id }),
		tnCharacterDelete: (id) => post("/telenovela/character-delete", { id }),
		tnCharacterSave: (c) => post("/telenovela/character-save", c),
		tnEpisodeNew: (seriesId) => post("/telenovela/episode-new", { seriesId }),
		tnEpisodeSave: (e) => post("/telenovela/episode-save", e)
	};
}
/** Wait for a job to finish, calling onUpdate on each poll. */
async function waitJob(studio, id, onUpdate, everyMs = 1500) {
	for (;;) {
		const { job } = await studio.job(id);
		onUpdate?.(job);
		if (!job.active) return job;
		await new Promise((r) => setTimeout(r, everyMs));
	}
}
var en_default = {
	"app.title": "Petiht Studio",
	"app.subtitle": "Turn your wildest ideas into creative magic.",
	"header.credits": "{n} credits",
	"header.creditsLabel": "Petiht video credits: {n}",
	"header.signedInAs": "Signed in to Petiht as {name}",
	"header.settings": "Settings",
	"setup.needKeys": "Add the Petiht API key and secret in Settings to start.",
	"setup.open": "Open Settings",
	"setup.signIn": "Sign in",
	"bar.label": "What do you want to make?",
	"bar.picked": "Tool picked:",
	"bar.change": "pick another tool below to change it",
	"bar.none": "No tool matched. Pick one below.",
	"bar.examples": "Try \"restore grandma's photo\" or \"a 10 second video of my shop\".",
	"bar.pickTool": "Pick a tool to start.",
	"tools.label": "Tools",
	"tool.restore": "Restore",
	"tool.video": "Video",
	"tool.telenovela": "Telenovela",
	"tool.skills": "Skills",
	"tool.brandkit": "Brand kit",
	"tool.batch": "Batch restore",
	make: "Make",
	cancel: "Cancel",
	yes: "Yes",
	no: "No",
	loading: "Loading…",
	seconds: "{n} s",
	"panel.close": "Close this tool",
	"drop.hint": "Drop a photo here, or press to choose one (JPG, PNG, GIF, WebP, 10 MB max)",
	"drop.count": "{n} photos chosen",
	"drop.folder": "Choose a whole folder",
	"counter.words": "{n} / {max} words",
	"counter.chars": "{n} / {max} characters",
	"price.title": "Petiht price",
	"price.loading": "Asking Petiht for the price…",
	"price.none": "The price shows here once you are signed in.",
	"price.credits": "{price} credits",
	"price.batch": "{n} × {price} credits",
	"price.usdEach": "${usd} each",
	"price.note": "Petiht sets and charges this price. Nothing is spent until you confirm.",
	"confirm.title": "Confirm the price",
	"confirm.ask": "Spend {price} Petiht credits?",
	"confirm.askBatch": "Restore {n} photos at {price} credits each?",
	"confirm.yes": "Confirm and make",
	"confirm.starting": "Starting…",
	"brand.use": "Add my Brand kit",
	"brand.empty": "Your Brand kit is empty. Fill it in the Brand kit tool.",
	"brand.intro": "Saved on this computer only. Turn on \"Add my Brand kit\" in a tool to keep your photos and videos on brand.",
	"brand.name": "Shop or brand name",
	"brand.slogan": "Slogan",
	"brand.style": "Preferred style",
	"brand.styleHint": "For example: bright and joyful, Haitian market colours",
	"brand.colors": "Brand colours (up to 5)",
	"brand.colorN": "Colour {n}",
	"brand.noColors": "No colours yet",
	"brand.logo": "Logo",
	"brand.logoAlt": "Your saved logo",
	"brand.preview": "Added to prompts",
	"brand.save": "Save Brand kit",
	"brand.saved": "Brand kit saved.",
	"restore.intro": "Bring an old family photo back: Petiht repairs scratches, fading and blur and keeps the person's face. Add several photos or a folder to restore them one by one.",
	"restore.drop": "Photo to restore",
	"restore.prompt": "Anything else? (optional)",
	"restore.placeholder": "For example: add natural colour",
	"restore.needPhoto": "Add a photo first.",
	"restore.tooManyWords": "Keep the request to 50 words, Brand kit included.",
	"restore.batchNote": "{n} photos: Petiht restores them one by one. If one fails, the others go on.",
	"video.intro": "A short Kreyòl video from your words, and a photo if you want one. People in it speak Haitian Creole.",
	"video.drop": "Photo to animate (optional)",
	"video.prompt": "What happens in the video?",
	"video.placeholder": "For example: my shop in Pétion-Ville in the morning, customers come in",
	"video.duration": "Length",
	"video.aspect": "Shape",
	"video.quality": "Quality",
	"video.needPrompt": "Describe the video first.",
	"video.tooLong": "The prompt is too long.",
	"aspect.portrait": "Portrait 9:16",
	"aspect.landscape": "Landscape 16:9",
	"aspect.square": "Square 1:1",
	"tn.intro": "A Kreyòl series with a saved cast. Petiht remembers the story, episode after episode.",
	"tn.series": "Series",
	"tn.noSeries": "No series yet",
	"tn.newSeries": "New series",
	"tn.title": "Title",
	"tn.setting": "Where and when it happens",
	"tn.createSeries": "Create series",
	"tn.cast": "Cast",
	"tn.noCast": "Add a character before the first episode.",
	"tn.addCharacter": "Add a character",
	"tn.characterPhoto": "Character photo",
	"tn.describe": "Describe the photo (free)",
	"tn.describing": "Petiht is describing the photo…",
	"tn.name": "Name",
	"tn.nameHint": "Petiht makes a tag from it, like @Grann",
	"tn.description": "Description",
	"tn.voice": "Voice",
	"tn.personality": "Personality",
	"tn.saveCharacter": "Save character",
	"tn.episodes": "Episodes ({n})",
	"tn.episodeN": "Episode {n}",
	"tn.newEpisode": "Start the next episode",
	"tn.idea": "What happens in this episode?",
	"tn.ideaHint": "Use the tags of your cast: {tags}",
	"tn.write": "Write the episode (free)",
	"tn.writing": "Petiht is writing the episode…",
	"tn.scene": "Scene",
	"tn.lines": "Dialogue",
	"skills.intro": "Petiht's saved one-tap recipes.",
	"skills.pick": "Skill",
	"skills.none": "No skill is available on Petiht right now.",
	"skills.missing": "Fill in: {field}",
	"jobs.title": "Making now",
	"jobs.batch": "{done} done, {failed} failed, of {total}",
	"jobs.byAgent": "started by an agent",
	"job.tnWrite": "Writing an episode",
	"job.tnDescribe": "Describing a photo",
	"state.queued": "Waiting",
	"state.uploading": "Sending the photo to Petiht",
	"state.checking-price": "Checking Petiht's price",
	"state.generating": "Petiht is starting",
	"state.polling": "Petiht is making it",
	"state.downloading": "Saving a copy",
	"state.done": "Done",
	"state.partly-done": "Partly done",
	"state.failed": "Failed",
	"state.unknown": "Check your Petiht gallery",
	"gallery.title": "Your creations",
	"gallery.filter": "Show",
	"filter.all": "All",
	"filter.photos": "Photos",
	"filter.videos": "Videos",
	"filter.episodes": "Episodes",
	"gallery.emptyTitle": "Nothing here yet",
	"gallery.empty": "Type what you want to make above, or pick a tool. Your photos, videos and episodes will show here, newest first.",
	"gallery.petiht": "Petiht gallery",
	"gallery.local": "On this computer",
	"gallery.byAgent": "Made by an agent",
	"gallery.remoteError": "Your Petiht gallery could not be loaded: {why}",
	"kind.photo": "Photo",
	"kind.video": "Video",
	"kind.episode": "Episode",
	"act.download": "Download",
	"act.downloadOf": "Download {title}",
	"act.keep": "Keep a copy",
	"act.keepOf": "Keep a copy of {title} on this computer",
	"act.kept": "Saved on this computer.",
	"act.folder": "Open folder",
	"act.copy": "Copy link",
	"act.copyOf": "Copy the Petiht link of {title}",
	"act.copied": "Link copied.",
	"act.delete": "Delete local copy",
	"act.deleteOf": "Delete the local copy of {title}",
	"act.deleteAsk": "Delete the copy on this computer?",
	"act.deleted": "Local copy deleted. It stays on Petiht.",
	"settings.close": "Close Settings",
	"settings.keys": "Petiht API",
	"settings.baseUrl": "API address",
	"settings.apiKey": "API key",
	"settings.apiSecret": "API secret",
	"settings.keyHint": "Typed once. Kept on this computer in a protected folder, never shown again.",
	"settings.keySaved": "Saved and hidden. Type a new one only to replace it.",
	"settings.save": "Save",
	"settings.saved": "Saved.",
	"settings.forget": "Forget the keys",
	"settings.forgot": "Keys removed from this computer.",
	"settings.account": "Petiht account",
	"settings.user": "Username or email",
	"settings.password": "Password",
	"settings.passwordHint": "Sent once to Petiht to sign in. Petiht Studio never stores it.",
	"settings.signIn": "Sign in",
	"settings.signedIn": "Signed in.",
	"settings.signOut": "Sign out",
	"settings.signedOut": "Signed out.",
	"settings.code": "Code",
	"settings.verify": "Verify",
	"settings.twoFactorAsk": "Enter the code Petiht sent you ({method}).",
	"settings.twoFactorFallback": "If this does not work, sign in with the Petiht app to finish two-factor sign-in.",
	"settings.language": "Language",
	"err.ERROR": "Something went wrong. Try again.",
	"err.UNAUTHORIZED": "Kiro Crew did not sign this request. Reload the page.",
	"err.TOO_LARGE": "That is too large to send.",
	"err.NOT_CONFIGURED": "Add the Petiht API key and secret in Settings.",
	"err.NOT_SIGNED_IN": "You are signed out of Petiht. Sign in in Settings.",
	"err.BAD_API_KEY": "Petiht did not accept the API key and secret. Check them in Settings.",
	"err.BAD_BASE_URL": "The API address must be https on petiht.com.",
	"err.PETIHT_UNREACHABLE": "Petiht can't be reached. Check your internet and try again.",
	"err.PETIHT_TIMEOUT": "Petiht did not answer in time. Try again in a moment.",
	"err.NOT_ENOUGH_CREDITS": "Not enough Petiht credits for this.",
	"err.PRICE_CHANGED": "Petiht's price changed. Check the new price and confirm again. Nothing was charged.",
	"err.CONFIRM_PRICE_REQUIRED": "Confirm Petiht's price first. Nothing was charged.",
	"err.VERIFIED_ONLY": "Petiht makes videos for verified members only. Verify your account in the Petiht app.",
	"err.TWO_FACTOR_REQUIRED": "Sign in again. If two-factor sign-in still does not work, finish it in the Petiht app.",
	"err.MEDIA_HOST_NOT_ALLOWED": "The result is not on a Petiht address, so it was not downloaded. It is still in your Petiht gallery.",
	"err.UNKNOWN": "Petiht did not answer after the request was sent, so it may have started and charged. Check your Petiht gallery before trying again.",
	"err.STILL_MAKING": "Petiht is still making it. It will appear in your Petiht gallery when it is ready.",
	"err.GENERATION_FAILED": "Petiht could not make it. Petiht returns the credits for a failed generation.",
	"err.INTERRUPTED": "Petiht Studio stopped before this started. Nothing was charged.",
	"err.INTERNAL": "Something went wrong in Petiht Studio. Try again.",
	"err.BACKEND_UNREACHABLE": "Petiht Studio's backend is not running. Enable the app in Kiro Crew, then reload.",
	"drop.replace": "Replace",
	"drop.remove": "Remove",
	"drop.replaceOf": "Replace {name}",
	"drop.removeOf": "Remove {name}",
	"drop.addMore": "Add more",
	"drop.removeAll": "Remove all",
	"drop.previewOf": "Preview of {name}",
	"gallery.noPoster": "No picture yet. Open it to play.",
	"gallery.previewError": "Preview not available.",
	"gallery.retry": "Retry",
	"gallery.retryOf": "Load the preview of {title} again",
	"gallery.openOf": "Open {title} large",
	"gallery.playOf": "Play {title}",
	"preview.close": "Close the preview",
	"preview.closeShort": "Close",
	"preview.fetching": "Getting it from Petiht…",
	"drop.view": "View larger",
	"drop.viewOf": "View {name} larger",
	"preview.prev": "Previous",
	"preview.next": "Next",
	"video.mode": "Kind of video",
	"video.quickTab": "Quick video",
	"story.tab": "Story video",
	"story.pro": "Petiht Pro",
	"story.intro": "One photo becomes a short Kreyòl story: Petiht describes the scene and the people, you say what each person says.",
	"story.step1": "Your photo",
	"story.drop": "Photo with the people in your story",
	"story.analyzing": "Petiht is looking at the photo…",
	"story.analyzed": "Petiht found {n} people. Check what it wrote below.",
	"story.retry": "Try again",
	"story.step2": "Scene and place",
	"story.scene": "Scene",
	"story.sceneHint": "Written by Petiht from your photo. Change it if you want.",
	"story.environment": "Place and light",
	"story.step3": "People ({n} of {max})",
	"story.addPerson": "Add a person",
	"story.castEmpty": "Add a photo first: Petiht lists the people it sees.",
	"story.removePerson": "Remove Person {n}",
	"story.who": "Who is it?",
	"story.silent": "This person does not speak",
	"story.says": "What they say",
	"story.saysHint": "In Kreyòl, short: a few seconds of speech.",
	"story.step4": "What happens",
	"story.insertTag": "Add a person's tag",
	"story.actionsHint": "For example: @Person1 walks to @Person2 and gives her a basket of mangoes.",
	"story.step5": "Length, shape, quality",
	"story.needPhoto": "Add a photo first.",
	"story.needAnalysis": "Petiht has not read the photo yet. Try again.",
	"story.needPerson": "Add at least one person.",
	"story.needDescription": "Describe Person {n}.",
	"story.needSpeech": "Write what Person {n} says, or mark them silent.",
	"story.needActions": "Write what happens in the video.",
	"story.badTag": "{tag} is not in the cast.",
	"err.PRO_REQUIRED": "Story video is for Petiht Pro members.",
	"tn.back": "Back",
	"tn.noSeriesHint": "Create a series, add its cast, then make the first episode.",
	"tn.settingHint": "For example: a family lakou in Jacmel, today",
	"tn.saving": "Saving…",
	"tn.counts": "{c} characters · {e} episodes",
	"tn.edit": "Edit",
	"tn.delete": "Delete",
	"tn.save": "Save",
	"tn.deleteSeriesAsk": "Delete the series {title} and its episodes on Petiht?",
	"tn.deleteCharacterAsk": "Delete {name} from this series?",
	"tn.castN": "Cast ({n})",
	"tn.editCharacterOf": "Edit {name}",
	"tn.noEpisodes": "No episode yet.",
	"tn.watch": "Watch",
	"tn.watchOf": "Watch episode {n}",
	"tn.open": "Open",
	"tn.openOf": "Open episode {n}",
	"tn.status.draft": "Draft",
	"tn.status.written": "Written, ready to make",
	"tn.status.generating": "Petiht is making it",
	"tn.status.done": "Ready to watch",
	"tn.status.failed": "Failed: open it to try again",
	"tn.photoKeep": "Current photo. Add a new one to replace it.",
	"tn.photoReplace": "New photo (optional)",
	"tn.aboutCharacter": "About this character",
	"tn.voiceHint": "For example: deep, warm, speaks slowly",
	"tn.characterNeeds": "A photo, a name and a description are needed.",
	"tn.rewrite": "Write it again (free)",
	"tn.script": "Script",
	"tn.speaker": "Who speaks in line {n}",
	"tn.lineN": "Line {n}",
	"tn.removeLine": "Remove line {n}",
	"tn.addLine": "Add a line",
	"tn.wordsUsed": "{n} of {max} spoken words for {s} s",
	"tn.makeIt": "Make the episode",
	"tn.needScene": "Write the scene first.",
	"tn.badLine": "Line {n} needs a speaker from the cast and words.",
	"tn.tooManyWords": "Too many words for this length: keep it to {max}.",
	"gallery.count": "{n} items",
	"gallery.byKind": "Photos {p} · Videos {v} · Episodes {e}",
	"tool.plan": "Plan",
	"total.title": "Total from Petiht",
	"total.label": "Sum of Petiht's prices for {n} items",
	"total.makeAll": "Make all",
	"total.ask": "Spend {price} credits for {n} items?",
	"plan.intro": "Plan a week of posts for your shop or your page. Petiht Studio writes the items; you edit them, see Petiht's price for each and the total, and confirm once.",
	"plan.request": "What should the week have?",
	"plan.requestHint": "For example: 3 photos and 2 short videos for Boutik Lakay",
	"plan.placeholder": "3 photos and 2 short videos for Boutik Lakay",
	"plan.planIt": "Plan it (free)",
	"plan.withAgent": "Plan with the Content Crew agent",
	"plan.saved": "Your plans",
	"plan.pick": "Open a plan…",
	"plan.started": "Petiht is making the items. Each finished one becomes a draft below.",
	"plan.making": "Petiht is making this plan.",
	"plan.allDone": "Every item of this plan is made or stopped.",
	"plan.planned": "Planned",
	"plan.prompt": "What Petiht makes",
	"plan.captionHt": "Caption in Kreyòl",
	"plan.caption": "Caption in your language",
	"plan.day": "Day",
	"plan.removeOf": "Remove item {n}",
	"day.mon": "Monday",
	"day.tue": "Tuesday",
	"day.wed": "Wednesday",
	"day.thu": "Thursday",
	"day.fri": "Friday",
	"day.sat": "Saturday",
	"day.sun": "Sunday",
	"drafts.title": "Post drafts ({n} to post)",
	"drafts.draft": "Draft",
	"drafts.posting": "Posting…",
	"drafts.posted": "Posted on Petiht",
	"drafts.failed": "Not posted",
	"drafts.check": "Check your Petiht profile",
	"drafts.noCaption": "No caption",
	"drafts.open": "Open on Petiht",
	"drafts.previewOf": "Preview and post {title}",
	"drafts.preview": "Preview and post",
	"drafts.delete": "Delete draft",
	"post.title": "Preview before posting",
	"post.caption": "Caption",
	"post.privacy": "Privacy: public on Petiht (Petiht posts AI creations publicly).",
	"post.saveCaption": "Save caption",
	"post.post": "Post to Petiht",
	"post.done": "Posted on your Petiht feed.",
	"post.saveFirst": "Save the caption first, so you post what you see.",
	"err.CONFIRM_TOTAL_REQUIRED": "Confirm the total first. Nothing was started.",
	"err.NOT_PREVIEWED": "Look at the preview first, then press Post.",
	"err.CONFIRM_POST_REQUIRED": "Press Post to put this on your Petiht feed.",
	"err.ALREADY_POSTED": "This is already on your Petiht feed.",
	"err.CHECK_PETIHT": "Petiht may already have posted this. Check your Petiht profile before posting again.",
	"err.NOT_POSTABLE": "This is only on this computer, so Petiht cannot post it.",
	"err.BUSY": "Petiht Studio is busy with this. Try again in a moment.",
	"tool.schedules": "Schedules",
	"sched.intro": "Make a photo or a video again and again, for example every Monday at 8:00. Kiro Crew's scheduler checks every 15 minutes while Kiro Crew runs. Petiht's price is read before each run; a run above your caps does not happen and spends nothing.",
	"sched.add": "New schedule",
	"sched.name": "Name",
	"sched.namePh": "Monday promo",
	"sched.kind": "What to make",
	"sched.prompt": "What Petiht makes each time",
	"sched.promptHint": "{brand} becomes your Brand kit name, {date} the day of the run.",
	"sched.useBrand": "Use my Brand kit",
	"sched.captionHt": "Caption in Kreyòl",
	"sched.caption": "Caption in your language",
	"sched.days": "Days",
	"sched.time": "Time",
	"sched.timeHint": "Your time zone: {tz}",
	"sched.capRun": "Price cap per run (credits)",
	"sched.capWeek": "Price cap per week (credits)",
	"sched.capHint": "A run whose Petiht price passes a cap does not happen and spends nothing. You get a note.",
	"sched.capRunLow": "The cap per run is below Petiht's price of {price} credits, so every run would stop.",
	"sched.capWeekLow": "The cap per week is below the cap per run.",
	"sched.autoPost": "Post to Petiht by itself",
	"sched.autoPostHint": "Off: each run makes a draft you preview and post. On: each run within the cap per run is posted publicly on your Petiht feed without asking you.",
	"sched.save": "Save schedule",
	"sched.ask": "Petiht's price today is {price} credits a run. Runs stop, spending nothing, above {capRun} a run or {capWeek} a week. Save this schedule?",
	"sched.yesSave": "Yes, save it",
	"sched.saved": "Schedule saved.",
	"sched.none": "No schedules yet.",
	"sched.every": "Every {days} at {time}",
	"sched.active": "Active",
	"sched.paused": "Paused",
	"sched.next": "Next run: {when}",
	"sched.nextNone": "Next run: none while paused",
	"sched.last": "Last run ({when}): {state}",
	"sched.lastNone": "No run yet",
	"sched.spent": "Credits this week: {spent} of {cap}",
	"sched.caps": "Caps: {run} a run, {week} a week",
	"sched.autoOn": "Posts by itself",
	"sched.autoOff": "Makes drafts you post",
	"sched.pause": "Pause",
	"sched.resume": "Resume",
	"sched.pauseOf": "Pause {name}",
	"sched.resumeOf": "Resume {name}",
	"sched.runNow": "Run now",
	"sched.runOf": "Run {name} now",
	"sched.runAsk": "Spend {price} credits to run {name} now?",
	"sched.runStarted": "Started. You get a note when it is done.",
	"sched.delete": "Delete",
	"sched.deleteOf": "Delete {name}",
	"sched.deleteAsk": "Delete {name}? A run being made still finishes into your gallery.",
	"sched.yesDelete": "Yes, delete",
	"sched.check": "Kiro Crew's scheduler last checked your schedules: {when}",
	"sched.checkNever": "Kiro Crew's scheduler has not checked your schedules yet.",
	"sched.checkStale": "If this stays, make sure Petiht Studio is enabled in Kiro Crew. In a terminal, kirocrew cron list shows the petiht-drops job.",
	"run.starting": "Starting",
	"run.capped": "Stopped by a cap, nothing spent",
	"run.missed": "Missed, nothing spent",
	"run.failed": "Not made",
	"run.making": "Being made",
	"run.drafted": "Draft ready to post",
	"run.posting": "Posting",
	"run.posted": "Posted on Petiht",
	"run.post-failed": "Made, not posted",
	"run.unknown": "Check your Petiht gallery",
	"err.CAP_TOO_LOW": "A cap is too low for Petiht's price.",
	"err.OVER_CAP": "Petiht's price is above this schedule's cap, so nothing was made. Raise the cap to run it.",
	"err.SCHEDULE_LIMIT": "Petiht Studio keeps up to 20 schedules. Delete one first.",
	"sched.spentLabel": "sum of Petiht's prices of this week's runs",
	"tool.archive": "Family Archive",
	"arch.intro": "Restore a whole folder of old family photos. You see how many photos there are and the total first; nothing is spent until you confirm it once. Petiht Studio restores them one after the other and goes on after a restart.",
	"arch.choose": "Choose a folder of photos",
	"arch.drop": "Drop a folder of old photos here, or choose one",
	"arch.found": "{n} photos found in {name}",
	"arch.skipped": "{n} files left out: not a JPG, PNG or WebP photo, larger than 10 MB, or past the 100-photo limit.",
	"arch.groupBy": "Albums",
	"arch.byFolder": "By folder",
	"arch.byYear": "By year",
	"arch.adding": "Adding {done} of {total}…",
	"arch.add": "Add them (free)",
	"arch.noneAdded": "No photo could be added.",
	"arch.someSkipped": "{n} files were left out.",
	"arch.saved": "Saved archives",
	"arch.pick": "Choose an archive",
	"arch.status.new": "Ready. Nothing is spent until you confirm the total.",
	"arch.status.running": "Petiht is restoring the photos, one after the other.",
	"arch.status.stopping": "Stopping after the photo being made…",
	"arch.status.stopped": "Stopped.",
	"arch.status.price-changed": "Stopped: Petiht's price changed. Confirm the new total to go on.",
	"arch.status.done": "All photos are restored.",
	"arch.status.partly-done": "Finished. Some photos were not restored.",
	"arch.progress": "Restoration progress",
	"arch.counts": "{done} restored · {failed} not restored · {left} left · {total} photos",
	"arch.unknown": "{n} photos: Petiht did not answer after the request was sent. Check your Petiht gallery; Petiht Studio never sends them again by itself.",
	"arch.stop": "Stop",
	"arch.totalLabel": "{n} × Petiht's price for one restoration ({price} credits)",
	"arch.ask": "Restore {n} photos for {price} credits?",
	"arch.continue": "Continue",
	"arch.restoreAll": "Restore all",
	"arch.retryN": "Retry the {n} photos not restored",
	"arch.noDate": "Unknown date",
	"arch.chosen": "{n} photos chosen",
	"arch.delete": "Remove this archive (the restored photos stay in your gallery)",
	"arch.item.waiting": "Waiting",
	"arch.item.working": "Restoring",
	"arch.item.done": "Restored",
	"arch.item.failed": "Not restored",
	"arch.item.unknown": "Check your Petiht gallery",
	"arch.openOf": "Compare {name} before and after",
	"arch.chooseOf": "Choose {name}",
	"arch.picked": "Chosen",
	"arch.pickOne": "Choose",
	"arch.afterOf": "{name}, restored",
	"arch.beforeOf": "{name}, before",
	"arch.before": "Before",
	"arch.after": "After",
	"arch.slider": "Before and after",
	"arch.sliderValue": "{n}% before",
	"arch.memory": "Family memory video",
	"arch.memoryHint": "One short video made from the chosen photos (1 to 5). It has its own price.",
	"arch.memoryMax": "Choose at most 5 photos for the video.",
	"arch.memoryMake": "Make the video",
	"arch.memoryStarted": "Petiht is making the video. It appears in your gallery when it is ready.",
	"arch.share": "Share page",
	"arch.shareHint": "A page with only the photos you chose, a title and your captions. No Petiht link and no account details.",
	"arch.shareTitle": "Title",
	"arch.shareIntro": "A few words (optional)",
	"arch.captionOf": "Caption for {name}",
	"arch.savedArtifact": "Saved in Kiro Crew's Artifacts as \"{name}\". You can also download the page and send it.",
	"arch.savedFile": "The page is ready. Download it and send it to your family.",
	"arch.shareSave": "Save the share page",
	"arch.sharing": "Saving…",
	"arch.download": "Download the page",
	"arch.tooLarge": "The page would be larger than 20 MB. Choose fewer photos.",
	"tool.room": "Writers' Room",
	"room.intro": "Plan a whole Kreyòl telenovela season for one of your Petiht series: the series bible, 10 episodes with an arc, a continuity check, and free writing with Petiht. Kiro Crew agents (writer, director, Kreyòl coach) can work on it with you in chat. Making the videos costs credits: one total, one yes.",
	"room.saved": "Saved rooms",
	"room.pick": "Choose a room",
	"room.writtenN": "{n} written",
	"room.new": "New season",
	"room.noSeries": "Make a series with its cast in Telenovela first.",
	"room.series": "Series",
	"room.pickSeries": "Choose a series",
	"room.castN": "{n} characters",
	"room.resolution": "Video quality",
	"room.create": "Start the room (free)",
	"room.other": "Another room",
	"room.agent.petiht-writer": "Plan with the writer",
	"room.agent.petiht-director": "Scenes with the director",
	"room.agent.petiht-kreyol-coach": "Dialogue with the Kreyòl coach",
	"room.agentsHint": "Each button opens a Kiro Crew chat with that agent for this room. They change the bible and the outlines here; they never make a paid video.",
	"room.chatMessage": "Writers' Room {id} for the telenovela \"{title}\". Read it with petiht_room_get and help me with this season.",
	"room.bibleSaved": "Bible saved.",
	"room.episodes": "Episodes",
	"room.check": "Check continuity",
	"room.writeAll": "Write all (free)",
	"room.noIssues": "No continuity problems found.",
	"room.issuesN": "{n} things to fix",
	"room.issue.NOT_IN_PETIHT_CAST": "{tag} is in the bible but not in the Petiht cast. Add the character in Telenovela first.",
	"room.issue.NO_TAG": "Episode {n}: tag at least one character, like @Name.",
	"room.issue.UNKNOWN_TAG": "Episode {n}: {tag} is not in the bible.",
	"room.issue.AFTER_LAST_EPISODE": "Episode {n}: {tag} has already left the story.",
	"room.issue.TOO_MANY_CAST": "Episode {n}: more than 4 characters; Petiht takes up to 4.",
	"room.issue.SPEAKER_NOT_IN_EPISODE": "Episode {n}: {tag} speaks but is not in this episode.",
	"room.issue.OVER_WORD_BUDGET": "Episode {n}: {words} spoken words; this length takes up to {max}.",
	"room.issue.SAME_TITLE": "Episode {n} has the same title as an earlier episode.",
	"room.issue.NEVER_APPEARS": "{tag} never appears this season.",
	"room.season": "Make the season",
	"room.status.idle": "Not started. Nothing is spent until you confirm the total.",
	"room.status.running": "Petiht is making the episodes, one after the other.",
	"room.status.stopped": "Stopped.",
	"room.status.price-changed": "Stopped: Petiht's price changed. Confirm the new total to go on.",
	"room.status.done": "All written episodes are made.",
	"room.status.partly-done": "Finished. Some episodes were not made.",
	"room.totalLabel": "{n} × Petiht's price for one {d} s {res} episode ({price} credits)",
	"room.ask": "Make {n} episodes for {price} credits?",
	"room.make": "Make the season",
	"room.writeFirst": "Write the episodes first (free), then make the season.",
	"room.bible": "Series bible",
	"room.logline": "Logline",
	"room.setting": "Setting",
	"room.rules": "Rules",
	"room.rulesHint": "One per line, for example: @Grann never leaves Jacmel.",
	"room.cast": "Characters",
	"room.voiceOf": "Voice of {tag}",
	"room.personalityOf": "Personality of {tag}",
	"room.saveBible": "Save the bible",
	"room.epN": "Episode {n}",
	"room.ep.outline": "Outline",
	"room.ep.writing": "Writing…",
	"room.ep.written": "Written",
	"room.ep.queued": "Waiting to be made",
	"room.ep.making": "Being made",
	"room.ep.done": "Made",
	"room.ep.failed": "Not made",
	"room.ep.unknown": "Check your Petiht gallery",
	"room.title": "Title",
	"room.arc": "Arc",
	"room.idea": "What happens",
	"room.ideaHint": "In Kreyòl, with the @Tags of 1 to 4 characters.",
	"room.words": "{n} of {max} spoken words",
	"room.writeOf": "Write episode {n} (free)",
	"room.rewrite": "Write again (free)",
	"room.write": "Write (free)",
	"room.page": "Season page",
	"room.pageHint": "A page with only the parts you pick. No Petiht link, no photo, no account details.",
	"room.part.bible": "The bible",
	"room.part.outlines": "The outlines",
	"room.part.scripts": "The scripts (scenes and dialogue)",
	"room.pageFile": "The page is ready. Download it to share it.",
	"room.pageSave": "Save the season page",
	"settings.accountHint": "Sign in with the same username and password as in the Petiht app. No key needed.",
	"settings.advanced": "Advanced: connect with an API key",
	"settings.advancedHint": "For Petiht developers only. Everyone else signs in with their Petiht account above.",
	"settings.useAccount": "Use my Petiht account instead (recommended)",
	"bar.placeholderHw": "What would you like to summon tonight?",
	"jobs.titleHw": "The Summoning Chamber",
	"drafts.titleHw": "Haunted Content Vault ({n} to post)",
	"drafts.viewAll": "View all ({n})",
	"drafts.fewer": "Show fewer",
	"hw.tombstone": "Create beyond the ordinary",
	"signup.noAccount": "New to Petiht?",
	"signup.link": "Create a Petiht account",
	"signup.title": "Create a Petiht account",
	"signup.intro": "One account for the Petiht app and Petiht Studio. Free to create; credits are bought on Petiht.",
	"signup.username": "Username",
	"signup.usernameHint": "3 to 32 characters: lowercase letters, numbers, _ and .",
	"signup.email": "Email",
	"signup.passwordHint": "At least 6 characters. Sent once to Petiht; Petiht Studio never stores it.",
	"signup.passwordConfirm": "Confirm password",
	"signup.firstName": "First name (optional)",
	"signup.lastName": "Last name (optional)",
	"signup.agree1": "I agree to the Petiht",
	"signup.terms": "Terms",
	"signup.and": "and",
	"signup.privacy": "Privacy Policy",
	"signup.create": "Create my account",
	"signup.creating": "Creating your account…",
	"signup.haveAccount": "Already have an account?",
	"signup.welcome": "Welcome to Petiht, @{name}! Your credits are in the top bar.",
	"signup.activateTitle": "Enter the code we emailed you",
	"signup.code": "Code from the email",
	"signup.codeHint": "Petiht sent a code to the email you gave. Check your spam folder too.",
	"signup.resend": "Resend code",
	"signup.resent": "A new code is on its way.",
	"signup.back": "Back to sign in",
	"signup.bad.username": "Use 3 to 32 characters: lowercase letters, numbers, _ and .",
	"signup.bad.email": "Enter a valid email address.",
	"signup.bad.password": "Use a password of at least 6 characters.",
	"signup.bad.passwordConfirm": "The two passwords are not the same.",
	"signup.bad.terms": "Agree to the Terms and Privacy Policy to create an account.",
	"signup.bad.firstName": "Use 60 characters or fewer.",
	"signup.bad.lastName": "Use 60 characters or fewer.",
	"signup.bad.code": "Enter the code from the email.",
	"err.SIGNUP_REFUSED": "Petiht could not create the account. Check the form and try again.",
	"err.ACTIVATION_REFUSED": "That code did not work. Check the email and try again.",
	"err.RATE_LIMITED": "Too many tries. Wait a minute and try again.",
	"demo.label": "DEMO",
	"demo.local": "local Petiht",
	"demo.hint": "Connected to a Petiht on this computer, not petiht.com.",
	"err.TRY_AGAIN": "Try again in a moment.",
	"register.button": "Register",
	"register.title": "Join Petiht",
	"register.lead": "Create your free Petiht account here, then start making photos and short Kreyòl videos right away.",
	"register.perk.same": "One account for the Petiht app and Petiht Studio: the same credits and the same gallery on your phone and your computer.",
	"register.perk.make": "Restore old family photos, turn a photo into a video, write a Kreyòl telenovela, plan a week of posts.",
	"register.perk.credits": "Creating the account is free. Every creation shows Petiht's price first, and nothing is spent until you confirm.",
	"register.perk.safe": "Your password goes to Petiht once and Petiht Studio never keeps it.",
	"register.close": "Close the register page",
	"register.signedOut": "You are signed out of Petiht.",
	"register.or": "or",
	"register.create": "create an account",
	"portal.buyCredits": "Buy AI credits",
	"portal.getPro": "Get Pro",
	"portal.addMoney": "Add money",
	"portal.hint": "Buying happens on the Petiht website, signed in with this account. Payment stays on Petiht; what you buy shows up here.",
	"portal.opened": "Petiht opened in your browser. Press “Continue as @{name}”, then finish there. Payment stays on Petiht's site; your credits update here when you come back.",
	"portal.demo": "Demo Petiht: with your real Petiht account, this opens the Petiht website in your browser. Nothing was opened.",
	"portal.added": "+{n} credits added",
	"portal.proNow": "You're Pro now",
	"portal.proNowPackage": "You're Pro now: {package}",
	"portal.proBadge": "Pro",
	"portal.closeNote": "Close this message",
	"err.TOO_MANY_LINKS": "Too many tries. Wait a few minutes.",
	"err.PORTAL_LINK_REFUSED": "Petiht sent a link this app does not open. Try again in a moment.",
	"err.BROWSER_FAILED": "Your browser could not be opened. Try again.",
	"app.subtitleHw": "Summon your creativity. Bring your wildest ideas to life.",
	"settings.appearance": "Appearance",
	"settings.halloween": "Halloween look",
	"settings.halloweenHint": "Optional: ghosts, a haunted night scene and Halloween icons. Off by default, with Petiht's own look.",
	"profile.menu": "Profile menu",
	"profile.creditsChip": "{n} credits. Open the profile menu",
	"profile.proSr": "Petiht Pro",
	"profile.pro": "Petiht Pro · {package}",
	"profile.proNoName": "Petiht Pro",
	"profile.free": "Free plan",
	"profile.topup": "Wallet · Add money",
	"profile.managePro": "Manage Pro"
};
var fr_default = {
	"app.title": "Petiht Studio",
	"app.subtitle": "Transformez vos idées les plus folles en magie créative.",
	"header.credits": "{n} crédits",
	"header.creditsLabel": "Crédits vidéo Petiht : {n}",
	"header.signedInAs": "Connecté à Petiht en tant que {name}",
	"header.settings": "Réglages",
	"setup.needKeys": "Ajoutez la clé et le secret de l'API Petiht dans les Réglages pour commencer.",
	"setup.open": "Ouvrir les Réglages",
	"setup.signIn": "Se connecter",
	"bar.label": "Que voulez-vous créer ?",
	"bar.picked": "Outil choisi :",
	"bar.change": "choisissez un autre outil ci-dessous pour changer",
	"bar.none": "Aucun outil trouvé. Choisissez-en un ci-dessous.",
	"bar.examples": "Essayez « restaurer la photo de grand-mère » ou « une vidéo de 10 secondes de ma boutique ».",
	"bar.pickTool": "Choisissez un outil pour commencer.",
	"tools.label": "Outils",
	"tool.restore": "Restaurer",
	"tool.video": "Vidéo",
	"tool.telenovela": "Télénovela",
	"tool.skills": "Skills",
	"tool.brandkit": "Kit de marque",
	"tool.batch": "Restauration en lot",
	make: "Créer",
	cancel: "Annuler",
	yes: "Oui",
	no: "Non",
	loading: "Chargement…",
	seconds: "{n} s",
	"panel.close": "Fermer cet outil",
	"drop.hint": "Déposez une photo ici, ou appuyez pour en choisir une (JPG, PNG, GIF, WebP, 10 Mo max)",
	"drop.count": "{n} photos choisies",
	"drop.folder": "Choisir un dossier entier",
	"counter.words": "{n} / {max} mots",
	"counter.chars": "{n} / {max} caractères",
	"price.title": "Prix Petiht",
	"price.loading": "Demande du prix à Petiht…",
	"price.none": "Le prix s'affiche ici une fois connecté.",
	"price.credits": "{price} crédits",
	"price.batch": "{n} × {price} crédits",
	"price.usdEach": "{usd} $ chacune",
	"price.note": "Petiht fixe et débite ce prix. Rien n'est dépensé avant votre confirmation.",
	"confirm.title": "Confirmer le prix",
	"confirm.ask": "Dépenser {price} crédits Petiht ?",
	"confirm.askBatch": "Restaurer {n} photos à {price} crédits chacune ?",
	"confirm.yes": "Confirmer et créer",
	"confirm.starting": "Démarrage…",
	"brand.use": "Ajouter mon kit de marque",
	"brand.empty": "Votre kit de marque est vide. Remplissez-le dans l'outil Kit de marque.",
	"brand.intro": "Enregistré sur cet ordinateur seulement. Activez « Ajouter mon kit de marque » dans un outil pour que vos photos et vidéos restent fidèles à votre marque.",
	"brand.name": "Nom de la boutique ou de la marque",
	"brand.slogan": "Slogan",
	"brand.style": "Style préféré",
	"brand.styleHint": "Par exemple : lumineux et joyeux, couleurs du marché haïtien",
	"brand.colors": "Couleurs de la marque (5 au plus)",
	"brand.colorN": "Couleur {n}",
	"brand.noColors": "Pas encore de couleurs",
	"brand.logo": "Logo",
	"brand.logoAlt": "Votre logo enregistré",
	"brand.preview": "Ajouté aux demandes",
	"brand.save": "Enregistrer le kit de marque",
	"brand.saved": "Kit de marque enregistré.",
	"restore.intro": "Redonnez vie à une vieille photo de famille : Petiht répare les rayures, les couleurs passées et le flou, et garde le visage de la personne. Ajoutez plusieurs photos ou un dossier pour les restaurer une par une.",
	"restore.drop": "Photo à restaurer",
	"restore.prompt": "Autre chose ? (facultatif)",
	"restore.placeholder": "Par exemple : ajouter des couleurs naturelles",
	"restore.needPhoto": "Ajoutez d'abord une photo.",
	"restore.tooManyWords": "Limitez la demande à 50 mots, kit de marque compris.",
	"restore.batchNote": "{n} photos : Petiht les restaure une par une. Si l'une échoue, les autres continuent.",
	"video.intro": "Une courte vidéo en kreyòl à partir de vos mots, et d'une photo si vous voulez. Les personnes y parlent créole haïtien.",
	"video.drop": "Photo à animer (facultatif)",
	"video.prompt": "Que se passe-t-il dans la vidéo ?",
	"video.placeholder": "Par exemple : ma boutique à Pétion-Ville le matin, des clients entrent",
	"video.duration": "Durée",
	"video.aspect": "Format",
	"video.quality": "Qualité",
	"video.needPrompt": "Décrivez d'abord la vidéo.",
	"video.tooLong": "La demande est trop longue.",
	"aspect.portrait": "Portrait 9:16",
	"aspect.landscape": "Paysage 16:9",
	"aspect.square": "Carré 1:1",
	"tn.intro": "Une série en kreyòl avec une distribution enregistrée. Petiht se souvient de l'histoire, épisode après épisode.",
	"tn.series": "Série",
	"tn.noSeries": "Pas encore de série",
	"tn.newSeries": "Nouvelle série",
	"tn.title": "Titre",
	"tn.setting": "Où et quand cela se passe",
	"tn.createSeries": "Créer la série",
	"tn.cast": "Distribution",
	"tn.noCast": "Ajoutez un personnage avant le premier épisode.",
	"tn.addCharacter": "Ajouter un personnage",
	"tn.characterPhoto": "Photo du personnage",
	"tn.describe": "Décrire la photo (gratuit)",
	"tn.describing": "Petiht décrit la photo…",
	"tn.name": "Nom",
	"tn.nameHint": "Petiht en fait une étiquette, comme @Grann",
	"tn.description": "Description",
	"tn.voice": "Voix",
	"tn.personality": "Personnalité",
	"tn.saveCharacter": "Enregistrer le personnage",
	"tn.episodes": "Épisodes ({n})",
	"tn.episodeN": "Épisode {n}",
	"tn.newEpisode": "Commencer l'épisode suivant",
	"tn.idea": "Que se passe-t-il dans cet épisode ?",
	"tn.ideaHint": "Utilisez les étiquettes de votre distribution : {tags}",
	"tn.write": "Écrire l'épisode (gratuit)",
	"tn.writing": "Petiht écrit l'épisode…",
	"tn.scene": "Scène",
	"tn.lines": "Dialogue",
	"skills.intro": "Les recettes en un geste enregistrées par Petiht.",
	"skills.pick": "Skill",
	"skills.none": "Aucun skill n'est disponible sur Petiht pour le moment.",
	"skills.missing": "À remplir : {field}",
	"jobs.title": "En cours",
	"jobs.batch": "{done} faites, {failed} échouées, sur {total}",
	"jobs.byAgent": "lancé par un agent",
	"job.tnWrite": "Écriture d'un épisode",
	"job.tnDescribe": "Description d'une photo",
	"state.queued": "En attente",
	"state.uploading": "Envoi de la photo à Petiht",
	"state.checking-price": "Vérification du prix Petiht",
	"state.generating": "Petiht démarre",
	"state.polling": "Petiht la crée",
	"state.downloading": "Enregistrement d'une copie",
	"state.done": "Terminé",
	"state.partly-done": "En partie terminé",
	"state.failed": "Échec",
	"state.unknown": "Vérifiez votre galerie Petiht",
	"gallery.title": "Vos créations",
	"gallery.filter": "Afficher",
	"filter.all": "Tout",
	"filter.photos": "Photos",
	"filter.videos": "Vidéos",
	"filter.episodes": "Épisodes",
	"gallery.emptyTitle": "Rien ici pour l'instant",
	"gallery.empty": "Écrivez ce que vous voulez créer ci-dessus, ou choisissez un outil. Vos photos, vidéos et épisodes s'afficheront ici, les plus récents d'abord.",
	"gallery.petiht": "Galerie Petiht",
	"gallery.local": "Sur cet ordinateur",
	"gallery.byAgent": "Créé par un agent",
	"gallery.remoteError": "Votre galerie Petiht n'a pas pu être chargée : {why}",
	"kind.photo": "Photo",
	"kind.video": "Vidéo",
	"kind.episode": "Épisode",
	"act.download": "Télécharger",
	"act.downloadOf": "Télécharger {title}",
	"act.keep": "Garder une copie",
	"act.keepOf": "Garder une copie de {title} sur cet ordinateur",
	"act.kept": "Enregistré sur cet ordinateur.",
	"act.folder": "Ouvrir le dossier",
	"act.copy": "Copier le lien",
	"act.copyOf": "Copier le lien Petiht de {title}",
	"act.copied": "Lien copié.",
	"act.delete": "Supprimer la copie locale",
	"act.deleteOf": "Supprimer la copie locale de {title}",
	"act.deleteAsk": "Supprimer la copie sur cet ordinateur ?",
	"act.deleted": "Copie locale supprimée. Elle reste sur Petiht.",
	"settings.close": "Fermer les Réglages",
	"settings.keys": "API Petiht",
	"settings.baseUrl": "Adresse de l'API",
	"settings.apiKey": "Clé de l'API",
	"settings.apiSecret": "Secret de l'API",
	"settings.keyHint": "Saisi une seule fois. Gardé sur cet ordinateur dans un dossier protégé, jamais réaffiché.",
	"settings.keySaved": "Enregistré et masqué. Saisissez-en un nouveau seulement pour le remplacer.",
	"settings.save": "Enregistrer",
	"settings.saved": "Enregistré.",
	"settings.forget": "Oublier les clés",
	"settings.forgot": "Clés retirées de cet ordinateur.",
	"settings.account": "Compte Petiht",
	"settings.user": "Nom d'utilisateur ou e-mail",
	"settings.password": "Mot de passe",
	"settings.passwordHint": "Envoyé une seule fois à Petiht pour la connexion. Petiht Studio ne le garde jamais.",
	"settings.signIn": "Se connecter",
	"settings.signedIn": "Connecté.",
	"settings.signOut": "Se déconnecter",
	"settings.signedOut": "Déconnecté.",
	"settings.code": "Code",
	"settings.verify": "Vérifier",
	"settings.twoFactorAsk": "Saisissez le code que Petiht vous a envoyé ({method}).",
	"settings.twoFactorFallback": "Si cela ne marche pas, connectez-vous avec l'application Petiht pour terminer la connexion en deux étapes.",
	"settings.language": "Langue",
	"err.ERROR": "Un problème est survenu. Réessayez.",
	"err.UNAUTHORIZED": "Kiro Crew n'a pas signé cette demande. Rechargez la page.",
	"err.TOO_LARGE": "C'est trop lourd à envoyer.",
	"err.NOT_CONFIGURED": "Ajoutez la clé et le secret de l'API Petiht dans les Réglages.",
	"err.NOT_SIGNED_IN": "Vous êtes déconnecté de Petiht. Connectez-vous dans les Réglages.",
	"err.BAD_API_KEY": "Petiht n'a pas accepté la clé et le secret. Vérifiez-les dans les Réglages.",
	"err.BAD_BASE_URL": "L'adresse de l'API doit être en https sur petiht.com.",
	"err.PETIHT_UNREACHABLE": "Petiht est injoignable. Vérifiez votre connexion internet et réessayez.",
	"err.PETIHT_TIMEOUT": "Petiht n'a pas répondu à temps. Réessayez dans un instant.",
	"err.NOT_ENOUGH_CREDITS": "Pas assez de crédits Petiht pour cela.",
	"err.PRICE_CHANGED": "Le prix Petiht a changé. Vérifiez le nouveau prix et confirmez à nouveau. Rien n'a été débité.",
	"err.CONFIRM_PRICE_REQUIRED": "Confirmez d'abord le prix Petiht. Rien n'a été débité.",
	"err.VERIFIED_ONLY": "Petiht crée des vidéos pour les membres vérifiés seulement. Vérifiez votre compte dans l'application Petiht.",
	"err.TWO_FACTOR_REQUIRED": "Reconnectez-vous. Si la connexion en deux étapes ne marche toujours pas, terminez-la dans l'application Petiht.",
	"err.MEDIA_HOST_NOT_ALLOWED": "Le résultat n'est pas sur une adresse Petiht, il n'a donc pas été téléchargé. Il reste dans votre galerie Petiht.",
	"err.UNKNOWN": "Petiht n'a pas répondu après l'envoi de la demande : elle a peut-être démarré et été débitée. Vérifiez votre galerie Petiht avant de réessayer.",
	"err.STILL_MAKING": "Petiht la crée encore. Elle apparaîtra dans votre galerie Petiht une fois prête.",
	"err.GENERATION_FAILED": "Petiht n'a pas pu la créer. Petiht rend les crédits d'une création échouée.",
	"err.INTERRUPTED": "Petiht Studio s'est arrêté avant le début. Rien n'a été débité.",
	"err.INTERNAL": "Un problème est survenu dans Petiht Studio. Réessayez.",
	"err.BACKEND_UNREACHABLE": "Le backend de Petiht Studio ne tourne pas. Activez l'application dans Kiro Crew, puis rechargez.",
	"drop.replace": "Remplacer",
	"drop.remove": "Retirer",
	"drop.replaceOf": "Remplacer {name}",
	"drop.removeOf": "Retirer {name}",
	"drop.addMore": "En ajouter",
	"drop.removeAll": "Tout retirer",
	"drop.previewOf": "Aperçu de {name}",
	"gallery.noPoster": "Pas encore d'image. Ouvrez-la pour la lire.",
	"gallery.previewError": "Aperçu indisponible.",
	"gallery.retry": "Réessayer",
	"gallery.retryOf": "Recharger l'aperçu de {title}",
	"gallery.openOf": "Ouvrir {title} en grand",
	"gallery.playOf": "Lire {title}",
	"preview.close": "Fermer l'aperçu",
	"preview.closeShort": "Fermer",
	"preview.fetching": "Récupération depuis Petiht…",
	"drop.view": "Voir en grand",
	"drop.viewOf": "Voir {name} en grand",
	"preview.prev": "Précédent",
	"preview.next": "Suivant",
	"video.mode": "Type de vidéo",
	"video.quickTab": "Vidéo rapide",
	"story.tab": "Vidéo histoire",
	"story.pro": "Petiht Pro",
	"story.intro": "Une photo devient une courte histoire en créole : Petiht décrit la scène et les personnes, vous dites ce que chacun dit.",
	"story.step1": "Votre photo",
	"story.drop": "Photo avec les personnes de votre histoire",
	"story.analyzing": "Petiht regarde la photo…",
	"story.analyzed": "Petiht a trouvé {n} personnes. Vérifiez ce qu'il a écrit ci-dessous.",
	"story.retry": "Réessayer",
	"story.step2": "Scène et lieu",
	"story.scene": "Scène",
	"story.sceneHint": "Écrite par Petiht à partir de votre photo. Modifiez-la si vous voulez.",
	"story.environment": "Lieu et lumière",
	"story.step3": "Personnes ({n} sur {max})",
	"story.addPerson": "Ajouter une personne",
	"story.castEmpty": "Ajoutez d'abord une photo : Petiht liste les personnes qu'il voit.",
	"story.removePerson": "Retirer la personne {n}",
	"story.who": "Qui est-ce ?",
	"story.silent": "Cette personne ne parle pas",
	"story.says": "Ce qu'elle dit",
	"story.saysHint": "En créole, court : quelques secondes de parole.",
	"story.step4": "Ce qui se passe",
	"story.insertTag": "Insérer le tag d'une personne",
	"story.actionsHint": "Par exemple : @Person1 marche vers @Person2 et lui donne un panier de mangues.",
	"story.step5": "Durée, format, qualité",
	"story.needPhoto": "Ajoutez d'abord une photo.",
	"story.needAnalysis": "Petiht n'a pas encore lu la photo. Réessayez.",
	"story.needPerson": "Ajoutez au moins une personne.",
	"story.needDescription": "Décrivez la personne {n}.",
	"story.needSpeech": "Écrivez ce que dit la personne {n}, ou indiquez qu'elle ne parle pas.",
	"story.needActions": "Écrivez ce qui se passe dans la vidéo.",
	"story.badTag": "{tag} ne fait pas partie des personnes.",
	"err.PRO_REQUIRED": "La vidéo histoire est réservée aux membres Petiht Pro.",
	"tn.back": "Retour",
	"tn.noSeriesHint": "Créez une série, ajoutez les personnages, puis faites le premier épisode.",
	"tn.settingHint": "Par exemple : une cour familiale à Jacmel, aujourd'hui",
	"tn.saving": "Enregistrement…",
	"tn.counts": "{c} personnages · {e} épisodes",
	"tn.edit": "Modifier",
	"tn.delete": "Supprimer",
	"tn.save": "Enregistrer",
	"tn.deleteSeriesAsk": "Supprimer la série {title} et ses épisodes sur Petiht ?",
	"tn.deleteCharacterAsk": "Supprimer {name} de cette série ?",
	"tn.castN": "Personnages ({n})",
	"tn.editCharacterOf": "Modifier {name}",
	"tn.noEpisodes": "Pas encore d'épisode.",
	"tn.watch": "Regarder",
	"tn.watchOf": "Regarder l'épisode {n}",
	"tn.open": "Ouvrir",
	"tn.openOf": "Ouvrir l'épisode {n}",
	"tn.status.draft": "Brouillon",
	"tn.status.written": "Écrit, prêt à faire",
	"tn.status.generating": "Petiht le fabrique",
	"tn.status.done": "Prêt à regarder",
	"tn.status.failed": "Échec : ouvrez-le pour réessayer",
	"tn.photoKeep": "Photo actuelle. Ajoutez-en une autre pour la remplacer.",
	"tn.photoReplace": "Nouvelle photo (facultatif)",
	"tn.aboutCharacter": "À propos de ce personnage",
	"tn.voiceHint": "Par exemple : grave, chaleureuse, parle lentement",
	"tn.characterNeeds": "Il faut une photo, un nom et une description.",
	"tn.rewrite": "Le réécrire (gratuit)",
	"tn.script": "Scénario",
	"tn.speaker": "Qui parle à la ligne {n}",
	"tn.lineN": "Ligne {n}",
	"tn.removeLine": "Retirer la ligne {n}",
	"tn.addLine": "Ajouter une ligne",
	"tn.wordsUsed": "{n} mots parlés sur {max} pour {s} s",
	"tn.makeIt": "Faire l'épisode",
	"tn.needScene": "Écrivez d'abord la scène.",
	"tn.badLine": "La ligne {n} a besoin d'un personnage et de paroles.",
	"tn.tooManyWords": "Trop de mots pour cette durée : gardez-en {max}.",
	"gallery.count": "{n} éléments",
	"gallery.byKind": "Photos {p} · Vidéos {v} · Épisodes {e}",
	"tool.plan": "Plan",
	"total.title": "Total Petiht",
	"total.label": "Somme des prix Petiht pour {n} éléments",
	"total.makeAll": "Tout créer",
	"total.ask": "Dépenser {price} crédits pour {n} éléments ?",
	"plan.intro": "Planifiez une semaine de publications pour votre boutique ou votre page. Petiht Studio écrit les éléments ; vous les modifiez, voyez le prix Petiht de chacun et le total, et confirmez une fois.",
	"plan.request": "Que doit contenir la semaine ?",
	"plan.requestHint": "Par exemple : 3 photos et 2 courtes vidéos pour Boutik Lakay",
	"plan.placeholder": "3 photos et 2 courtes vidéos pour Boutik Lakay",
	"plan.planIt": "Planifier (gratuit)",
	"plan.withAgent": "Planifier avec l'agent Content Crew",
	"plan.saved": "Vos plans",
	"plan.pick": "Ouvrir un plan…",
	"plan.started": "Petiht crée les éléments. Chacun devient un brouillon ci-dessous.",
	"plan.making": "Petiht crée ce plan.",
	"plan.allDone": "Chaque élément de ce plan est créé ou arrêté.",
	"plan.planned": "Prévu",
	"plan.prompt": "Ce que Petiht crée",
	"plan.captionHt": "Légende en kreyòl",
	"plan.caption": "Légende dans votre langue",
	"plan.day": "Jour",
	"plan.removeOf": "Retirer l'élément {n}",
	"day.mon": "lundi",
	"day.tue": "mardi",
	"day.wed": "mercredi",
	"day.thu": "jeudi",
	"day.fri": "vendredi",
	"day.sat": "samedi",
	"day.sun": "dimanche",
	"drafts.title": "Brouillons de publication ({n} à publier)",
	"drafts.draft": "Brouillon",
	"drafts.posting": "Publication…",
	"drafts.posted": "Publié sur Petiht",
	"drafts.failed": "Non publié",
	"drafts.check": "Vérifiez votre profil Petiht",
	"drafts.noCaption": "Sans légende",
	"drafts.open": "Ouvrir sur Petiht",
	"drafts.previewOf": "Aperçu et publication de {title}",
	"drafts.preview": "Aperçu et publier",
	"drafts.delete": "Supprimer le brouillon",
	"post.title": "Aperçu avant publication",
	"post.caption": "Légende",
	"post.privacy": "Confidentialité : public sur Petiht (Petiht publie les créations IA en public).",
	"post.saveCaption": "Enregistrer la légende",
	"post.post": "Publier sur Petiht",
	"post.done": "Publié sur votre fil Petiht.",
	"post.saveFirst": "Enregistrez d'abord la légende, pour publier ce que vous voyez.",
	"err.CONFIRM_TOTAL_REQUIRED": "Confirmez d'abord le total. Rien n'a été lancé.",
	"err.NOT_PREVIEWED": "Regardez d'abord l'aperçu, puis appuyez sur Publier.",
	"err.CONFIRM_POST_REQUIRED": "Appuyez sur Publier pour le mettre sur votre fil Petiht.",
	"err.ALREADY_POSTED": "C'est déjà sur votre fil Petiht.",
	"err.CHECK_PETIHT": "Petiht l'a peut-être déjà publié. Vérifiez votre profil Petiht avant de republier.",
	"err.NOT_POSTABLE": "Ce n'est que sur cet ordinateur, Petiht ne peut donc pas le publier.",
	"err.BUSY": "Petiht Studio est occupé avec ceci. Réessayez dans un instant.",
	"tool.schedules": "Programmes",
	"sched.intro": "Faites une photo ou une vidéo à intervalles réguliers, par exemple chaque lundi à 8 h. Le planificateur de Kiro Crew vérifie toutes les 15 minutes tant que Kiro Crew tourne. Le prix Petiht est lu avant chaque passage ; un passage au-dessus de vos plafonds n'a pas lieu et ne dépense rien.",
	"sched.add": "Nouveau programme",
	"sched.name": "Nom",
	"sched.namePh": "Promo du lundi",
	"sched.kind": "Quoi faire",
	"sched.prompt": "Ce que Petiht fait à chaque fois",
	"sched.promptHint": "{brand} devient le nom de votre kit de marque, {date} le jour du passage.",
	"sched.useBrand": "Utiliser mon kit de marque",
	"sched.captionHt": "Légende en kreyòl",
	"sched.caption": "Légende dans votre langue",
	"sched.days": "Jours",
	"sched.time": "Heure",
	"sched.timeHint": "Votre fuseau horaire : {tz}",
	"sched.capRun": "Plafond de prix par passage (crédits)",
	"sched.capWeek": "Plafond de prix par semaine (crédits)",
	"sched.capHint": "Un passage dont le prix Petiht dépasse un plafond n'a pas lieu et ne dépense rien. Vous recevez une note.",
	"sched.capRunLow": "Le plafond par passage est sous le prix Petiht de {price} crédits : chaque passage s'arrêterait.",
	"sched.capWeekLow": "Le plafond par semaine est sous le plafond par passage.",
	"sched.autoPost": "Publier sur Petiht tout seul",
	"sched.autoPostHint": "Désactivé : chaque passage fait un brouillon que vous regardez et publiez. Activé : chaque passage sous le plafond par passage est publié publiquement sur votre fil Petiht sans vous demander.",
	"sched.save": "Enregistrer le programme",
	"sched.ask": "Le prix Petiht aujourd'hui est de {price} crédits par passage. Les passages s'arrêtent, sans rien dépenser, au-dessus de {capRun} par passage ou {capWeek} par semaine. Enregistrer ce programme ?",
	"sched.yesSave": "Oui, enregistrer",
	"sched.saved": "Programme enregistré.",
	"sched.none": "Aucun programme pour l'instant.",
	"sched.every": "Chaque {days} à {time}",
	"sched.active": "Actif",
	"sched.paused": "En pause",
	"sched.next": "Prochain passage : {when}",
	"sched.nextNone": "Prochain passage : aucun tant qu'il est en pause",
	"sched.last": "Dernier passage ({when}) : {state}",
	"sched.lastNone": "Pas encore de passage",
	"sched.spent": "Crédits cette semaine : {spent} sur {cap}",
	"sched.caps": "Plafonds : {run} par passage, {week} par semaine",
	"sched.autoOn": "Publie tout seul",
	"sched.autoOff": "Fait des brouillons que vous publiez",
	"sched.pause": "Pause",
	"sched.resume": "Reprendre",
	"sched.pauseOf": "Mettre {name} en pause",
	"sched.resumeOf": "Reprendre {name}",
	"sched.runNow": "Lancer maintenant",
	"sched.runOf": "Lancer {name} maintenant",
	"sched.runAsk": "Dépenser {price} crédits pour lancer {name} maintenant ?",
	"sched.runStarted": "Lancé. Vous recevez une note quand c'est fait.",
	"sched.delete": "Supprimer",
	"sched.deleteOf": "Supprimer {name}",
	"sched.deleteAsk": "Supprimer {name} ? Un passage en cours se termine quand même dans votre galerie.",
	"sched.yesDelete": "Oui, supprimer",
	"sched.check": "Dernière vérification de vos programmes par le planificateur de Kiro Crew : {when}",
	"sched.checkNever": "Le planificateur de Kiro Crew n'a pas encore vérifié vos programmes.",
	"sched.checkStale": "Si cela dure, vérifiez que Petiht Studio est activé dans Kiro Crew. Dans un terminal, kirocrew cron list montre la tâche petiht-drops.",
	"run.starting": "Démarrage",
	"run.capped": "Arrêté par un plafond, rien dépensé",
	"run.missed": "Manqué, rien dépensé",
	"run.failed": "Pas fait",
	"run.making": "En cours",
	"run.drafted": "Brouillon prêt à publier",
	"run.posting": "Publication",
	"run.posted": "Publié sur Petiht",
	"run.post-failed": "Fait, pas publié",
	"run.unknown": "Vérifiez votre galerie Petiht",
	"err.CAP_TOO_LOW": "Un plafond est trop bas pour le prix Petiht.",
	"err.OVER_CAP": "Le prix Petiht dépasse le plafond de ce programme : rien n'a été fait. Relevez le plafond pour le lancer.",
	"err.SCHEDULE_LIMIT": "Petiht Studio garde jusqu'à 20 programmes. Supprimez-en un d'abord.",
	"sched.spentLabel": "somme des prix Petiht des passages de la semaine",
	"tool.archive": "Archives de famille",
	"arch.intro": "Restaurez tout un dossier de vieilles photos de famille. Vous voyez d'abord le nombre de photos et le total ; rien n'est dépensé avant de le confirmer une fois. Petiht Studio les restaure l'une après l'autre et reprend après un redémarrage.",
	"arch.choose": "Choisir un dossier de photos",
	"arch.drop": "Déposez ici un dossier de vieilles photos, ou choisissez-en un",
	"arch.found": "{n} photos trouvées dans {name}",
	"arch.skipped": "{n} fichiers laissés de côté : pas une photo JPG, PNG ou WebP, plus de 10 Mo, ou au-delà de 100 photos.",
	"arch.groupBy": "Albums",
	"arch.byFolder": "Par dossier",
	"arch.byYear": "Par année",
	"arch.adding": "Ajout de {done} sur {total}…",
	"arch.add": "Les ajouter (gratuit)",
	"arch.noneAdded": "Aucune photo n'a pu être ajoutée.",
	"arch.someSkipped": "{n} fichiers ont été laissés de côté.",
	"arch.saved": "Archives enregistrées",
	"arch.pick": "Choisir une archive",
	"arch.status.new": "Prêt. Rien n'est dépensé avant de confirmer le total.",
	"arch.status.running": "Petiht restaure les photos, l'une après l'autre.",
	"arch.status.stopping": "Arrêt après la photo en cours…",
	"arch.status.stopped": "Arrêté.",
	"arch.status.price-changed": "Arrêté : le prix Petiht a changé. Confirmez le nouveau total pour continuer.",
	"arch.status.done": "Toutes les photos sont restaurées.",
	"arch.status.partly-done": "Terminé. Certaines photos n'ont pas été restaurées.",
	"arch.progress": "Avancement de la restauration",
	"arch.counts": "{done} restaurées · {failed} non restaurées · {left} restantes · {total} photos",
	"arch.unknown": "{n} photos : Petiht n'a pas répondu après l'envoi de la demande. Vérifiez votre galerie Petiht ; Petiht Studio ne les renvoie jamais tout seul.",
	"arch.stop": "Arrêter",
	"arch.totalLabel": "{n} × le prix Petiht d'une restauration ({price} crédits)",
	"arch.ask": "Restaurer {n} photos pour {price} crédits ?",
	"arch.continue": "Continuer",
	"arch.restoreAll": "Tout restaurer",
	"arch.retryN": "Réessayer les {n} photos non restaurées",
	"arch.noDate": "Date inconnue",
	"arch.chosen": "{n} photos choisies",
	"arch.delete": "Retirer cette archive (les photos restaurées restent dans votre galerie)",
	"arch.item.waiting": "En attente",
	"arch.item.working": "Restauration",
	"arch.item.done": "Restaurée",
	"arch.item.failed": "Non restaurée",
	"arch.item.unknown": "Vérifiez votre galerie Petiht",
	"arch.openOf": "Comparer {name} avant et après",
	"arch.chooseOf": "Choisir {name}",
	"arch.picked": "Choisie",
	"arch.pickOne": "Choisir",
	"arch.afterOf": "{name}, restaurée",
	"arch.beforeOf": "{name}, avant",
	"arch.before": "Avant",
	"arch.after": "Après",
	"arch.slider": "Avant et après",
	"arch.sliderValue": "{n} % avant",
	"arch.memory": "Vidéo souvenir de famille",
	"arch.memoryHint": "Une courte vidéo faite à partir des photos choisies (1 à 5). Elle a son propre prix.",
	"arch.memoryMax": "Choisissez au plus 5 photos pour la vidéo.",
	"arch.memoryMake": "Faire la vidéo",
	"arch.memoryStarted": "Petiht fait la vidéo. Elle apparaîtra dans votre galerie quand elle sera prête.",
	"arch.share": "Page à partager",
	"arch.shareHint": "Une page avec seulement les photos choisies, un titre et vos légendes. Aucun lien Petiht, aucune donnée du compte.",
	"arch.shareTitle": "Titre",
	"arch.shareIntro": "Quelques mots (facultatif)",
	"arch.captionOf": "Légende de {name}",
	"arch.savedArtifact": "Enregistrée dans les Artifacts de Kiro Crew sous « {name} ». Vous pouvez aussi télécharger la page et l'envoyer.",
	"arch.savedFile": "La page est prête. Téléchargez-la et envoyez-la à votre famille.",
	"arch.shareSave": "Enregistrer la page à partager",
	"arch.sharing": "Enregistrement…",
	"arch.download": "Télécharger la page",
	"arch.tooLarge": "La page dépasserait 20 Mo. Choisissez moins de photos.",
	"tool.room": "Salle des auteurs",
	"room.intro": "Préparez toute une saison de télénovela en kreyòl pour une de vos séries Petiht : la bible de la série, 10 épisodes avec un arc, une vérification de cohérence et l'écriture gratuite avec Petiht. Les agents Kiro Crew (scénariste, réalisateur, coach kreyòl) peuvent y travailler avec vous dans le chat. Faire les vidéos coûte des crédits : un total, un oui.",
	"room.saved": "Salles enregistrées",
	"room.pick": "Choisir une salle",
	"room.writtenN": "{n} écrits",
	"room.new": "Nouvelle saison",
	"room.noSeries": "Créez d'abord une série avec ses personnages dans Télénovela.",
	"room.series": "Série",
	"room.pickSeries": "Choisir une série",
	"room.castN": "{n} personnages",
	"room.resolution": "Qualité vidéo",
	"room.create": "Ouvrir la salle (gratuit)",
	"room.other": "Une autre salle",
	"room.agent.petiht-writer": "Planifier avec le scénariste",
	"room.agent.petiht-director": "Scènes avec le réalisateur",
	"room.agent.petiht-kreyol-coach": "Dialogues avec le coach kreyòl",
	"room.agentsHint": "Chaque bouton ouvre un chat Kiro Crew avec cet agent pour cette salle. Ils modifient la bible et les épisodes ici ; ils ne lancent jamais de vidéo payante.",
	"room.chatMessage": "Salle des auteurs {id} pour la télénovela « {title} ». Lis-la avec petiht_room_get et aide-moi pour cette saison.",
	"room.bibleSaved": "Bible enregistrée.",
	"room.episodes": "Épisodes",
	"room.check": "Vérifier la cohérence",
	"room.writeAll": "Tout écrire (gratuit)",
	"room.noIssues": "Aucun problème de cohérence.",
	"room.issuesN": "{n} points à corriger",
	"room.issue.NOT_IN_PETIHT_CAST": "{tag} est dans la bible mais pas dans les personnages Petiht. Ajoutez-le d'abord dans Télénovela.",
	"room.issue.NO_TAG": "Épisode {n} : identifiez au moins un personnage, comme @Nom.",
	"room.issue.UNKNOWN_TAG": "Épisode {n} : {tag} n'est pas dans la bible.",
	"room.issue.AFTER_LAST_EPISODE": "Épisode {n} : {tag} a déjà quitté l'histoire.",
	"room.issue.TOO_MANY_CAST": "Épisode {n} : plus de 4 personnages ; Petiht en prend 4 au plus.",
	"room.issue.SPEAKER_NOT_IN_EPISODE": "Épisode {n} : {tag} parle mais n'est pas dans cet épisode.",
	"room.issue.OVER_WORD_BUDGET": "Épisode {n} : {words} mots parlés ; cette durée en prend {max} au plus.",
	"room.issue.SAME_TITLE": "L'épisode {n} a le même titre qu'un épisode précédent.",
	"room.issue.NEVER_APPEARS": "{tag} n'apparaît jamais dans la saison.",
	"room.season": "Faire la saison",
	"room.status.idle": "Pas commencé. Rien n'est dépensé avant de confirmer le total.",
	"room.status.running": "Petiht fait les épisodes, l'un après l'autre.",
	"room.status.stopped": "Arrêté.",
	"room.status.price-changed": "Arrêté : le prix Petiht a changé. Confirmez le nouveau total pour continuer.",
	"room.status.done": "Tous les épisodes écrits sont faits.",
	"room.status.partly-done": "Terminé. Certains épisodes n'ont pas été faits.",
	"room.totalLabel": "{n} × le prix Petiht d'un épisode de {d} s en {res} ({price} crédits)",
	"room.ask": "Faire {n} épisodes pour {price} crédits ?",
	"room.make": "Faire la saison",
	"room.writeFirst": "Écrivez d'abord les épisodes (gratuit), puis faites la saison.",
	"room.bible": "Bible de la série",
	"room.logline": "Pitch",
	"room.setting": "Cadre",
	"room.rules": "Règles",
	"room.rulesHint": "Une par ligne, par exemple : @Grann ne quitte jamais Jacmel.",
	"room.cast": "Personnages",
	"room.voiceOf": "Voix de {tag}",
	"room.personalityOf": "Personnalité de {tag}",
	"room.saveBible": "Enregistrer la bible",
	"room.epN": "Épisode {n}",
	"room.ep.outline": "Plan",
	"room.ep.writing": "Écriture…",
	"room.ep.written": "Écrit",
	"room.ep.queued": "En attente",
	"room.ep.making": "En cours",
	"room.ep.done": "Fait",
	"room.ep.failed": "Pas fait",
	"room.ep.unknown": "Vérifiez votre galerie Petiht",
	"room.title": "Titre",
	"room.arc": "Arc",
	"room.idea": "Ce qui se passe",
	"room.ideaHint": "En kreyòl, avec les @Tags de 1 à 4 personnages.",
	"room.words": "{n} sur {max} mots parlés",
	"room.writeOf": "Écrire l'épisode {n} (gratuit)",
	"room.rewrite": "Réécrire (gratuit)",
	"room.write": "Écrire (gratuit)",
	"room.page": "Page de la saison",
	"room.pageHint": "Une page avec seulement les parties choisies. Aucun lien Petiht, aucune photo, aucune donnée du compte.",
	"room.part.bible": "La bible",
	"room.part.outlines": "Les plans d'épisodes",
	"room.part.scripts": "Les scripts (scènes et dialogues)",
	"room.pageFile": "La page est prête. Téléchargez-la pour la partager.",
	"room.pageSave": "Enregistrer la page de la saison",
	"settings.accountHint": "Connectez-vous avec le même nom d'utilisateur et mot de passe que dans l'application Petiht. Aucune clé nécessaire.",
	"settings.advanced": "Avancé : se connecter avec une clé API",
	"settings.advancedHint": "Réservé aux développeurs Petiht. Tous les autres se connectent avec leur compte Petiht ci-dessus.",
	"settings.useAccount": "Utiliser plutôt mon compte Petiht (recommandé)",
	"bar.placeholderHw": "Que voulez-vous invoquer ce soir ?",
	"jobs.titleHw": "La Chambre des invocations",
	"drafts.titleHw": "Le Coffre hanté ({n} à publier)",
	"drafts.viewAll": "Tout voir ({n})",
	"drafts.fewer": "En voir moins",
	"hw.tombstone": "Créez au-delà de l'ordinaire",
	"signup.noAccount": "Nouveau sur Petiht ?",
	"signup.link": "Créer un compte Petiht",
	"signup.title": "Créer un compte Petiht",
	"signup.intro": "Un seul compte pour l'app Petiht et Petiht Studio. La création est gratuite ; les crédits s'achètent sur Petiht.",
	"signup.username": "Nom d'utilisateur",
	"signup.usernameHint": "3 à 32 caractères : lettres minuscules, chiffres, _ et .",
	"signup.email": "E-mail",
	"signup.passwordHint": "Au moins 6 caractères. Envoyé une fois à Petiht ; Petiht Studio ne le garde jamais.",
	"signup.passwordConfirm": "Confirmer le mot de passe",
	"signup.firstName": "Prénom (facultatif)",
	"signup.lastName": "Nom (facultatif)",
	"signup.agree1": "J'accepte les",
	"signup.terms": "Conditions",
	"signup.and": "et la",
	"signup.privacy": "Politique de confidentialité de Petiht",
	"signup.create": "Créer mon compte",
	"signup.creating": "Création du compte…",
	"signup.haveAccount": "Vous avez déjà un compte ?",
	"signup.welcome": "Bienvenue sur Petiht, @{name} ! Vos crédits sont dans la barre du haut.",
	"signup.activateTitle": "Saisissez le code reçu par e-mail",
	"signup.code": "Code de l'e-mail",
	"signup.codeHint": "Petiht a envoyé un code à votre adresse. Regardez aussi les indésirables.",
	"signup.resend": "Renvoyer le code",
	"signup.resent": "Un nouveau code est en route.",
	"signup.back": "Retour à la connexion",
	"signup.bad.username": "3 à 32 caractères : lettres minuscules, chiffres, _ et .",
	"signup.bad.email": "Saisissez une adresse e-mail valide.",
	"signup.bad.password": "Choisissez un mot de passe d'au moins 6 caractères.",
	"signup.bad.passwordConfirm": "Les deux mots de passe ne sont pas identiques.",
	"signup.bad.terms": "Acceptez les Conditions et la Politique de confidentialité pour créer un compte.",
	"signup.bad.firstName": "60 caractères au plus.",
	"signup.bad.lastName": "60 caractères au plus.",
	"signup.bad.code": "Saisissez le code de l'e-mail.",
	"err.SIGNUP_REFUSED": "Petiht n'a pas pu créer le compte. Vérifiez le formulaire et réessayez.",
	"err.ACTIVATION_REFUSED": "Ce code ne marche pas. Vérifiez l'e-mail et réessayez.",
	"err.RATE_LIMITED": "Trop d'essais. Attendez une minute et réessayez.",
	"demo.label": "DÉMO",
	"demo.local": "Petiht local",
	"demo.hint": "Connecté à un Petiht sur cet ordinateur, pas à petiht.com.",
	"err.TRY_AGAIN": "Réessayez dans un instant.",
	"register.button": "S'inscrire",
	"register.title": "Rejoindre Petiht",
	"register.lead": "Créez ici votre compte Petiht gratuit, puis faites tout de suite des photos et de courtes vidéos en kreyòl.",
	"register.perk.same": "Un seul compte pour l'app Petiht et Petiht Studio : les mêmes crédits et la même galerie sur le téléphone et l'ordinateur.",
	"register.perk.make": "Restaurez de vieilles photos de famille, faites une vidéo à partir d'une photo, écrivez une télénovela en kreyòl, planifiez une semaine de publications.",
	"register.perk.credits": "La création du compte est gratuite. Chaque création affiche d'abord le prix Petiht, et rien n'est dépensé avant votre confirmation.",
	"register.perk.safe": "Votre mot de passe part une fois chez Petiht et Petiht Studio ne le garde jamais.",
	"register.close": "Fermer la page d'inscription",
	"register.signedOut": "Vous êtes déconnecté de Petiht.",
	"register.or": "ou",
	"register.create": "créer un compte",
	"portal.buyCredits": "Acheter des crédits IA",
	"portal.getPro": "Passer Pro",
	"portal.addMoney": "Ajouter de l'argent",
	"portal.hint": "L'achat se fait sur le site Petiht, connecté avec ce compte. Le paiement reste chez Petiht ; ce que vous achetez apparaît ici.",
	"portal.opened": "Petiht est ouvert dans votre navigateur. Appuyez sur « Continuer en tant que @{name} », puis terminez là-bas. Le paiement reste sur le site de Petiht ; vos crédits se mettent à jour ici à votre retour.",
	"portal.demo": "Petiht de démo : avec votre vrai compte Petiht, ceci ouvre le site Petiht dans votre navigateur. Rien n'a été ouvert.",
	"portal.added": "+{n} crédits ajoutés",
	"portal.proNow": "Vous êtes Pro",
	"portal.proNowPackage": "Vous êtes Pro : {package}",
	"portal.proBadge": "Pro",
	"portal.closeNote": "Fermer ce message",
	"err.TOO_MANY_LINKS": "Trop d'essais. Attendez quelques minutes.",
	"err.PORTAL_LINK_REFUSED": "Petiht a envoyé un lien que cette application n'ouvre pas. Réessayez dans un instant.",
	"err.BROWSER_FAILED": "Votre navigateur n'a pas pu s'ouvrir. Réessayez.",
	"app.subtitleHw": "Invoquez votre créativité. Donnez vie à vos idées les plus folles.",
	"settings.appearance": "Apparence",
	"settings.halloween": "Look Halloween",
	"settings.halloweenHint": "Facultatif : des fantômes, une nuit hantée et des icônes d'Halloween. Désactivé par défaut, avec le look de Petiht.",
	"profile.menu": "Menu du profil",
	"profile.creditsChip": "{n} crédits. Ouvrir le menu du profil",
	"profile.proSr": "Petiht Pro",
	"profile.pro": "Petiht Pro · {package}",
	"profile.proNoName": "Petiht Pro",
	"profile.free": "Forfait gratuit",
	"profile.topup": "Portefeuille · Ajouter de l'argent",
	"profile.managePro": "Gérer Pro"
};
var ht_default = {
	"app.title": "Petiht Studio",
	"app.subtitle": "Fè ide ki pi fou ou yo tounen maji kreyatif.",
	"header.credits": "{n} kredi",
	"header.creditsLabel": "Kredi videyo Petiht: {n}",
	"header.signedInAs": "Ou konekte sou Petiht kòm {name}",
	"header.settings": "Paramèt",
	"setup.needKeys": "Mete kle ak sekrè API Petiht la nan Paramèt pou w kòmanse.",
	"setup.open": "Louvri Paramèt",
	"setup.signIn": "Konekte",
	"bar.label": "Kisa ou vle fè?",
	"bar.picked": "Zouti ki chwazi:",
	"bar.change": "chwazi yon lòt zouti anba a pou w chanje l",
	"bar.none": "Pa gen zouti ki koresponn. Chwazi youn anba a.",
	"bar.examples": "Eseye « repare vye foto granmè m » oswa « yon videyo 10 segonn pou boutik mwen ».",
	"bar.pickTool": "Chwazi yon zouti pou w kòmanse.",
	"tools.label": "Zouti",
	"tool.restore": "Repare",
	"tool.video": "Videyo",
	"tool.telenovela": "Telenovela",
	"tool.skills": "Skills",
	"tool.brandkit": "Kit mak",
	"tool.batch": "Repare plizyè foto",
	make: "Fè l",
	cancel: "Anile",
	yes: "Wi",
	no: "Non",
	loading: "Ap chaje…",
	seconds: "{n} s",
	"panel.close": "Fèmen zouti sa a",
	"drop.hint": "Lage yon foto la a, oswa peze pou w chwazi youn (JPG, PNG, GIF, WebP, 10 Mo pi plis)",
	"drop.count": "{n} foto chwazi",
	"drop.folder": "Chwazi yon dosye antye",
	"counter.words": "{n} / {max} mo",
	"counter.chars": "{n} / {max} karaktè",
	"price.title": "Pri Petiht",
	"price.loading": "N ap mande Petiht pri a…",
	"price.none": "Pri a ap parèt la a lè ou konekte.",
	"price.credits": "{price} kredi",
	"price.batch": "{n} × {price} kredi",
	"price.usdEach": "{usd} $ chak",
	"price.note": "Se Petiht ki fikse pri sa a epi ki retire l. Anyen pa depanse anvan ou konfime.",
	"confirm.title": "Konfime pri a",
	"confirm.ask": "Depanse {price} kredi Petiht?",
	"confirm.askBatch": "Repare {n} foto pou {price} kredi chak?",
	"confirm.yes": "Konfime epi fè l",
	"confirm.starting": "Ap kòmanse…",
	"brand.use": "Ajoute kit mak mwen",
	"brand.empty": "Kit mak ou a vid. Ranpli l nan zouti Kit mak la.",
	"brand.intro": "Sa rete sou òdinatè sa a sèlman. Limen « Ajoute kit mak mwen » nan yon zouti pou foto ak videyo ou yo rete nan stil mak ou.",
	"brand.name": "Non boutik la oswa mak la",
	"brand.slogan": "Eslogan",
	"brand.style": "Stil ou pi renmen",
	"brand.styleHint": "Pa egzanp: klere e ki bay kè kontan, koulè mache ayisyen",
	"brand.colors": "Koulè mak la (5 pi plis)",
	"brand.colorN": "Koulè {n}",
	"brand.noColors": "Pa gen koulè ankò",
	"brand.logo": "Logo",
	"brand.logoAlt": "Logo ou te anrejistre a",
	"brand.preview": "Sa ki ajoute nan demann yo",
	"brand.save": "Anrejistre kit mak la",
	"brand.saved": "Kit mak la anrejistre.",
	"restore.intro": "Bay yon vye foto fanmi lavi ankò: Petiht repare grafouyen, koulè ki pal ak flou, epi li kenbe figi moun nan. Ajoute plizyè foto oswa yon dosye pou repare yo youn apre lòt.",
	"restore.drop": "Foto pou repare",
	"restore.prompt": "Yon lòt bagay? (si ou vle)",
	"restore.placeholder": "Pa egzanp: mete koulè natirèl",
	"restore.needPhoto": "Ajoute yon foto anvan.",
	"restore.tooManyWords": "Pa depase 50 mo, kit mak la ladan l.",
	"restore.batchNote": "{n} foto: Petiht ap repare yo youn apre lòt. Si youn pa mache, lòt yo ap kontinye.",
	"video.intro": "Yon ti videyo an kreyòl ak pawòl ou, ak yon foto si ou vle. Moun ki ladan l pale kreyòl ayisyen.",
	"video.drop": "Foto pou fè bouje (si ou vle)",
	"video.prompt": "Kisa k ap pase nan videyo a?",
	"video.placeholder": "Pa egzanp: boutik mwen Petyonvil nan maten, kliyan ap antre",
	"video.duration": "Longè",
	"video.aspect": "Fòm",
	"video.quality": "Kalite",
	"video.needPrompt": "Dekri videyo a anvan.",
	"video.tooLong": "Demann nan twò long.",
	"aspect.portrait": "Vètikal 9:16",
	"aspect.landscape": "Orizontal 16:9",
	"aspect.square": "Kare 1:1",
	"tn.intro": "Yon seri an kreyòl ak pèsonaj ki anrejistre. Petiht sonje istwa a, epizòd apre epizòd.",
	"tn.series": "Seri",
	"tn.noSeries": "Pa gen seri ankò",
	"tn.newSeries": "Nouvo seri",
	"tn.title": "Tit",
	"tn.setting": "Ki kote ak ki lè sa pase",
	"tn.createSeries": "Kreye seri a",
	"tn.cast": "Pèsonaj yo",
	"tn.noCast": "Ajoute yon pèsonaj anvan premye epizòd la.",
	"tn.addCharacter": "Ajoute yon pèsonaj",
	"tn.characterPhoto": "Foto pèsonaj la",
	"tn.describe": "Dekri foto a (gratis)",
	"tn.describing": "Petiht ap dekri foto a…",
	"tn.name": "Non",
	"tn.nameHint": "Petiht fè yon etikèt avè l, tankou @Grann",
	"tn.description": "Deskripsyon",
	"tn.voice": "Vwa",
	"tn.personality": "Karaktè",
	"tn.saveCharacter": "Anrejistre pèsonaj la",
	"tn.episodes": "Epizòd ({n})",
	"tn.episodeN": "Epizòd {n}",
	"tn.newEpisode": "Kòmanse pwochen epizòd la",
	"tn.idea": "Kisa k ap pase nan epizòd sa a?",
	"tn.ideaHint": "Sèvi ak etikèt pèsonaj ou yo: {tags}",
	"tn.write": "Ekri epizòd la (gratis)",
	"tn.writing": "Petiht ap ekri epizòd la…",
	"tn.scene": "Sèn",
	"tn.lines": "Dyalòg",
	"skills.intro": "Resèt Petiht ki anrejistre, yon sèl klik.",
	"skills.pick": "Skill",
	"skills.none": "Pa gen skill ki disponib sou Petiht kounye a.",
	"skills.missing": "Ranpli: {field}",
	"jobs.title": "Sa k ap fèt kounye a",
	"jobs.batch": "{done} fini, {failed} pa mache, sou {total}",
	"jobs.byAgent": "yon ajan ki lanse l",
	"job.tnWrite": "Ap ekri yon epizòd",
	"job.tnDescribe": "Ap dekri yon foto",
	"state.queued": "Ap tann",
	"state.uploading": "Ap voye foto a bay Petiht",
	"state.checking-price": "Ap verifye pri Petiht la",
	"state.generating": "Petiht ap kòmanse",
	"state.polling": "Petiht ap fè l",
	"state.downloading": "Ap sere yon kopi",
	"state.done": "Fini",
	"state.partly-done": "Yon pati fini",
	"state.failed": "Pa mache",
	"state.unknown": "Gade galri Petiht ou",
	"gallery.title": "Sa ou kreye yo",
	"gallery.filter": "Montre",
	"filter.all": "Tout",
	"filter.photos": "Foto",
	"filter.videos": "Videyo",
	"filter.episodes": "Epizòd",
	"gallery.emptyTitle": "Pa gen anyen la a ankò",
	"gallery.empty": "Ekri sa ou vle fè anlè a, oswa chwazi yon zouti. Foto, videyo ak epizòd ou yo ap parèt la a, sa ki pi nouvo an premye.",
	"gallery.petiht": "Galri Petiht",
	"gallery.local": "Sou òdinatè sa a",
	"gallery.byAgent": "Yon ajan ki fè l",
	"gallery.remoteError": "Nou pa t ka chaje galri Petiht ou: {why}",
	"kind.photo": "Foto",
	"kind.video": "Videyo",
	"kind.episode": "Epizòd",
	"act.download": "Telechaje",
	"act.downloadOf": "Telechaje {title}",
	"act.keep": "Kenbe yon kopi",
	"act.keepOf": "Kenbe yon kopi {title} sou òdinatè sa a",
	"act.kept": "Li sere sou òdinatè sa a.",
	"act.folder": "Louvri dosye a",
	"act.copy": "Kopye lyen an",
	"act.copyOf": "Kopye lyen Petiht {title}",
	"act.copied": "Lyen an kopye.",
	"act.delete": "Efase kopi lokal la",
	"act.deleteOf": "Efase kopi lokal {title}",
	"act.deleteAsk": "Efase kopi ki sou òdinatè sa a?",
	"act.deleted": "Kopi lokal la efase. Li rete sou Petiht.",
	"settings.close": "Fèmen Paramèt",
	"settings.keys": "API Petiht",
	"settings.baseUrl": "Adrès API a",
	"settings.apiKey": "Kle API",
	"settings.apiSecret": "Sekrè API",
	"settings.keyHint": "Ou tape l yon sèl fwa. Li rete sou òdinatè sa a nan yon dosye ki pwoteje, li pap janm parèt ankò.",
	"settings.keySaved": "Li anrejistre e kache. Tape yon lòt sèlman si ou vle ranplase l.",
	"settings.save": "Anrejistre",
	"settings.saved": "Anrejistre.",
	"settings.forget": "Bliye kle yo",
	"settings.forgot": "Kle yo retire sou òdinatè sa a.",
	"settings.account": "Kont Petiht",
	"settings.user": "Non itilizatè oswa imèl",
	"settings.password": "Modpas",
	"settings.passwordHint": "Li ale yon sèl fwa bay Petiht pou w konekte. Petiht Studio pa janm kenbe l.",
	"settings.signIn": "Konekte",
	"settings.signedIn": "Ou konekte.",
	"settings.signOut": "Dekonekte",
	"settings.signedOut": "Ou dekonekte.",
	"settings.code": "Kòd",
	"settings.verify": "Verifye",
	"settings.twoFactorAsk": "Tape kòd Petiht voye ba ou a ({method}).",
	"settings.twoFactorFallback": "Si sa pa mache, konekte ak aplikasyon Petiht la pou w fini koneksyon an de etap la.",
	"settings.language": "Lang",
	"err.ERROR": "Gen yon bagay ki pa mache. Eseye ankò.",
	"err.UNAUTHORIZED": "Kiro Crew pa t siyen demann sa a. Rechaje paj la.",
	"err.TOO_LARGE": "Sa twò lou pou voye.",
	"err.NOT_CONFIGURED": "Mete kle ak sekrè API Petiht la nan Paramèt.",
	"err.NOT_SIGNED_IN": "Ou dekonekte sou Petiht. Konekte nan Paramèt.",
	"err.BAD_API_KEY": "Petiht pa t aksepte kle ak sekrè a. Verifye yo nan Paramèt.",
	"err.BAD_BASE_URL": "Adrès API a dwe an https sou petiht.com.",
	"err.PETIHT_UNREACHABLE": "Nou pa ka jwenn Petiht. Verifye entènèt ou epi eseye ankò.",
	"err.PETIHT_TIMEOUT": "Petiht pa t reponn alè. Eseye ankò nan yon ti moman.",
	"err.NOT_ENOUGH_CREDITS": "Ou pa gen ase kredi Petiht pou sa.",
	"err.PRICE_CHANGED": "Pri Petiht la chanje. Gade nouvo pri a epi konfime ankò. Yo pa t retire anyen.",
	"err.CONFIRM_PRICE_REQUIRED": "Konfime pri Petiht la anvan. Yo pa t retire anyen.",
	"err.VERIFIED_ONLY": "Petiht fè videyo pou manm ki verifye sèlman. Verifye kont ou nan aplikasyon Petiht la.",
	"err.TWO_FACTOR_REQUIRED": "Konekte ankò. Si koneksyon an de etap la toujou pa mache, fini l nan aplikasyon Petiht la.",
	"err.MEDIA_HOST_NOT_ALLOWED": "Rezilta a pa sou yon adrès Petiht, kidonk nou pa t telechaje l. Li toujou nan galri Petiht ou.",
	"err.UNKNOWN": "Petiht pa t reponn apre demann nan te pati, kidonk li ka te kòmanse epi retire kredi. Gade galri Petiht ou anvan ou eseye ankò.",
	"err.STILL_MAKING": "Petiht toujou ap fè l. L ap parèt nan galri Petiht ou lè l pare.",
	"err.GENERATION_FAILED": "Petiht pa t ka fè l. Petiht remèt kredi yo lè yon kreyasyon pa mache.",
	"err.INTERRUPTED": "Petiht Studio te kanpe anvan sa te kòmanse. Yo pa t retire anyen.",
	"err.INTERNAL": "Gen yon bagay ki pa mache nan Petiht Studio. Eseye ankò.",
	"err.BACKEND_UNREACHABLE": "Backend Petiht Studio a pa an mache. Aktive aplikasyon an nan Kiro Crew, epi rechaje.",
	"drop.replace": "Ranplase",
	"drop.remove": "Retire",
	"drop.replaceOf": "Ranplase {name}",
	"drop.removeOf": "Retire {name}",
	"drop.addMore": "Ajoute plis",
	"drop.removeAll": "Retire tout",
	"drop.previewOf": "Apèsi {name}",
	"gallery.noPoster": "Pa gen imaj ankò. Louvri l pou w jwe l.",
	"gallery.previewError": "Apèsi a pa disponib.",
	"gallery.retry": "Eseye ankò",
	"gallery.retryOf": "Chaje apèsi {title} ankò",
	"gallery.openOf": "Louvri {title} an gran",
	"gallery.playOf": "Jwe {title}",
	"preview.close": "Fèmen apèsi a",
	"preview.closeShort": "Fèmen",
	"preview.fetching": "N ap chèche l sou Petiht…",
	"drop.view": "Gade pi gwo",
	"drop.viewOf": "Gade {name} pi gwo",
	"preview.prev": "Anvan",
	"preview.next": "Apre",
	"video.mode": "Ki kalite videyo",
	"video.quickTab": "Videyo rapid",
	"story.tab": "Videyo istwa",
	"story.pro": "Petiht Pro",
	"story.intro": "Yon foto vin yon ti istwa an kreyòl: Petiht dekri sèn nan ak moun yo, ou di sa chak moun di.",
	"story.step1": "Foto ou",
	"story.drop": "Foto ak moun ki nan istwa ou",
	"story.analyzing": "Petiht ap gade foto a…",
	"story.analyzed": "Petiht jwenn {n} moun. Tcheke sa li ekri anba a.",
	"story.retry": "Eseye ankò",
	"story.step2": "Sèn ak kote",
	"story.scene": "Sèn",
	"story.sceneHint": "Petiht ekri l apati foto ou. Chanje l si ou vle.",
	"story.environment": "Kote ak limyè",
	"story.step3": "Moun ({n} sou {max})",
	"story.addPerson": "Ajoute yon moun",
	"story.castEmpty": "Mete yon foto anvan: Petiht ap lis moun li wè yo.",
	"story.removePerson": "Retire Moun {n}",
	"story.who": "Ki moun li ye?",
	"story.silent": "Moun sa a pa pale",
	"story.says": "Sa li di",
	"story.saysHint": "An kreyòl, kout: kèk segonn pawòl.",
	"story.step4": "Sa k ap pase",
	"story.insertTag": "Mete tag yon moun",
	"story.actionsHint": "Pa egzanp: @Person1 mache al jwenn @Person2 epi li ba l yon panye mango.",
	"story.step5": "Longè, fòm, kalite",
	"story.needPhoto": "Mete yon foto anvan.",
	"story.needAnalysis": "Petiht poko li foto a. Eseye ankò.",
	"story.needPerson": "Ajoute omwen yon moun.",
	"story.needDescription": "Dekri Moun {n}.",
	"story.needSpeech": "Ekri sa Moun {n} di, oswa make li pa pale.",
	"story.needActions": "Ekri sa k ap pase nan videyo a.",
	"story.badTag": "{tag} pa nan lis moun yo.",
	"err.PRO_REQUIRED": "Videyo istwa se pou manm Petiht Pro.",
	"tn.back": "Retounen",
	"tn.noSeriesHint": "Kreye yon seri, ajoute moun ladan l, epi fè premye epizòd la.",
	"tn.settingHint": "Pa egzanp: yon lakou fanmi Jacmel, jodi a",
	"tn.saving": "N ap anrejistre…",
	"tn.counts": "{c} pèsonaj · {e} epizòd",
	"tn.edit": "Modifye",
	"tn.delete": "Efase",
	"tn.save": "Anrejistre",
	"tn.deleteSeriesAsk": "Efase seri {title} la ak epizòd li yo sou Petiht?",
	"tn.deleteCharacterAsk": "Efase {name} nan seri sa a?",
	"tn.castN": "Pèsonaj ({n})",
	"tn.editCharacterOf": "Modifye {name}",
	"tn.noEpisodes": "Poko gen epizòd.",
	"tn.watch": "Gade",
	"tn.watchOf": "Gade epizòd {n}",
	"tn.open": "Louvri",
	"tn.openOf": "Louvri epizòd {n}",
	"tn.status.draft": "Bouyon",
	"tn.status.written": "Ekri, pare pou fè",
	"tn.status.generating": "Petiht ap fè l",
	"tn.status.done": "Pare pou gade",
	"tn.status.failed": "Li pa mache: louvri l pou eseye ankò",
	"tn.photoKeep": "Foto kounye a. Mete yon lòt pou ranplase l.",
	"tn.photoReplace": "Nouvo foto (si ou vle)",
	"tn.aboutCharacter": "Sou pèsonaj sa a",
	"tn.voiceHint": "Pa egzanp: vwa fon, cho, pale dousman",
	"tn.characterNeeds": "Fòk gen yon foto, yon non ak yon deskripsyon.",
	"tn.rewrite": "Ekri l ankò (gratis)",
	"tn.script": "Senaryo",
	"tn.speaker": "Ki moun ki pale nan liy {n}",
	"tn.lineN": "Liy {n}",
	"tn.removeLine": "Retire liy {n}",
	"tn.addLine": "Ajoute yon liy",
	"tn.wordsUsed": "{n} sou {max} mo pou {s} s",
	"tn.makeIt": "Fè epizòd la",
	"tn.needScene": "Ekri sèn nan anvan.",
	"tn.badLine": "Liy {n} bezwen yon moun nan pèsonaj yo ak pawòl.",
	"tn.tooManyWords": "Twòp mo pou longè sa a: pa depase {max}.",
	"gallery.count": "{n} atik",
	"gallery.byKind": "Foto {p} · Videyo {v} · Epizòd {e}",
	"tool.plan": "Plan",
	"total.title": "Total Petiht",
	"total.label": "Total pri Petiht pou {n} bagay",
	"total.makeAll": "Fè tout",
	"total.ask": "Depanse {price} kredi pou {n} bagay?",
	"plan.intro": "Fè plan yon semèn piblikasyon pou boutik ou oswa paj ou. Petiht Studio ekri chak bagay; ou chanje yo, ou wè pri Petiht pou chak ak total la, epi ou konfime yon sèl fwa.",
	"plan.request": "Kisa semèn nan dwe genyen?",
	"plan.requestHint": "Pa egzanp: 3 foto ak 2 ti videyo pou Boutik Lakay",
	"plan.placeholder": "3 foto ak 2 ti videyo pou Boutik Lakay",
	"plan.planIt": "Fè plan an (gratis)",
	"plan.withAgent": "Fè plan ak ajan Content Crew la",
	"plan.saved": "Plan ou yo",
	"plan.pick": "Louvri yon plan…",
	"plan.started": "Petiht ap fè yo. Chak sa ki fini vin yon bouyon anba a.",
	"plan.making": "Petiht ap fè plan sa a.",
	"plan.allDone": "Chak bagay nan plan sa a fèt oswa kanpe.",
	"plan.planned": "Nan plan",
	"plan.prompt": "Sa Petiht ap fè",
	"plan.captionHt": "Tèks an kreyòl",
	"plan.caption": "Tèks nan lang ou",
	"plan.day": "Jou",
	"plan.removeOf": "Retire bagay {n}",
	"day.mon": "lendi",
	"day.tue": "madi",
	"day.wed": "mèkredi",
	"day.thu": "jedi",
	"day.fri": "vandredi",
	"day.sat": "samdi",
	"day.sun": "dimanch",
	"drafts.title": "Bouyon piblikasyon ({n} pou pibliye)",
	"drafts.draft": "Bouyon",
	"drafts.posting": "N ap pibliye…",
	"drafts.posted": "Pibliye sou Petiht",
	"drafts.failed": "Pa pibliye",
	"drafts.check": "Gade pwofil Petiht ou",
	"drafts.noCaption": "Pa gen tèks",
	"drafts.open": "Louvri sou Petiht",
	"drafts.previewOf": "Gade epi pibliye {title}",
	"drafts.preview": "Gade epi pibliye",
	"drafts.delete": "Efase bouyon an",
	"post.title": "Gade l anvan ou pibliye",
	"post.caption": "Tèks",
	"post.privacy": "Vizibilite: piblik sou Petiht (Petiht pibliye kreyasyon IA an piblik).",
	"post.saveCaption": "Anrejistre tèks la",
	"post.post": "Pibliye sou Petiht",
	"post.done": "Li pibliye sou fil Petiht ou.",
	"post.saveFirst": "Anrejistre tèks la anvan, pou ou pibliye sa ou wè a.",
	"err.CONFIRM_TOTAL_REQUIRED": "Konfime total la anvan. Anyen pa t kòmanse.",
	"err.NOT_PREVIEWED": "Gade apèsi a anvan, epi peze Pibliye.",
	"err.CONFIRM_POST_REQUIRED": "Peze Pibliye pou mete l sou fil Petiht ou.",
	"err.ALREADY_POSTED": "Sa deja sou fil Petiht ou.",
	"err.CHECK_PETIHT": "Petiht ka deja pibliye l. Gade pwofil Petiht ou anvan ou pibliye ankò.",
	"err.NOT_POSTABLE": "Sa sou òdinatè sa a sèlman, kidonk Petiht pa ka pibliye l.",
	"err.BUSY": "Petiht Studio okipe ak sa. Eseye ankò nan yon ti moman.",
	"tool.schedules": "Pwogram",
	"sched.intro": "Fè yon foto oswa yon videyo chak fwa, pa egzanp chak lendi a 8è. Orè Kiro Crew la tcheke chak 15 minit pandan Kiro Crew ap mache. Pri Petiht la li anvan chak fwa; si li depase limit ou yo, li pa fèt epi ou pa depanse anyen.",
	"sched.add": "Nouvo pwogram",
	"sched.name": "Non",
	"sched.namePh": "Pwomo lendi",
	"sched.kind": "Kisa pou fè",
	"sched.prompt": "Sa Petiht fè chak fwa",
	"sched.promptHint": "{brand} vin non Kit mak ou, {date} jou a.",
	"sched.useBrand": "Sèvi ak Kit mak mwen",
	"sched.captionHt": "Lejann an kreyòl",
	"sched.caption": "Lejann nan lang ou",
	"sched.days": "Jou",
	"sched.time": "Lè",
	"sched.timeHint": "Zòn lè ou: {tz}",
	"sched.capRun": "Limit pri pa fwa (kredi)",
	"sched.capWeek": "Limit pri pa semèn (kredi)",
	"sched.capHint": "Si pri Petiht la depase yon limit, li pa fèt epi ou pa depanse anyen. Ou resevwa yon nòt.",
	"sched.capRunLow": "Limit pa fwa a pi ba pase pri Petiht la ki se {price} kredi, kidonk chak fwa t ap kanpe.",
	"sched.capWeekLow": "Limit pa semèn nan pi ba pase limit pa fwa a.",
	"sched.autoPost": "Poste sou Petiht pou kont li",
	"sched.autoPostHint": "Fèmen: chak fwa li fè yon bouyon ou gade epi ou poste. Louvri: chak fwa ki rete anba limit pa fwa a ap poste piblikman sou fil Petiht ou san li pa mande w.",
	"sched.save": "Anrejistre pwogram nan",
	"sched.ask": "Jodi a pri Petiht la se {price} kredi pa fwa. Li kanpe san depanse anyen si li depase {capRun} pa fwa oswa {capWeek} pa semèn. Anrejistre pwogram sa a?",
	"sched.yesSave": "Wi, anrejistre l",
	"sched.saved": "Pwogram nan anrejistre.",
	"sched.none": "Poko gen pwogram.",
	"sched.every": "Chak {days} a {time}",
	"sched.active": "Aktif",
	"sched.paused": "Kanpe",
	"sched.next": "Pwochen fwa: {when}",
	"sched.nextNone": "Pwochen fwa: okenn pandan li kanpe",
	"sched.last": "Dènye fwa ({when}): {state}",
	"sched.lastNone": "Poko fèt",
	"sched.spent": "Kredi semèn sa a: {spent} sou {cap}",
	"sched.caps": "Limit: {run} pa fwa, {week} pa semèn",
	"sched.autoOn": "Poste pou kont li",
	"sched.autoOff": "Fè bouyon ou poste",
	"sched.pause": "Kanpe",
	"sched.resume": "Relanse",
	"sched.pauseOf": "Kanpe {name}",
	"sched.resumeOf": "Relanse {name}",
	"sched.runNow": "Fè l kounye a",
	"sched.runOf": "Fè {name} kounye a",
	"sched.runAsk": "Depanse {price} kredi pou fè {name} kounye a?",
	"sched.runStarted": "Li kòmanse. Ou resevwa yon nòt lè li fini.",
	"sched.delete": "Efase",
	"sched.deleteOf": "Efase {name}",
	"sched.deleteAsk": "Efase {name}? Sa k ap fèt deja ap fini kanmenm nan galri ou.",
	"sched.yesDelete": "Wi, efase",
	"sched.check": "Dènye fwa orè Kiro Crew la tcheke pwogram ou yo: {when}",
	"sched.checkNever": "Orè Kiro Crew la poko tcheke pwogram ou yo.",
	"sched.checkStale": "Si sa rete konsa, asire w Petiht Studio louvri nan Kiro Crew. Nan yon tèminal, kirocrew cron list montre travay petiht-drops la.",
	"run.starting": "Ap kòmanse",
	"run.capped": "Yon limit kanpe l, ou pa depanse anyen",
	"run.missed": "Li pa t fèt, ou pa depanse anyen",
	"run.failed": "Li pa fèt",
	"run.making": "Ap fèt",
	"run.drafted": "Bouyon pare pou poste",
	"run.posting": "Ap poste",
	"run.posted": "Poste sou Petiht",
	"run.post-failed": "Li fèt, li pa poste",
	"run.unknown": "Gade galri Petiht ou",
	"err.CAP_TOO_LOW": "Yon limit twò ba pou pri Petiht la.",
	"err.OVER_CAP": "Pri Petiht la depase limit pwogram sa a, kidonk anyen pa fèt. Monte limit lan pou fè l.",
	"err.SCHEDULE_LIMIT": "Petiht Studio kenbe jiska 20 pwogram. Efase youn anvan.",
	"sched.spentLabel": "total pri Petiht pou sa ki fèt semèn sa a",
	"tool.archive": "Achiv fanmi",
	"arch.intro": "Restore yon dosye tout antye ak vye foto fanmi. Ou wè konbyen foto ki genyen ak total la anvan; ou pa depanse anyen anvan ou konfime l yon sèl fwa. Petiht Studio restore yo youn apre lòt epi li kontinye apre li rekòmanse.",
	"arch.choose": "Chwazi yon dosye foto",
	"arch.drop": "Lage yon dosye vye foto la a, oswa chwazi youn",
	"arch.found": "{n} foto nan {name}",
	"arch.skipped": "{n} fichye rete deyò: se pa yon foto JPG, PNG oswa WebP, li depase 10 MB, oswa li pase limit 100 foto a.",
	"arch.groupBy": "Albòm",
	"arch.byFolder": "Pa dosye",
	"arch.byYear": "Pa ane",
	"arch.adding": "Ap ajoute {done} sou {total}…",
	"arch.add": "Ajoute yo (gratis)",
	"arch.noneAdded": "Pa t ka ajoute okenn foto.",
	"arch.someSkipped": "{n} fichye rete deyò.",
	"arch.saved": "Achiv ki anrejistre",
	"arch.pick": "Chwazi yon achiv",
	"arch.status.new": "Pare. Ou pa depanse anyen anvan ou konfime total la.",
	"arch.status.running": "Petiht ap restore foto yo, youn apre lòt.",
	"arch.status.stopping": "Li pral kanpe apre foto k ap fèt la…",
	"arch.status.stopped": "Li kanpe.",
	"arch.status.price-changed": "Li kanpe: pri Petiht la chanje. Konfime nouvo total la pou kontinye.",
	"arch.status.done": "Tout foto yo restore.",
	"arch.status.partly-done": "Li fini. Gen kèk foto ki pa t restore.",
	"arch.progress": "Kote restorasyon an rive",
	"arch.counts": "{done} restore · {failed} pa restore · {left} ki rete · {total} foto",
	"arch.unknown": "{n} foto: Petiht pa t reponn apre demann lan te pati. Gade galri Petiht ou; Petiht Studio pa janm voye yo ankò pou kont li.",
	"arch.stop": "Kanpe",
	"arch.totalLabel": "{n} × pri Petiht pou yon restorasyon ({price} kredi)",
	"arch.ask": "Restore {n} foto pou {price} kredi?",
	"arch.continue": "Kontinye",
	"arch.restoreAll": "Restore tout",
	"arch.retryN": "Eseye {n} foto ki pa restore yo ankò",
	"arch.noDate": "Dat pa konnen",
	"arch.chosen": "{n} foto chwazi",
	"arch.delete": "Retire achiv sa a (foto ki restore yo rete nan galri ou)",
	"arch.item.waiting": "Ap tann",
	"arch.item.working": "Ap restore",
	"arch.item.done": "Restore",
	"arch.item.failed": "Pa restore",
	"arch.item.unknown": "Gade galri Petiht ou",
	"arch.openOf": "Konpare {name} anvan ak apre",
	"arch.chooseOf": "Chwazi {name}",
	"arch.picked": "Chwazi",
	"arch.pickOne": "Chwazi l",
	"arch.afterOf": "{name}, restore",
	"arch.beforeOf": "{name}, anvan",
	"arch.before": "Anvan",
	"arch.after": "Apre",
	"arch.slider": "Anvan ak apre",
	"arch.sliderValue": "{n}% anvan",
	"arch.memory": "Videyo souvni fanmi",
	"arch.memoryHint": "Yon ti videyo ki fèt ak foto ou chwazi yo (1 a 5). Li gen pwòp pri pa l.",
	"arch.memoryMax": "Chwazi 5 foto pou pi plis pou videyo a.",
	"arch.memoryMake": "Fè videyo a",
	"arch.memoryStarted": "Petiht ap fè videyo a. L ap parèt nan galri ou lè li pare.",
	"arch.share": "Paj pou pataje",
	"arch.shareHint": "Yon paj ak sèlman foto ou chwazi yo, yon tit ak lejann ou yo. Pa gen lyen Petiht ni enfòmasyon kont ou.",
	"arch.shareTitle": "Tit",
	"arch.shareIntro": "Kèk mo (si ou vle)",
	"arch.captionOf": "Lejann pou {name}",
	"arch.savedArtifact": "Li anrejistre nan Artifacts Kiro Crew kòm \"{name}\". Ou ka telechaje paj la tou pou voye l.",
	"arch.savedFile": "Paj la pare. Telechaje l epi voye l bay fanmi ou.",
	"arch.shareSave": "Anrejistre paj pou pataje a",
	"arch.sharing": "Ap anrejistre…",
	"arch.download": "Telechaje paj la",
	"arch.tooLarge": "Paj la t ap depase 20 MB. Chwazi mwens foto.",
	"tool.room": "Sal ekriven",
	"room.intro": "Prepare yon sezon telenovela kreyòl tout antye pou youn nan seri Petiht ou yo: bib seri a, 10 epizòd ak yon ark, yon verifikasyon kontinwite, ak ekriti gratis ak Petiht. Ajan Kiro Crew yo (ekriven, reyalizatè, antrenè kreyòl) ka travay sou li avè w nan chat la. Fè videyo yo koute kredi: yon total, yon wi.",
	"room.saved": "Sal ki anrejistre",
	"room.pick": "Chwazi yon sal",
	"room.writtenN": "{n} ekri",
	"room.new": "Nouvo sezon",
	"room.noSeries": "Fè yon seri ak pèsonaj li yo nan Telenovela anvan.",
	"room.series": "Seri",
	"room.pickSeries": "Chwazi yon seri",
	"room.castN": "{n} pèsonaj",
	"room.resolution": "Kalite videyo",
	"room.create": "Louvri sal la (gratis)",
	"room.other": "Yon lòt sal",
	"room.agent.petiht-writer": "Planifye ak ekriven an",
	"room.agent.petiht-director": "Sèn ak reyalizatè a",
	"room.agent.petiht-kreyol-coach": "Dyalòg ak antrenè kreyòl la",
	"room.agentsHint": "Chak bouton louvri yon chat Kiro Crew ak ajan sa a pou sal sa a. Yo chanje bib la ak epizòd yo isit la; yo pa janm lanse yon videyo ki koute kredi.",
	"room.chatMessage": "Sal ekriven {id} pou telenovela \"{title}\". Li l ak petiht_room_get epi ede m ak sezon sa a.",
	"room.bibleSaved": "Bib la anrejistre.",
	"room.episodes": "Epizòd yo",
	"room.check": "Verifye kontinwite",
	"room.writeAll": "Ekri tout (gratis)",
	"room.noIssues": "Pa gen pwoblèm kontinwite.",
	"room.issuesN": "{n} bagay pou korije",
	"room.issue.NOT_IN_PETIHT_CAST": "{tag} nan bib la men li pa nan pèsonaj Petiht yo. Ajoute l nan Telenovela anvan.",
	"room.issue.NO_TAG": "Epizòd {n}: make omwen yon pèsonaj, tankou @Non.",
	"room.issue.UNKNOWN_TAG": "Epizòd {n}: {tag} pa nan bib la.",
	"room.issue.AFTER_LAST_EPISODE": "Epizòd {n}: {tag} deja kite istwa a.",
	"room.issue.TOO_MANY_CAST": "Epizòd {n}: plis pase 4 pèsonaj; Petiht pran 4 pou pi plis.",
	"room.issue.SPEAKER_NOT_IN_EPISODE": "Epizòd {n}: {tag} pale men li pa nan epizòd sa a.",
	"room.issue.OVER_WORD_BUDGET": "Epizòd {n}: {words} mo pale; longè sa a pran {max} pou pi plis.",
	"room.issue.SAME_TITLE": "Epizòd {n} gen menm tit ak yon epizòd anvan.",
	"room.issue.NEVER_APPEARS": "{tag} pa janm parèt nan sezon an.",
	"room.season": "Fè sezon an",
	"room.status.idle": "Poko kòmanse. Ou pa depanse anyen anvan ou konfime total la.",
	"room.status.running": "Petiht ap fè epizòd yo, youn apre lòt.",
	"room.status.stopped": "Li kanpe.",
	"room.status.price-changed": "Li kanpe: pri Petiht la chanje. Konfime nouvo total la pou kontinye.",
	"room.status.done": "Tout epizòd ki ekri yo fèt.",
	"room.status.partly-done": "Li fini. Gen kèk epizòd ki pa t fèt.",
	"room.totalLabel": "{n} × pri Petiht pou yon epizòd {d} s {res} ({price} kredi)",
	"room.ask": "Fè {n} epizòd pou {price} kredi?",
	"room.make": "Fè sezon an",
	"room.writeFirst": "Ekri epizòd yo anvan (gratis), apre sa fè sezon an.",
	"room.bible": "Bib seri a",
	"room.logline": "Rezime nan yon fraz",
	"room.setting": "Kote ak lè",
	"room.rules": "Règ yo",
	"room.rulesHint": "Youn pa liy, pa egzanp: @Grann pa janm kite Jakmel.",
	"room.cast": "Pèsonaj yo",
	"room.voiceOf": "Vwa {tag}",
	"room.personalityOf": "Karaktè {tag}",
	"room.saveBible": "Anrejistre bib la",
	"room.epN": "Epizòd {n}",
	"room.ep.outline": "Plan",
	"room.ep.writing": "Ap ekri…",
	"room.ep.written": "Ekri",
	"room.ep.queued": "Ap tann pou l fèt",
	"room.ep.making": "Ap fèt",
	"room.ep.done": "Fèt",
	"room.ep.failed": "Pa fèt",
	"room.ep.unknown": "Gade galri Petiht ou",
	"room.title": "Tit",
	"room.arc": "Ark",
	"room.idea": "Sa k pase",
	"room.ideaHint": "An kreyòl, ak @Tag 1 a 4 pèsonaj.",
	"room.words": "{n} sou {max} mo pale",
	"room.writeOf": "Ekri epizòd {n} (gratis)",
	"room.rewrite": "Ekri l ankò (gratis)",
	"room.write": "Ekri (gratis)",
	"room.page": "Paj sezon an",
	"room.pageHint": "Yon paj ak sèlman pati ou chwazi yo. Pa gen lyen Petiht, pa gen foto, pa gen enfòmasyon kont ou.",
	"room.part.bible": "Bib la",
	"room.part.outlines": "Plan epizòd yo",
	"room.part.scripts": "Script yo (sèn ak dyalòg)",
	"room.pageFile": "Paj la pare. Telechaje l pou pataje l.",
	"room.pageSave": "Anrejistre paj sezon an",
	"settings.accountHint": "Konekte ak menm non itilizatè ak modpas ou genyen nan aplikasyon Petiht la. Pa bezwen kle.",
	"settings.advanced": "Avanse: konekte ak yon kle API",
	"settings.advancedHint": "Se pou devlopè Petiht sèlman. Tout lòt moun konekte ak kont Petiht yo anlè a.",
	"settings.useAccount": "Sèvi ak kont Petiht mwen pito (rekòmande)",
	"bar.placeholderHw": "Kisa ou vle rele aswè a?",
	"jobs.titleHw": "Chanm Envokasyon an",
	"drafts.titleHw": "Kòf Ante a ({n} pou poste)",
	"drafts.viewAll": "Wè tout ({n})",
	"drafts.fewer": "Wè mwens",
	"hw.tombstone": "Kreye pi lwen pase òdinè",
	"signup.noAccount": "Ou nouvo sou Petiht?",
	"signup.link": "Kreye yon kont Petiht",
	"signup.title": "Kreye yon kont Petiht",
	"signup.intro": "Yon sèl kont pou app Petiht la ak Petiht Studio. Kreye l gratis; kredi yo achte sou Petiht.",
	"signup.username": "Non itilizatè",
	"signup.usernameHint": "3 a 32 karaktè: lèt miniskil, chif, _ ak .",
	"signup.email": "Imèl",
	"signup.passwordHint": "Omwen 6 karaktè. Li ale yon sèl fwa bay Petiht; Petiht Studio pa janm kenbe l.",
	"signup.passwordConfirm": "Konfime modpas la",
	"signup.firstName": "Prenon (si ou vle)",
	"signup.lastName": "Non fanmi (si ou vle)",
	"signup.agree1": "Mwen dakò ak",
	"signup.terms": "Kondisyon yo",
	"signup.and": "ak",
	"signup.privacy": "Règ vi prive Petiht",
	"signup.create": "Kreye kont mwen",
	"signup.creating": "Ap kreye kont ou…",
	"signup.haveAccount": "Ou gen yon kont deja?",
	"signup.welcome": "Byenvini sou Petiht, @{name}! Kredi ou yo nan ba anwo a.",
	"signup.activateTitle": "Antre kòd nou voye nan imèl ou",
	"signup.code": "Kòd ki nan imèl la",
	"signup.codeHint": "Petiht voye yon kòd nan imèl ou bay la. Gade nan spam yo tou.",
	"signup.resend": "Voye kòd la ankò",
	"signup.resent": "Yon nouvo kòd ap vini.",
	"signup.back": "Tounen nan koneksyon",
	"signup.bad.username": "3 a 32 karaktè: lèt miniskil, chif, _ ak .",
	"signup.bad.email": "Antre yon bon adrès imèl.",
	"signup.bad.password": "Chwazi yon modpas ki gen omwen 6 karaktè.",
	"signup.bad.passwordConfirm": "De modpas yo pa menm.",
	"signup.bad.terms": "Dakò ak Kondisyon yo ak Règ vi prive a pou kreye yon kont.",
	"signup.bad.firstName": "60 karaktè pou pi plis.",
	"signup.bad.lastName": "60 karaktè pou pi plis.",
	"signup.bad.code": "Antre kòd ki nan imèl la.",
	"err.SIGNUP_REFUSED": "Petiht pa t ka kreye kont lan. Tcheke fòm nan epi eseye ankò.",
	"err.ACTIVATION_REFUSED": "Kòd sa a pa mache. Tcheke imèl la epi eseye ankò.",
	"err.RATE_LIMITED": "Twòp esè. Tann yon minit epi eseye ankò.",
	"demo.label": "DEMO",
	"demo.local": "Petiht lokal",
	"demo.hint": "Konekte ak yon Petiht sou òdinatè sa a, pa petiht.com.",
	"err.TRY_AGAIN": "Eseye ankò nan yon ti moman.",
	"register.button": "Enskri",
	"register.title": "Vin sou Petiht",
	"register.lead": "Kreye kont Petiht ou gratis isit la, epi kòmanse fè foto ak ti videyo an kreyòl touswit.",
	"register.perk.same": "Yon sèl kont pou app Petiht la ak Petiht Studio: menm kredi yo ak menm galri a sou telefòn ou ak sou òdinatè ou.",
	"register.perk.make": "Restore vye foto fanmi, fè yon videyo ak yon foto, ekri yon telenovela kreyòl, planifye yon semèn piblikasyon.",
	"register.perk.credits": "Kreye kont lan gratis. Chak kreyasyon montre pri Petiht la anvan, epi ou pa depanse anyen anvan ou konfime.",
	"register.perk.safe": "Modpas ou ale yon sèl fwa bay Petiht epi Petiht Studio pa janm kenbe l.",
	"register.close": "Fèmen paj enskripsyon an",
	"register.signedOut": "Ou dekonekte sou Petiht.",
	"register.or": "oswa",
	"register.create": "kreye yon kont",
	"portal.buyCredits": "Achte kredi IA",
	"portal.getPro": "Pran Pro",
	"portal.addMoney": "Mete lajan",
	"portal.hint": "Ou achte sou sit Petiht la, konekte ak kont sa a. Peman an rete kay Petiht; sa ou achte parèt isit la.",
	"portal.opened": "Petiht louvri nan navigatè w. Peze « Kontinye kòm @{name} », epi fini la. Peman an rete sou sit Petiht la; kredi w ap mete ajou isit la lè ou tounen.",
	"portal.demo": "Petiht demo: ak vrè kont Petiht ou, sa a louvri sit Petiht la nan navigatè w. Anyen pa t louvri.",
	"portal.added": "+{n} kredi ajoute",
	"portal.proNow": "Ou se Pro kounye a",
	"portal.proNowPackage": "Ou se Pro kounye a: {package}",
	"portal.proBadge": "Pro",
	"portal.closeNote": "Fèmen mesaj sa a",
	"err.TOO_MANY_LINKS": "Twòp esè. Tann kèk minit.",
	"err.PORTAL_LINK_REFUSED": "Petiht voye yon lyen aplikasyon sa a pa louvri. Eseye ankò nan yon ti moman.",
	"err.BROWSER_FAILED": "Navigatè w la pa t ka louvri. Eseye ankò.",
	"app.subtitleHw": "Rele kreyativite ou. Bay ide ki pi fou ou yo lavi.",
	"settings.appearance": "Aparans",
	"settings.halloween": "Stil Halloween",
	"settings.halloweenHint": "Si ou vle: fantòm, yon nwit ante ak ikòn Halloween. Fèmen pa defo, ak pwòp stil Petiht la.",
	"profile.menu": "Meni pwofil",
	"profile.creditsChip": "{n} kredi. Louvri meni pwofil la",
	"profile.proSr": "Petiht Pro",
	"profile.pro": "Petiht Pro · {package}",
	"profile.proNoName": "Petiht Pro",
	"profile.free": "Plan gratis",
	"profile.topup": "Bous · Mete lajan",
	"profile.managePro": "Jere Pro"
};
// src/i18n.ts
/**
* Three catalogs with the same keys (checked by tests/test_ui_source.py). English is the
* source and the default. Kreyòl and French were written during this build and are
* marked in the README as waiting for a native speaker's review.
* `{name}` placeholders are filled by `t(key, {name: value})`.
*/
var LANGS = [
	"en",
	"ht",
	"fr"
];
var LANG_NAMES = {
	en: "English",
	ht: "Kreyòl",
	fr: "Français"
};
var CATALOGS = {
	en: en_default,
	ht: ht_default,
	fr: fr_default
};
function translator(lang) {
	const cat = CATALOGS[lang] ?? en_default;
	return (key, vars) => {
		let s = cat[key] ?? en_default[key] ?? key;
		if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
		return s;
	};
}
/** A plain-words message for an error code, or the backend's own text (Petiht's words). */
function errorText(t, code, message) {
	const key = `err.${code}`;
	if (key in en_default) return t(key);
	return message || t("err.ERROR");
}
// src/theme.ts
/**
* "B · Gallery with one command bar" colors. Haiti palette only (checked by
* tests/test_ui_source.py and in the browser by test/layout.test.mjs).
* Contrast (WCAG, measured by the layout test in the browser):
*   text     #F2F4F7 on panel #171B21   ~15.8:1
*   muted    #B9C0CA on panel #171B21   ~9.6:1
*   Make     #FFFFFF on red  #D21034    ~5.6:1
*   badge    #1A1300 on yellow #F5C518  ~11.6:1
*   light    #121826 on #F4F6FB         ~16:1, blue #00209F on #F4F6FB ~11.9:1
*/
/** Petiht's own look ("B · Gallery with one command bar"), the default. */
var EVERYDAY = {
	page: "#0F1216",
	panel: "#171B21",
	panel2: "#1E232B",
	border: "#2C333D",
	text: "#F2F4F7",
	muted: "#B9C0CA",
	yellow: "#F5C518",
	onYellow: "#1A1300",
	red: "#D21034",
	onRed: "#FFFFFF",
	light: "#F4F6FB",
	onLight: "#121826",
	blue: "#00209F",
	ok: "#8FE3A1",
	/** The panels' frame and the Halloween glow (everyday: the plain border). */
	frame: "#2C333D",
	ember: "#F5C518"
};
/**
* Haunted night (the owner's mockup, 4 Dec 2026): warm near-black, ember-orange frames,
* candle gold, parchment for the light cards. Contrast (measured by the layout test):
*   text #F7EEE3 on panel ~16:1, muted #D2C1AC ~10:1, parchment text #1F140B on #F6ECD9 ~16:1.
*/
var HAUNTED = {
	...EVERYDAY,
	page: "#0B0806",
	panel: "rgba(17, 11, 8, 0.9)",
	panel2: "#1F150E",
	border: "#4A3220",
	text: "#F7EEE3",
	muted: "#D2C1AC",
	light: "#F6ECD9",
	onLight: "#1F140B",
	ok: "#A6E35F",
	frame: "rgba(255, 138, 31, 0.55)",
	ember: "#FF9A2E"
};
/**
* The palette in use. Petiht's own look unless the user turned the Halloween look on in
* Settings → Appearance (spec halloween-theme HW12-HW15). StudioPage calls setLook() before its
* children render, so every `C.x` read while rendering gets the chosen look.
*/
var C = EVERYDAY;
function setLook(halloween) {
	C = halloween ? HAUNTED : EVERYDAY;
}
/** True while the Halloween look is on (Settings → Appearance; off by default). */
var LookContext = createContext(false);
function useHalloween() {
	return useContext(LookContext);
}
/** Our own class names, so hover and focus states work without the dashboard's CSS. Petiht's own look. */
var baseSheet = () => `
.ps-root, .ps-root * { box-sizing: border-box; }
.ps-root { position: relative; color: ${C.text}; background: ${C.page}; font: 14px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
.ps-root button, .ps-root input, .ps-root textarea, .ps-root select { font: inherit; }
.ps-root :focus { outline: none; }
.ps-root :focus-visible { outline: 3px solid ${C.yellow}; outline-offset: 2px; }
.ps-root section[tabindex="-1"]:focus-visible { outline: none; }
.ps-root .ps-on-light :focus-visible, .ps-root .ps-on-light:focus-visible { outline-color: ${C.blue}; }
.ps-root input::placeholder, .ps-root textarea::placeholder { color: #9AA3AF; opacity: 1; }
.ps-btn { min-height: 40px; padding: 8px 14px; border-radius: 8px; border: 1px solid ${C.border}; background: ${C.panel2}; color: ${C.text}; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; }
.ps-btn:hover:not(:disabled) { border-color: ${C.yellow}; }
.ps-btn:disabled { opacity: .55; cursor: not-allowed; }
.ps-make { background: ${C.red}; border-color: ${C.red}; color: ${C.onRed}; font-weight: 700; }
.ps-make:hover:not(:disabled) { border-color: ${C.onRed}; }
.ps-chip { min-height: 40px; padding: 6px 14px; border-radius: 999px; border: 1px solid ${C.border}; background: ${C.panel2}; color: ${C.text}; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; }
.ps-chip:hover { border-color: ${C.yellow}; }
.ps-chip[aria-checked="true"] { background: ${C.yellow}; color: ${C.onYellow}; border-color: ${C.yellow}; font-weight: 700; }
.ps-chip svg { color: ${C.yellow}; flex: none; }
.ps-chip[aria-checked="true"] svg { color: ${C.onYellow}; }
.ps-tile-media:hover img { transform: scale(1.03); }
.ps-tile-media img { transition: transform .15s; }
.ps-thumb { background: ${C.page}; border: 1px solid ${C.border}; border-radius: 10px; object-fit: contain; display: block; }
.ps-x { position: absolute; top: 4px; right: 4px; width: 26px; height: 26px; border-radius: 999px; border: 1px solid ${C.border}; background: rgba(15,18,22,.88); color: ${C.text}; display: grid; place-items: center; cursor: pointer; padding: 0; }
.ps-x:hover { border-color: ${C.yellow}; }
@media (prefers-reduced-motion: reduce) { .ps-tile-media img { transition: none; } }
.ps-input { width: 100%; min-height: 40px; padding: 8px 10px; border-radius: 8px; border: 1px solid ${C.border}; background: ${C.page}; color: ${C.text}; }
.ps-input:focus-visible { border-color: ${C.yellow}; }
.ps-drop { border: 2px dashed #5B6573; border-radius: 12px; padding: 20px; text-align: center; color: ${C.muted}; cursor: pointer; background: ${C.page}; }
.ps-drop:hover, .ps-drop[data-over="true"] { border-color: ${C.yellow}; color: ${C.text}; }
.ps-card-choice { border: 2px solid ${C.border}; border-radius: 10px; padding: 8px 12px; background: ${C.panel2}; color: ${C.text}; cursor: pointer; min-height: 40px; }
.ps-card-choice[aria-checked="true"] { background: ${C.light}; color: ${C.onLight}; border-color: ${C.blue}; font-weight: 700; }
.ps-card-choice[aria-checked="true"]:focus-visible { outline-color: ${C.blue}; }
.ps-tile { position: relative; border: 1px solid ${C.border}; border-radius: 12px; overflow: hidden; background: ${C.panel}; }
.ps-tile .ps-actions { opacity: 0; transition: opacity .12s; }
.ps-tile:hover .ps-actions, .ps-tile:focus-within .ps-actions { opacity: 1; }
.ps-act { min-height: 34px; padding: 4px 8px; border-radius: 6px; border: 1px solid ${C.border}; background: ${C.page}; color: ${C.text}; cursor: pointer; display: inline-flex; align-items: center; gap: 4px; font-size: 12px; }
.ps-act:hover:not(:disabled) { border-color: ${C.yellow}; }
.ps-act:disabled { opacity: .5; cursor: not-allowed; }
.ps-link { background: none; border: none; color: ${C.yellow}; text-decoration: underline; cursor: pointer; padding: 0; }
.ps-lb { position: fixed; inset: 0; z-index: 60; background: rgba(6,8,10,.9); display: grid; place-items: center; padding: 16px; }
.ps-lb-box { width: min(1200px, 100%); max-height: 100%; display: flex; flex-direction: column; background: ${C.panel}; border: 1px solid ${C.border}; border-radius: 16px; overflow: hidden; }
.ps-lb-bar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 12px 16px; border-bottom: 1px solid ${C.border}; }
.ps-lb-title { margin: 0; font-size: 16px; flex: 1 1 200px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ps-lb-stage { position: relative; display: grid; place-items: center; background: #050608; min-height: 240px; padding: 12px 56px; }
.ps-lb-media { display: block; max-width: 100%; max-height: calc(100vh - 170px); object-fit: contain; border-radius: 8px; }
.ps-lb-arrow { position: absolute; top: 50%; transform: translateY(-50%); width: 44px; height: 44px; border-radius: 999px; border: 1px solid ${C.border}; background: rgba(15,18,22,.85); color: ${C.text}; display: grid; place-items: center; cursor: pointer; padding: 0; }
.ps-lb-arrow:hover { border-color: ${C.yellow}; color: ${C.yellow}; }
@media (max-width: 640px) { .ps-lb-stage { padding: 8px; } .ps-lb-arrow { top: auto; bottom: 8px; transform: none; } }
.ps-zoom { position: relative; padding: 0; border: none; background: none; cursor: zoom-in; display: block; border-radius: 10px; }
.ps-zoom .ps-zoom-tag { position: absolute; right: 6px; bottom: 6px; width: 28px; height: 28px; border-radius: 999px; background: rgba(15,18,22,.85); border: 1px solid ${C.border}; display: grid; place-items: center; color: ${C.yellow}; }
.ps-head { position: sticky; top: 0; z-index: 5; display: flex; align-items: center; gap: 14px; flex-wrap: wrap; padding: 14px 24px; background: linear-gradient(180deg, ${C.panel} 0%, ${C.page} 100%); border-bottom: 1px solid ${C.border}; }
.ps-head-brand { display: flex; align-items: center; gap: 12px; flex: 1 1 260px; min-width: 0; }
.ps-head-logo { width: 48px; height: 48px; border-radius: 999px; flex: none; box-shadow: 0 0 0 2px ${C.yellow}; }
.ps-head-tools { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
.ps-pill { display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 4px 14px 4px 6px; border-radius: 999px; border: 1px solid ${C.border}; background: ${C.panel2}; color: ${C.text}; }
.ps-demo { background: ${C.light} !important; color: ${C.onLight} !important; border: 2px dashed ${C.blue} !important; letter-spacing: .5px; }
.ps-pill-ico { width: 30px; height: 30px; border-radius: 999px; display: grid; place-items: center; flex: none; }
.ps-icon-btn { width: 40px; height: 40px; padding: 0; justify-content: center; }
@media (max-width: 560px) { .ps-head { padding: 12px 14px; } .ps-head-tools { width: 100%; justify-content: flex-start; } .ps-hide-sm { display: none; } }
.ps-seg { display: inline-flex; padding: 4px; gap: 4px; border-radius: 12px; background: ${C.page}; border: 1px solid ${C.border}; flex-wrap: wrap; }
.ps-seg button { min-height: 38px; padding: 6px 14px; border-radius: 9px; border: none; background: none; color: ${C.text}; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; }
.ps-seg button[aria-selected="true"] { background: ${C.yellow}; color: ${C.onYellow}; font-weight: 700; }
.ps-card { background: ${C.panel2}; border: 1px solid ${C.border}; border-radius: 12px; padding: 14px; }
.ps-grid2 { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(min(320px, 100%), 1fr)); align-items: start; }
.ps-step { display: flex; align-items: center; gap: 10px; margin: 0 0 10px; font-size: 15px; }
.ps-step b { width: 26px; height: 26px; border-radius: 999px; background: ${C.yellow}; color: ${C.onYellow}; display: grid; place-items: center; font-size: 13px; flex: none; }
.ps-tag { display: inline-flex; align-items: center; min-height: 32px; padding: 2px 10px; border-radius: 999px; border: 1px solid ${C.yellow}; color: ${C.yellow}; background: none; cursor: pointer; font-weight: 700; font-size: 13px; }
.ps-tag:hover { background: ${C.yellow}; color: ${C.onYellow}; }
.ps-avatar { width: 56px; height: 56px; border-radius: 999px; object-fit: cover; background: ${C.page}; border: 2px solid ${C.border}; flex: none; display: grid; place-items: center; color: ${C.yellow}; font-weight: 800; overflow: hidden; }
.ps-row { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border: 1px solid ${C.border}; border-radius: 12px; background: ${C.panel2}; }
.ps-row-btn { width: 100%; text-align: left; cursor: pointer; color: ${C.text}; font: inherit; }
.ps-row-btn:hover { border-color: ${C.yellow}; }
.ps-badge { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 700; background: rgba(15,18,22,.82); color: ${C.text}; border: 1px solid ${C.border}; }
.ps-sr { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
@media (prefers-reduced-motion: reduce) { .ps-tile .ps-actions { transition: none; } }
/* Settings → Appearance: a switch (a checkbox with role="switch"); the off track keeps 3:1 against the panel. */
.ps-switch { display: inline-flex; align-items: center; gap: 10px; cursor: pointer; min-height: 40px; }
.ps-switch input { appearance: none; -webkit-appearance: none; margin: 0; flex: none; width: 46px; height: 26px; border-radius: 999px; border: 2px solid ${C.muted}; background: ${C.page}; position: relative; cursor: pointer; transition: background .15s, border-color .15s; }
.ps-switch input::after { content: ""; position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 999px; background: ${C.muted}; transition: left .15s, background .15s; }
.ps-switch input:checked { background: ${C.yellow}; border-color: ${C.yellow}; }
.ps-switch input:checked::after { left: 23px; background: ${C.onYellow}; }
.ps-switch input:disabled { opacity: .55; cursor: not-allowed; }
@media (prefers-reduced-motion: reduce) { .ps-switch input, .ps-switch input::after { transition: none; } }
/* Register (spec registration RG1.5): gold, never red (red is the Make button's only). */
.ps-register-btn { background: ${C.yellow}; color: ${C.onYellow}; border-color: ${C.yellow}; font-weight: 700; }
.ps-register-btn:hover:not(:disabled) { border-color: ${C.text}; }
.ps-register { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr)); gap: 0; border-radius: 16px; overflow: hidden; border: 1px solid ${C.frame}; background: ${C.panel}; }
.ps-register-hero { padding: 28px 28px 24px; background: radial-gradient(ellipse 380px 260px at 20% 0%, rgba(245,197,24,.18), transparent 70%), linear-gradient(160deg, ${C.panel2} 0%, ${C.page} 100%); border-right: 1px solid ${C.border}; }
.ps-register-title { margin: 0 0 8px; font-size: 26px; line-height: 1.2; color: ${C.text}; }
.ps-register-lead { margin: 0 0 18px; color: ${C.muted}; font-size: 15px; line-height: 1.5; }
.ps-register-perks { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
.ps-register-perks li { display: flex; gap: 12px; align-items: flex-start; line-height: 1.45; }
.ps-register-ico { width: 34px; height: 34px; border-radius: 999px; display: grid; place-items: center; flex: none; background: ${C.yellow}; color: ${C.onYellow}; }
.ps-register-card { position: relative; padding: 24px 28px; }
.ps-register-close { position: absolute; top: 14px; right: 14px; }
.ps-register-form-h { margin: 0 44px 14px 0; font-size: 18px; }
.ps-register-card [data-testid="su-submit"], .ps-register-card [data-testid="su-activate"] { background: ${C.yellow}; color: ${C.onYellow}; border-color: ${C.yellow}; font-weight: 700; }
.ps-register-card [data-testid="su-submit"]:hover:not(:disabled), .ps-register-card [data-testid="su-activate"]:hover:not(:disabled) { border-color: ${C.text}; }
/* Buy on Petiht's site (spec petiht-portal): gold for Buy AI credits, the others plain; never red. */
.ps-buy { display: inline-flex; gap: 8px; flex-wrap: wrap; align-items: center; vertical-align: middle; }
.ps-buy-btn svg { color: ${C.yellow}; flex: none; }
.ps-buy-main { background: ${C.yellow}; color: ${C.onYellow}; border-color: ${C.yellow}; font-weight: 700; }
.ps-buy-main svg { color: ${C.onYellow}; }
.ps-buy-main:hover:not(:disabled) { border-color: ${C.text}; }
.ps-buy-compact .ps-btn { min-height: 36px; padding: 6px 10px; }
.ps-buy-compact .ps-buy-icon { min-width: 40px; justify-content: center; }
.ps-err-buy .ps-buy { margin-top: 8px; display: flex; }
/* Anchored to the app (the page root is positioned and does not scroll), above the scroll area. */
.ps-portal-notes { position: absolute; right: 16px; bottom: 16px; z-index: 7; display: grid; gap: 8px; width: min(420px, calc(100% - 32px)); }
.ps-portal-note { display: flex; gap: 10px; align-items: flex-start; padding: 12px 12px 12px 14px; border-radius: 12px; background: ${C.panel2}; color: ${C.text}; border: 1px solid ${C.border}; border-left: 4px solid ${C.yellow}; box-shadow: 0 8px 28px rgba(0,0,0,.55); line-height: 1.45; }
.ps-portal-note-ok { border-left-color: ${C.ok}; }
.ps-portal-note svg { color: ${C.yellow}; }
.ps-portal-x { position: static; flex: none; }
/* Profile menu (spec profile-menu): the credit chip, the profile button and its drop-down, in both looks. */
.ps-profile { position: relative; display: inline-flex; align-items: center; gap: 8px; }
.ps-credit-chip { min-height: 36px; padding: 3px 12px 3px 4px; gap: 6px; font-size: 13px; cursor: pointer; }
.ps-credit-chip .ps-pill-ico { width: 26px; height: 26px; }
.ps-credit-chip:hover { box-shadow: 0 0 0 2px ${C.text}; }
.ps-profile-btn { cursor: pointer; padding: 4px 10px 4px 5px; gap: 8px; }
.ps-profile-btn:hover, .ps-profile-btn[aria-expanded="true"] { border-color: ${C.yellow}; }
.ps-profile-name { font-weight: 600; white-space: nowrap; max-width: 180px; overflow: hidden; text-overflow: ellipsis; }
.ps-profile-caret { color: ${C.yellow}; flex: none; transition: transform .15s; }
.ps-profile-btn[aria-expanded="true"] .ps-profile-caret { transform: rotate(180deg); }
.ps-avatar-sm { position: relative; border-radius: 999px; display: grid; place-items: center; color: #FFFFFF; font-weight: 800; flex: none; }
.ps-avatar-crown { position: absolute; top: -7px; right: -7px; width: 18px; height: 18px; border-radius: 999px; background: ${C.yellow}; color: ${C.onYellow}; display: grid; place-items: center; box-shadow: 0 0 0 2px ${C.panel2}; }
.ps-menu { position: absolute; top: calc(100% + 8px); right: 0; z-index: 30; width: 300px; max-width: calc(100vw - 16px); padding: 6px; border-radius: 12px; background: ${C.panel2}; color: ${C.text}; border: 1px solid ${C.border}; box-shadow: 0 14px 36px rgba(0,0,0,.55); text-align: left; }
.ps-menu-left { right: auto; left: 0; }
.ps-menu-head { display: flex; gap: 12px; align-items: center; padding: 10px 10px 12px; margin-bottom: 6px; border-bottom: 1px solid ${C.border}; }
.ps-menu-name { font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ps-menu-sub { color: ${C.muted}; font-size: 13px; line-height: 1.4; }
.ps-menu-item { display: flex; width: 100%; align-items: center; gap: 10px; min-height: 42px; padding: 8px 12px; border: none; border-radius: 8px; background: none; color: ${C.text}; cursor: pointer; text-align: left; }
.ps-menu-item svg { color: ${C.yellow}; flex: none; }
.ps-menu-item:hover, .ps-menu-item:focus { background: ${C.page}; }
.ps-root .ps-menu-item:focus-visible { outline-offset: -3px; }
.ps-menu-sep { height: 1px; margin: 6px 4px; background: ${C.border}; }
@media (prefers-reduced-motion: reduce) { .ps-profile-caret { transition: none; } }
`;
/** The Halloween look's rules (spec halloween-theme), only in the page while the switch is on. */
var halloweenSheet = () => `
/* Halloween look (spec halloween-theme), only under .ps-hw. Candle-yellow glow and ghost white, the Haiti palette only. */
.ps-hw { position: relative; }
.ps-hw .ps-head { background: radial-gradient(ellipse 420px 90px at 12% 0%, rgba(245,197,24,.16), transparent 70%), linear-gradient(180deg, ${C.panel} 0%, ${C.page} 100%); }
.ps-hw .ps-head-logo { box-shadow: 0 0 0 2px ${C.yellow}, 0 0 18px 2px rgba(245,197,24,.45); }
.ps-hw .ps-chip[aria-checked="true"] { box-shadow: 0 0 14px 1px rgba(245,197,24,.45); }
.ps-hw .ps-chip:hover svg { animation: ps-wiggle .5s ease-in-out; }
.ps-spooky { position: absolute; inset: 0; z-index: 4; pointer-events: none; overflow: hidden; container-type: size; }
.ps-rise { position: absolute; top: 100%; display: block; opacity: 0; animation-name: ps-rise; animation-timing-function: linear; animation-iteration-count: infinite; will-change: transform, opacity; }
.ps-sway { display: block; animation-name: ps-sway; animation-timing-function: ease-in-out; animation-iteration-count: infinite; animation-direction: alternate; }
.ps-ember { border-radius: 999px; background: ${C.yellow}; box-shadow: 0 0 6px 1px rgba(245,197,24,.7); }
.ps-bats { position: absolute; top: 6px; left: min(44%, 440px); display: flex; gap: 26px; pointer-events: none; animation: ps-drift 7s ease-in-out infinite alternate; }
.ps-bat { transform-origin: center; animation: ps-flap .42s ease-in-out infinite alternate; }
.ps-bat-b { width: 24px; margin-top: 14px; animation-delay: -.2s; }
.ps-web { position: absolute; top: 0; right: 0; z-index: -1; pointer-events: none; border-top-right-radius: 14px; }
@keyframes ps-rise { 0% { transform: translateY(0); opacity: 0; } 8% { opacity: var(--ps-o); } 85% { opacity: var(--ps-o); } 100% { transform: translateY(calc(-100cqh - 130%)); opacity: 0; } }
@keyframes ps-sway { from { transform: translateX(calc(var(--ps-sway) * -1)) rotate(var(--ps-tilt)); } to { transform: translateX(var(--ps-sway)) rotate(calc(var(--ps-tilt) * -1)); } }
@keyframes ps-flap { from { transform: scaleY(1); } to { transform: scaleY(.4); } }
@keyframes ps-drift { from { transform: translate(0, 0); } to { transform: translate(60px, 6px); } }
@keyframes ps-wiggle { 0%, 100% { transform: rotate(0); } 30% { transform: rotate(-14deg); } 65% { transform: rotate(10deg); } }
@media (prefers-reduced-motion: reduce) { .ps-spooky, .ps-bats { display: none; } .ps-hw .ps-chip:hover svg { animation: none; } }
/* Haunted night v2 (the owner's mockup): the scene behind, warm frames, serif titles. */
.ps-hw { container: ps-hw / inline-size; background: radial-gradient(ellipse 900px 420px at 58% -80px, #2A160A 0%, transparent 70%), radial-gradient(ellipse 420px 380px at 0% 0%, #22120A 0%, transparent 70%), ${C.page}; }
.ps-hw > [data-testid="ps-scroll"] { position: relative; z-index: 1; }
/* A preview (.ps-lb) lives inside the scroll area's layer; while one is open, that layer goes above the sticky header (z 5) so the header never covers the preview's buttons. */
.ps-hw > [data-testid="ps-scroll"]:has(.ps-lb) { z-index: 6; }
.ps-hw .ps-head { background: linear-gradient(180deg, rgba(8,5,3,.55) 0%, rgba(8,5,3,0) 100%); border-bottom: none; padding-top: 18px; padding-bottom: 14px; }
.ps-hw .ps-head-title { font-family: Georgia, "Palatino Linotype", "Book Antiqua", "Times New Roman", serif; font-size: 34px !important; font-weight: 700 !important; color: #FFF1D6; letter-spacing: .5px; text-shadow: 0 0 18px rgba(255,140,30,.55), 0 2px 0 #000; }
.ps-hw .ps-head-tag { font-family: Georgia, "Palatino Linotype", "Times New Roman", serif; font-style: italic; font-size: 15px !important; color: ${C.yellow} !important; text-shadow: 0 1px 0 #000; }
.ps-hw .ps-head-logo { width: 64px; height: 64px; box-shadow: 0 0 0 3px #E8891F, 0 0 26px 6px rgba(255,138,31,.55); }
.ps-hw .ps-logo-wrap { position: relative; flex: none; }
.ps-logo-hat { position: absolute; left: -14px; top: -26px; transform: rotate(-16deg); pointer-events: none; }
.ps-hw .ps-pill, .ps-hw .ps-head .ps-btn { background: rgba(14,9,6,.85); border-color: #6A4524; }
.ps-hw .ps-head .ps-register-btn { background: ${C.yellow}; color: ${C.onYellow}; border-color: ${C.yellow}; box-shadow: 0 0 14px rgba(245,197,24,.4); }
.ps-hw .ps-head .ps-buy-main { background: ${C.yellow}; color: ${C.onYellow}; border-color: ${C.yellow}; }
.ps-hw .ps-credits { background: rgba(14,9,6,.9) !important; color: ${C.yellow} !important; border: 1.5px solid ${C.yellow} !important; box-shadow: 0 0 14px rgba(245,197,24,.4); }
.ps-hw .ps-credits .ps-pill-ico { background: none !important; color: ${C.yellow} !important; }
.ps-hw .ps-chip { border-radius: 12px; padding: 6px 11px; gap: 7px; font-size: 13px; background: rgba(20,12,7,.92); border-color: rgba(255,138,31,.55); color: #F7EEE3; box-shadow: inset 0 0 10px rgba(255,120,20,.12); }
.ps-hw .ps-chip svg { color: #FFB13B; }
.ps-hw .ps-chip:hover { border-color: #FFB13B; box-shadow: 0 0 12px rgba(255,138,31,.45); }
.ps-hw .ps-chip[aria-checked="true"] { background: ${C.yellow}; color: ${C.onYellow}; border-color: ${C.yellow}; }
.ps-hw .ps-chip[aria-checked="true"] svg { color: ${C.onYellow}; }
.ps-hw .ps-bar-card { border-color: rgba(255,138,31,.85) !important; box-shadow: 0 0 22px rgba(255,120,20,.35), inset 0 0 26px rgba(255,100,10,.08) !important; }
.ps-hw .ps-bar-input { background: rgba(8,5,3,.85); border-color: #5A3A1E; font-style: italic; }
.ps-hw .ps-bar-input:not(:placeholder-shown) { font-style: normal; }
.ps-hw .ps-make { background-image: linear-gradient(180deg, #F0405C 0%, #D21034 50%, #A10A26 100%); box-shadow: 0 0 18px rgba(230,40,30,.4); }
.ps-hw .ps-make .ps-drip { position: absolute; left: 6%; right: 6%; bottom: -14px; height: 16px; width: 88%; color: #D21034; pointer-events: none; }
.ps-hw .ps-bar-make { position: relative; font-family: Georgia, "Times New Roman", serif; font-size: 19px; }
.ps-hw h2 { font-family: Georgia, "Palatino Linotype", "Book Antiqua", "Times New Roman", serif; font-style: italic; color: #FFE7BD; letter-spacing: .3px; }
.ps-hw .ps-flourish { display: inline-block; width: 90px; height: 2px; margin-left: 12px; vertical-align: middle; background: linear-gradient(90deg, #FF8A1F, rgba(255,138,31,0)); border-radius: 2px; }
.ps-hw .ps-h-ico { color: #FFB13B; vertical-align: -5px; margin-right: 8px; }
.ps-hw .ps-job-row { background: rgba(30,20,13,.75) !important; border: 1px solid rgba(255,138,31,.12); }
.ps-hw .ps-job-thumb { width: 30px; height: 30px; border-radius: 6px; display: inline-grid; place-items: center; background: #2B1E14; color: #CBB79E; flex: none; }
.ps-scene { position: absolute; inset: 0; z-index: 0; pointer-events: none; overflow: hidden; }
.ps-scene > * { position: absolute; }
.ps-moon-glow { left: calc(50% - 160px); top: -220px; width: 560px; height: 460px; background: radial-gradient(circle, rgba(255,150,40,.35) 0%, rgba(255,120,20,.12) 40%, transparent 70%); }
.ps-moon { left: calc(50% + 20px); top: -40px; filter: drop-shadow(0 0 30px rgba(255,160,60,.6)); }
.ps-house { left: calc(50% + 70px); top: 0; }
.ps-scene-bats { left: calc(50% - 250px); top: 6px; }
.ps-tree { left: -20px; top: -10px; }
.ps-web-big { right: 0; top: 70px; }
.ps-cauldron { left: 0; top: 150px; }
.ps-lantern { left: 22px; top: 360px; transform-origin: 50% 0; animation: ps-swing 4s ease-in-out infinite alternate; }
.ps-lamp { filter: drop-shadow(0 0 10px rgba(255,170,60,.9)); }
.ps-jack { right: 8px; top: 196px; filter: drop-shadow(0 0 16px rgba(255,130,20,.65)); }
.ps-ghost-big { right: 6px; top: 320px; animation: ps-float 6s ease-in-out infinite alternate; }
.ps-fence { left: 0; bottom: 70px; }
.ps-jack-low { left: -10px; bottom: -10px; filter: drop-shadow(0 0 18px rgba(255,130,20,.7)); }
.ps-jack-small { left: 104px; bottom: 6px; filter: drop-shadow(0 0 10px rgba(255,130,20,.6)); }
.ps-tomb { right: -2px; bottom: -6px; width: 100px; } .ps-tomb svg { width: 100%; height: auto; display: block; }
.ps-tomb-text { position: absolute; left: 18%; right: 14%; top: 36%; text-align: center; font-family: Georgia, "Times New Roman", serif; font-style: italic; font-size: 10.5px; line-height: 1.3; color: #ECE3D6; text-transform: uppercase; text-shadow: 0 1px 0 #000; }
.ps-fog { left: -10%; right: -10%; height: 220px; bottom: -40px; background: radial-gradient(ellipse at 30% 60%, rgba(220,214,205,.12), transparent 60%), radial-gradient(ellipse at 75% 40%, rgba(220,214,205,.10), transparent 55%); animation: ps-fog 26s ease-in-out infinite alternate; }
.ps-fog-b { bottom: 120px; opacity: .6; animation-duration: 34s; animation-direction: alternate-reverse; }
.ps-cauldron .ps-smoke { animation: ps-smoke 3.2s ease-in-out infinite alternate; transform-origin: 50% 100%; }
.ps-brew { filter: drop-shadow(0 0 10px rgba(110,255,60,.85)); }
@keyframes ps-swing { from { transform: rotate(-6deg); } to { transform: rotate(6deg); } }
@keyframes ps-float { from { transform: translateY(0) rotate(-2deg); } to { transform: translateY(-18px) rotate(2deg); } }
@keyframes ps-fog { from { transform: translateX(-4%); } to { transform: translateX(4%); } }
@keyframes ps-smoke { from { transform: scaleY(.9) translateX(-2px); opacity: .8; } to { transform: scaleY(1.12) translateX(3px); opacity: 1; } }
@container ps-hw (min-width: 980px) { .ps-hw [data-testid="ps-scroll"] { padding-left: 112px !important; padding-right: 96px !important; } .ps-hw .ps-head { padding-left: 34px; padding-right: 30px; } }
@container ps-hw (max-width: 979px) { .ps-tree, .ps-cauldron, .ps-lantern, .ps-jack, .ps-ghost-big, .ps-fence, .ps-jack-low, .ps-jack-small, .ps-tomb, .ps-web-big { display: none; } }
@media (prefers-reduced-motion: reduce) { .ps-lantern, .ps-ghost-big, .ps-fog, .ps-cauldron .ps-smoke { animation: none; } }
`;
/** The page's style sheet for the look in use (call after setLook). */
function styleSheet(halloween) {
	return baseSheet() + (halloween ? halloweenSheet() : "");
}
// src/ui.tsx
/** Small shared pieces: fields, drop zone, prompt box, choice cards, price card, notices. */
/** A section card in the look in use (read at render time: the Halloween look can be switched on). */
function section() {
	return {
		background: C.panel,
		border: `1px solid ${C.frame}`,
		borderRadius: 14,
		padding: 18,
		boxShadow: C.frame === C.border ? void 0 : "0 0 18px rgba(255, 120, 20, 0.16), inset 0 0 30px rgba(0, 0, 0, 0.35)"
	};
}
function Field({ label, hint, children }) {
	const id = useId();
	const hintId = hint ? `${id}-hint` : void 0;
	return /* @__PURE__ */ jsxs("div", {
		style: {
			display: "grid",
			gap: 4,
			marginBottom: 12
		},
		children: [
			/* @__PURE__ */ jsx("label", {
				htmlFor: id,
				style: { fontWeight: 600 },
				children: label
			}),
			children(id, hintId),
			hint && /* @__PURE__ */ jsx("div", {
				id: hintId,
				style: {
					color: C.muted,
					fontSize: 13
				},
				children: hint
			})
		]
	});
}
function Notice({ tone, children }) {
	const Icon = tone === "ok" ? CheckCircle2 : AlertTriangle;
	return /* @__PURE__ */ jsxs("div", {
		role: tone === "warn" ? "alert" : "status",
		style: {
			display: "flex",
			gap: 10,
			alignItems: "flex-start",
			padding: "10px 12px",
			borderRadius: 10,
			background: C.panel2,
			borderLeft: `4px solid ${tone === "ok" ? C.ok : C.yellow}`,
			color: C.text
		},
		children: [tone !== "info" && /* @__PURE__ */ jsx(Icon, {
			size: 18,
			color: tone === "ok" ? C.ok : C.yellow,
			"aria-hidden": true,
			style: {
				flex: "none",
				marginTop: 2
			}
		}), /* @__PURE__ */ jsx("div", { children })]
	});
}
function Spinner({ label }) {
	return /* @__PURE__ */ jsxs("span", {
		style: {
			display: "inline-flex",
			alignItems: "center",
			gap: 6
		},
		children: [
			/* @__PURE__ */ jsx(Loader2, {
				size: 16,
				"aria-hidden": true,
				style: { animation: "ps-spin 1s linear infinite" }
			}),
			label,
			/* @__PURE__ */ jsx("style", { children: "@keyframes ps-spin { to { transform: rotate(360deg) } }" })
		]
	});
}
/** Object URLs for the chosen files (this computer only), revoked when the files change (R16.3). */
function useFileUrls(files) {
	const [urls, setUrls] = useState(/* @__PURE__ */ new Map());
	useEffect(() => {
		const m = new Map(files.map((f) => [f, URL.createObjectURL(f)]));
		setUrls(m);
		return () => m.forEach((u) => URL.revokeObjectURL(u));
	}, [files]);
	return urls;
}
function fileSize(bytes) {
	const nf = (n, d) => n.toLocaleString(void 0, {
		maximumFractionDigits: d,
		minimumFractionDigits: d
	});
	return bytes >= 1048576 ? `${nf(bytes / 1048576, 1)} MB` : `${nf(Math.max(1, Math.round(bytes / 1024)), 0)} KB`;
}
var sameFile = (a, b) => a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;
/**
* Dashed drop zone with a preview of what was chosen (R16).
* Empty: the dashed zone (Enter or Space opens the picker). One photo: a sharp thumbnail
* (contain, rounded, dark), name, size, Replace, Remove. Several: count, a grid of small
* thumbnails with a Remove each, Add more, Remove all.
*/
function DropZone({ t, label, multiple = false, folder = false, files, onFiles }) {
	const input = useRef(null);
	const folderInput = useRef(null);
	const [over, setOver] = useState(false);
	const id = useId();
	const urls = useFileUrls(files);
	const appendRef = useRef(false);
	const pick = (list) => {
		const chosen = Array.from(list ?? []).filter((f) => /^image\/(jpeg|png|gif|webp)$/.test(f.type));
		if (!multiple) return chosen[0] ? onFiles([chosen[0]]) : void 0;
		if (chosen.length === 0) return;
		const base = appendRef.current ? files : [];
		appendRef.current = false;
		onFiles([...base, ...chosen.filter((c) => !base.some((b) => sameFile(b, c)))]);
	};
	const open = (append = false) => {
		appendRef.current = append;
		if (input.current) input.current.value = "";
		input.current?.click();
	};
	const dropHandlers = {
		onDragOver: (e) => {
			e.preventDefault();
			setOver(true);
		},
		onDragLeave: () => setOver(false),
		onDrop: (e) => {
			e.preventDefault();
			setOver(false);
			appendRef.current = multiple && files.length > 0;
			pick(e.dataTransfer.files);
		}
	};
	const one = files.length === 1 ? files[0] : null;
	const [big, setBig] = useState(null);
	const bigFile = big != null ? files[big] : void 0;
	const zoom = (f, i, style, testid) => urls.get(f) ? /* @__PURE__ */ jsxs("button", {
		type: "button",
		className: "ps-zoom",
		onClick: () => setBig(i),
		"aria-label": t("drop.viewOf", { name: f.name }),
		title: t("drop.view"),
		style: { flex: "none" },
		children: [/* @__PURE__ */ jsx("img", {
			src: urls.get(f),
			alt: t("drop.previewOf", { name: f.name }),
			className: "ps-thumb",
			style,
			"data-testid": testid
		}), /* @__PURE__ */ jsx("span", {
			className: "ps-zoom-tag",
			"aria-hidden": true,
			children: /* @__PURE__ */ jsx(Maximize2, { size: 14 })
		})]
	}) : null;
	return /* @__PURE__ */ jsxs("div", {
		style: {
			display: "grid",
			gap: 8,
			marginBottom: 12
		},
		"data-testid": "dropzone",
		"data-count": files.length,
		children: [
			files.length === 0 ? /* @__PURE__ */ jsxs("div", {
				role: "button",
				tabIndex: 0,
				"aria-describedby": `${id}-d`,
				"aria-label": label,
				className: "ps-drop",
				"data-over": over,
				onClick: () => open(),
				onKeyDown: (e) => {
					if (e.key === "Enter" || e.key === " ") {
						e.preventDefault();
						open();
					}
				},
				...dropHandlers,
				children: [
					/* @__PURE__ */ jsx(ImagePlus, {
						size: 26,
						color: C.yellow,
						"aria-hidden": true
					}),
					/* @__PURE__ */ jsx("div", {
						style: {
							fontWeight: 600,
							color: C.text,
							marginTop: 6
						},
						children: label
					}),
					/* @__PURE__ */ jsx("div", {
						id: `${id}-d`,
						style: { fontSize: 13 },
						children: t("drop.hint")
					})
				]
			}) : one ? /* @__PURE__ */ jsxs("div", {
				className: "ps-drop",
				"data-over": over,
				...dropHandlers,
				style: {
					cursor: "default",
					textAlign: "left",
					display: "flex",
					gap: 16,
					alignItems: "center",
					flexWrap: "wrap",
					borderStyle: "solid"
				},
				"data-testid": "drop-single",
				children: [zoom(one, 0, {
					width: "min(260px, 100%)",
					height: 190
				}, "drop-thumb"), /* @__PURE__ */ jsxs("div", {
					style: {
						flex: "1 1 180px",
						minWidth: 0
					},
					children: [
						/* @__PURE__ */ jsx("div", {
							style: {
								fontWeight: 600,
								color: C.text
							},
							children: label
						}),
						/* @__PURE__ */ jsx("div", {
							style: {
								color: C.text,
								overflow: "hidden",
								textOverflow: "ellipsis",
								whiteSpace: "nowrap"
							},
							title: one.name,
							"data-testid": "drop-name",
							children: one.name
						}),
						/* @__PURE__ */ jsx("div", {
							style: {
								color: C.muted,
								fontSize: 13
							},
							"data-testid": "drop-size",
							children: fileSize(one.size)
						}),
						/* @__PURE__ */ jsxs("div", {
							style: {
								display: "flex",
								gap: 8,
								marginTop: 8,
								flexWrap: "wrap"
							},
							children: [
								/* @__PURE__ */ jsx("button", {
									type: "button",
									className: "ps-btn",
									onClick: () => open(),
									"aria-label": t("drop.replaceOf", { name: one.name }),
									children: t("drop.replace")
								}),
								/* @__PURE__ */ jsx("button", {
									type: "button",
									className: "ps-btn",
									onClick: () => onFiles([]),
									"aria-label": t("drop.removeOf", { name: one.name }),
									children: t("drop.remove")
								}),
								multiple && /* @__PURE__ */ jsx("button", {
									type: "button",
									className: "ps-btn",
									onClick: () => open(true),
									children: t("drop.addMore")
								})
							]
						})
					]
				})]
			}) : /* @__PURE__ */ jsxs("div", {
				className: "ps-drop",
				"data-over": over,
				...dropHandlers,
				style: {
					cursor: "default",
					textAlign: "left",
					borderStyle: "solid"
				},
				"data-testid": "drop-grid",
				children: [/* @__PURE__ */ jsxs("div", {
					style: {
						display: "flex",
						alignItems: "center",
						gap: 10,
						flexWrap: "wrap",
						marginBottom: 10
					},
					children: [
						/* @__PURE__ */ jsx("div", {
							style: {
								fontWeight: 600,
								color: C.text,
								flex: "1 1 auto"
							},
							"aria-live": "polite",
							"data-testid": "drop-count",
							children: t("drop.count", { n: files.length })
						}),
						/* @__PURE__ */ jsx("button", {
							type: "button",
							className: "ps-btn",
							onClick: () => open(true),
							children: t("drop.addMore")
						}),
						/* @__PURE__ */ jsx("button", {
							type: "button",
							className: "ps-btn",
							onClick: () => onFiles([]),
							children: t("drop.removeAll")
						})
					]
				}), /* @__PURE__ */ jsx("ul", {
					style: {
						listStyle: "none",
						margin: 0,
						padding: 0,
						display: "grid",
						gap: 8,
						gridTemplateColumns: "repeat(auto-fill, minmax(96px, 1fr))"
					},
					children: files.map((f, i) => /* @__PURE__ */ jsxs("li", {
						style: { position: "relative" },
						"data-testid": "drop-cell",
						title: `${f.name} · ${fileSize(f.size)}`,
						children: [zoom(f, i, {
							width: "100%",
							aspectRatio: "1 / 1"
						}), /* @__PURE__ */ jsx("button", {
							type: "button",
							className: "ps-x",
							onClick: () => onFiles(files.filter((x) => x !== f)),
							"aria-label": t("drop.removeOf", { name: f.name }),
							children: /* @__PURE__ */ jsx(X, {
								size: 14,
								"aria-hidden": true
							})
						})]
					}, `${f.name}-${f.size}-${f.lastModified}-${i}`))
				})]
			}),
			bigFile && /* @__PURE__ */ jsx(Lightbox, {
				t,
				title: bigFile.name,
				src: urls.get(bigFile) ?? null,
				position: files.length > 1 ? `${big + 1} / ${files.length}` : void 0,
				footer: fileSize(bigFile.size),
				onPrev: files.length > 1 ? () => setBig((b) => ((b ?? 0) - 1 + files.length) % files.length) : void 0,
				onNext: files.length > 1 ? () => setBig((b) => ((b ?? 0) + 1) % files.length) : void 0,
				onClose: () => setBig(null)
			}),
			/* @__PURE__ */ jsx("input", {
				ref: input,
				type: "file",
				accept: "image/jpeg,image/png,image/gif,image/webp",
				multiple,
				hidden: true,
				onChange: (e) => pick(e.target.files),
				"data-testid": "drop-input"
			}),
			folder && /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx("input", {
				ref: folderInput,
				type: "file",
				hidden: true,
				multiple: true,
				webkitdirectory: "",
				onChange: (e) => pick(e.target.files)
			}), /* @__PURE__ */ jsx("div", { children: /* @__PURE__ */ jsx("button", {
				type: "button",
				className: "ps-link",
				onClick: () => folderInput.current?.click(),
				children: t("drop.folder")
			}) })] })
		]
	});
}
function PromptBox({ label, value, onChange, counter, over, placeholder, rows = 3 }) {
	const id = useId();
	return /* @__PURE__ */ jsxs("div", {
		style: {
			display: "grid",
			gap: 4,
			marginBottom: 12
		},
		children: [
			/* @__PURE__ */ jsx("label", {
				htmlFor: id,
				style: { fontWeight: 600 },
				children: label
			}),
			/* @__PURE__ */ jsx("textarea", {
				id,
				className: "ps-input",
				rows,
				value,
				placeholder,
				"aria-describedby": `${id}-c`,
				"aria-invalid": over,
				onChange: (e) => onChange(e.target.value),
				style: { resize: "vertical" }
			}),
			/* @__PURE__ */ jsx("div", {
				id: `${id}-c`,
				"aria-live": "polite",
				style: {
					fontSize: 13,
					color: over ? C.yellow : C.muted,
					fontWeight: over ? 700 : 400,
					textAlign: "right"
				},
				children: counter
			})
		]
	});
}
/** A radio group of cards. Arrow keys move the choice, like native radios. */
function ChoiceCards({ label, value, options, onChange }) {
	const id = useId();
	const refs = useRef([]);
	const move = (i) => {
		const n = (i + options.length) % options.length;
		onChange(options[n].value);
		refs.current[n]?.focus();
	};
	return /* @__PURE__ */ jsxs("div", {
		style: {
			display: "grid",
			gap: 6,
			marginBottom: 12
		},
		children: [/* @__PURE__ */ jsx("div", {
			id,
			style: { fontWeight: 600 },
			children: label
		}), /* @__PURE__ */ jsx("div", {
			role: "radiogroup",
			"aria-labelledby": id,
			style: {
				display: "flex",
				flexWrap: "wrap",
				gap: 8
			},
			children: options.map((o, i) => /* @__PURE__ */ jsx("button", {
				ref: (el) => {
					refs.current[i] = el;
				},
				type: "button",
				role: "radio",
				"aria-checked": o.value === value,
				tabIndex: o.value === value ? 0 : -1,
				className: "ps-card-choice",
				onClick: () => onChange(o.value),
				onKeyDown: (e) => {
					if (e.key === "ArrowRight" || e.key === "ArrowDown") {
						e.preventDefault();
						move(i + 1);
					} else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
						e.preventDefault();
						move(i - 1);
					}
				},
				children: o.label
			}, String(o.value)))
		})]
	});
}
function Toggle({ label, checked, onChange, hint }) {
	const id = useId();
	return /* @__PURE__ */ jsxs("div", {
		style: {
			display: "flex",
			gap: 10,
			alignItems: "flex-start",
			marginBottom: 12
		},
		children: [/* @__PURE__ */ jsx("input", {
			id,
			type: "checkbox",
			checked,
			onChange: (e) => onChange(e.target.checked),
			style: {
				width: 20,
				height: 20,
				marginTop: 2,
				accentColor: C.yellow
			}
		}), /* @__PURE__ */ jsxs("label", {
			htmlFor: id,
			children: [/* @__PURE__ */ jsx("span", {
				style: { fontWeight: 600 },
				children: label
			}), hint && /* @__PURE__ */ jsx("span", {
				style: {
					display: "block",
					color: C.muted,
					fontSize: 13
				},
				children: hint
			})]
		})]
	});
}
function credits(n) {
	return Number.isInteger(n) ? String(n) : n.toFixed(2);
}
/** The light price card: Petiht's price, with Haiti blue accents. */
function PriceCard({ t, quote, loading, count = 1 }) {
	return /* @__PURE__ */ jsxs("div", {
		className: "ps-on-light",
		"aria-live": "polite",
		"data-testid": "price-card",
		style: {
			background: C.light,
			color: C.onLight,
			borderRadius: 10,
			padding: "10px 14px",
			borderLeft: `6px solid ${C.blue}`,
			marginBottom: 12
		},
		children: [
			/* @__PURE__ */ jsx("div", {
				style: {
					fontSize: 12,
					fontWeight: 700,
					letterSpacing: .4,
					textTransform: "uppercase",
					color: C.blue
				},
				children: t("price.title")
			}),
			loading || !quote ? /* @__PURE__ */ jsx("div", { children: loading ? t("price.loading") : t("price.none") }) : count > 1 ? /* @__PURE__ */ jsxs("div", {
				style: { fontSize: 16 },
				children: [/* @__PURE__ */ jsx("strong", {
					style: { color: C.blue },
					children: t("price.batch", {
						n: count,
						price: credits(quote.credits)
					})
				}), quote.usd != null && /* @__PURE__ */ jsxs("span", { children: [" · ", t("price.usdEach", { usd: quote.usd.toFixed(2) })] })]
			}) : /* @__PURE__ */ jsxs("div", {
				style: { fontSize: 16 },
				children: [/* @__PURE__ */ jsx("strong", {
					style: { color: C.blue },
					children: t("price.credits", { price: credits(quote.credits) })
				}), quote.usd != null && /* @__PURE__ */ jsxs("span", { children: [" · $", quote.usd.toFixed(2)] })]
			}),
			/* @__PURE__ */ jsx("div", {
				style: { fontSize: 12 },
				children: t("price.note")
			})
		]
	});
}
// src/lightbox.tsx
/**
* A large viewer for one picture or video: dark backdrop, the media as big as the window
* allows, a title bar with actions, and Previous / Next when there is a list.
* Keyboard: Esc closes, Left / Right move, Tab stays inside (aria-modal).
* The caller gives a blob URL or a local object URL: never a Petiht URL (security.md 4).
*/
function Lightbox({ t, title, src, video = false, loading = false, error, actions, footer, stage, position, onPrev, onNext, onClose }) {
	const closeRef = useRef(null);
	const boxRef = useRef(null);
	useEffect(() => {
		closeRef.current?.focus();
	}, []);
	useEffect(() => {
		const onKey = (e) => {
			const typing = e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT|VIDEO)$/.test(e.target.tagName);
			if (e.key === "Escape") {
				e.preventDefault();
				onClose();
			} else if (e.key === "ArrowLeft" && onPrev && !typing) {
				e.preventDefault();
				onPrev();
			} else if (e.key === "ArrowRight" && onNext && !typing) {
				e.preventDefault();
				onNext();
			} else if (e.key === "Tab") {
				const els = boxRef.current ? [...boxRef.current.querySelectorAll("button:not([disabled]), video, a[href], [tabindex]:not([tabindex=\"-1\"])")] : [];
				if (els.length === 0) return;
				const first = els[0];
				const last = els[els.length - 1];
				if (e.shiftKey && document.activeElement === first) {
					e.preventDefault();
					last.focus();
				} else if (!e.shiftKey && document.activeElement === last) {
					e.preventDefault();
					first.focus();
				}
			}
		};
		document.addEventListener("keydown", onKey);
		return () => document.removeEventListener("keydown", onKey);
	}, [
		onClose,
		onPrev,
		onNext
	]);
	const arrow = (side, onClick, label) => /* @__PURE__ */ jsx("button", {
		type: "button",
		className: "ps-lb-arrow",
		onClick,
		"aria-label": label,
		style: { [side]: 12 },
		children: side === "left" ? /* @__PURE__ */ jsx(ChevronLeft, {
			size: 26,
			"aria-hidden": true
		}) : /* @__PURE__ */ jsx(ChevronRight, {
			size: 26,
			"aria-hidden": true
		})
	});
	return /* @__PURE__ */ jsx("div", {
		className: "ps-lb",
		"data-testid": "lightbox-backdrop",
		onMouseDown: (e) => e.target === e.currentTarget && onClose(),
		children: /* @__PURE__ */ jsxs("div", {
			ref: boxRef,
			role: "dialog",
			"aria-modal": "true",
			"aria-labelledby": "ps-lb-h",
			"data-testid": "lightbox",
			className: "ps-lb-box",
			children: [
				/* @__PURE__ */ jsxs("div", {
					className: "ps-lb-bar",
					children: [/* @__PURE__ */ jsxs("h2", {
						id: "ps-lb-h",
						className: "ps-lb-title",
						children: [title, position && /* @__PURE__ */ jsx("span", {
							style: {
								color: C.muted,
								fontWeight: 500,
								marginLeft: 8,
								fontSize: 13
							},
							children: position
						})]
					}), /* @__PURE__ */ jsxs("div", {
						style: {
							display: "flex",
							gap: 8,
							flexWrap: "wrap",
							alignItems: "center"
						},
						children: [actions, /* @__PURE__ */ jsxs("button", {
							ref: closeRef,
							type: "button",
							className: "ps-btn",
							onClick: onClose,
							"aria-label": t("preview.close"),
							"data-testid": "lightbox-close",
							children: [
								/* @__PURE__ */ jsx(X, {
									size: 16,
									"aria-hidden": true
								}),
								" ",
								t("preview.closeShort")
							]
						})]
					})]
				}),
				/* @__PURE__ */ jsxs("div", {
					className: "ps-lb-stage",
					children: [
						stage ? stage : src ? video ? /* @__PURE__ */ jsx("video", {
							src,
							controls: true,
							autoPlay: true,
							playsInline: true,
							className: "ps-lb-media",
							"aria-label": title,
							"data-testid": "lightbox-video"
						}) : /* @__PURE__ */ jsx("img", {
							src,
							alt: title,
							className: "ps-lb-media",
							"data-testid": "lightbox-img"
						}) : error ? /* @__PURE__ */ jsx("div", {
							style: { maxWidth: 520 },
							children: error
						}) : loading && /* @__PURE__ */ jsx(Spinner, { label: t("loading") }),
						onPrev && arrow("left", onPrev, t("preview.prev")),
						onNext && arrow("right", onNext, t("preview.next"))
					]
				}),
				footer && /* @__PURE__ */ jsx("div", {
					style: {
						padding: "10px 16px 14px",
						color: C.muted
					},
					children: footer
				})
			]
		})
	});
}
// src/gallery.tsx
/**
* The gallery: tiles with previews, and the large preview dialog (R14, R15).
*
* Every picture comes from the backend through the SDK's signed `raw()` loader as a
* blob URL: `thumb` for cards (a small JPEG, or a video's poster), `full` for the
* preview. The page never loads a Petiht URL. A 202 (the backend is still fetching
* the file from Petiht) is asked again; an error shows Retry instead of "Loading…".
*/
var FILTERS = [
	"all",
	"photos",
	"videos",
	"episodes"
];
var PREPARING_TRIES = 20;
var PREPARING_WAIT_MS = 1500;
/** A blob URL for one item's thumb or full file; aborted and revoked when no longer needed. */
function useMedia(studio, id, which, enabled, retryMs = PREPARING_WAIT_MS) {
	const [url, setUrl] = useState(null);
	const [state, setState] = useState("idle");
	const [attempt, setAttempt] = useState(0);
	useEffect(() => {
		if (!enabled) return;
		const ctrl = new AbortController();
		let made = null;
		let timer;
		setState("loading");
		const load = async (tries) => {
			try {
				const u = await (which === "thumb" ? studio.thumbUrl(id, ctrl.signal) : studio.fullUrl(id, ctrl.signal));
				if (ctrl.signal.aborted) return URL.revokeObjectURL(u);
				made = u;
				setUrl(u);
				setState("ready");
			} catch (e) {
				if (ctrl.signal.aborted) return;
				const err = toStudioError(e);
				if (err.code === "MEDIA_PREPARING" && tries < PREPARING_TRIES) {
					timer = setTimeout(() => void load(tries + 1), retryMs);
					return;
				}
				setState(err.code === "NO_POSTER" ? "none" : "error");
			}
		};
		load(1);
		return () => {
			ctrl.abort();
			if (timer) clearTimeout(timer);
			if (made) URL.revokeObjectURL(made);
			setUrl(null);
		};
	}, [
		studio,
		id,
		which,
		enabled,
		attempt,
		retryMs
	]);
	return {
		url,
		state,
		retry: () => setAttempt((a) => a + 1)
	};
}
function saveBlob(url, item, isVideo) {
	const a = document.createElement("a");
	a.href = url;
	a.download = `${item.title || item.id}.${item.mediaType ?? (isVideo ? "mp4" : "jpg")}`.replace(/[\\/:*?"<>|]/g, "_");
	a.click();
}
function Gallery({ t, studio, refreshKey, signedIn, retryMs }) {
	const [filter, setFilter] = useState("all");
	const [all, setAll] = useState(null);
	const [remoteError, setRemoteError] = useState(null);
	const [msg, setMsg] = useState(null);
	const [open, setOpen] = useState(null);
	const tRef = useRef(t);
	tRef.current = t;
	const load = useCallback(async () => {
		try {
			const d = await studio.creations("all");
			setAll(d.items);
			setRemoteError(d.remoteError);
		} catch (e) {
			const err = toStudioError(e);
			setMsg(errorText(tRef.current, err.code, err.message));
			setAll([]);
		}
	}, [studio]);
	useEffect(() => void load(), [
		load,
		refreshKey,
		signedIn
	]);
	const act = async (f, ok) => {
		setMsg(null);
		try {
			await f();
			if (ok) setMsg(ok);
			await load();
		} catch (e) {
			const err = toStudioError(e);
			setMsg(errorText(tRef.current, err.code, err.message));
		}
	};
	const counts = useMemo(() => {
		const c = {
			all: 0,
			photos: 0,
			videos: 0,
			episodes: 0
		};
		for (const it of all ?? []) {
			c.all++;
			if (it.kind === "photo") c.photos++;
			else if (it.kind === "video") c.videos++;
			else c.episodes++;
		}
		return c;
	}, [all]);
	const items = useMemo(() => (all ?? []).filter((it) => filter === "all" || (filter === "photos" ? it.kind === "photo" : filter === "videos" ? it.kind === "video" : it.kind === "episode")), [all, filter]);
	const openIndex = open ? items.findIndex((x) => x.id === open.id) : -1;
	const filterKeys = {
		all: "filter.all",
		photos: "filter.photos",
		videos: "filter.videos",
		episodes: "filter.episodes"
	};
	return /* @__PURE__ */ jsxs("section", {
		"aria-labelledby": "ps-gallery-h",
		style: section(),
		"data-testid": "gallery",
		children: [
			/* @__PURE__ */ jsxs("div", {
				style: {
					display: "flex",
					flexWrap: "wrap",
					gap: 12,
					alignItems: "center",
					marginBottom: 14
				},
				children: [/* @__PURE__ */ jsxs("div", {
					style: {
						flex: "1 1 220px",
						minWidth: 0
					},
					children: [/* @__PURE__ */ jsx("h2", {
						id: "ps-gallery-h",
						style: {
							margin: 0,
							fontSize: 18
						},
						children: t("gallery.title")
					}), all && all.length > 0 && /* @__PURE__ */ jsx("div", {
						style: {
							color: C.muted,
							fontSize: 13
						},
						children: t("gallery.byKind", {
							p: counts.photos,
							v: counts.videos,
							e: counts.episodes
						})
					})]
				}), /* @__PURE__ */ jsx("div", {
					role: "radiogroup",
					"aria-label": t("gallery.filter"),
					className: "ps-seg",
					children: FILTERS.map((f) => /* @__PURE__ */ jsxs("button", {
						type: "button",
						role: "radio",
						"aria-checked": filter === f,
						"aria-selected": filter === f,
						onClick: () => setFilter(f),
						children: [
							t(filterKeys[f]),
							" ",
							/* @__PURE__ */ jsx("span", {
								style: {
									opacity: .75,
									fontWeight: 500
								},
								children: counts[f]
							})
						]
					}, f))
				})]
			}),
			msg && /* @__PURE__ */ jsx("div", {
				style: { marginBottom: 10 },
				children: /* @__PURE__ */ jsx(Notice, {
					tone: "info",
					children: msg
				})
			}),
			remoteError && /* @__PURE__ */ jsx("div", {
				style: { marginBottom: 10 },
				children: /* @__PURE__ */ jsx(Notice, {
					tone: "warn",
					children: t("gallery.remoteError", { why: errorText(t, remoteError, "") })
				})
			}),
			all === null ? /* @__PURE__ */ jsx(Spinner, { label: t("loading") }) : items.length === 0 ? /* @__PURE__ */ jsxs("div", {
				"data-testid": "gallery-empty",
				style: {
					textAlign: "center",
					padding: "28px 12px",
					color: C.muted
				},
				children: [
					/* @__PURE__ */ jsx(Sparkles, {
						size: 28,
						color: C.yellow,
						"aria-hidden": true
					}),
					/* @__PURE__ */ jsx("p", {
						style: {
							color: C.text,
							fontWeight: 600,
							margin: "8px 0 4px"
						},
						children: t("gallery.emptyTitle")
					}),
					/* @__PURE__ */ jsx("p", {
						style: { margin: 0 },
						children: t("gallery.empty")
					})
				]
			}) : /* @__PURE__ */ jsx("ul", {
				style: {
					listStyle: "none",
					margin: 0,
					padding: 0,
					display: "grid",
					gap: 14,
					gridTemplateColumns: "repeat(auto-fill, minmax(min(190px, 100%), 1fr))"
				},
				children: items.map((it) => /* @__PURE__ */ jsx(Tile, {
					t,
					studio,
					item: it,
					act,
					onOpen: (from) => setOpen({
						id: it.id,
						from
					}),
					retryMs
				}, it.id))
			}),
			open && openIndex >= 0 && /* @__PURE__ */ jsx(Preview, {
				t,
				studio,
				item: items[openIndex],
				position: items.length > 1 ? `${openIndex + 1} / ${items.length}` : void 0,
				onPrev: items.length > 1 ? () => setOpen({
					id: items[(openIndex - 1 + items.length) % items.length].id,
					from: open.from
				}) : void 0,
				onNext: items.length > 1 ? () => setOpen({
					id: items[(openIndex + 1) % items.length].id,
					from: open.from
				}) : void 0,
				retryMs,
				act,
				onClose: () => {
					const from = open.from;
					setOpen(null);
					setTimeout(() => from?.focus(), 0);
				}
			})
		]
	});
}
var kindKey = (item) => item.kind === "photo" ? "kind.photo" : item.kind === "video" ? "kind.video" : "kind.episode";
var KindIcon = ({ item }) => item.kind === "photo" ? /* @__PURE__ */ jsx(Image, {
	size: 12,
	"aria-hidden": true
}) : item.kind === "video" ? /* @__PURE__ */ jsx(Film, {
	size: 12,
	"aria-hidden": true
}) : /* @__PURE__ */ jsx(Clapperboard, {
	size: 12,
	"aria-hidden": true
});
var originOf = (t, item) => item.origin === "petiht" ? {
	icon: /* @__PURE__ */ jsx(Cloud, {
		size: 12,
		"aria-hidden": true
	}),
	text: t("gallery.petiht")
} : item.source === "mcp" ? {
	icon: /* @__PURE__ */ jsx(Bot, {
		size: 12,
		"aria-hidden": true
	}),
	text: t("gallery.byAgent")
} : {
	icon: /* @__PURE__ */ jsx(HardDrive, {
		size: 12,
		"aria-hidden": true
	}),
	text: t("gallery.local")
};
function Tile({ t, studio, item, act, onOpen, retryMs }) {
	const [visible, setVisible] = useState(false);
	const [confirmDelete, setConfirmDelete] = useState(false);
	const ref = useRef(null);
	useEffect(() => {
		const el = ref.current;
		if (!el || typeof IntersectionObserver === "undefined") return setVisible(true);
		const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setVisible(true), { rootMargin: "300px" });
		io.observe(el);
		return () => io.disconnect();
	}, []);
	const thumb = useMedia(studio, item.id, "thumb", visible, retryMs);
	const isVideo = item.kind !== "photo";
	const name = item.title || t(kindKey(item));
	const origin = originOf(t, item);
	const media = {
		position: "absolute",
		inset: 0,
		width: "100%",
		height: "100%",
		objectFit: "cover",
		display: "block"
	};
	let picture;
	if (thumb.state === "ready" && thumb.url) picture = /* @__PURE__ */ jsx("img", {
		src: thumb.url,
		alt: "",
		style: media,
		"data-testid": "tile-img"
	});
	else if (thumb.state === "none" || thumb.state === "error") picture = /* @__PURE__ */ jsx("div", {
		style: {
			...media,
			background: `radial-gradient(circle at 50% 40%, ${C.panel2}, ${C.page})`,
			color: C.muted,
			textAlign: "center"
		},
		children: /* @__PURE__ */ jsxs("div", {
			style: {
				position: "absolute",
				left: 10,
				right: 10,
				top: isVideo ? "56%" : "30%",
				fontSize: 12
			},
			children: [!isVideo && /* @__PURE__ */ jsx(Image, {
				size: 28,
				color: C.yellow,
				"aria-hidden": true
			}), /* @__PURE__ */ jsx("div", { children: thumb.state === "none" ? t("gallery.noPoster") : t("gallery.previewError") })]
		})
	});
	else picture = /* @__PURE__ */ jsx("div", {
		style: {
			...media,
			display: "grid",
			placeItems: "center",
			color: C.muted
		},
		children: /* @__PURE__ */ jsx(Spinner, { label: t("loading") })
	});
	return /* @__PURE__ */ jsxs("li", {
		ref,
		className: "ps-tile",
		"data-testid": "tile",
		"data-kind": item.kind,
		"data-origin": item.origin,
		children: [/* @__PURE__ */ jsxs("div", {
			style: {
				position: "relative",
				aspectRatio: "4 / 5",
				background: C.page
			},
			children: [
				/* @__PURE__ */ jsxs("button", {
					type: "button",
					className: "ps-tile-media",
					"aria-label": isVideo ? t("gallery.playOf", { title: name }) : t("gallery.openOf", { title: name }),
					onClick: (e) => onOpen(e.currentTarget),
					style: {
						position: "absolute",
						inset: 0,
						display: "block",
						width: "100%",
						padding: 0,
						border: "none",
						background: "none",
						cursor: "zoom-in",
						overflow: "hidden"
					},
					children: [
						picture,
						isVideo && /* @__PURE__ */ jsx("span", {
							"data-testid": "play-mark",
							"aria-hidden": true,
							style: {
								position: "absolute",
								left: "50%",
								top: "42%",
								transform: "translate(-50%, -50%)",
								width: 52,
								height: 52,
								borderRadius: 999,
								background: "rgba(15,18,22,.78)",
								border: `2px solid ${C.yellow}`,
								display: "grid",
								placeItems: "center"
							},
							children: /* @__PURE__ */ jsx(Play, {
								size: 22,
								color: C.yellow,
								fill: C.yellow,
								"aria-hidden": true,
								style: { marginLeft: 3 }
							})
						}),
						/* @__PURE__ */ jsxs("span", {
							style: {
								position: "absolute",
								left: 0,
								right: 0,
								bottom: 0,
								padding: "34px 10px 10px",
								textAlign: "left",
								background: "linear-gradient(to top, rgba(8,10,12,.94) 10%, rgba(8,10,12,0))",
								color: C.text
							},
							children: [/* @__PURE__ */ jsx("span", {
								style: {
									display: "block",
									fontWeight: 700,
									overflow: "hidden",
									textOverflow: "ellipsis",
									whiteSpace: "nowrap"
								},
								title: item.title,
								children: name
							}), /* @__PURE__ */ jsxs("span", {
								style: {
									display: "flex",
									gap: 6,
									alignItems: "center",
									color: C.muted,
									fontSize: 12
								},
								children: [
									origin.icon,
									" ",
									origin.text,
									" · ",
									item.createdAt.slice(0, 10)
								]
							})]
						})
					]
				}),
				/* @__PURE__ */ jsxs("span", {
					className: "ps-badge",
					style: {
						position: "absolute",
						left: 8,
						top: 8,
						pointerEvents: "none"
					},
					children: [
						/* @__PURE__ */ jsx(KindIcon, { item }),
						" ",
						t(kindKey(item))
					]
				}),
				/* @__PURE__ */ jsxs("div", {
					className: "ps-actions",
					style: {
						position: "absolute",
						right: 8,
						top: 8,
						display: "flex",
						gap: 6
					},
					children: [
						item.hasLocal ? /* @__PURE__ */ jsx("button", {
							type: "button",
							className: "ps-act",
							title: t("act.download"),
							onClick: () => void act(async () => {
								const u = await studio.fullUrl(item.id);
								saveBlob(u, item, isVideo);
								setTimeout(() => URL.revokeObjectURL(u), 1e4);
							}),
							"aria-label": t("act.downloadOf", { title: name }),
							children: /* @__PURE__ */ jsx(Download, {
								size: 16,
								"aria-hidden": true
							})
						}) : /* @__PURE__ */ jsx("button", {
							type: "button",
							className: "ps-act",
							title: t("act.keep"),
							onClick: () => void act(() => studio.keepCopy(item.id), t("act.kept")),
							disabled: !item.remoteUrl,
							"aria-label": t("act.keepOf", { title: name }),
							children: /* @__PURE__ */ jsx(Download, {
								size: 16,
								"aria-hidden": true
							})
						}),
						/* @__PURE__ */ jsx("button", {
							type: "button",
							className: "ps-act",
							title: t("act.copy"),
							disabled: !item.remoteUrl,
							onClick: () => void act(() => navigator.clipboard.writeText(item.remoteUrl ?? ""), t("act.copied")),
							"aria-label": t("act.copyOf", { title: name }),
							children: /* @__PURE__ */ jsx(Copy, {
								size: 16,
								"aria-hidden": true
							})
						}),
						item.hasLocal && /* @__PURE__ */ jsx("button", {
							type: "button",
							className: "ps-act",
							title: t("act.delete"),
							onClick: () => setConfirmDelete(true),
							"aria-label": t("act.deleteOf", { title: name }),
							children: /* @__PURE__ */ jsx(Trash2, {
								size: 16,
								"aria-hidden": true
							})
						})
					]
				})
			]
		}), (thumb.state === "error" || confirmDelete) && /* @__PURE__ */ jsxs("div", {
			style: {
				padding: "8px 10px",
				display: "grid",
				gap: 6
			},
			children: [thumb.state === "error" && /* @__PURE__ */ jsxs("button", {
				type: "button",
				className: "ps-act",
				onClick: thumb.retry,
				"aria-label": t("gallery.retryOf", { title: name }),
				children: [
					/* @__PURE__ */ jsx(RotateCw, {
						size: 14,
						"aria-hidden": true
					}),
					" ",
					t("gallery.retry")
				]
			}), confirmDelete && /* @__PURE__ */ jsxs("div", {
				role: "group",
				"aria-label": t("act.deleteAsk"),
				style: {
					display: "flex",
					gap: 6,
					alignItems: "center",
					flexWrap: "wrap"
				},
				children: [
					/* @__PURE__ */ jsx("span", {
						style: { fontSize: 12 },
						children: t("act.deleteAsk")
					}),
					/* @__PURE__ */ jsx("button", {
						type: "button",
						className: "ps-act",
						autoFocus: true,
						onClick: () => void act(() => studio.deleteLocal(item.id), t("act.deleted")),
						children: t("yes")
					}),
					/* @__PURE__ */ jsx("button", {
						type: "button",
						className: "ps-act",
						onClick: () => setConfirmDelete(false),
						children: t("no")
					})
				]
			})]
		})]
	});
}
/** The large preview: the full photo, or the video playing, with Previous / Next through the gallery (R15). */
function Preview({ t, studio, item, position, onPrev, onNext, onClose, act, retryMs }) {
	const full = useMedia(studio, item.id, "full", true, retryMs);
	const isVideo = item.kind !== "photo";
	const name = item.title || t(kindKey(item));
	return /* @__PURE__ */ jsx("div", {
		"data-testid": "preview",
		children: /* @__PURE__ */ jsx(Lightbox, {
			t,
			title: name,
			position,
			src: full.state === "ready" ? full.url : null,
			video: isVideo,
			loading: full.state === "loading" || full.state === "idle",
			error: full.state === "error" || full.state === "none" ? /* @__PURE__ */ jsxs(Notice, {
				tone: "warn",
				children: [
					t("gallery.previewError"),
					" ",
					/* @__PURE__ */ jsx("button", {
						type: "button",
						className: "ps-link",
						onClick: full.retry,
						children: t("gallery.retry")
					})
				]
			}) : void 0,
			actions: /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsxs("button", {
				type: "button",
				className: "ps-btn",
				disabled: !full.url,
				onClick: () => full.url && saveBlob(full.url, item, isVideo),
				children: [
					/* @__PURE__ */ jsx(Download, {
						size: 16,
						"aria-hidden": true
					}),
					" ",
					/* @__PURE__ */ jsx("span", {
						className: "ps-hide-sm",
						children: t("act.download")
					})
				]
			}), /* @__PURE__ */ jsxs("button", {
				type: "button",
				className: "ps-btn",
				onClick: () => void act(() => studio.openFolder(item.hasLocal ? item.id : void 0)),
				children: [
					/* @__PURE__ */ jsx(FolderOpen, {
						size: 16,
						color: C.yellow,
						"aria-hidden": true
					}),
					" ",
					/* @__PURE__ */ jsx("span", {
						className: "ps-hide-sm",
						children: t("act.folder")
					})
				]
			})] }),
			footer: item.prompt || void 0,
			onPrev,
			onNext,
			onClose
		})
	});
}
// src/portal.tsx
/**
* Buy AI credits, Get Pro, Add money (spec petiht-portal; security rules 20-22).
* The page only asks the backend to open the Petiht portal in the browser: payment stays
* on Petiht's site, the one-time link never reaches the page, and the app shows no price of its own.
* After an opening, the credits and the Pro status are read again on window focus and every
* 15 seconds for 5 minutes: "+N credits added", "You're Pro now".
*/
var WATCH_MS = 3e5;
var EVERY_MS = 15e3;
var COOLDOWN_MS$1 = 2e3;
var Ctx = createContext(null);
function usePortal() {
	return useContext(Ctx);
}
function PortalProvider({ t, studio, signedIn, username, balance, onBalance, everyMs = EVERY_MS, watchMs = WATCH_MS, children }) {
	const [busy, setBusy] = useState(false);
	const [plan, setPlan] = useState({
		isPro: false,
		packageName: null
	});
	const [notes, setNotes] = useState([]);
	const [watching, setWatching] = useState(false);
	const until = useRef(0);
	const last = useRef(balance);
	const wasPro = useRef(null);
	const seq = useRef(0);
	useEffect(() => {
		last.current = balance;
	}, [balance]);
	const note = useCallback((tone, text, testid) => {
		seq.current += 1;
		const n = {
			id: seq.current,
			tone,
			text,
			testid
		};
		setNotes((old) => [n, ...old.filter((x) => x.testid !== testid)].slice(0, 3));
	}, []);
	useEffect(() => {
		if (!signedIn) {
			setPlan({
				isPro: false,
				packageName: null
			});
			wasPro.current = null;
			setWatching(false);
			return;
		}
		studio.accountPlan().then((p) => {
			wasPro.current = p.isPro;
			setPlan(p);
		}).catch(() => void 0);
	}, [signedIn, studio]);
	const check = useCallback(async () => {
		const [c, p] = await Promise.allSettled([studio.credits(), studio.accountPlan()]);
		if (c.status === "fulfilled") {
			const n = c.value.credits ?? c.value.videoCredits;
			if (typeof n === "number") {
				if (last.current != null && n > last.current) note("ok", t("portal.added", { n: credits(n - last.current) }), "portal-added");
				last.current = n;
				onBalance(n);
			}
		}
		if (p.status === "fulfilled") {
			if (wasPro.current === false && p.value.isPro) note("ok", p.value.packageName ? t("portal.proNowPackage", { package: p.value.packageName }) : t("portal.proNow"), "portal-pro");
			if (wasPro.current !== null || p.value.isPro) wasPro.current = p.value.isPro;
			setPlan(p.value);
		}
		if (Date.now() > until.current) setWatching(false);
	}, [
		studio,
		t,
		note,
		onBalance
	]);
	useEffect(() => {
		if (!watching) return;
		const onFocus = () => void check();
		window.addEventListener("focus", onFocus);
		const h = setInterval(() => void check(), everyMs);
		return () => {
			window.removeEventListener("focus", onFocus);
			clearInterval(h);
		};
	}, [
		watching,
		check,
		everyMs
	]);
	const open = useCallback((to) => {
		if (busy) return;
		setBusy(true);
		if (wasPro.current === null) wasPro.current = plan.isPro;
		studio.portal(to).then((r) => {
			setBusy(false);
			if (r.demo) return note("info", t("portal.demo"), "portal-open");
			note("info", t("portal.opened", { name: username ?? "" }), "portal-open");
			until.current = Date.now() + watchMs;
			setWatching(true);
		}, (e) => {
			const err = toStudioError(e);
			note("warn", errorText(t, err.code, err.message), "portal-open");
			setTimeout(() => setBusy(false), COOLDOWN_MS$1);
		});
	}, [
		busy,
		plan.isPro,
		studio,
		t,
		note,
		username,
		watchMs
	]);
	return /* @__PURE__ */ jsxs(Ctx.Provider, {
		value: {
			t,
			busy,
			isPro: plan.isPro,
			packageName: plan.packageName,
			open
		},
		children: [children, notes.length > 0 && /* @__PURE__ */ jsx("div", {
			className: "ps-portal-notes",
			"data-testid": "portal-notes",
			children: notes.map((n) => /* @__PURE__ */ jsxs("div", {
				className: `ps-portal-note ps-portal-note-${n.tone}`,
				role: n.tone === "warn" ? "alert" : "status",
				"data-testid": n.testid,
				children: [
					n.testid === "portal-pro" && /* @__PURE__ */ jsx(Crown, {
						size: 18,
						"aria-hidden": true,
						style: { flex: "none" }
					}),
					n.testid === "portal-added" && /* @__PURE__ */ jsx(Coins, {
						size: 18,
						"aria-hidden": true,
						style: { flex: "none" }
					}),
					/* @__PURE__ */ jsx("span", {
						style: { flex: 1 },
						children: n.text
					}),
					/* @__PURE__ */ jsx("button", {
						type: "button",
						className: "ps-x ps-portal-x",
						"aria-label": t("portal.closeNote"),
						onClick: () => setNotes((o) => o.filter((x) => x.id !== n.id)),
						children: /* @__PURE__ */ jsx(X, {
							size: 14,
							"aria-hidden": true
						})
					})
				]
			}, n.id))
		})]
	});
}
var BUY = {
	credits: {
		key: "portal.buyCredits",
		icon: Coins
	},
	pro: {
		key: "portal.getPro",
		icon: Crown
	},
	topup: {
		key: "portal.addMoney",
		icon: Wallet
	}
};
/** Any of the three buttons. "Get Pro" is left out while the account is Pro. */
function BuyButtons({ targets = [
	"credits",
	"pro",
	"topup"
], compact = false, where }) {
	const p = usePortal();
	if (!p) return null;
	const shown = targets.filter((to) => !(to === "pro" && p.isPro));
	if (shown.length === 0) return null;
	return /* @__PURE__ */ jsx("span", {
		className: compact ? "ps-buy ps-buy-compact" : "ps-buy",
		"data-testid": `buy-${where}`,
		children: shown.map((to) => {
			const { key, icon: Icon } = BUY[to];
			const label = p.t(key);
			const iconOnly = compact && to !== "credits";
			return /* @__PURE__ */ jsxs("button", {
				type: "button",
				className: `ps-btn ps-buy-btn${to === "credits" ? " ps-buy-main" : ""}${iconOnly ? " ps-buy-icon" : ""}`,
				"data-testid": `buy-${where}-${to}`,
				disabled: p.busy,
				"aria-busy": p.busy,
				"aria-label": compact ? label : void 0,
				title: iconOnly ? label : void 0,
				onClick: () => p.open(to),
				children: [/* @__PURE__ */ jsx(Icon, {
					size: 16,
					"aria-hidden": true
				}), iconOnly ? null : /* @__PURE__ */ jsxs(Fragment, { children: [" ", /* @__PURE__ */ jsx("span", {
					className: compact ? "ps-hide-sm" : void 0,
					children: label
				})] })]
			}, to);
		})
	});
}
/** An error's words; for not enough credits and Pro only, the buttons that fix it (PT1.3). */
function ErrorText({ t, code, message }) {
	const text = errorText(t, code, message);
	const targets = code === "NOT_ENOUGH_CREDITS" ? ["credits", "topup"] : code === "PRO_REQUIRED" ? ["pro"] : null;
	if (!targets) return /* @__PURE__ */ jsx(Fragment, { children: text });
	return /* @__PURE__ */ jsxs("span", {
		className: "ps-err-buy",
		children: [
			text,
			" ",
			/* @__PURE__ */ jsx(BuyButtons, {
				targets: [...targets],
				where: code === "PRO_REQUIRED" ? "pro-required" : "no-credits"
			})
		]
	});
}
/** For places that keep an error in state: the words, with the buttons when they help. */
function errorNode(t, code, message) {
	return code === "NOT_ENOUGH_CREDITS" || code === "PRO_REQUIRED" ? /* @__PURE__ */ jsx(ErrorText, {
		t,
		code,
		message
	}) : errorText(t, code, message);
}
// src/halloween.tsx
/**
* The Halloween look (spec halloween-theme): an icon set drawn here, ghost particles and a
* few decorations. Everything is decorative (aria-hidden, no pointer events) and off with
* prefers-reduced-motion. Haiti palette only (security rule 8). Drawn only while the
* Halloween look is on (Settings → Appearance; off by default, Petiht's own look first).
*/
/** One line style for all: 24 px grid, 2 px round strokes, currentColor (like the rest of the page). */
function icon(name, body) {
	const Icon = ({ size = 24, color, style, ...rest }) => /* @__PURE__ */ jsx("svg", {
		xmlns: "http://www.w3.org/2000/svg",
		width: size,
		height: size,
		viewBox: "0 0 24 24",
		fill: "none",
		stroke: "currentColor",
		strokeWidth: 2,
		strokeLinecap: "round",
		strokeLinejoin: "round",
		"data-icon": name,
		style: {
			color,
			...style
		},
		...rest,
		children: body
	});
	Icon.displayName = `Halloween(${name})`;
	return Icon;
}
var PotionIcon = icon("potion", /* @__PURE__ */ jsxs(Fragment, { children: [
	/* @__PURE__ */ jsx("path", { d: "M9.5 3h5" }),
	/* @__PURE__ */ jsx("path", { d: "M10.5 3v4.4a6.5 6.5 0 1 0 3 0V3" }),
	/* @__PURE__ */ jsx("path", { d: "M6.2 14.5h11.6" }),
	/* @__PURE__ */ jsx("circle", {
		cx: "10",
		cy: "17.3",
		r: "0.9",
		fill: "currentColor",
		stroke: "none"
	}),
	/* @__PURE__ */ jsx("circle", {
		cx: "13.6",
		cy: "16.6",
		r: "0.7",
		fill: "currentColor",
		stroke: "none"
	})
] }));
icon("ghost", /* @__PURE__ */ jsxs(Fragment, { children: [
	/* @__PURE__ */ jsx("path", { d: "M5 21V10a7 7 0 0 1 14 0v11l-2.3-1.8-2.3 1.8-2.4-1.8-2.4 1.8-2.3-1.8Z" }),
	/* @__PURE__ */ jsx("circle", {
		cx: "9.5",
		cy: "10.5",
		r: "1.1",
		fill: "currentColor",
		stroke: "none"
	}),
	/* @__PURE__ */ jsx("circle", {
		cx: "14.5",
		cy: "10.5",
		r: "1.1",
		fill: "currentColor",
		stroke: "none"
	}),
	/* @__PURE__ */ jsx("path", { d: "M11 14.5a1.2 1.2 0 0 0 2 0" })
] }));
var BatIcon = icon("bat", /* @__PURE__ */ jsx(Fragment, { children: /* @__PURE__ */ jsx("path", {
	d: "M1.5 9.5c2.7-.9 5.2-.4 6.8 1L9.6 7.6l1.2 1.5h2.4l1.2-1.5 1.3 2.9c1.6-1.4 4.1-1.9 6.8-1-1.7 1.5-2.2 3.5-2 5.6-1.5-1-3.3-1.2-4.8-.4-.3 1.6-1.6 2.9-3.7 3.7-2.1-.8-3.4-2.1-3.7-3.7-1.5-.8-3.3-.6-4.8.4.2-2.1-.3-4.1-2-5.6Z",
	fill: "currentColor",
	strokeWidth: 1
}) }));
var CauldronIcon = icon("cauldron", /* @__PURE__ */ jsxs(Fragment, { children: [
	/* @__PURE__ */ jsx("path", { d: "M3.5 10.5h17" }),
	/* @__PURE__ */ jsx("path", { d: "M5 10.5c0 4.6 3 7.6 7 7.6s7-3 7-7.6" }),
	/* @__PURE__ */ jsx("path", { d: "M7.5 17 6 20.5M16.5 17l1.5 3.5" }),
	/* @__PURE__ */ jsx("circle", {
		cx: "9.5",
		cy: "6.5",
		r: "1.6"
	}),
	/* @__PURE__ */ jsx("circle", {
		cx: "14.2",
		cy: "5",
		r: "1.1"
	}),
	/* @__PURE__ */ jsx("circle", {
		cx: "12",
		cy: "2.4",
		r: "0.6",
		fill: "currentColor",
		stroke: "none"
	})
] }));
icon("witch-hat", /* @__PURE__ */ jsxs(Fragment, { children: [
	/* @__PURE__ */ jsx("path", { d: "M3 18.2c2.6 1.7 15.4 1.7 18 0" }),
	/* @__PURE__ */ jsx("path", { d: "m6.8 17.6 4.4-13.3a.6.6 0 0 1 1.1-.1l1.6 4.3-1.3.7 4.6 8.4" }),
	/* @__PURE__ */ jsx("path", { d: "M8 14.4h8.2" })
] }));
icon("pumpkin", /* @__PURE__ */ jsxs(Fragment, { children: [
	/* @__PURE__ */ jsx("path", { d: "M12 6.2V3.8c0-.8.6-1.4 1.6-1.3" }),
	/* @__PURE__ */ jsx("path", { d: "M12 6.2c-2-1.2-5-.8-6.8 1.3-1.9 2.3-1.9 7.1 0 9.6 1.8 2.4 4.6 2.6 6.8 1.5 2.2 1.1 5 .9 6.8-1.5 1.9-2.5 1.9-7.3 0-9.6C17 5.4 14 5 12 6.2Z" }),
	/* @__PURE__ */ jsx("path", {
		d: "m8.2 11.4 1.3-1.8 1.3 1.8Z",
		fill: "currentColor"
	}),
	/* @__PURE__ */ jsx("path", {
		d: "m13.2 11.4 1.3-1.8 1.3 1.8Z",
		fill: "currentColor"
	}),
	/* @__PURE__ */ jsx("path", { d: "m8 14.4 1.3 1 1.4-1 1.3 1 1.3-1 1.4 1 1.3-1" })
] }));
var MoonStarIcon = icon("moon-star", /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx("path", { d: "M19.5 14.6A8 8 0 1 1 9.4 4.5a6.4 6.4 0 0 0 10.1 10.1Z" }), /* @__PURE__ */ jsx("path", {
	d: "m17 3 .6 1.5L19 5l-1.4.6L17 7l-.6-1.4L15 5l1.4-.5Z",
	fill: "currentColor",
	strokeWidth: 1
})] }));
icon("candle", /* @__PURE__ */ jsxs(Fragment, { children: [
	/* @__PURE__ */ jsx("path", { d: "M12 3c1.6 1.8 2.1 3 2.1 4.1a2.1 2.1 0 0 1-4.2 0c0-1.1.5-2.3 2.1-4.1Z" }),
	/* @__PURE__ */ jsx("path", { d: "M9 11h6v10H9Z" }),
	/* @__PURE__ */ jsx("path", { d: "M11.2 11v2.8" }),
	/* @__PURE__ */ jsx("path", { d: "M5.5 21h13" })
] }));
icon("spell-book", /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx("path", { d: "M4.5 19V5a2 2 0 0 1 2-2H19v16H6.5a2 2 0 0 0 0 4H19" }), /* @__PURE__ */ jsx("path", {
	d: "m12 6.5.9 1.9 2.1.3-1.5 1.5.4 2.1-1.9-1-1.9 1 .4-2.1L9 8.7l2.1-.3Z",
	fill: "currentColor",
	strokeWidth: 1
})] }));
var WandIcon = icon("wand", /* @__PURE__ */ jsxs(Fragment, { children: [
	/* @__PURE__ */ jsx("path", { d: "m4 20 11-11" }),
	/* @__PURE__ */ jsx("path", { d: "m14 7 3 3" }),
	/* @__PURE__ */ jsx("path", {
		d: "m18 2.5.6 1.6 1.6.6-1.6.6L18 6.9l-.6-1.6-1.6-.6 1.6-.6Z",
		fill: "currentColor",
		strokeWidth: 1
	}),
	/* @__PURE__ */ jsx("path", { d: "M8 3.5v2.5M6.8 4.8h2.5" }),
	/* @__PURE__ */ jsx("path", { d: "M20 11v2.5M18.8 12.2h2.5" })
] }));
/** A small seeded random, so the particles are the same on every render. */
function rand(seed) {
	let s = seed;
	return () => {
		s = s * 16807 % 2147483647;
		return (s - 1) / 2147483646;
	};
}
var GHOST_PATH = "M2 22V9a8 8 0 0 1 16 0v13l-2.7-2-2.6 2-2.7-2-2.7 2-2.6-2Z";
/** Ghosts and embers drifting up over the page (HW1). Hidden with reduced motion (CSS). */
function GhostParticles({ ghosts = 12, embers = 10 }) {
	const parts = useMemo(() => {
		const r = rand(20261031);
		return {
			g: Array.from({ length: ghosts }, (_, i) => ({
				key: `g${i}`,
				left: 3 + r() * 92,
				size: 18 + Math.round(r() * 26),
				dur: 18 + r() * 16,
				delay: r() * 30,
				sway: 10 + Math.round(r() * 22),
				opacity: .1 + r() * .1,
				tilt: -8 + r() * 16
			})),
			e: Array.from({ length: embers }, (_, i) => ({
				key: `e${i}`,
				left: 2 + r() * 96,
				size: 3 + Math.round(r() * 3),
				dur: 12 + r() * 12,
				delay: r() * 24,
				sway: 6 + Math.round(r() * 14),
				opacity: .25 + r() * .25,
				tilt: 0
			}))
		};
	}, [ghosts, embers]);
	const style = (p) => ({
		left: `${p.left}%`,
		width: p.size,
		animationDuration: `${p.dur}s`,
		animationDelay: `-${p.delay}s`,
		["--ps-o"]: p.opacity,
		["--ps-sway"]: `${p.sway}px`,
		["--ps-tilt"]: `${p.tilt}deg`
	});
	return /* @__PURE__ */ jsxs("div", {
		className: "ps-spooky",
		"aria-hidden": "true",
		"data-testid": "ghost-particles",
		children: [parts.g.map((p) => /* @__PURE__ */ jsx("span", {
			className: "ps-rise",
			style: style(p),
			"data-kind": "ghost",
			children: /* @__PURE__ */ jsxs("svg", {
				className: "ps-sway",
				viewBox: "0 0 20 24",
				width: p.size,
				height: p.size * 1.2,
				style: { animationDuration: `${3 + p.dur % 3}s` },
				children: [
					/* @__PURE__ */ jsx("path", {
						d: GHOST_PATH,
						fill: C.text
					}),
					/* @__PURE__ */ jsx("circle", {
						cx: "7",
						cy: "9.5",
						r: "1.4",
						fill: C.page
					}),
					/* @__PURE__ */ jsx("circle", {
						cx: "13",
						cy: "9.5",
						r: "1.4",
						fill: C.page
					}),
					/* @__PURE__ */ jsx("ellipse", {
						cx: "10",
						cy: "14",
						rx: "1.3",
						ry: "1.7",
						fill: C.page
					})
				]
			})
		}, p.key)), parts.e.map((p) => /* @__PURE__ */ jsx("span", {
			className: "ps-rise",
			style: style(p),
			"data-kind": "ember",
			children: /* @__PURE__ */ jsx("span", {
				className: "ps-sway ps-ember",
				style: {
					width: p.size,
					height: p.size,
					animationDuration: `${2 + p.dur % 2}s`
				}
			})
		}, p.key))]
	});
}
/** Two small bats over the header (HW4). */
function HeaderBats() {
	const bat = (cls) => /* @__PURE__ */ jsx("svg", {
		className: `ps-bat ${cls}`,
		viewBox: "0 0 24 13",
		width: "34",
		height: "18",
		children: /* @__PURE__ */ jsx("path", {
			d: "M12 4.6c.8 0 1.3-.9 1.4-1.8l1.4 1.5c1.6-.9 3.9-1.3 6.7-.6-1.4 1.1-2.1 2.8-2 4.8-1.4-1-3-1.3-4.3-.7.1 1.5-.5 3-1.7 4-.5-1.1-.9-1.6-1.5-1.6s-1 .5-1.5 1.6c-1.2-1-1.8-2.5-1.7-4-1.3-.6-2.9-.3-4.3.7.1-2-.6-3.7-2-4.8 2.8-.7 5.1-.3 6.7.6l1.4-1.5c.1.9.6 1.8 1.4 1.8Z",
			fill: "#8C95A1"
		})
	});
	return /* @__PURE__ */ jsxs("span", {
		className: "ps-bats",
		"aria-hidden": "true",
		"data-testid": "header-bats",
		children: [bat("ps-bat-a"), bat("ps-bat-b")]
	});
}
// src/haunted.tsx
var BAT = "M12 4.6c.8 0 1.3-.9 1.4-1.8l1.4 1.5c1.6-.9 3.9-1.3 6.7-.6-1.4 1.1-2.1 2.8-2 4.8-1.4-1-3-1.3-4.3-.7.1 1.5-.5 3-1.7 4-.5-1.1-.9-1.6-1.5-1.6s-1 .5-1.5 1.6c-1.2-1-1.8-2.5-1.7-4-1.3-.6-2.9-.3-4.3.7.1-2-.6-3.7-2-4.8 2.8-.7 5.1-.3 6.7.6l1.4-1.5c.1.9.6 1.8 1.4 1.8Z";
function JackOLantern({ width, className }) {
	return /* @__PURE__ */ jsxs("svg", {
		className,
		viewBox: "0 0 120 110",
		width,
		height: width * 110 / 120,
		children: [
			/* @__PURE__ */ jsx("defs", { children: /* @__PURE__ */ jsxs("radialGradient", {
				id: "ps-pk",
				cx: "45%",
				cy: "40%",
				r: "65%",
				children: [
					/* @__PURE__ */ jsx("stop", {
						offset: "0",
						stopColor: "#FFA33A"
					}),
					/* @__PURE__ */ jsx("stop", {
						offset: "0.7",
						stopColor: "#E26A12"
					}),
					/* @__PURE__ */ jsx("stop", {
						offset: "1",
						stopColor: "#9A3F08"
					})
				]
			}) }),
			/* @__PURE__ */ jsx("path", {
				d: "M58 18c-2-8 2-14 9-16l3 3c-5 2-7 7-5 13Z",
				fill: "#4E5A1C"
			}),
			/* @__PURE__ */ jsx("ellipse", {
				cx: "38",
				cy: "62",
				rx: "30",
				ry: "40",
				fill: "url(#ps-pk)"
			}),
			/* @__PURE__ */ jsx("ellipse", {
				cx: "82",
				cy: "62",
				rx: "30",
				ry: "40",
				fill: "url(#ps-pk)"
			}),
			/* @__PURE__ */ jsx("ellipse", {
				cx: "60",
				cy: "62",
				rx: "30",
				ry: "44",
				fill: "url(#ps-pk)"
			}),
			/* @__PURE__ */ jsx("path", {
				d: "M60 18c-9 14-9 74 0 88M60 18c9 14 9 74 0 88",
				stroke: "#A9480B",
				strokeWidth: "2",
				fill: "none",
				opacity: ".7"
			}),
			/* @__PURE__ */ jsx("path", {
				d: "m30 50 14-12 8 16Z M90 50 76 38l-8 16Z M60 58l-6 10h12Z",
				fill: "#FFE27A"
			}),
			/* @__PURE__ */ jsx("path", {
				d: "M28 74c8 14 56 14 64 0l-8 4-5-5-6 6-6-6-6 6-6-6-6 6-5-5Z",
				fill: "#FFE27A"
			})
		]
	});
}
function HauntedScene({ t }) {
	return /* @__PURE__ */ jsxs("div", {
		className: "ps-scene",
		"aria-hidden": "true",
		"data-testid": "haunted-scene",
		children: [
			/* @__PURE__ */ jsx("div", { className: "ps-moon-glow" }),
			/* @__PURE__ */ jsxs("svg", {
				className: "ps-moon",
				viewBox: "0 0 200 200",
				width: "170",
				height: "170",
				children: [
					/* @__PURE__ */ jsx("defs", { children: /* @__PURE__ */ jsxs("radialGradient", {
						id: "ps-mn",
						cx: "42%",
						cy: "38%",
						r: "62%",
						children: [
							/* @__PURE__ */ jsx("stop", {
								offset: "0",
								stopColor: "#FFE2A0"
							}),
							/* @__PURE__ */ jsx("stop", {
								offset: "0.55",
								stopColor: "#F8A33E"
							}),
							/* @__PURE__ */ jsx("stop", {
								offset: "1",
								stopColor: "#C8631B"
							})
						]
					}) }),
					/* @__PURE__ */ jsx("circle", {
						cx: "100",
						cy: "100",
						r: "92",
						fill: "url(#ps-mn)"
					}),
					/* @__PURE__ */ jsxs("g", {
						fill: "#B4561A",
						opacity: ".35",
						children: [
							/* @__PURE__ */ jsx("circle", {
								cx: "70",
								cy: "80",
								r: "14"
							}),
							/* @__PURE__ */ jsx("circle", {
								cx: "128",
								cy: "64",
								r: "9"
							}),
							/* @__PURE__ */ jsx("circle", {
								cx: "118",
								cy: "128",
								r: "18"
							}),
							/* @__PURE__ */ jsx("circle", {
								cx: "62",
								cy: "134",
								r: "8"
							})
						]
					})
				]
			}),
			/* @__PURE__ */ jsxs("svg", {
				className: "ps-house",
				viewBox: "0 0 200 170",
				width: "170",
				height: "145",
				children: [/* @__PURE__ */ jsxs("g", {
					fill: "#0A0604",
					children: [
						/* @__PURE__ */ jsx("path", { d: "M0 170c40-14 160-14 200 0Z" }),
						/* @__PURE__ */ jsx("path", { d: "M14 168v-44h172v44Z" }),
						/* @__PURE__ */ jsx("path", { d: "M85 168V55h30v113Z" }),
						/* @__PURE__ */ jsx("path", { d: "M80 58 100 0l20 58Z" }),
						/* @__PURE__ */ jsx("path", { d: "M30 124V80h45v44Z" }),
						/* @__PURE__ */ jsx("path", { d: "M24 83 52 50l29 33Z" }),
						/* @__PURE__ */ jsx("path", { d: "M135 124V70h25v54Z" }),
						/* @__PURE__ */ jsx("path", { d: "M130 72 147 30l18 42Z" }),
						/* @__PURE__ */ jsx("path", { d: "M16 126v-24h14v24Z M12 104 23 80l11 24Z" })
					]
				}), /* @__PURE__ */ jsxs("g", {
					fill: "#FFB13B",
					children: [
						/* @__PURE__ */ jsx("rect", {
							x: "93",
							y: "70",
							width: "6",
							height: "10",
							rx: "3"
						}),
						/* @__PURE__ */ jsx("rect", {
							x: "102",
							y: "70",
							width: "6",
							height: "10",
							rx: "3"
						}),
						/* @__PURE__ */ jsx("rect", {
							x: "95",
							y: "100",
							width: "10",
							height: "14",
							rx: "5"
						}),
						/* @__PURE__ */ jsx("rect", {
							x: "40",
							y: "92",
							width: "8",
							height: "10",
							rx: "1"
						}),
						/* @__PURE__ */ jsx("rect", {
							x: "58",
							y: "92",
							width: "8",
							height: "10",
							rx: "1"
						}),
						/* @__PURE__ */ jsx("rect", {
							x: "143",
							y: "85",
							width: "8",
							height: "11",
							rx: "4"
						}),
						/* @__PURE__ */ jsx("rect", {
							x: "24",
							y: "134",
							width: "8",
							height: "10"
						}),
						/* @__PURE__ */ jsx("rect", {
							x: "60",
							y: "136",
							width: "9",
							height: "12"
						}),
						/* @__PURE__ */ jsx("rect", {
							x: "128",
							y: "136",
							width: "9",
							height: "12"
						}),
						/* @__PURE__ */ jsx("rect", {
							x: "164",
							y: "136",
							width: "9",
							height: "12"
						}),
						/* @__PURE__ */ jsx("path", { d: "M93 168v-14a7 7 0 0 1 14 0v14Z" })
					]
				})]
			}),
			/* @__PURE__ */ jsx("svg", {
				className: "ps-scene-bats",
				viewBox: "0 0 320 90",
				width: "320",
				height: "90",
				children: /* @__PURE__ */ jsxs("g", {
					fill: "#060302",
					children: [
						/* @__PURE__ */ jsx("path", {
							d: BAT,
							transform: "translate(10 40) scale(2.2)"
						}),
						/* @__PURE__ */ jsx("path", {
							d: BAT,
							transform: "translate(120 8) scale(1.6)"
						}),
						/* @__PURE__ */ jsx("path", {
							d: BAT,
							transform: "translate(250 30) scale(1.3)"
						}),
						/* @__PURE__ */ jsx("path", {
							d: BAT,
							transform: "translate(200 62) scale(1)"
						})
					]
				})
			}),
			/* @__PURE__ */ jsx("svg", {
				className: "ps-tree",
				viewBox: "0 0 220 320",
				width: "210",
				height: "305",
				children: /* @__PURE__ */ jsxs("g", {
					fill: "#060403",
					children: [
						/* @__PURE__ */ jsx("path", { d: "M0 0h46c-6 46 8 80 2 128-4 40-22 76-48 96Z" }),
						/* @__PURE__ */ jsx("path", { d: "M34 62c42-10 74-32 116-72l7 5c-32 42-74 70-118 84Z" }),
						/* @__PURE__ */ jsx("path", { d: "M38 118c54 0 96 22 138 66l-5 6c-42-34-84-50-133-55Z" }),
						/* @__PURE__ */ jsx("path", { d: "M120 12 144-6l4 4-21 18Z M150 158l30 4v6l-32-3Z M92 32l10-30 6 2-9 30Z M110 150l8 34-6 2-9-33Z" }),
						/* @__PURE__ */ jsx("path", { d: "M40 200c30 6 56 22 78 50l-5 5c-24-24-48-38-76-45Z" })
					]
				})
			}),
			/* @__PURE__ */ jsxs("svg", {
				className: "ps-web-big",
				viewBox: "0 0 140 140",
				width: "140",
				height: "140",
				children: [
					/* @__PURE__ */ jsxs("g", {
						fill: "none",
						stroke: "#BDB2A4",
						strokeOpacity: ".32",
						strokeWidth: "1.1",
						strokeLinecap: "round",
						children: [/* @__PURE__ */ jsx("path", { d: "M140 0 30 110M140 0 70 128M140 0 6 60M140 0 108 138M140 0 2 18" }), /* @__PURE__ */ jsx("path", { d: "M116 0c4 14 8 22 24 24M92 0c6 22 16 36 48 44M66 0c8 30 26 52 74 66M40 0c10 38 38 68 100 88M14 0c12 48 50 86 126 110" })]
					}),
					/* @__PURE__ */ jsx("path", {
						d: "M78 52v26",
						stroke: "#BDB2A4",
						strokeOpacity: ".4"
					}),
					/* @__PURE__ */ jsx("path", {
						d: "M72 80c0-6 12-6 12 0s-12 8-12 0Z M70 78l-5-3M70 82l-5 3M86 78l5-3M86 82l5 3",
						fill: "#0A0605",
						stroke: "#0A0605",
						strokeWidth: "1.4"
					})
				]
			}),
			/* @__PURE__ */ jsxs("svg", {
				className: "ps-cauldron",
				viewBox: "0 0 140 160",
				width: "118",
				height: "135",
				children: [
					/* @__PURE__ */ jsxs("g", {
						className: "ps-smoke",
						fill: "none",
						stroke: "#7DFF4A",
						strokeLinecap: "round",
						children: [/* @__PURE__ */ jsx("path", {
							d: "M58 64c-10-12 8-20-2-34s6-22 2-30",
							strokeWidth: "6",
							opacity: ".35"
						}), /* @__PURE__ */ jsx("path", {
							d: "M82 64c10-14-6-22 4-36s-4-18 2-26",
							strokeWidth: "5",
							opacity: ".28"
						})]
					}),
					/* @__PURE__ */ jsx("path", {
						d: "M30 140c6-10 14-14 22-10l-6 14Z M110 140c-6-10-14-14-22-10l6 14Z",
						fill: "#141210"
					}),
					/* @__PURE__ */ jsx("path", {
						d: "M44 146c4-12 10-18 14-10 2-10 10-16 12-4 4-10 12-12 14 2 4-6 10-4 10 12Z",
						fill: "#FF8A1F",
						opacity: ".85"
					}),
					/* @__PURE__ */ jsx("path", {
						d: "M20 76c0 42 22 62 50 62s50-20 50-62Z",
						fill: "#100E0C"
					}),
					/* @__PURE__ */ jsx("ellipse", {
						cx: "70",
						cy: "76",
						rx: "54",
						ry: "11",
						fill: "#22201D"
					}),
					/* @__PURE__ */ jsx("ellipse", {
						cx: "70",
						cy: "76",
						rx: "47",
						ry: "7.5",
						fill: "#6BFF3A",
						className: "ps-brew"
					}),
					/* @__PURE__ */ jsxs("g", {
						fill: "#B8FF8F",
						children: [
							/* @__PURE__ */ jsx("circle", {
								cx: "52",
								cy: "74",
								r: "3"
							}),
							/* @__PURE__ */ jsx("circle", {
								cx: "84",
								cy: "73",
								r: "2.2"
							}),
							/* @__PURE__ */ jsx("circle", {
								cx: "70",
								cy: "77",
								r: "1.6"
							})
						]
					}),
					/* @__PURE__ */ jsx("path", {
						d: "M34 92c4 20 16 32 34 36",
						stroke: "#3A3530",
						strokeWidth: "3",
						fill: "none",
						opacity: ".6"
					})
				]
			}),
			/* @__PURE__ */ jsxs("svg", {
				className: "ps-lantern",
				viewBox: "0 0 60 130",
				width: "44",
				height: "96",
				children: [
					/* @__PURE__ */ jsx("path", {
						d: "M30 0v26",
						stroke: "#1C140C",
						strokeWidth: "2"
					}),
					/* @__PURE__ */ jsx("path", {
						d: "M18 34 30 24l12 10Z",
						fill: "#20160D"
					}),
					/* @__PURE__ */ jsx("rect", {
						x: "16",
						y: "34",
						width: "28",
						height: "44",
						rx: "4",
						fill: "#FFB347",
						className: "ps-lamp"
					}),
					/* @__PURE__ */ jsx("path", {
						d: "M16 34h28M16 78h28M30 34v44M16 56h28",
						stroke: "#24180E",
						strokeWidth: "2.4"
					}),
					/* @__PURE__ */ jsx("path", {
						d: "M14 78h32l-6 8H20Z",
						fill: "#20160D"
					})
				]
			}),
			/* @__PURE__ */ jsx(JackOLantern, {
				width: 92,
				className: "ps-jack"
			}),
			/* @__PURE__ */ jsxs("svg", {
				className: "ps-ghost-big",
				viewBox: "0 0 160 200",
				width: "150",
				height: "188",
				children: [
					/* @__PURE__ */ jsx("defs", { children: /* @__PURE__ */ jsxs("radialGradient", {
						id: "ps-gh",
						cx: "50%",
						cy: "35%",
						r: "70%",
						children: [/* @__PURE__ */ jsx("stop", {
							offset: "0",
							stopColor: "#F4F1EC",
							stopOpacity: ".55"
						}), /* @__PURE__ */ jsx("stop", {
							offset: "1",
							stopColor: "#F4F1EC",
							stopOpacity: "0"
						})]
					}) }),
					/* @__PURE__ */ jsx("path", {
						d: "M50 60c0-30 18-46 34-46s32 16 32 46l26-34c6-4 12 2 8 8l-24 42c6 30 8 60 4 110-12-10-22-6-30 4-8-12-18-12-26 0-8-10-18-14-30-4 2-40 4-74 10-100L24 50c-4-6 2-12 8-8Z",
						fill: "url(#ps-gh)"
					}),
					/* @__PURE__ */ jsx("ellipse", {
						cx: "72",
						cy: "58",
						rx: "6",
						ry: "9",
						fill: "#120C08",
						opacity: ".7"
					}),
					/* @__PURE__ */ jsx("ellipse", {
						cx: "96",
						cy: "58",
						rx: "6",
						ry: "9",
						fill: "#120C08",
						opacity: ".7"
					}),
					/* @__PURE__ */ jsx("ellipse", {
						cx: "84",
						cy: "84",
						rx: "8",
						ry: "12",
						fill: "#120C08",
						opacity: ".6"
					})
				]
			}),
			/* @__PURE__ */ jsx("svg", {
				className: "ps-fence",
				viewBox: "0 0 200 130",
				width: "170",
				height: "110",
				children: /* @__PURE__ */ jsxs("g", {
					fill: "#050302",
					children: [/* @__PURE__ */ jsx("path", { d: "M0 64h200v6H0Z M0 112h200v6H0Z" }), Array.from({ length: 9 }, (_, i) => /* @__PURE__ */ jsx("path", { d: `M${10 + i * 22} 130V30l-5 4 7-18 7 18-5-4v100Z` }, i))]
				})
			}),
			/* @__PURE__ */ jsx(JackOLantern, {
				width: 128,
				className: "ps-jack-low"
			}),
			/* @__PURE__ */ jsx(JackOLantern, {
				width: 56,
				className: "ps-jack-small"
			}),
			/* @__PURE__ */ jsxs("div", {
				className: "ps-tomb",
				children: [/* @__PURE__ */ jsxs("svg", {
					viewBox: "0 0 160 210",
					width: "150",
					height: "196",
					children: [
						/* @__PURE__ */ jsx("defs", { children: /* @__PURE__ */ jsxs("linearGradient", {
							id: "ps-st",
							x1: "0",
							y1: "0",
							x2: "1",
							y2: "1",
							children: [/* @__PURE__ */ jsx("stop", {
								offset: "0",
								stopColor: "#6B655E"
							}), /* @__PURE__ */ jsx("stop", {
								offset: "1",
								stopColor: "#2C2825"
							})]
						}) }),
						/* @__PURE__ */ jsx("path", {
							d: "M18 210V74a62 62 0 0 1 124 0v136Z",
							fill: "url(#ps-st)"
						}),
						/* @__PURE__ */ jsx("path", {
							d: "M40 40c6 10 2 16 8 24M120 150l-10 14 6 10",
							stroke: "#24201D",
							strokeWidth: "2",
							fill: "none"
						}),
						/* @__PURE__ */ jsx("path", {
							d: "M126 210c-2-14 2-22 6-26l2 6c2-6 6-8 8-4 2-4 6-4 6 2 4-2 6 2 4 8l-6 14Z",
							fill: "#D9CFC0"
						})
					]
				}), /* @__PURE__ */ jsx("div", {
					className: "ps-tomb-text",
					children: t("hw.tombstone")
				})]
			}),
			/* @__PURE__ */ jsx("div", { className: "ps-fog ps-fog-a" }),
			/* @__PURE__ */ jsx("div", { className: "ps-fog ps-fog-b" })
		]
	});
}
/** A small witch hat on the logo. */
function LogoHat() {
	return /* @__PURE__ */ jsxs("svg", {
		className: "ps-logo-hat",
		viewBox: "0 0 64 48",
		width: "58",
		height: "44",
		"aria-hidden": "true",
		children: [
			/* @__PURE__ */ jsx("path", {
				d: "M4 40c10 6 46 6 56 0-8-4-48-4-56 0Z",
				fill: "#0F0A07",
				stroke: "#3A2A1A",
				strokeWidth: "1.5"
			}),
			/* @__PURE__ */ jsx("path", {
				d: "M18 39 30 6c2-4 7-4 8 1l2 10-5 3 13 19Z",
				fill: "#120C08",
				stroke: "#3A2A1A",
				strokeWidth: "1.5"
			}),
			/* @__PURE__ */ jsx("path", {
				d: "M20 33h26l2 5H18Z",
				fill: "#E87A1C"
			})
		]
	});
}
/** The blood drip under the Make button (red, the Make button's own colour). */
function MakeDrip() {
	return /* @__PURE__ */ jsx("svg", {
		className: "ps-drip",
		viewBox: "0 0 120 22",
		preserveAspectRatio: "none",
		"aria-hidden": "true",
		children: /* @__PURE__ */ jsx("path", {
			d: "M0 0h120v4c-6 0-7 3-8 8-1 6-6 6-6 0 0-4-3-6-7-6-5 0-5 4-6 12-1 6-7 6-7 0 0-7-3-10-9-10-5 0-6 3-7 7-1 5-6 5-6 0 0-5-4-7-10-7-5 0-6 3-7 9-1 7-7 7-7 0 0-6-3-9-8-9-3 0-5 2-6 5-1 4-6 4-6 0Z",
			fill: "currentColor"
		})
	});
}
var CameraIcon = icon("camera", /* @__PURE__ */ jsxs(Fragment, { children: [
	/* @__PURE__ */ jsx("circle", {
		cx: "7",
		cy: "5.5",
		r: "2.5"
	}),
	/* @__PURE__ */ jsx("circle", {
		cx: "13.5",
		cy: "5.5",
		r: "2.5"
	}),
	/* @__PURE__ */ jsx("path", { d: "M3 10h13v9H3Z" }),
	/* @__PURE__ */ jsx("path", { d: "m16 13 5-3v9l-5-3" })
] }));
var CrystalBallIcon = icon("crystal-ball", /* @__PURE__ */ jsxs(Fragment, { children: [
	/* @__PURE__ */ jsx("circle", {
		cx: "12",
		cy: "10",
		r: "7"
	}),
	/* @__PURE__ */ jsx("path", { d: "M8.5 8.5a4 4 0 0 1 3-2.5" }),
	/* @__PURE__ */ jsx("path", {
		d: "m14.5 9 .5 1.2 1.2.5-1.2.5-.5 1.2-.5-1.2-1.2-.5 1.2-.5Z",
		fill: "currentColor",
		strokeWidth: 1
	}),
	/* @__PURE__ */ jsx("path", { d: "M7 16.5 5 21h14l-2-4.5" })
] }));
var ChestIcon = icon("chest", /* @__PURE__ */ jsxs(Fragment, { children: [
	/* @__PURE__ */ jsx("path", { d: "M3 11a5 5 0 0 1 5-5h8a5 5 0 0 1 5 5v9H3Z" }),
	/* @__PURE__ */ jsx("path", { d: "M3 12h18" }),
	/* @__PURE__ */ jsx("path", {
		d: "M10.5 10.5h3v4h-3Z",
		fill: "currentColor"
	}),
	/* @__PURE__ */ jsx("path", { d: "M7 6v14M17 6v14" })
] }));
var QuillIcon = icon("quill", /* @__PURE__ */ jsxs(Fragment, { children: [
	/* @__PURE__ */ jsx("path", { d: "M20 3c-6 0-12 4-14 12l-2 6" }),
	/* @__PURE__ */ jsx("path", { d: "M20 3c0 6-4 11-11 13" }),
	/* @__PURE__ */ jsx("path", { d: "M9 9h5M7.5 12.5h4" })
] }));
var SpellBookOpenIcon = icon("spell-book", /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx("path", { d: "M4.5 19V5a2 2 0 0 1 2-2H19v16H6.5a2 2 0 0 0 0 4H19" }), /* @__PURE__ */ jsx("path", {
	d: "m12 6.5.9 1.9 2.1.3-1.5 1.5.4 2.1-1.9-1-1.9 1 .4-2.1L9 8.7l2.1-.3Z",
	fill: "currentColor",
	strokeWidth: 1
})] }));
var SkullIcon = icon("skull", /* @__PURE__ */ jsxs(Fragment, { children: [
	/* @__PURE__ */ jsx("path", { d: "M12 3a8 8 0 0 0-5 14.2V20h10v-2.8A8 8 0 0 0 12 3Z" }),
	/* @__PURE__ */ jsx("circle", {
		cx: "9",
		cy: "11.5",
		r: "1.8",
		fill: "currentColor"
	}),
	/* @__PURE__ */ jsx("circle", {
		cx: "15",
		cy: "11.5",
		r: "1.8",
		fill: "currentColor"
	}),
	/* @__PURE__ */ jsx("path", { d: "M10 20v-2M14 20v-2M12 14.5l-.8 1.5h1.6Z" })
] }));
var HauntedHouseIcon = icon("haunted-house", /* @__PURE__ */ jsxs(Fragment, { children: [
	/* @__PURE__ */ jsx("path", { d: "M3 21V12l4-3 4 3v9" }),
	/* @__PURE__ */ jsx("path", { d: "M11 21V8l3-5 3 5v13" }),
	/* @__PURE__ */ jsx("path", { d: "M17 21v-6h4v6" }),
	/* @__PURE__ */ jsx("path", { d: "M2 21h20" }),
	/* @__PURE__ */ jsx("path", { d: "M13.2 11h1.6M6.2 15h1.6" })
] }));
var PictureIcon = icon("picture", /* @__PURE__ */ jsxs(Fragment, { children: [
	/* @__PURE__ */ jsx("rect", {
		x: "3",
		y: "4",
		width: "18",
		height: "16",
		rx: "2"
	}),
	/* @__PURE__ */ jsx("circle", {
		cx: "9",
		cy: "10",
		r: "2"
	}),
	/* @__PURE__ */ jsx("path", { d: "m21 16-5-5-9 9" })
] }));
// src/content.tsx
/**
* Content Crew (spec content-crew): a week plan with Petiht's price per item and ONE
* total, one confirmation for that total (rule 9), and post drafts the user previews and
* posts (rule 10). `TotalConfirm` is shared by every "several paid items" flow.
*/
var DRAFTS_SHOWN = 4;
var DAYS$1 = [
	"mon",
	"tue",
	"wed",
	"thu",
	"fri",
	"sat",
	"sun"
];
/** One total, labelled as the sum of Petiht's prices, and one yes for it (rule 9). */
function TotalConfirm({ t, total, count, loading, blocked, onConfirm, makeLabel, askKey = "total.ask", label }) {
	const [confirming, setConfirming] = useState(false);
	const [busy, setBusy] = useState(false);
	useEffect(() => setConfirming(false), [total, count]);
	return /* @__PURE__ */ jsxs("div", { children: [
		/* @__PURE__ */ jsxs("div", {
			className: "ps-on-light",
			"data-testid": "total-card",
			"aria-live": "polite",
			style: {
				background: C.light,
				color: C.onLight,
				borderRadius: 10,
				padding: "10px 14px",
				borderLeft: `6px solid ${C.blue}`,
				marginBottom: 12
			},
			children: [
				/* @__PURE__ */ jsx("div", {
					style: {
						fontSize: 12,
						fontWeight: 700,
						letterSpacing: .4,
						textTransform: "uppercase",
						color: C.blue
					},
					children: t("total.title")
				}),
				loading || total == null ? /* @__PURE__ */ jsx("div", { children: loading ? t("price.loading") : t("price.none") }) : /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx("div", {
					style: { fontSize: 18 },
					children: /* @__PURE__ */ jsx("strong", {
						style: { color: C.blue },
						children: t("price.credits", { price: credits(total) })
					})
				}), /* @__PURE__ */ jsx("div", {
					style: { fontSize: 13 },
					children: label ?? t("total.label", { n: count })
				})] }),
				/* @__PURE__ */ jsx("div", {
					style: { fontSize: 12 },
					children: t("price.note")
				})
			]
		}),
		blocked && /* @__PURE__ */ jsx("p", {
			style: {
				color: C.muted,
				margin: "8px 0"
			},
			children: blocked
		}),
		!confirming ? /* @__PURE__ */ jsx("button", {
			type: "button",
			className: "ps-btn ps-make",
			"data-testid": "make-all",
			disabled: !!blocked || loading || total == null || count === 0,
			onClick: () => setConfirming(true),
			children: makeLabel ?? t("total.makeAll")
		}) : /* @__PURE__ */ jsxs("div", {
			role: "group",
			"aria-label": t("confirm.title"),
			style: {
				display: "flex",
				gap: 10,
				flexWrap: "wrap",
				alignItems: "center"
			},
			children: [
				/* @__PURE__ */ jsx("span", {
					style: { fontWeight: 600 },
					"data-testid": "total-ask",
					children: t(askKey, {
						price: credits(total ?? 0),
						n: count
					})
				}),
				/* @__PURE__ */ jsx("button", {
					type: "button",
					className: "ps-btn ps-make",
					disabled: busy,
					autoFocus: true,
					onClick: async () => {
						setBusy(true);
						try {
							await onConfirm(total ?? 0);
							setConfirming(false);
						} finally {
							setBusy(false);
						}
					},
					children: busy ? /* @__PURE__ */ jsx(Spinner, { label: t("confirm.starting") }) : t("confirm.yes")
				}),
				/* @__PURE__ */ jsx("button", {
					type: "button",
					className: "ps-btn",
					disabled: busy,
					onClick: () => setConfirming(false),
					children: t("cancel")
				})
			]
		})
	] });
}
var dayKey = (d) => `day.${d}`;
function PlanPanel({ ctx, initialPrompt, onDraftsChanged }) {
	const { t, studio } = ctx;
	const { openChat } = useChatLauncher();
	const [request, setRequest] = useState(initialPrompt);
	const [plans, setPlans] = useState([]);
	const [plan, setPlan] = useState(null);
	const [quote, setQuote] = useState(null);
	const [loadingQuote, setLoadingQuote] = useState(false);
	const [msg, setMsg] = useState(null);
	const [busy, setBusy] = useState(false);
	useEffect(() => setRequest(initialPrompt), [initialPrompt]);
	const fail = (e) => {
		const err = toStudioError(e);
		setMsg({
			tone: "warn",
			text: errorNode(t, err.code, err.message)
		});
		return err;
	};
	const loadList = useCallback(() => {
		if (ctx.signedIn) studio.plans().then((d) => setPlans(d.plans)).catch(() => void 0);
	}, [ctx.signedIn, studio]);
	useEffect(loadList, [loadList]);
	const planned = useMemo(() => plan?.items.filter((i) => i.status === "planned") ?? [], [plan]);
	const itemsKey = JSON.stringify(planned.map((i) => [
		i.n,
		i.tool,
		i.duration,
		i.resolution,
		i.tier
	]));
	useEffect(() => {
		if (!plan || planned.length === 0) return setQuote(null);
		setLoadingQuote(true);
		studio.quotePlan(plan.id).then(setQuote).catch(fail).finally(() => setLoadingQuote(false));
	}, [
		plan?.id,
		itemsKey,
		studio
	]);
	const making = plan?.items.some((i) => i.status === "making");
	useEffect(() => {
		if (!plan || !making) return;
		const h = setInterval(async () => {
			try {
				const { plan: p } = await studio.plan(plan.id);
				if (p.items.filter((i) => i.status === "done").length !== plan.items.filter((i) => i.status === "done").length) onDraftsChanged();
				setPlan(p);
			} catch {}
		}, 2500);
		return () => clearInterval(h);
	}, [
		plan,
		making,
		studio,
		onDraftsChanged
	]);
	const priceOf = (n) => quote?.items.find((r) => r.n === n)?.credits;
	const save = async (it, fields) => {
		if (!plan) return;
		try {
			setPlan((await studio.updatePlanItem(plan.id, it.n, fields)).plan);
		} catch (e) {
			fail(e);
		}
	};
	if (!ctx.signedIn) return /* @__PURE__ */ jsx(Notice, {
		tone: "warn",
		children: t("err.NOT_SIGNED_IN")
	});
	return /* @__PURE__ */ jsxs("div", {
		style: {
			display: "grid",
			gap: 14
		},
		children: [
			/* @__PURE__ */ jsx("p", {
				style: {
					color: C.muted,
					margin: 0
				},
				children: t("plan.intro")
			}),
			/* @__PURE__ */ jsx(Field, {
				label: t("plan.request"),
				hint: t("plan.requestHint"),
				children: (id, h) => /* @__PURE__ */ jsx("textarea", {
					id,
					"aria-describedby": h,
					className: "ps-input",
					rows: 2,
					value: request,
					maxLength: 600,
					onChange: (e) => setRequest(e.target.value),
					placeholder: t("plan.placeholder")
				})
			}),
			/* @__PURE__ */ jsxs("div", {
				style: {
					display: "flex",
					gap: 8,
					flexWrap: "wrap"
				},
				children: [/* @__PURE__ */ jsxs("button", {
					type: "button",
					className: "ps-btn",
					"data-testid": "plan-it",
					disabled: busy || !request.trim(),
					onClick: async () => {
						setBusy(true);
						setMsg(null);
						try {
							const { plan: p } = await studio.createPlan({ request });
							setPlan(p);
							loadList();
						} catch (e) {
							fail(e);
						} finally {
							setBusy(false);
						}
					},
					children: [
						/* @__PURE__ */ jsx(CalendarDays, {
							size: 16,
							color: C.yellow,
							"aria-hidden": true
						}),
						" ",
						t("plan.planIt")
					]
				}), /* @__PURE__ */ jsxs("button", {
					type: "button",
					className: "ps-btn",
					"data-testid": "plan-agent",
					disabled: !request.trim(),
					onClick: () => openChat({
						agent: "petiht-content-crew",
						message: request,
						autoSend: true
					}),
					children: [
						/* @__PURE__ */ jsx(Bot, {
							size: 16,
							color: C.yellow,
							"aria-hidden": true
						}),
						" ",
						t("plan.withAgent")
					]
				})]
			}),
			plans.length > 0 && /* @__PURE__ */ jsx(Field, {
				label: t("plan.saved"),
				children: (id) => /* @__PURE__ */ jsxs("select", {
					id,
					className: "ps-input",
					value: plan?.id ?? "",
					onChange: async (e) => e.target.value && setPlan((await studio.plan(e.target.value)).plan),
					children: [/* @__PURE__ */ jsx("option", {
						value: "",
						children: t("plan.pick")
					}), plans.map((p) => /* @__PURE__ */ jsx("option", {
						value: p.id,
						children: `${p.title} · ${p.count}`
					}, p.id))]
				})
			}),
			msg && /* @__PURE__ */ jsx(Notice, {
				tone: msg.tone,
				children: msg.text
			}),
			plan && /* @__PURE__ */ jsxs("div", {
				style: {
					display: "grid",
					gap: 12
				},
				"data-testid": "plan",
				children: [
					/* @__PURE__ */ jsx("h3", {
						style: {
							margin: 0,
							fontSize: 16
						},
						children: plan.title
					}),
					/* @__PURE__ */ jsx("ul", {
						style: {
							listStyle: "none",
							margin: 0,
							padding: 0,
							display: "grid",
							gap: 10,
							gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))"
						},
						children: plan.items.map((it) => /* @__PURE__ */ jsx(PlanCard, {
							t,
							item: it,
							price: priceOf(it.n),
							onSave: (f) => void save(it, f),
							onRemove: async () => {
								try {
									setPlan((await studio.removePlanItem(plan.id, it.n)).plan);
								} catch (e) {
									fail(e);
								}
							}
						}, it.n))
					}),
					planned.length > 0 ? /* @__PURE__ */ jsx(TotalConfirm, {
						t,
						total: quote?.total ?? null,
						count: quote?.count ?? planned.length,
						loading: loadingQuote,
						onConfirm: async (total) => {
							setMsg(null);
							try {
								const { plan: p } = await studio.makePlan(plan.id, total);
								setPlan(p);
								setMsg({
									tone: "ok",
									text: t("plan.started")
								});
								loadList();
							} catch (e) {
								const err = fail(e);
								if (err.code === "PRICE_CHANGED" && typeof err.extra.total === "number") setQuote((q) => q ? {
									...q,
									total: err.extra.total
								} : q);
							}
						}
					}) : /* @__PURE__ */ jsx(Notice, {
						tone: "info",
						children: making ? t("plan.making") : t("plan.allDone")
					})
				]
			})
		]
	});
}
function PlanCard({ t, item, price, onSave, onRemove }) {
	const [prompt, setPrompt] = useState(item.prompt);
	const [ht, setHt] = useState(item.captionHt);
	const [cap, setCap] = useState(item.caption);
	useEffect(() => {
		setPrompt(item.prompt);
		setHt(item.captionHt);
		setCap(item.caption);
	}, [
		item.prompt,
		item.captionHt,
		item.caption
	]);
	const editable = item.status === "planned";
	const kind = item.tool === "photo" ? t("kind.photo") : t("kind.video");
	return /* @__PURE__ */ jsxs("li", {
		style: {
			background: C.panel2,
			border: `1px solid ${C.border}`,
			borderRadius: 12,
			padding: 12,
			display: "grid",
			gap: 8
		},
		"data-testid": "plan-card",
		children: [
			/* @__PURE__ */ jsxs("div", {
				style: {
					display: "flex",
					alignItems: "center",
					gap: 8,
					flexWrap: "wrap"
				},
				children: [
					/* @__PURE__ */ jsxs("strong", { children: [
						kind,
						" ",
						item.n + 1
					] }),
					/* @__PURE__ */ jsxs("span", {
						style: { color: C.muted },
						children: ["· ", t(dayKey(item.day))]
					}),
					item.tool === "video" && /* @__PURE__ */ jsxs("span", {
						style: { color: C.muted },
						children: [
							"· ",
							t("seconds", { n: item.duration ?? 10 }),
							" · ",
							item.aspect
						]
					}),
					/* @__PURE__ */ jsx("span", {
						style: {
							marginLeft: "auto",
							color: item.status === "done" ? C.ok : item.status === "failed" ? C.text : C.yellow
						},
						"data-testid": "plan-card-price",
						children: item.status === "planned" ? price != null ? t("price.credits", { price: credits(price) }) : "…" : t({
							making: "state.polling",
							done: "state.done",
							failed: "state.failed",
							planned: "plan.planned"
						}[item.status] ?? "plan.planned")
					})
				]
			}),
			/* @__PURE__ */ jsx(Field, {
				label: t("plan.prompt"),
				children: (id) => /* @__PURE__ */ jsx("textarea", {
					id,
					className: "ps-input",
					rows: 3,
					value: prompt,
					disabled: !editable,
					maxLength: 1500,
					onChange: (e) => setPrompt(e.target.value),
					onBlur: () => prompt !== item.prompt && onSave({ prompt })
				})
			}),
			/* @__PURE__ */ jsx(Field, {
				label: t("plan.captionHt"),
				children: (id) => /* @__PURE__ */ jsx("input", {
					id,
					className: "ps-input",
					value: ht,
					disabled: !editable,
					maxLength: 400,
					onChange: (e) => setHt(e.target.value),
					onBlur: () => ht !== item.captionHt && onSave({ captionHt: ht })
				})
			}),
			/* @__PURE__ */ jsx(Field, {
				label: t("plan.caption"),
				children: (id) => /* @__PURE__ */ jsx("input", {
					id,
					className: "ps-input",
					value: cap,
					disabled: !editable,
					maxLength: 400,
					onChange: (e) => setCap(e.target.value),
					onBlur: () => cap !== item.caption && onSave({ caption: cap })
				})
			}),
			editable && /* @__PURE__ */ jsxs("div", {
				style: {
					display: "flex",
					gap: 8,
					flexWrap: "wrap",
					alignItems: "end"
				},
				children: [
					/* @__PURE__ */ jsx(Field, {
						label: t("plan.day"),
						children: (id) => /* @__PURE__ */ jsx("select", {
							id,
							className: "ps-input",
							value: item.day,
							onChange: (e) => onSave({ day: e.target.value }),
							children: DAYS$1.map((d) => /* @__PURE__ */ jsx("option", {
								value: d,
								children: t(dayKey(d))
							}, d))
						})
					}),
					item.tool === "video" && /* @__PURE__ */ jsx(ChoiceCards, {
						label: t("video.duration"),
						value: item.duration ?? 10,
						onChange: (v) => onSave({ duration: v }),
						options: [
							5,
							8,
							10,
							15
						].map((d) => ({
							value: d,
							label: t("seconds", { n: d })
						}))
					}),
					/* @__PURE__ */ jsxs("button", {
						type: "button",
						className: "ps-btn",
						style: { marginBottom: 12 },
						onClick: onRemove,
						"aria-label": t("plan.removeOf", { n: item.n + 1 }),
						children: [
							/* @__PURE__ */ jsx(Trash2, {
								size: 16,
								"aria-hidden": true
							}),
							" ",
							t("drop.remove")
						]
					})
				]
			}),
			item.error && /* @__PURE__ */ jsx("div", {
				style: { color: C.text },
				children: /* @__PURE__ */ jsx(ErrorText, {
					t,
					code: item.error.code,
					message: item.error.message
				})
			})
		]
	});
}
/** Post drafts: media + caption. Posting needs the preview and the user's Post (rule 10). */
function DraftsSection({ t, studio, refreshKey, retryMs }) {
	const [drafts, setDrafts] = useState([]);
	const [open, setOpen] = useState(null);
	const [all, setAll] = useState(false);
	const load = useCallback(() => {
		studio.drafts().then((d) => setDrafts(d.drafts)).catch(() => void 0);
	}, [studio]);
	useEffect(load, [load, refreshKey]);
	if (drafts.length === 0) return null;
	const waiting = drafts.filter((d) => d.status !== "posted").length;
	const hw = useHalloween();
	return /* @__PURE__ */ jsxs("section", {
		"aria-labelledby": "ps-drafts-h",
		style: section(),
		"data-testid": "drafts",
		children: [
			/* @__PURE__ */ jsxs("div", {
				style: {
					display: "flex",
					alignItems: "center",
					gap: 8,
					marginBottom: 10
				},
				children: [/* @__PURE__ */ jsxs("h2", {
					id: "ps-drafts-h",
					style: {
						margin: 0,
						fontSize: hw ? 20 : 18,
						flex: 1
					},
					children: [
						hw && /* @__PURE__ */ jsx(HauntedHouseIcon, {
							size: 22,
							className: "ps-h-ico",
							"aria-hidden": true
						}),
						hw ? t("drafts.titleHw", { n: waiting }) : t("drafts.title", { n: waiting }),
						hw && /* @__PURE__ */ jsx("span", {
							className: "ps-flourish",
							"aria-hidden": true
						})
					]
				}), drafts.length > DRAFTS_SHOWN && /* @__PURE__ */ jsxs("button", {
					type: "button",
					className: "ps-link",
					"data-testid": "drafts-all",
					"aria-expanded": all,
					onClick: () => setAll((v) => !v),
					children: [
						all ? t("drafts.fewer") : t("drafts.viewAll", { n: drafts.length }),
						" ",
						/* @__PURE__ */ jsx(ArrowRight, {
							size: 14,
							"aria-hidden": true
						})
					]
				})]
			}),
			/* @__PURE__ */ jsx("ul", {
				style: {
					listStyle: "none",
					margin: 0,
					padding: 0,
					display: "grid",
					gap: 10,
					gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))"
				},
				children: (all ? drafts : drafts.slice(0, DRAFTS_SHOWN)).map((d) => /* @__PURE__ */ jsx(DraftCard, {
					t,
					studio,
					draft: d,
					retryMs,
					onOpen: () => setOpen(d)
				}, d.id))
			}),
			open && /* @__PURE__ */ jsx(PostDialog, {
				t,
				studio,
				draft: open,
				retryMs,
				onClose: () => {
					setOpen(null);
					load();
				},
				onChanged: load
			})
		]
	});
}
function DraftCard({ t, studio, draft, onOpen, retryMs }) {
	const thumb = useMedia(studio, draft.creationId, "thumb", true, retryMs);
	return /* @__PURE__ */ jsxs("li", {
		style: {
			background: C.panel2,
			border: `1px solid ${C.border}`,
			borderRadius: 12,
			overflow: "hidden",
			display: "flex",
			gap: 10
		},
		"data-testid": "draft-card",
		children: [/* @__PURE__ */ jsx("div", {
			style: {
				width: 92,
				flex: "none",
				background: C.page
			},
			children: thumb.url ? /* @__PURE__ */ jsx("img", {
				src: thumb.url,
				alt: "",
				style: {
					width: 92,
					height: 92,
					objectFit: "cover",
					display: "block"
				}
			}) : /* @__PURE__ */ jsx("div", { style: {
				width: 92,
				height: 92
			} })
		}), /* @__PURE__ */ jsxs("div", {
			style: {
				padding: "8px 10px 8px 0",
				minWidth: 0,
				display: "grid",
				gap: 4,
				alignContent: "start"
			},
			children: [
				/* @__PURE__ */ jsx("div", {
					style: {
						fontSize: 13,
						color: draft.status === "posted" ? C.ok : C.yellow,
						fontWeight: 600
					},
					children: t({
						draft: "drafts.draft",
						posting: "drafts.posting",
						posted: "drafts.posted",
						failed: "drafts.failed",
						check: "drafts.check"
					}[draft.status] ?? "drafts.draft")
				}),
				/* @__PURE__ */ jsx("div", {
					style: {
						fontSize: 13,
						overflow: "hidden",
						display: "-webkit-box",
						WebkitLineClamp: 2,
						WebkitBoxOrient: "vertical"
					},
					children: draft.caption || t("drafts.noCaption")
				}),
				draft.status === "posted" && draft.postUrl ? /* @__PURE__ */ jsxs("a", {
					href: draft.postUrl,
					target: "_blank",
					rel: "noopener noreferrer",
					className: "ps-link",
					style: { fontSize: 13 },
					children: [
						t("drafts.open"),
						" ",
						/* @__PURE__ */ jsx(ExternalLink, {
							size: 12,
							"aria-hidden": true
						})
					]
				}) : /* @__PURE__ */ jsxs("button", {
					type: "button",
					className: "ps-act",
					onClick: onOpen,
					style: { justifySelf: "start" },
					"aria-label": t("drafts.previewOf", { title: draft.title || draft.caption.slice(0, 30) }),
					children: [
						/* @__PURE__ */ jsx(Send, {
							size: 14,
							"aria-hidden": true
						}),
						" ",
						t("drafts.preview")
					]
				})
			]
		})]
	});
}
function PostDialog({ t, studio, draft, onClose, onChanged, retryMs }) {
	const full = useMedia(studio, draft.creationId, "full", true, retryMs);
	const [d, setD] = useState(draft);
	const [caption, setCaption] = useState(draft.caption);
	const [msg, setMsg] = useState(null);
	const [busy, setBusy] = useState(false);
	useEffect(() => {
		if (full.state !== "ready" || d.previewed || d.status === "posted") return;
		studio.previewDraft(d.id).then((r) => setD(r.draft)).catch(() => void 0);
	}, [
		full.state,
		d.previewed,
		d.id,
		d.status,
		studio
	]);
	const dirty = caption !== d.caption;
	const err = (e) => {
		const x = toStudioError(e);
		setMsg({
			tone: "warn",
			text: errorNode(t, x.code, x.message)
		});
	};
	return /* @__PURE__ */ jsx(Lightbox, {
		t,
		title: t("post.title"),
		src: full.url,
		video: d.kind !== "photo",
		loading: full.state === "loading" || full.state === "idle",
		onClose,
		footer: /* @__PURE__ */ jsxs("div", {
			style: {
				display: "grid",
				gap: 10,
				maxWidth: 760,
				margin: "0 auto",
				width: "100%"
			},
			"data-testid": "post-dialog",
			children: [
				/* @__PURE__ */ jsx(Field, {
					label: t("post.caption"),
					children: (id) => /* @__PURE__ */ jsx("textarea", {
						id,
						className: "ps-input",
						rows: 3,
						value: caption,
						maxLength: 1e3,
						disabled: d.status === "posted",
						onChange: (e) => setCaption(e.target.value)
					})
				}),
				/* @__PURE__ */ jsx("div", {
					style: {
						color: C.muted,
						fontSize: 13
					},
					"data-testid": "post-privacy",
					children: t("post.privacy")
				}),
				msg && /* @__PURE__ */ jsx(Notice, {
					tone: msg.tone,
					children: msg.text
				}),
				/* @__PURE__ */ jsxs("div", {
					style: {
						display: "flex",
						gap: 8,
						flexWrap: "wrap"
					},
					children: [
						dirty && /* @__PURE__ */ jsx("button", {
							type: "button",
							className: "ps-btn",
							disabled: busy,
							onClick: async () => {
								setBusy(true);
								try {
									await studio.editDraft(d.id, caption);
									const r = await studio.previewDraft(d.id);
									setD(r.draft);
									setCaption(r.draft.caption);
									onChanged();
								} catch (e) {
									err(e);
								} finally {
									setBusy(false);
								}
							},
							children: t("post.saveCaption")
						}),
						d.status === "posted" ? /* @__PURE__ */ jsxs(Notice, {
							tone: "ok",
							children: [
								t("drafts.posted"),
								" ",
								d.postUrl && /* @__PURE__ */ jsx("a", {
									href: d.postUrl,
									target: "_blank",
									rel: "noopener noreferrer",
									className: "ps-link",
									children: t("drafts.open")
								})
							]
						}) : /* @__PURE__ */ jsx("button", {
							type: "button",
							className: "ps-btn ps-make",
							"data-testid": "post-button",
							disabled: busy || dirty || !d.previewed || !d.postable || d.status === "check",
							onClick: async () => {
								setBusy(true);
								setMsg(null);
								try {
									const r = await studio.postDraft(d.id);
									setD(r.draft);
									setMsg({
										tone: "ok",
										text: t("post.done")
									});
									onChanged();
								} catch (e) {
									err(e);
								} finally {
									setBusy(false);
								}
							},
							children: t("post.post")
						}),
						/* @__PURE__ */ jsx("button", {
							type: "button",
							className: "ps-btn",
							onClick: async () => {
								try {
									await studio.deleteDraft(d.id);
									onClose();
								} catch (e) {
									err(e);
								}
							},
							children: t("drafts.delete")
						})
					]
				}),
				!d.postable && /* @__PURE__ */ jsx("div", {
					style: {
						color: C.muted,
						fontSize: 13
					},
					children: t("err.NOT_POSTABLE")
				}),
				dirty && /* @__PURE__ */ jsx("div", {
					style: {
						color: C.muted,
						fontSize: 13
					},
					children: t("post.saveFirst")
				})
			]
		})
	});
}
// src/schedules.tsx
/**
* Scheduled drops (spec scheduled-drops): make a schedule after seeing Petiht's price and
* setting caps per run and per week; list schedules with the next run, the last result and
* this week's credits; Pause/Resume, Run now (its own price confirmation) and Delete (rule 11).
*/
var DAYS = [
	"mon",
	"tue",
	"wed",
	"thu",
	"fri",
	"sat",
	"sun"
];
var HOUR = 36e5;
var LOCALES = {
	en: "en-US",
	fr: "fr-FR",
	ht: "fr-HT"
};
var userZone = () => {
	try {
		return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
	} catch {
		return "UTC";
	}
};
function when(iso, lang) {
	if (!iso) return "";
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return "";
	return d.toLocaleString(LOCALES[lang], {
		weekday: "short",
		day: "numeric",
		month: "short",
		hour: "2-digit",
		minute: "2-digit"
	});
}
/** The command bar's text asks for a photo, not a video (the tool can be changed in the form). */
var photoAsked = (s) => /\b(photos?|foto|picture|image)\b/i.test(s) && !/vid[eé]o|videyo/i.test(s);
var runKey = (s) => `run.${s}`;
function SchedulesPanel({ ctx, lang, initialPrompt = "", hints = {} }) {
	const { t, studio } = ctx;
	const [list, setList] = useState(null);
	const [lastCheck, setLastCheck] = useState(null);
	const [adding, setAdding] = useState(!!initialPrompt);
	useEffect(() => {
		if (initialPrompt) setAdding(true);
	}, [initialPrompt]);
	const [msg, setMsg] = useState(null);
	const load = useCallback(async () => {
		try {
			const d = await studio.schedules();
			setList(d.schedules);
			setLastCheck(d.lastCheck);
			if (d.schedules.length === 0) setAdding(true);
		} catch (e) {
			const err = toStudioError(e);
			setMsg({
				tone: "warn",
				text: errorNode(t, err.code, err.message)
			});
		}
	}, [studio, t]);
	useEffect(() => {
		if (ctx.signedIn) load();
	}, [ctx.signedIn, load]);
	const busy = list?.some((s) => s.runs.some((r) => r.state === "making" || r.state === "posting"));
	useEffect(() => {
		if (!busy) return;
		const h = setInterval(() => void load(), 4e3);
		return () => clearInterval(h);
	}, [busy, load]);
	if (!ctx.signedIn) return /* @__PURE__ */ jsx(Notice, {
		tone: "warn",
		children: t("err.NOT_SIGNED_IN")
	});
	const stale = !lastCheck || Date.now() - new Date(lastCheck).getTime() > HOUR;
	return /* @__PURE__ */ jsxs("div", {
		style: {
			display: "grid",
			gap: 14
		},
		children: [
			/* @__PURE__ */ jsx("p", {
				style: {
					color: C.muted,
					margin: 0
				},
				children: t("sched.intro")
			}),
			list && list.length > 0 && /* @__PURE__ */ jsxs("div", {
				"data-testid": "sched-check",
				style: {
					fontSize: 13,
					color: C.muted
				},
				children: [lastCheck ? t("sched.check", { when: when(lastCheck, lang) }) : t("sched.checkNever"), stale && /* @__PURE__ */ jsx("div", {
					style: { marginTop: 4 },
					children: /* @__PURE__ */ jsx(Notice, {
						tone: "info",
						children: t("sched.checkStale")
					})
				})]
			}),
			msg && /* @__PURE__ */ jsx(Notice, {
				tone: msg.tone,
				children: msg.text
			}),
			list && list.length === 0 && !adding && /* @__PURE__ */ jsx("p", {
				style: { margin: 0 },
				children: t("sched.none")
			}),
			list && list.length > 0 && /* @__PURE__ */ jsx("ul", {
				style: {
					listStyle: "none",
					margin: 0,
					padding: 0,
					display: "grid",
					gap: 10
				},
				"data-testid": "sched-list",
				children: list.map((s) => /* @__PURE__ */ jsx(ScheduleCard, {
					ctx,
					lang,
					s,
					onChanged: load
				}, s.id))
			}),
			adding ? /* @__PURE__ */ jsx(ScheduleForm, {
				ctx,
				initialPrompt,
				hints,
				onCancel: list && list.length > 0 ? () => setAdding(false) : void 0,
				onSaved: () => {
					setAdding(false);
					setMsg({
						tone: "ok",
						text: t("sched.saved")
					});
					load();
				}
			}, initialPrompt) : /* @__PURE__ */ jsxs("button", {
				type: "button",
				className: "ps-btn",
				style: { justifySelf: "start" },
				"data-testid": "sched-add",
				onClick: () => {
					setMsg(null);
					setAdding(true);
				},
				children: [
					/* @__PURE__ */ jsx(CalendarClock, {
						size: 16,
						color: C.yellow,
						"aria-hidden": true
					}),
					" ",
					t("sched.add")
				]
			})
		]
	});
}
function ScheduleForm({ ctx, onSaved, onCancel, initialPrompt = "", hints = {} }) {
	const { t, studio } = ctx;
	const tz = useMemo(userZone, []);
	const [f, setF] = useState({
		name: "",
		tool: photoAsked(initialPrompt) ? "photo" : "video",
		prompt: initialPrompt,
		captionHt: "",
		caption: "",
		useBrandKit: true,
		days: hints.days?.length ? hints.days : ["mon"],
		time: hints.time ?? "08:00",
		tz,
		duration: 10,
		aspect: photoAsked(initialPrompt) ? "1:1" : "9:16",
		capRun: 0,
		capWeek: 0,
		autoPost: false
	});
	const [price, setPrice] = useState(null);
	const [loading, setLoading] = useState(false);
	const [asking, setAsking] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState(null);
	const set = (p) => {
		setAsking(false);
		setF((x) => ({
			...x,
			...p
		}));
	};
	const priceKey = `${f.tool}:${f.duration}`;
	useEffect(() => {
		setLoading(true);
		studio.quoteSchedule({
			tool: f.tool,
			duration: f.duration,
			aspect: f.aspect,
			days: f.days,
			time: f.time,
			tz
		}).then((q) => {
			setPrice(q);
			setF((x) => x.capRun ? x : {
				...x,
				capRun: q.credits,
				capWeek: q.credits * Math.max(1, x.days.length)
			});
		}).catch((e) => {
			const err = toStudioError(e);
			setError(errorNode(t, err.code, err.message));
		}).finally(() => setLoading(false));
	}, [priceKey, studio]);
	const blocked = !f.name.trim() || !f.prompt.trim() || f.days.length === 0 || !(f.capRun > 0) || !(f.capWeek > 0) || !price;
	const save = async () => {
		if (!price) return;
		setBusy(true);
		setError(null);
		try {
			await studio.createSchedule(f, price.credits);
			onSaved();
		} catch (e) {
			const err = toStudioError(e);
			if ((err.code === "PRICE_CHANGED" || err.code === "CONFIRM_PRICE_REQUIRED") && typeof err.extra.price === "number") setPrice((p) => ({
				credits: err.extra.price,
				usd: p?.usd ?? null
			}));
			setAsking(false);
			setError(err.code === "CAP_TOO_LOW" ? err.extra.which === "run" ? t("sched.capRunLow", { price: credits(Number(err.extra.price)) }) : t("sched.capWeekLow") : errorNode(t, err.code, err.message));
		} finally {
			setBusy(false);
		}
	};
	return /* @__PURE__ */ jsxs("form", {
		"data-testid": "sched-form",
		onSubmit: (e) => e.preventDefault(),
		style: {
			display: "grid",
			gap: 4,
			background: C.panel2,
			border: `1px solid ${C.border}`,
			borderRadius: 12,
			padding: 14
		},
		children: [
			/* @__PURE__ */ jsx("h3", {
				style: {
					margin: "0 0 8px",
					fontSize: 16
				},
				children: t("sched.add")
			}),
			/* @__PURE__ */ jsx(Field, {
				label: t("sched.name"),
				children: (id) => /* @__PURE__ */ jsx("input", {
					id,
					className: "ps-input",
					value: f.name,
					maxLength: 80,
					placeholder: t("sched.namePh"),
					onChange: (e) => set({ name: e.target.value })
				})
			}),
			/* @__PURE__ */ jsx(ChoiceCards, {
				label: t("sched.kind"),
				value: f.tool,
				onChange: (v) => set({
					tool: v,
					aspect: v === "video" ? "9:16" : "1:1",
					capRun: 0,
					capWeek: 0
				}),
				options: [{
					value: "video",
					label: t("kind.video")
				}, {
					value: "photo",
					label: t("kind.photo")
				}]
			}),
			/* @__PURE__ */ jsx(Field, {
				label: t("sched.prompt"),
				hint: t("sched.promptHint"),
				children: (id, h) => /* @__PURE__ */ jsx("textarea", {
					id,
					"aria-describedby": h,
					className: "ps-input",
					rows: 3,
					maxLength: 1500,
					value: f.prompt,
					onChange: (e) => set({ prompt: e.target.value })
				})
			}),
			/* @__PURE__ */ jsx(Toggle, {
				label: t("sched.useBrand"),
				checked: f.useBrandKit,
				onChange: (v) => set({ useBrandKit: v })
			}),
			/* @__PURE__ */ jsx(Field, {
				label: t("sched.captionHt"),
				children: (id) => /* @__PURE__ */ jsx("input", {
					id,
					className: "ps-input",
					maxLength: 400,
					value: f.captionHt,
					onChange: (e) => set({ captionHt: e.target.value })
				})
			}),
			/* @__PURE__ */ jsx(Field, {
				label: t("sched.caption"),
				children: (id) => /* @__PURE__ */ jsx("input", {
					id,
					className: "ps-input",
					maxLength: 400,
					value: f.caption,
					onChange: (e) => set({ caption: e.target.value })
				})
			}),
			/* @__PURE__ */ jsxs("div", {
				role: "group",
				"aria-labelledby": "ps-sched-days",
				style: {
					display: "grid",
					gap: 6,
					marginBottom: 12
				},
				children: [/* @__PURE__ */ jsx("div", {
					id: "ps-sched-days",
					style: { fontWeight: 600 },
					children: t("sched.days")
				}), /* @__PURE__ */ jsx("div", {
					style: {
						display: "flex",
						flexWrap: "wrap",
						gap: 8
					},
					children: DAYS.map((d) => {
						const on = f.days.includes(d);
						return /* @__PURE__ */ jsx("button", {
							type: "button",
							role: "checkbox",
							"aria-checked": on,
							className: "ps-card-choice",
							"data-testid": `sched-day-${d}`,
							onClick: () => set({ days: on ? f.days.filter((x) => x !== d) : DAYS.filter((x) => x === d || f.days.includes(x)) }),
							children: t(`day.${d}`)
						}, d);
					})
				})]
			}),
			/* @__PURE__ */ jsx(Field, {
				label: t("sched.time"),
				hint: t("sched.timeHint", { tz }),
				children: (id, h) => /* @__PURE__ */ jsx("input", {
					id,
					"aria-describedby": h,
					type: "time",
					className: "ps-input",
					style: { maxWidth: 160 },
					value: f.time,
					onChange: (e) => set({ time: e.target.value })
				})
			}),
			f.tool === "video" && /* @__PURE__ */ jsx(ChoiceCards, {
				label: t("video.duration"),
				value: f.duration ?? 10,
				onChange: (v) => set({
					duration: v,
					capRun: 0,
					capWeek: 0
				}),
				options: [
					5,
					8,
					10,
					15
				].map((d) => ({
					value: d,
					label: t("seconds", { n: d })
				}))
			}),
			/* @__PURE__ */ jsx(PriceCard, {
				t,
				quote: price ? {
					tool: f.tool,
					credits: price.credits,
					usd: price.usd,
					source: "",
					count: 1
				} : null,
				loading
			}),
			/* @__PURE__ */ jsxs("div", {
				style: {
					display: "flex",
					gap: 12,
					flexWrap: "wrap"
				},
				children: [/* @__PURE__ */ jsx(Field, {
					label: t("sched.capRun"),
					children: (id) => /* @__PURE__ */ jsx("input", {
						id,
						type: "number",
						min: 0,
						step: "any",
						className: "ps-input",
						style: { maxWidth: 200 },
						"data-testid": "sched-cap-run",
						value: f.capRun || "",
						onChange: (e) => set({ capRun: Number(e.target.value) })
					})
				}), /* @__PURE__ */ jsx(Field, {
					label: t("sched.capWeek"),
					children: (id) => /* @__PURE__ */ jsx("input", {
						id,
						type: "number",
						min: 0,
						step: "any",
						className: "ps-input",
						style: { maxWidth: 200 },
						"data-testid": "sched-cap-week",
						value: f.capWeek || "",
						onChange: (e) => set({ capWeek: Number(e.target.value) })
					})
				})]
			}),
			/* @__PURE__ */ jsx("p", {
				style: {
					color: C.muted,
					fontSize: 13,
					margin: "0 0 10px"
				},
				children: t("sched.capHint")
			}),
			/* @__PURE__ */ jsx(Toggle, {
				label: t("sched.autoPost"),
				hint: t("sched.autoPostHint"),
				checked: f.autoPost,
				onChange: (v) => set({ autoPost: v })
			}),
			error && /* @__PURE__ */ jsx(Notice, {
				tone: "warn",
				children: error
			}),
			!asking ? /* @__PURE__ */ jsxs("div", {
				style: {
					display: "flex",
					gap: 8,
					flexWrap: "wrap"
				},
				children: [/* @__PURE__ */ jsx("button", {
					type: "button",
					className: "ps-btn",
					"data-testid": "sched-save",
					disabled: blocked || loading,
					onClick: () => {
						setError(null);
						setAsking(true);
					},
					children: t("sched.save")
				}), onCancel && /* @__PURE__ */ jsx("button", {
					type: "button",
					className: "ps-btn",
					onClick: onCancel,
					children: t("cancel")
				})]
			}) : /* @__PURE__ */ jsxs("div", {
				role: "group",
				"aria-label": t("confirm.title"),
				style: {
					display: "grid",
					gap: 8
				},
				children: [/* @__PURE__ */ jsx("span", {
					style: { fontWeight: 600 },
					"data-testid": "sched-ask",
					children: t("sched.ask", {
						price: credits(price.credits),
						capRun: credits(f.capRun),
						capWeek: credits(f.capWeek)
					})
				}), /* @__PURE__ */ jsxs("div", {
					style: {
						display: "flex",
						gap: 8,
						flexWrap: "wrap"
					},
					children: [/* @__PURE__ */ jsx("button", {
						type: "button",
						className: "ps-btn",
						autoFocus: true,
						disabled: busy,
						onClick: () => void save(),
						children: busy ? /* @__PURE__ */ jsx(Spinner, { label: t("confirm.starting") }) : t("sched.yesSave")
					}), /* @__PURE__ */ jsx("button", {
						type: "button",
						className: "ps-btn",
						disabled: busy,
						onClick: () => setAsking(false),
						children: t("cancel")
					})]
				})]
			})
		]
	});
}
function ScheduleCard({ ctx, lang, s, onChanged }) {
	const { t, studio } = ctx;
	const [ask, setAsk] = useState(null);
	const [busy, setBusy] = useState(false);
	const [msg, setMsg] = useState(null);
	const fail = (e) => {
		const err = toStudioError(e);
		setMsg({
			tone: "warn",
			text: errorNode(t, err.code, err.message)
		});
		return err;
	};
	const act = async (f) => {
		setBusy(true);
		setMsg(null);
		try {
			await f();
			await onChanged();
		} catch (e) {
			fail(e);
		} finally {
			setBusy(false);
		}
	};
	const days = s.days.map((d) => t(`day.${d}`)).join(", ");
	const what = s.tool === "video" ? `${t("kind.video")} ${t("seconds", { n: s.duration ?? 10 })}` : t("kind.photo");
	const last = s.lastRun;
	return /* @__PURE__ */ jsxs("li", {
		"data-testid": "sched-card",
		style: {
			background: C.panel2,
			border: `1px solid ${C.border}`,
			borderRadius: 12,
			padding: 12,
			display: "grid",
			gap: 6
		},
		children: [
			/* @__PURE__ */ jsxs("div", {
				style: {
					display: "flex",
					gap: 8,
					alignItems: "center",
					flexWrap: "wrap"
				},
				children: [
					/* @__PURE__ */ jsx("strong", {
						style: { fontSize: 15 },
						children: s.name
					}),
					/* @__PURE__ */ jsx("span", {
						"data-testid": "sched-state",
						style: {
							fontSize: 12,
							fontWeight: 700,
							borderRadius: 999,
							padding: "2px 10px",
							background: s.paused ? C.border : C.yellow,
							color: s.paused ? C.text : C.onYellow
						},
						children: s.paused ? t("sched.paused") : t("sched.active")
					}),
					/* @__PURE__ */ jsxs("span", {
						style: { color: C.muted },
						children: [
							"· ",
							what,
							" · ",
							s.autoPost ? t("sched.autoOn") : t("sched.autoOff")
						]
					})
				]
			}),
			/* @__PURE__ */ jsx("div", { children: t("sched.every", {
				days,
				time: s.time
			}) }),
			/* @__PURE__ */ jsx("div", {
				"data-testid": "sched-next",
				children: s.nextRun ? t("sched.next", { when: when(s.nextRun, lang) }) : t("sched.nextNone")
			}),
			/* @__PURE__ */ jsxs("div", {
				"data-testid": "sched-last",
				style: { color: C.muted },
				children: [
					last ? t("sched.last", {
						when: when(last.at, lang),
						state: t(runKey(last.state))
					}) : t("sched.lastNone"),
					last?.note && /* @__PURE__ */ jsx("div", {
						style: {
							color: C.text,
							fontSize: 13,
							marginTop: 2
						},
						children: last.note.text
					}),
					last?.postUrl && /* @__PURE__ */ jsx("a", {
						href: last.postUrl,
						target: "_blank",
						rel: "noopener noreferrer",
						className: "ps-link",
						style: { fontSize: 13 },
						children: t("drafts.open")
					})
				]
			}),
			/* @__PURE__ */ jsxs("div", {
				"data-testid": "sched-spent",
				children: [/* @__PURE__ */ jsx("strong", { children: t("sched.spent", {
					spent: credits(s.spentWeek),
					cap: credits(s.capWeek)
				}) }), /* @__PURE__ */ jsxs("span", {
					style: {
						color: C.muted,
						fontSize: 13
					},
					children: [" · ", t("sched.spentLabel")]
				})]
			}),
			/* @__PURE__ */ jsx("div", {
				style: {
					color: C.muted,
					fontSize: 13
				},
				children: t("sched.caps", {
					run: credits(s.capRun),
					week: credits(s.capWeek)
				})
			}),
			msg && /* @__PURE__ */ jsx(Notice, {
				tone: msg.tone,
				children: msg.text
			}),
			!ask ? /* @__PURE__ */ jsxs("div", {
				style: {
					display: "flex",
					gap: 8,
					flexWrap: "wrap"
				},
				children: [
					/* @__PURE__ */ jsxs("button", {
						type: "button",
						className: "ps-btn",
						disabled: busy,
						"aria-label": t(s.paused ? "sched.resumeOf" : "sched.pauseOf", { name: s.name }),
						"data-testid": "sched-pause",
						onClick: () => void act(() => studio.updateSchedule(s.id, { paused: !s.paused })),
						children: [
							s.paused ? /* @__PURE__ */ jsx(Play, {
								size: 16,
								"aria-hidden": true
							}) : /* @__PURE__ */ jsx(Pause, {
								size: 16,
								"aria-hidden": true
							}),
							" ",
							s.paused ? t("sched.resume") : t("sched.pause")
						]
					}),
					/* @__PURE__ */ jsx("button", {
						type: "button",
						className: "ps-btn",
						disabled: busy,
						"aria-label": t("sched.runOf", { name: s.name }),
						"data-testid": "sched-run",
						onClick: async () => {
							setMsg(null);
							try {
								const q = await studio.quoteSavedSchedule(s.id);
								setAsk({
									kind: "run",
									price: q.credits
								});
							} catch (e) {
								fail(e);
							}
						},
						children: t("sched.runNow")
					}),
					/* @__PURE__ */ jsxs("button", {
						type: "button",
						className: "ps-btn",
						disabled: busy,
						"aria-label": t("sched.deleteOf", { name: s.name }),
						"data-testid": "sched-delete",
						onClick: () => {
							setMsg(null);
							setAsk({ kind: "delete" });
						},
						children: [
							/* @__PURE__ */ jsx(Trash2, {
								size: 16,
								"aria-hidden": true
							}),
							" ",
							t("sched.delete")
						]
					})
				]
			}) : /* @__PURE__ */ jsxs("div", {
				role: "group",
				"aria-label": t("confirm.title"),
				style: {
					display: "flex",
					gap: 8,
					flexWrap: "wrap",
					alignItems: "center"
				},
				children: [
					/* @__PURE__ */ jsx("span", {
						style: { fontWeight: 600 },
						"data-testid": "sched-confirm",
						children: ask.kind === "run" ? t("sched.runAsk", {
							price: credits(ask.price),
							name: s.name
						}) : t("sched.deleteAsk", { name: s.name })
					}),
					ask.kind === "run" ? /* @__PURE__ */ jsx("button", {
						type: "button",
						className: "ps-btn ps-make",
						autoFocus: true,
						disabled: busy,
						onClick: () => void act(async () => {
							try {
								await studio.runSchedule(s.id, ask.price);
								setAsk(null);
								setTimeout(() => setMsg({
									tone: "ok",
									text: t("sched.runStarted")
								}));
							} catch (e) {
								const err = toStudioError(e);
								if (err.code === "PRICE_CHANGED" && typeof err.extra.price === "number") setAsk({
									kind: "run",
									price: err.extra.price
								});
								else setAsk(null);
								throw err;
							}
						}),
						children: busy ? /* @__PURE__ */ jsx(Spinner, { label: t("confirm.starting") }) : t("confirm.yes")
					}) : /* @__PURE__ */ jsx("button", {
						type: "button",
						className: "ps-btn",
						autoFocus: true,
						disabled: busy,
						onClick: () => void act(async () => {
							await studio.deleteSchedule(s.id);
							setAsk(null);
						}),
						children: t("sched.yesDelete")
					}),
					/* @__PURE__ */ jsx("button", {
						type: "button",
						className: "ps-btn",
						disabled: busy,
						onClick: () => setAsk(null),
						children: t("cancel")
					})
				]
			})
		]
	});
}
// src/archive.tsx
/**
* Family Archive (spec family-archive): drop a folder of old photos, see the count and ONE
* total (count × Petiht's price), confirm once; follow the batch; albums by folder or year;
* a before/after slider in the large viewer; retry failed photos for their own total;
* a family memory video with its own price; a share page with only the chosen photos.
*/
var MAX_PHOTO = 10485760;
var MAX_PHOTOS = 100;
var OK_TYPES = /^image\/(jpeg|png|webp)$/;
var OK_NAMES = /\.(jpe?g|png|webp)$/i;
async function aspectOf$1(file) {
	try {
		const bmp = await createImageBitmap(file);
		const a = bmp.width > bmp.height ? "4:3" : "3:4";
		bmp.close();
		return a;
	} catch {
		return "3:4";
	}
}
/** Every file under a dropped folder (the browser's FileSystemEntry API, read only). */
async function walk(entry, path, out) {
	if (entry.isFile) {
		const file = await new Promise((res, rej) => entry.file(res, rej));
		out.push({
			file,
			relPath: `${path}${entry.name}`
		});
		return;
	}
	const reader = entry.createReader();
	for (;;) {
		const batch = await new Promise((res, rej) => reader.readEntries(res, rej));
		if (batch.length === 0) break;
		for (const e of batch) await walk(e, `${path}${entry.name}/`, out);
	}
}
function sortOut(all) {
	const ok = all.filter(({ file }) => (OK_TYPES.test(file.type) || OK_NAMES.test(file.name)) && file.size > 0 && file.size <= MAX_PHOTO);
	ok.sort((a, b) => a.relPath.localeCompare(b.relPath));
	const first = all[0]?.relPath ?? "";
	return {
		name: (first.includes("/") ? first.split("/")[0] : "Family photos").slice(0, 80),
		files: ok.slice(0, MAX_PHOTOS),
		skipped: all.length - Math.min(ok.length, MAX_PHOTOS)
	};
}
function useBefore(studio, aid, n, enabled) {
	const [url, setUrl] = useState(null);
	useEffect(() => {
		if (!enabled) return;
		const ctrl = new AbortController();
		let made = null;
		studio.beforeUrl(aid, n, ctrl.signal).then((u) => {
			if (ctrl.signal.aborted) return URL.revokeObjectURL(u);
			made = u;
			setUrl(u);
		}).catch(() => void 0);
		return () => {
			ctrl.abort();
			if (made) URL.revokeObjectURL(made);
			setUrl(null);
		};
	}, [
		studio,
		aid,
		n,
		enabled
	]);
	return url;
}
function ArchivePanel({ ctx }) {
	const { t, studio } = ctx;
	const [saved, setSaved] = useState([]);
	const [current, setCurrent] = useState(null);
	const [found, setFound] = useState(null);
	const [groupBy, setGroupBy] = useState("folder");
	const [adding, setAdding] = useState(null);
	const [msg, setMsg] = useState(null);
	const [over, setOver] = useState(false);
	const input = useRef(null);
	const loadSaved = useCallback(() => {
		studio.archives().then((d) => setSaved(d.archives)).catch(() => void 0);
	}, [studio]);
	useEffect(() => {
		if (ctx.signedIn) loadSaved();
	}, [ctx.signedIn, loadSaved]);
	useEffect(() => {
		input.current?.setAttribute("webkitdirectory", "");
	}, []);
	if (!ctx.signedIn) return /* @__PURE__ */ jsx(Notice, {
		tone: "warn",
		children: t("err.NOT_SIGNED_IN")
	});
	const onDrop = async (e) => {
		e.preventDefault();
		setOver(false);
		const all = [];
		for (const item of [...e.dataTransfer.items]) {
			const entry = item.webkitGetAsEntry?.();
			if (entry) await walk(entry, "", all);
		}
		setFound(sortOut(all));
	};
	const add = async () => {
		if (!found) return;
		setMsg(null);
		setAdding({
			done: 0,
			total: found.files.length
		});
		const items = [];
		let skipped = found.skipped;
		for (const [i, { file, relPath }] of found.files.entries()) {
			try {
				const p = await studio.addPhoto(file);
				items.push({
					photoId: p.photoId,
					relPath,
					lastModified: file.lastModified,
					aspect: await aspectOf$1(file)
				});
			} catch {
				skipped++;
			}
			setAdding({
				done: i + 1,
				total: found.files.length
			});
		}
		try {
			if (items.length === 0) throw new Error(t("arch.noneAdded"));
			const { archive } = await studio.createArchive({
				name: found.name,
				groupBy,
				items
			});
			setCurrent(archive);
			setFound(null);
			if (skipped > found.skipped) setMsg(t("arch.someSkipped", { n: skipped }));
			loadSaved();
		} catch (e) {
			const err = toStudioError(e);
			setMsg(errorNode(t, err.code, err.message));
		} finally {
			setAdding(null);
		}
	};
	return /* @__PURE__ */ jsxs("div", {
		style: {
			display: "grid",
			gap: 14
		},
		children: [
			/* @__PURE__ */ jsx("p", {
				style: {
					color: C.muted,
					margin: 0
				},
				children: t("arch.intro")
			}),
			/* @__PURE__ */ jsxs("div", {
				className: "ps-drop",
				role: "button",
				tabIndex: 0,
				"aria-label": t("arch.choose"),
				"data-testid": "arch-drop",
				onClick: () => input.current?.click(),
				onKeyDown: (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), input.current?.click()),
				onDragOver: (e) => (e.preventDefault(), setOver(true)),
				onDragLeave: () => setOver(false),
				onDrop: (e) => void onDrop(e),
				style: {
					borderColor: over ? C.yellow : void 0,
					display: "flex",
					gap: 10,
					alignItems: "center",
					justifyContent: "center",
					padding: 18
				},
				children: [
					/* @__PURE__ */ jsx(FolderOpen, {
						size: 22,
						color: C.yellow,
						"aria-hidden": true
					}),
					" ",
					t("arch.drop")
				]
			}),
			/* @__PURE__ */ jsx("input", {
				ref: input,
				type: "file",
				multiple: true,
				hidden: true,
				"data-testid": "arch-input",
				onChange: (e) => {
					const files = [...e.target.files ?? []].map((file) => ({
						file,
						relPath: file.webkitRelativePath || file.name
					}));
					e.target.value = "";
					if (files.length) setFound(sortOut(files));
				}
			}),
			found && /* @__PURE__ */ jsxs("div", {
				"data-testid": "arch-found",
				style: {
					background: C.panel2,
					border: `1px solid ${C.border}`,
					borderRadius: 12,
					padding: 12,
					display: "grid",
					gap: 8
				},
				children: [
					/* @__PURE__ */ jsx("strong", { children: t("arch.found", {
						n: found.files.length,
						name: found.name
					}) }),
					found.skipped > 0 && /* @__PURE__ */ jsx("span", {
						style: {
							color: C.muted,
							fontSize: 13
						},
						children: t("arch.skipped", { n: found.skipped })
					}),
					/* @__PURE__ */ jsx(ChoiceCards, {
						label: t("arch.groupBy"),
						value: groupBy,
						onChange: setGroupBy,
						options: [{
							value: "folder",
							label: t("arch.byFolder")
						}, {
							value: "date",
							label: t("arch.byYear")
						}]
					}),
					adding ? /* @__PURE__ */ jsxs("div", {
						"aria-live": "polite",
						children: [
							/* @__PURE__ */ jsx(Spinner, { label: t("arch.adding", {
								done: adding.done,
								total: adding.total
							}) }),
							" ",
							t("arch.adding", {
								done: adding.done,
								total: adding.total
							})
						]
					}) : /* @__PURE__ */ jsxs("div", {
						style: {
							display: "flex",
							gap: 8
						},
						children: [/* @__PURE__ */ jsx("button", {
							type: "button",
							className: "ps-btn",
							"data-testid": "arch-add",
							disabled: found.files.length === 0,
							onClick: () => void add(),
							children: t("arch.add")
						}), /* @__PURE__ */ jsx("button", {
							type: "button",
							className: "ps-btn",
							onClick: () => setFound(null),
							children: t("cancel")
						})]
					})
				]
			}),
			msg && /* @__PURE__ */ jsx(Notice, {
				tone: "warn",
				children: msg
			}),
			saved.length > 0 && /* @__PURE__ */ jsx(Field, {
				label: t("arch.saved"),
				children: (id) => /* @__PURE__ */ jsxs("select", {
					id,
					className: "ps-input",
					value: current?.id ?? "",
					onChange: async (e) => {
						if (!e.target.value) return setCurrent(null);
						try {
							setCurrent((await studio.archive(e.target.value)).archive);
						} catch (err) {
							const x = toStudioError(err);
							setMsg(errorNode(t, x.code, x.message));
						}
					},
					children: [/* @__PURE__ */ jsx("option", {
						value: "",
						children: t("arch.pick")
					}), saved.map((s) => /* @__PURE__ */ jsx("option", {
						value: s.id,
						children: `${s.name} · ${s.counts.total}`
					}, s.id))]
				})
			}),
			current && /* @__PURE__ */ jsx(ArchiveView, {
				ctx,
				initial: current,
				onDeleted: () => {
					setCurrent(null);
					loadSaved();
				}
			}, current.id)
		]
	});
}
function ArchiveView({ ctx, initial, onDeleted }) {
	const { t, studio } = ctx;
	const [a, setA] = useState(initial);
	const [quote, setQuote] = useState(null);
	const [retry, setRetry] = useState(null);
	const [loading, setLoading] = useState(false);
	const [msg, setMsg] = useState(null);
	const [chosen, setChosen] = useState([]);
	const [open, setOpen] = useState(null);
	const fail = (e) => {
		const err = toStudioError(e);
		setMsg({
			tone: "warn",
			text: errorNode(t, err.code, err.message)
		});
		return err;
	};
	const running = a.status === "running" || a.status === "stopping";
	useEffect(() => {
		if (!running) return;
		const h = setInterval(() => studio.archive(a.id).then((d) => setA(d.archive)).catch(() => void 0), 2e3);
		return () => clearInterval(h);
	}, [
		running,
		a.id,
		studio
	]);
	const waiting = a.counts.waiting;
	useEffect(() => {
		if (running || waiting === 0) return setQuote(null);
		setLoading(true);
		studio.quoteArchive(a.id).then(setQuote).catch(fail).finally(() => setLoading(false));
	}, [
		a.id,
		a.status,
		waiting,
		running,
		studio
	]);
	const done = useMemo(() => a.items.filter((i) => i.state === "done"), [a.items]);
	const finished = a.counts.done + a.counts.failed + a.counts.unknown;
	const statusKey = `arch.status.${a.status}`;
	const openItem = open == null ? null : a.items.find((i) => i.n === open) ?? null;
	const doneIdx = openItem ? done.findIndex((i) => i.n === openItem.n) : -1;
	return /* @__PURE__ */ jsxs("div", {
		style: {
			display: "grid",
			gap: 12
		},
		"data-testid": "archive",
		children: [
			/* @__PURE__ */ jsx("h3", {
				style: {
					margin: 0,
					fontSize: 16
				},
				children: a.name
			}),
			/* @__PURE__ */ jsxs("div", {
				"data-testid": "arch-status",
				"aria-live": "polite",
				children: [t(statusKey), a.reason && a.status !== "running" ? /* @__PURE__ */ jsxs(Fragment, { children: [" ", /* @__PURE__ */ jsx(ErrorText, {
					t,
					code: a.reason.code,
					message: a.reason.message
				})] }) : null]
			}),
			/* @__PURE__ */ jsx("div", {
				role: "progressbar",
				"aria-label": t("arch.progress"),
				"aria-valuemin": 0,
				"aria-valuemax": a.counts.total,
				"aria-valuenow": finished,
				style: {
					height: 10,
					borderRadius: 999,
					background: C.border,
					overflow: "hidden"
				},
				children: /* @__PURE__ */ jsx("div", { style: {
					width: `${100 * finished / Math.max(1, a.counts.total)}%`,
					height: "100%",
					background: C.yellow
				} })
			}),
			/* @__PURE__ */ jsx("div", {
				"data-testid": "arch-counts",
				style: {
					color: C.muted,
					fontSize: 13
				},
				children: t("arch.counts", {
					done: a.counts.done,
					failed: a.counts.failed,
					left: a.counts.waiting + a.counts.working,
					total: a.counts.total
				})
			}),
			a.counts.unknown > 0 && /* @__PURE__ */ jsx(Notice, {
				tone: "info",
				children: t("arch.unknown", { n: a.counts.unknown })
			}),
			msg && /* @__PURE__ */ jsx(Notice, {
				tone: msg.tone,
				children: msg.text
			}),
			running ? /* @__PURE__ */ jsxs("button", {
				type: "button",
				className: "ps-btn",
				style: { justifySelf: "start" },
				"data-testid": "arch-stop",
				disabled: a.status === "stopping",
				onClick: async () => {
					try {
						setA((await studio.stopArchive(a.id)).archive);
					} catch (e) {
						fail(e);
					}
				},
				children: [
					/* @__PURE__ */ jsx(Square, {
						size: 14,
						"aria-hidden": true
					}),
					" ",
					t("arch.stop")
				]
			}) : waiting > 0 ? /* @__PURE__ */ jsx(TotalConfirm, {
				t,
				total: quote?.total ?? null,
				count: quote?.count ?? waiting,
				loading,
				label: quote ? t("arch.totalLabel", {
					n: quote.count,
					price: credits(quote.unit)
				}) : void 0,
				askKey: "arch.ask",
				makeLabel: a.counts.done > 0 || a.counts.failed > 0 ? t("arch.continue") : t("arch.restoreAll"),
				onConfirm: async (total) => {
					setMsg(null);
					try {
						setA((await studio.startArchive(a.id, total)).archive);
					} catch (e) {
						const err = fail(e);
						if (err.code === "PRICE_CHANGED" && typeof err.extra.total === "number") setQuote((q) => q ? {
							...q,
							total: err.extra.total,
							unit: Number(err.extra.unit)
						} : q);
					}
				}
			}) : a.counts.failed > 0 ? retry ? /* @__PURE__ */ jsx(TotalConfirm, {
				t,
				total: retry.total,
				count: retry.count,
				loading: false,
				label: t("arch.totalLabel", {
					n: retry.count,
					price: credits(retry.unit)
				}),
				askKey: "arch.ask",
				makeLabel: t("arch.retryN", { n: retry.count }),
				onConfirm: async (total) => {
					try {
						setA((await studio.retryArchive(a.id, total)).archive);
						setRetry(null);
					} catch (e) {
						fail(e);
					}
				}
			}) : /* @__PURE__ */ jsx("button", {
				type: "button",
				className: "ps-btn",
				style: { justifySelf: "start" },
				"data-testid": "arch-retry",
				onClick: async () => {
					try {
						setRetry(await studio.retryQuoteArchive(a.id));
					} catch (e) {
						fail(e);
					}
				},
				children: t("arch.retryN", { n: a.counts.failed })
			}) : null,
			/* @__PURE__ */ jsx(ChoiceCards, {
				label: t("arch.groupBy"),
				value: a.groupBy,
				onChange: async (v) => {
					try {
						setA((await studio.groupArchive(a.id, v)).archive);
					} catch (e) {
						fail(e);
					}
				},
				options: [{
					value: "folder",
					label: t("arch.byFolder")
				}, {
					value: "date",
					label: t("arch.byYear")
				}]
			}),
			a.albums.map((al) => /* @__PURE__ */ jsxs("section", {
				"aria-label": al.name || t("arch.noDate"),
				"data-testid": "arch-album",
				children: [/* @__PURE__ */ jsxs("h4", {
					style: {
						margin: "4px 0 8px",
						fontSize: 15
					},
					children: [
						al.name || t("arch.noDate"),
						" ",
						/* @__PURE__ */ jsxs("span", {
							style: {
								color: C.muted,
								fontWeight: 400
							},
							children: ["· ", al.items.length]
						})
					]
				}), /* @__PURE__ */ jsx("ul", {
					style: {
						listStyle: "none",
						margin: 0,
						padding: 0,
						display: "grid",
						gap: 10,
						gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))"
					},
					children: al.items.map((n) => {
						const it = a.items.find((i) => i.n === n);
						return /* @__PURE__ */ jsx(ArchiveTile, {
							t,
							studio,
							aid: a.id,
							it,
							chosen: chosen.includes(n),
							onToggle: () => setChosen((c) => c.includes(n) ? c.filter((x) => x !== n) : [...c, n]),
							onOpen: () => setOpen(n)
						}, n);
					})
				})]
			}, al.name || "-")),
			chosen.length > 0 && /* @__PURE__ */ jsxs("div", {
				"data-testid": "arch-chosen",
				style: {
					display: "grid",
					gap: 12,
					background: C.panel2,
					border: `1px solid ${C.border}`,
					borderRadius: 12,
					padding: 12
				},
				children: [
					/* @__PURE__ */ jsx("strong", { children: t("arch.chosen", { n: chosen.length }) }),
					/* @__PURE__ */ jsx(MemoryBox, {
						ctx,
						aid: a.id,
						chosen
					}),
					/* @__PURE__ */ jsx(ShareBox, {
						t,
						studio,
						a,
						chosen
					})
				]
			}),
			!running && /* @__PURE__ */ jsx("button", {
				type: "button",
				className: "ps-btn",
				style: { justifySelf: "start" },
				onClick: async () => {
					try {
						await studio.deleteArchive(a.id);
						onDeleted();
					} catch (e) {
						fail(e);
					}
				},
				children: t("arch.delete")
			}),
			openItem && openItem.state === "done" && /* @__PURE__ */ jsx(Viewer, {
				t,
				studio,
				aid: a.id,
				it: openItem,
				position: `${doneIdx + 1} / ${done.length}`,
				onPrev: doneIdx > 0 ? () => setOpen(done[doneIdx - 1].n) : void 0,
				onNext: doneIdx < done.length - 1 ? () => setOpen(done[doneIdx + 1].n) : void 0,
				onClose: () => setOpen(null)
			})
		]
	});
}
function ArchiveTile({ t, studio, aid, it, chosen, onToggle, onOpen }) {
	const isDone = it.state === "done" && !!it.creationId;
	const after = useMedia(studio, it.creationId ?? "", "thumb", isDone);
	const before = useBefore(studio, aid, it.n, !isDone);
	const src = isDone ? after.url : before;
	const stateKey = `arch.item.${it.state}`;
	return /* @__PURE__ */ jsxs("li", {
		"data-testid": "arch-tile",
		"data-state": it.state,
		style: {
			background: C.panel2,
			border: `1px solid ${chosen ? C.yellow : C.border}`,
			borderRadius: 10,
			overflow: "hidden",
			display: "grid"
		},
		children: [
			/* @__PURE__ */ jsx("button", {
				type: "button",
				className: "ps-tile-media",
				disabled: !isDone,
				onClick: onOpen,
				"aria-label": isDone ? t("arch.openOf", { name: it.name }) : it.name,
				style: {
					padding: 0,
					border: 0,
					background: C.page,
					aspectRatio: "1 / 1",
					cursor: isDone ? "zoom-in" : "default",
					display: "block",
					width: "100%"
				},
				children: src && /* @__PURE__ */ jsx("img", {
					src,
					alt: "",
					"data-testid": "arch-img",
					style: {
						width: "100%",
						height: "100%",
						objectFit: "cover",
						display: "block",
						opacity: isDone ? 1 : .55
					}
				})
			}),
			/* @__PURE__ */ jsxs("div", {
				style: {
					padding: "6px 8px",
					display: "flex",
					gap: 6,
					alignItems: "center",
					minWidth: 0
				},
				children: [/* @__PURE__ */ jsx("span", {
					style: {
						fontSize: 12,
						fontWeight: 700,
						color: it.state === "done" ? C.ok : it.state === "failed" || it.state === "unknown" ? C.text : C.yellow
					},
					children: t(stateKey)
				}), isDone && /* @__PURE__ */ jsx("button", {
					type: "button",
					role: "checkbox",
					"aria-checked": chosen,
					className: "ps-act",
					style: { marginLeft: "auto" },
					onClick: onToggle,
					"aria-label": t("arch.chooseOf", { name: it.name }),
					"data-testid": "arch-pick",
					children: chosen ? t("arch.picked") : t("arch.pickOne")
				})]
			}),
			it.error && it.state !== "done" && /* @__PURE__ */ jsx("div", {
				style: {
					padding: "0 8px 8px",
					fontSize: 12,
					color: C.muted
				},
				children: /* @__PURE__ */ jsx(ErrorText, {
					t,
					code: it.error.code,
					message: it.error.message
				})
			})
		]
	});
}
/** Before/after: the restored photo, the original over it cut at the slider (FA3.2). */
function BeforeAfter({ t, before, after, name }) {
	const [pos, setPos] = useState(50);
	if (!after) return /* @__PURE__ */ jsx(Spinner, { label: t("loading") });
	const img = {
		position: "absolute",
		inset: 0,
		width: "100%",
		height: "100%",
		objectFit: "contain"
	};
	return /* @__PURE__ */ jsxs("div", {
		style: {
			display: "grid",
			gap: 10,
			width: "min(900px, 100%)"
		},
		"data-testid": "before-after",
		children: [/* @__PURE__ */ jsxs("div", {
			style: {
				position: "relative",
				width: "100%",
				height: "min(70vh, 640px)"
			},
			children: [
				/* @__PURE__ */ jsx("img", {
					src: after,
					alt: t("arch.afterOf", { name }),
					style: img,
					"data-testid": "ba-after"
				}),
				before && /* @__PURE__ */ jsx("img", {
					src: before,
					alt: t("arch.beforeOf", { name }),
					style: {
						...img,
						clipPath: `inset(0 ${100 - pos}% 0 0)`
					},
					"data-testid": "ba-before"
				}),
				/* @__PURE__ */ jsx("div", {
					"aria-hidden": true,
					style: {
						position: "absolute",
						top: 0,
						bottom: 0,
						left: `${pos}%`,
						width: 3,
						marginLeft: -1.5,
						background: C.yellow
					}
				}),
				/* @__PURE__ */ jsx("span", {
					"aria-hidden": true,
					style: {
						position: "absolute",
						top: 8,
						left: 8,
						background: "rgba(15,18,22,.85)",
						color: C.text,
						borderRadius: 6,
						padding: "2px 8px",
						fontSize: 13
					},
					children: t("arch.before")
				}),
				/* @__PURE__ */ jsx("span", {
					"aria-hidden": true,
					style: {
						position: "absolute",
						top: 8,
						right: 8,
						background: "rgba(15,18,22,.85)",
						color: C.text,
						borderRadius: 6,
						padding: "2px 8px",
						fontSize: 13
					},
					children: t("arch.after")
				})
			]
		}), /* @__PURE__ */ jsx("input", {
			type: "range",
			min: 0,
			max: 100,
			step: 1,
			value: pos,
			onChange: (e) => setPos(Number(e.target.value)),
			"aria-label": t("arch.slider"),
			"aria-valuetext": t("arch.sliderValue", { n: pos }),
			"data-testid": "ba-slider",
			style: {
				width: "100%",
				accentColor: C.yellow
			}
		})]
	});
}
function Viewer({ t, studio, aid, it, position, onPrev, onNext, onClose }) {
	const after = useMedia(studio, it.creationId, "full", true);
	const before = useBefore(studio, aid, it.n, true);
	return /* @__PURE__ */ jsx(Lightbox, {
		t,
		title: it.name,
		src: after.url,
		loading: after.state === "loading",
		position,
		onPrev,
		onNext,
		onClose,
		stage: /* @__PURE__ */ jsx(BeforeAfter, {
			t,
			before,
			after: after.url,
			name: it.name
		})
	});
}
function MemoryBox({ ctx, aid, chosen }) {
	const { t, studio } = ctx;
	const [price, setPrice] = useState(null);
	const [loading, setLoading] = useState(false);
	const [asking, setAsking] = useState(false);
	const [busy, setBusy] = useState(false);
	const [msg, setMsg] = useState(null);
	const key = chosen.join(",");
	const tooMany = chosen.length > 5;
	useEffect(() => {
		setAsking(false);
		if (tooMany) return setPrice(null);
		setLoading(true);
		studio.memoryQuote(aid, chosen).then((q) => setPrice(q.credits)).catch(() => setPrice(null)).finally(() => setLoading(false));
	}, [
		key,
		aid,
		studio
	]);
	return /* @__PURE__ */ jsxs("div", {
		"data-testid": "arch-memory",
		style: {
			display: "grid",
			gap: 8
		},
		children: [
			/* @__PURE__ */ jsx("strong", { children: t("arch.memory") }),
			/* @__PURE__ */ jsx("span", {
				style: {
					color: C.muted,
					fontSize: 13
				},
				children: tooMany ? t("arch.memoryMax") : t("arch.memoryHint")
			}),
			!tooMany && /* @__PURE__ */ jsx(PriceCard, {
				t,
				quote: price != null ? {
					tool: "video",
					credits: price,
					usd: null,
					source: "",
					count: 1
				} : null,
				loading
			}),
			msg && /* @__PURE__ */ jsx(Notice, {
				tone: msg.tone,
				children: msg.text
			}),
			!asking ? /* @__PURE__ */ jsx("button", {
				type: "button",
				className: "ps-btn ps-make",
				style: { justifySelf: "start" },
				"data-testid": "arch-memory-make",
				disabled: tooMany || price == null || loading,
				onClick: () => {
					setMsg(null);
					setAsking(true);
				},
				children: t("arch.memoryMake")
			}) : /* @__PURE__ */ jsxs("div", {
				role: "group",
				"aria-label": t("confirm.title"),
				style: {
					display: "flex",
					gap: 8,
					flexWrap: "wrap",
					alignItems: "center"
				},
				children: [
					/* @__PURE__ */ jsx("span", {
						style: { fontWeight: 600 },
						"data-testid": "arch-memory-ask",
						children: t("confirm.ask", { price: credits(price ?? 0) })
					}),
					/* @__PURE__ */ jsx("button", {
						type: "button",
						className: "ps-btn ps-make",
						autoFocus: true,
						disabled: busy,
						onClick: async () => {
							setBusy(true);
							try {
								const { job } = await studio.makeMemory(aid, chosen, price);
								ctx.onJob(job);
								setAsking(false);
								setMsg({
									tone: "ok",
									text: t("arch.memoryStarted")
								});
							} catch (e) {
								const err = toStudioError(e);
								if (err.code === "PRICE_CHANGED" && typeof err.extra.price === "number") setPrice(err.extra.price);
								setAsking(false);
								setMsg({
									tone: "warn",
									text: errorNode(t, err.code, err.message)
								});
							} finally {
								setBusy(false);
							}
						},
						children: busy ? /* @__PURE__ */ jsx(Spinner, { label: t("confirm.starting") }) : t("confirm.yes")
					}),
					/* @__PURE__ */ jsx("button", {
						type: "button",
						className: "ps-btn",
						disabled: busy,
						onClick: () => setAsking(false),
						children: t("cancel")
					})
				]
			})
		]
	});
}
function ShareBox({ t, studio, a, chosen }) {
	const [title, setTitle] = useState(a.name);
	const [intro, setIntro] = useState("");
	const [caps, setCaps] = useState({});
	const [busy, setBusy] = useState(false);
	const [result, setResult] = useState(null);
	const [msg, setMsg] = useState(null);
	const items = chosen.map((n) => a.items.find((i) => i.n === n)).filter(Boolean);
	return /* @__PURE__ */ jsxs("div", {
		"data-testid": "arch-share",
		style: {
			display: "grid",
			gap: 4
		},
		children: [
			/* @__PURE__ */ jsx("strong", {
				style: { marginBottom: 4 },
				children: t("arch.share")
			}),
			/* @__PURE__ */ jsx("span", {
				style: {
					color: C.muted,
					fontSize: 13,
					marginBottom: 8
				},
				children: t("arch.shareHint")
			}),
			/* @__PURE__ */ jsx(Field, {
				label: t("arch.shareTitle"),
				children: (id) => /* @__PURE__ */ jsx("input", {
					id,
					className: "ps-input",
					maxLength: 120,
					value: title,
					onChange: (e) => setTitle(e.target.value)
				})
			}),
			/* @__PURE__ */ jsx(Field, {
				label: t("arch.shareIntro"),
				children: (id) => /* @__PURE__ */ jsx("textarea", {
					id,
					className: "ps-input",
					rows: 2,
					maxLength: 600,
					value: intro,
					onChange: (e) => setIntro(e.target.value)
				})
			}),
			items.map((it) => /* @__PURE__ */ jsx(Field, {
				label: t("arch.captionOf", { name: it.name }),
				children: (id) => /* @__PURE__ */ jsx("input", {
					id,
					className: "ps-input",
					maxLength: 300,
					value: caps[it.n] ?? "",
					"data-testid": "arch-caption",
					onChange: (e) => setCaps((c) => ({
						...c,
						[it.n]: e.target.value
					}))
				})
			}, it.n)),
			msg && /* @__PURE__ */ jsx(Notice, {
				tone: "warn",
				children: msg
			}),
			result && /* @__PURE__ */ jsx(Notice, {
				tone: result.artifact ? "ok" : "info",
				children: result.artifact ? t("arch.savedArtifact", { name: result.artifact.name }) : t("arch.savedFile")
			}),
			/* @__PURE__ */ jsxs("div", {
				style: {
					display: "flex",
					gap: 8,
					flexWrap: "wrap"
				},
				children: [/* @__PURE__ */ jsx("button", {
					type: "button",
					className: "ps-btn",
					"data-testid": "arch-share-save",
					disabled: busy || items.length === 0,
					onClick: async () => {
						setBusy(true);
						setMsg(null);
						try {
							setResult((await studio.shareArchive(a.id, {
								title,
								intro,
								items: items.map((it) => ({
									n: it.n,
									caption: caps[it.n] ?? ""
								}))
							})).share);
						} catch (e) {
							const err = toStudioError(e);
							setMsg(err.code === "TOO_LARGE" ? t("arch.tooLarge") : errorNode(t, err.code, err.message));
						} finally {
							setBusy(false);
						}
					},
					children: busy ? /* @__PURE__ */ jsx(Spinner, { label: t("arch.sharing") }) : t("arch.shareSave")
				}), result && /* @__PURE__ */ jsxs("button", {
					type: "button",
					className: "ps-btn",
					"data-testid": "arch-share-download",
					onClick: async () => {
						try {
							const url = await studio.shareFileUrl(a.id);
							const link = document.createElement("a");
							link.href = url;
							link.download = `${(title || a.name).replace(/[^\w\- ]+/g, "").trim() || "album"}.html`;
							document.body.appendChild(link);
							link.click();
							link.remove();
							setTimeout(() => URL.revokeObjectURL(url), 5e3);
						} catch (e) {
							const err = toStudioError(e);
							setMsg(errorNode(t, err.code, err.message));
						}
					},
					children: [
						/* @__PURE__ */ jsx(Download, {
							size: 16,
							"aria-hidden": true
						}),
						" ",
						t("arch.download")
					]
				})]
			})
		]
	});
}
// src/room.tsx
/**
* Telenovela Writers' Room (spec writers-room): a season for one Petiht series. The bible
* and 10 outlines (edited here or by the Kiro Crew agents in chat), the continuity check,
* free writing with Petiht's episode-write, ONE total and one yes to make the season, and a
* season page with only the parts the user picks.
*/
var words$1 = (s) => s.trim() ? s.trim().split(/\s+/).length : 0;
function RoomPanel({ ctx }) {
	const { t, studio } = ctx;
	const [series, setSeries] = useState([]);
	const [saved, setSaved] = useState([]);
	const [pick, setPick] = useState("");
	const [duration, setDuration] = useState(10);
	const [resolution, setResolution] = useState("720p");
	const [room, setRoom] = useState(null);
	const [busy, setBusy] = useState(false);
	const [msg, setMsg] = useState(null);
	const load = useCallback(() => {
		studio.tnSeries().then((d) => setSeries(d.series)).catch(() => void 0);
		studio.rooms().then((d) => setSaved(d.rooms)).catch(() => void 0);
	}, [studio]);
	useEffect(() => {
		if (ctx.signedIn) load();
	}, [ctx.signedIn, load]);
	if (!ctx.signedIn) return /* @__PURE__ */ jsx(Notice, {
		tone: "warn",
		children: t("err.NOT_SIGNED_IN")
	});
	return /* @__PURE__ */ jsxs("div", {
		style: {
			display: "grid",
			gap: 14
		},
		children: [
			/* @__PURE__ */ jsx("p", {
				style: {
					color: C.muted,
					margin: 0
				},
				children: t("room.intro")
			}),
			saved.length > 0 && /* @__PURE__ */ jsx(Field, {
				label: t("room.saved"),
				children: (id) => /* @__PURE__ */ jsxs("select", {
					id,
					className: "ps-input",
					value: room?.id ?? "",
					onChange: async (e) => {
						if (!e.target.value) return setRoom(null);
						try {
							setRoom((await studio.room(e.target.value)).room);
						} catch (err) {
							const x = toStudioError(err);
							setMsg(errorNode(t, x.code, x.message));
						}
					},
					children: [/* @__PURE__ */ jsx("option", {
						value: "",
						children: t("room.pick")
					}), saved.map((r) => /* @__PURE__ */ jsx("option", {
						value: r.id,
						children: `${r.title} · ${t("room.writtenN", { n: r.written })}`
					}, r.id))]
				})
			}),
			!room && /* @__PURE__ */ jsxs("div", {
				"data-testid": "room-new",
				style: {
					display: "grid",
					gap: 4,
					background: C.panel2,
					border: `1px solid ${C.border}`,
					borderRadius: 12,
					padding: 12
				},
				children: [/* @__PURE__ */ jsx("strong", {
					style: { marginBottom: 6 },
					children: t("room.new")
				}), series.length === 0 ? /* @__PURE__ */ jsx(Notice, {
					tone: "info",
					children: t("room.noSeries")
				}) : /* @__PURE__ */ jsxs(Fragment, { children: [
					/* @__PURE__ */ jsx(Field, {
						label: t("room.series"),
						children: (id) => /* @__PURE__ */ jsxs("select", {
							id,
							className: "ps-input",
							value: pick,
							onChange: (e) => setPick(e.target.value ? Number(e.target.value) : ""),
							children: [/* @__PURE__ */ jsx("option", {
								value: "",
								children: t("room.pickSeries")
							}), series.map((s) => /* @__PURE__ */ jsx("option", {
								value: s.id,
								children: `${s.title} · ${t("room.castN", { n: s.character_count ?? 0 })}`
							}, s.id))]
						})
					}),
					/* @__PURE__ */ jsx(ChoiceCards, {
						label: t("video.duration"),
						value: duration,
						onChange: setDuration,
						options: [
							5,
							8,
							10,
							15
						].map((d) => ({
							value: d,
							label: t("seconds", { n: d })
						}))
					}),
					/* @__PURE__ */ jsx(ChoiceCards, {
						label: t("room.resolution"),
						value: resolution,
						onChange: setResolution,
						options: ["360p", "720p"].map((r) => ({
							value: r,
							label: r
						}))
					}),
					/* @__PURE__ */ jsx("button", {
						type: "button",
						className: "ps-btn",
						style: { justifySelf: "start" },
						"data-testid": "room-create",
						disabled: pick === "" || busy,
						onClick: async () => {
							setBusy(true);
							setMsg(null);
							try {
								setRoom((await studio.createRoom(pick, duration, resolution)).room);
								load();
							} catch (e) {
								const x = toStudioError(e);
								setMsg(errorNode(t, x.code, x.message));
							} finally {
								setBusy(false);
							}
						},
						children: busy ? /* @__PURE__ */ jsx(Spinner, { label: t("loading") }) : t("room.create")
					})
				] })]
			}),
			msg && /* @__PURE__ */ jsx(Notice, {
				tone: "warn",
				children: msg
			}),
			room && /* @__PURE__ */ jsx(RoomView, {
				ctx,
				initial: room,
				onClose: () => {
					setRoom(null);
					load();
				}
			}, room.id)
		]
	});
}
function RoomView({ ctx, initial, onClose }) {
	const { t, studio } = ctx;
	const { openChat } = useChatLauncher();
	const [r, setR] = useState(initial);
	const [budget, setBudget] = useState(null);
	const [issues, setIssues] = useState(null);
	const [quote, setQuote] = useState(null);
	const [msg, setMsg] = useState(null);
	const fail = (e) => {
		const x = toStudioError(e);
		setMsg({
			tone: "warn",
			text: errorNode(t, x.code, x.message)
		});
		return x;
	};
	useEffect(() => {
		studio.tnConfig().then((c) => setBudget(c.max_speech_words_by_duration[String(r.duration)] ?? null)).catch(() => void 0);
	}, [studio, r.duration]);
	const busy = r.season.status === "running" || r.outlines.some((o) => o.status === "writing" || o.status === "queued" || o.status === "making");
	useEffect(() => {
		if (!busy) return;
		const h = setInterval(() => studio.room(r.id).then((d) => setR(d.room)).catch(() => void 0), 2e3);
		return () => clearInterval(h);
	}, [
		busy,
		r.id,
		studio
	]);
	const written = r.outlines.filter((o) => o.status === "written").length;
	useEffect(() => {
		if (busy || written === 0) return setQuote(null);
		studio.quoteSeason(r.id).then(setQuote).catch(fail);
	}, [
		busy,
		written,
		r.id,
		studio
	]);
	const chat = (agent) => openChat({
		agent,
		autoSend: true,
		message: t("room.chatMessage", {
			id: r.id,
			title: r.title
		})
	});
	return /* @__PURE__ */ jsxs("div", {
		style: {
			display: "grid",
			gap: 14
		},
		"data-testid": "room",
		children: [
			/* @__PURE__ */ jsxs("div", {
				style: {
					display: "flex",
					gap: 8,
					alignItems: "center",
					flexWrap: "wrap"
				},
				children: [/* @__PURE__ */ jsxs("h3", {
					style: {
						margin: 0,
						fontSize: 16,
						flex: 1
					},
					children: [
						r.title,
						" ",
						/* @__PURE__ */ jsxs("span", {
							style: {
								color: C.muted,
								fontWeight: 400
							},
							children: [
								"· ",
								t("seconds", { n: r.duration }),
								" · ",
								r.resolution
							]
						})
					]
				}), /* @__PURE__ */ jsx("button", {
					type: "button",
					className: "ps-btn",
					onClick: onClose,
					children: t("room.other")
				})]
			}),
			/* @__PURE__ */ jsx("div", {
				style: {
					display: "flex",
					gap: 8,
					flexWrap: "wrap"
				},
				"data-testid": "room-agents",
				children: [
					"petiht-writer",
					"petiht-director",
					"petiht-kreyol-coach"
				].map((a) => /* @__PURE__ */ jsxs("button", {
					type: "button",
					className: "ps-btn",
					onClick: () => chat(a),
					"data-testid": `room-chat-${a}`,
					children: [
						/* @__PURE__ */ jsx(Bot, {
							size: 16,
							color: C.yellow,
							"aria-hidden": true
						}),
						" ",
						t(`room.agent.${a}`)
					]
				}, a))
			}),
			/* @__PURE__ */ jsx("p", {
				style: {
					color: C.muted,
					fontSize: 13,
					margin: 0
				},
				children: t("room.agentsHint")
			}),
			msg && /* @__PURE__ */ jsx(Notice, {
				tone: msg.tone,
				children: msg.text
			}),
			/* @__PURE__ */ jsx(Bible, {
				t,
				r,
				onSave: async (b) => {
					try {
						setR((await studio.saveBible(r.id, b)).room);
						setMsg({
							tone: "ok",
							text: t("room.bibleSaved")
						});
					} catch (e) {
						fail(e);
					}
				}
			}),
			/* @__PURE__ */ jsxs("section", {
				"aria-labelledby": "ps-room-eps",
				children: [
					/* @__PURE__ */ jsxs("div", {
						style: {
							display: "flex",
							gap: 8,
							alignItems: "center",
							flexWrap: "wrap",
							marginBottom: 8
						},
						children: [
							/* @__PURE__ */ jsx("h4", {
								id: "ps-room-eps",
								style: {
									margin: 0,
									fontSize: 15,
									flex: 1
								},
								children: t("room.episodes")
							}),
							/* @__PURE__ */ jsxs("button", {
								type: "button",
								className: "ps-btn",
								"data-testid": "room-check",
								onClick: async () => {
									try {
										setIssues((await studio.checkRoom(r.id)).issues);
									} catch (e) {
										fail(e);
									}
								},
								children: [
									/* @__PURE__ */ jsx(ListChecks, {
										size: 16,
										"aria-hidden": true
									}),
									" ",
									t("room.check")
								]
							}),
							/* @__PURE__ */ jsxs("button", {
								type: "button",
								className: "ps-btn",
								"data-testid": "room-write-all",
								disabled: busy,
								onClick: async () => {
									setMsg(null);
									try {
										setR((await studio.writeRoom(r.id)).room);
									} catch (e) {
										fail(e);
									}
								},
								children: [
									/* @__PURE__ */ jsx(PenLine, {
										size: 16,
										"aria-hidden": true
									}),
									" ",
									t("room.writeAll")
								]
							})
						]
					}),
					issues && /* @__PURE__ */ jsx("div", {
						"data-testid": "room-issues",
						style: { marginBottom: 10 },
						children: issues.length === 0 ? /* @__PURE__ */ jsx(Notice, {
							tone: "ok",
							children: t("room.noIssues")
						}) : /* @__PURE__ */ jsxs(Notice, {
							tone: "warn",
							children: [/* @__PURE__ */ jsx("strong", { children: t("room.issuesN", { n: issues.length }) }), /* @__PURE__ */ jsx("ul", {
								style: {
									margin: "6px 0 0",
									paddingLeft: 18
								},
								children: issues.map((i, k) => /* @__PURE__ */ jsx("li", { children: issueText(t, i) }, k))
							})]
						})
					}),
					/* @__PURE__ */ jsx("ol", {
						style: {
							listStyle: "none",
							margin: 0,
							padding: 0,
							display: "grid",
							gap: 10
						},
						children: r.outlines.map((o) => /* @__PURE__ */ jsx(OutlineCard, {
							t,
							o,
							budget,
							disabled: busy,
							onSave: async (f) => {
								try {
									setR((await studio.saveOutline(r.id, o.n, f)).room);
								} catch (e) {
									fail(e);
								}
							},
							onWrite: async () => {
								setMsg(null);
								try {
									setR((await studio.writeRoom(r.id, [o.n])).room);
								} catch (e) {
									fail(e);
								}
							}
						}, o.n))
					})
				]
			}),
			/* @__PURE__ */ jsxs("section", {
				"aria-labelledby": "ps-room-season",
				"data-testid": "room-season",
				style: {
					display: "grid",
					gap: 8
				},
				children: [
					/* @__PURE__ */ jsx("h4", {
						id: "ps-room-season",
						style: {
							margin: 0,
							fontSize: 15
						},
						children: t("room.season")
					}),
					/* @__PURE__ */ jsxs("div", {
						"data-testid": "room-season-status",
						children: [t(`room.status.${r.season.status}`), r.season.reason && r.season.status !== "running" ? /* @__PURE__ */ jsxs(Fragment, { children: [" ", /* @__PURE__ */ jsx(ErrorText, {
							t,
							code: r.season.reason.code,
							message: r.season.reason.message
						})] }) : null]
					}),
					r.season.status === "running" ? /* @__PURE__ */ jsxs("button", {
						type: "button",
						className: "ps-btn",
						style: { justifySelf: "start" },
						onClick: async () => {
							try {
								setR((await studio.stopSeason(r.id)).room);
							} catch (e) {
								fail(e);
							}
						},
						children: [
							/* @__PURE__ */ jsx(Square, {
								size: 14,
								"aria-hidden": true
							}),
							" ",
							t("arch.stop")
						]
					}) : written > 0 && !busy ? /* @__PURE__ */ jsx(TotalConfirm, {
						t,
						total: quote?.total ?? null,
						count: quote?.count ?? written,
						loading: !quote,
						label: quote ? t("room.totalLabel", {
							n: quote.count,
							price: credits(quote.unit),
							d: r.duration,
							res: r.resolution
						}) : void 0,
						askKey: "room.ask",
						makeLabel: t("room.make"),
						onConfirm: async (total) => {
							setMsg(null);
							try {
								setR((await studio.makeSeason(r.id, total)).room);
							} catch (e) {
								const x = fail(e);
								if (x.code === "PRICE_CHANGED" && typeof x.extra.total === "number") setQuote((q) => q ? {
									...q,
									total: x.extra.total,
									unit: Number(x.extra.unit)
								} : q);
							}
						}
					}) : /* @__PURE__ */ jsx("p", {
						style: {
							color: C.muted,
							margin: 0
						},
						children: t("room.writeFirst")
					})
				]
			}),
			/* @__PURE__ */ jsx(SeasonPage, {
				t,
				studio,
				r
			})
		]
	});
}
function issueText(t, i) {
	const key = `room.issue.${i.code}`;
	const s = t(key, {
		n: i.n ?? "",
		tag: i.tag ?? "",
		words: i.words ?? "",
		max: i.max ?? ""
	});
	return s === key ? i.text : s;
}
function Bible({ t, r, onSave }) {
	const [logline, setLogline] = useState(r.bible.logline);
	const [setting, setSetting] = useState(r.bible.setting);
	const [rules, setRules] = useState(r.bible.rules.join("\n"));
	const [chars, setChars] = useState(r.bible.characters);
	useEffect(() => {
		setLogline(r.bible.logline);
		setSetting(r.bible.setting);
		setRules(r.bible.rules.join("\n"));
		setChars(r.bible.characters);
	}, [r.bible]);
	return /* @__PURE__ */ jsxs("section", {
		"aria-labelledby": "ps-room-bible",
		"data-testid": "room-bible",
		style: {
			display: "grid",
			gap: 4,
			background: C.panel2,
			border: `1px solid ${C.border}`,
			borderRadius: 12,
			padding: 12
		},
		children: [
			/* @__PURE__ */ jsx("h4", {
				id: "ps-room-bible",
				style: {
					margin: "0 0 6px",
					fontSize: 15
				},
				children: t("room.bible")
			}),
			/* @__PURE__ */ jsx(Field, {
				label: t("room.logline"),
				children: (id) => /* @__PURE__ */ jsx("input", {
					id,
					className: "ps-input",
					maxLength: 400,
					value: logline,
					onChange: (e) => setLogline(e.target.value)
				})
			}),
			/* @__PURE__ */ jsx(Field, {
				label: t("room.setting"),
				children: (id) => /* @__PURE__ */ jsx("input", {
					id,
					className: "ps-input",
					maxLength: 400,
					value: setting,
					onChange: (e) => setSetting(e.target.value)
				})
			}),
			/* @__PURE__ */ jsx(Field, {
				label: t("room.rules"),
				hint: t("room.rulesHint"),
				children: (id, h) => /* @__PURE__ */ jsx("textarea", {
					id,
					"aria-describedby": h,
					className: "ps-input",
					rows: 2,
					value: rules,
					onChange: (e) => setRules(e.target.value)
				})
			}),
			/* @__PURE__ */ jsx("div", {
				style: {
					fontWeight: 600,
					margin: "6px 0"
				},
				children: t("room.cast")
			}),
			/* @__PURE__ */ jsx("ul", {
				style: {
					listStyle: "none",
					margin: 0,
					padding: 0,
					display: "grid",
					gap: 8,
					gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))"
				},
				"data-testid": "room-cast",
				children: chars.map((c, i) => /* @__PURE__ */ jsxs("li", {
					style: {
						border: `1px solid ${C.border}`,
						borderRadius: 10,
						padding: 10,
						display: "grid",
						gap: 2
					},
					children: [
						/* @__PURE__ */ jsxs("div", { children: [
							/* @__PURE__ */ jsx("strong", { children: c.name }),
							" ",
							/* @__PURE__ */ jsx("code", {
								style: { color: C.yellow },
								children: c.tag
							})
						] }),
						/* @__PURE__ */ jsx(Field, {
							label: t("room.voiceOf", { tag: c.tag }),
							children: (id) => /* @__PURE__ */ jsx("input", {
								id,
								className: "ps-input",
								maxLength: 120,
								value: c.voice,
								onChange: (e) => setChars((x) => x.map((y, k) => k === i ? {
									...y,
									voice: e.target.value
								} : y))
							})
						}),
						/* @__PURE__ */ jsx(Field, {
							label: t("room.personalityOf", { tag: c.tag }),
							children: (id) => /* @__PURE__ */ jsx("input", {
								id,
								className: "ps-input",
								maxLength: 200,
								value: c.personality,
								onChange: (e) => setChars((x) => x.map((y, k) => k === i ? {
									...y,
									personality: e.target.value
								} : y))
							})
						})
					]
				}, c.tag))
			}),
			/* @__PURE__ */ jsx("button", {
				type: "button",
				className: "ps-btn",
				style: {
					justifySelf: "start",
					marginTop: 8
				},
				"data-testid": "room-bible-save",
				onClick: () => void onSave({
					logline,
					setting,
					rules: rules.split("\n").map((x) => x.trim()).filter(Boolean),
					characters: chars
				}),
				children: t("room.saveBible")
			})
		]
	});
}
function OutlineCard({ t, o, budget, disabled, onSave, onWrite }) {
	const [title, setTitle] = useState(o.title);
	const [arc, setArc] = useState(o.arc);
	const [idea, setIdea] = useState(o.idea);
	useEffect(() => {
		setTitle(o.title);
		setArc(o.arc);
		setIdea(o.idea);
	}, [
		o.title,
		o.arc,
		o.idea
	]);
	const editable = !disabled && [
		"outline",
		"written",
		"failed"
	].includes(o.status);
	const spoken = o.lines.reduce((s, l) => s + words$1(l.line), 0);
	const stateKey = `room.ep.${o.status}`;
	return /* @__PURE__ */ jsxs("li", {
		"data-testid": "room-outline",
		"data-status": o.status,
		style: {
			background: C.panel2,
			border: `1px solid ${C.border}`,
			borderRadius: 12,
			padding: 12,
			display: "grid",
			gap: 4
		},
		children: [
			/* @__PURE__ */ jsxs("div", {
				style: {
					display: "flex",
					gap: 8,
					alignItems: "center"
				},
				children: [/* @__PURE__ */ jsx("strong", { children: t("room.epN", { n: o.n }) }), /* @__PURE__ */ jsx("span", {
					style: {
						marginLeft: "auto",
						fontSize: 13,
						fontWeight: 700,
						color: o.status === "done" ? C.ok : o.status === "failed" || o.status === "unknown" ? C.text : C.yellow
					},
					"data-testid": "room-outline-status",
					children: t(stateKey)
				})]
			}),
			/* @__PURE__ */ jsx(Field, {
				label: t("room.title"),
				children: (id) => /* @__PURE__ */ jsx("input", {
					id,
					className: "ps-input",
					maxLength: 120,
					value: title,
					disabled: !editable,
					onChange: (e) => setTitle(e.target.value),
					onBlur: () => title !== o.title && void onSave({ title })
				})
			}),
			/* @__PURE__ */ jsx(Field, {
				label: t("room.arc"),
				children: (id) => /* @__PURE__ */ jsx("input", {
					id,
					className: "ps-input",
					maxLength: 300,
					value: arc,
					disabled: !editable,
					onChange: (e) => setArc(e.target.value),
					onBlur: () => arc !== o.arc && void onSave({ arc })
				})
			}),
			/* @__PURE__ */ jsx(Field, {
				label: t("room.idea"),
				hint: t("room.ideaHint"),
				children: (id, h) => /* @__PURE__ */ jsx("textarea", {
					id,
					"aria-describedby": h,
					className: "ps-input",
					rows: 2,
					maxLength: 600,
					value: idea,
					disabled: !editable,
					onChange: (e) => setIdea(e.target.value),
					onBlur: () => idea !== o.idea && void onSave({ idea })
				})
			}),
			o.scene && /* @__PURE__ */ jsxs("div", {
				"data-testid": "room-script",
				style: {
					borderLeft: `4px solid ${C.yellow}`,
					paddingLeft: 10,
					margin: "4px 0",
					display: "grid",
					gap: 4
				},
				children: [
					/* @__PURE__ */ jsx("div", {
						style: { fontSize: 14 },
						children: o.scene
					}),
					o.lines.map((l, k) => /* @__PURE__ */ jsxs("div", {
						style: { fontSize: 14 },
						children: [
							/* @__PURE__ */ jsx("strong", { children: l.tag }),
							" ",
							l.line
						]
					}, k)),
					/* @__PURE__ */ jsx("div", {
						style: {
							fontSize: 12,
							color: budget != null && spoken > budget ? C.yellow : C.muted
						},
						"data-testid": "room-words",
						children: budget != null ? t("room.words", {
							n: spoken,
							max: budget
						}) : ""
					})
				]
			}),
			o.error && /* @__PURE__ */ jsx("div", {
				style: {
					fontSize: 13,
					color: C.muted
				},
				children: /* @__PURE__ */ jsx(ErrorText, {
					t,
					code: o.error.code,
					message: o.error.message
				})
			}),
			editable && /* @__PURE__ */ jsxs("button", {
				type: "button",
				className: "ps-btn",
				style: { justifySelf: "start" },
				onClick: () => void onWrite(),
				"aria-label": t("room.writeOf", { n: o.n }),
				children: [
					/* @__PURE__ */ jsx(PenLine, {
						size: 16,
						"aria-hidden": true
					}),
					" ",
					o.scene ? t("room.rewrite") : t("room.write")
				]
			})
		]
	});
}
function SeasonPage({ t, studio, r }) {
	const [title, setTitle] = useState(r.title);
	const [parts, setParts] = useState({
		bible: true,
		outlines: true,
		scripts: false
	});
	const [busy, setBusy] = useState(false);
	const [done, setDone] = useState(null);
	const [msg, setMsg] = useState(null);
	const chosen = Object.keys(parts).filter((k) => parts[k]);
	return /* @__PURE__ */ jsxs("section", {
		"aria-labelledby": "ps-room-page",
		"data-testid": "room-page",
		style: {
			display: "grid",
			gap: 4
		},
		children: [
			/* @__PURE__ */ jsx("h4", {
				id: "ps-room-page",
				style: {
					margin: "0 0 4px",
					fontSize: 15
				},
				children: t("room.page")
			}),
			/* @__PURE__ */ jsx("span", {
				style: {
					color: C.muted,
					fontSize: 13,
					marginBottom: 6
				},
				children: t("room.pageHint")
			}),
			/* @__PURE__ */ jsx(Field, {
				label: t("arch.shareTitle"),
				children: (id) => /* @__PURE__ */ jsx("input", {
					id,
					className: "ps-input",
					maxLength: 120,
					value: title,
					onChange: (e) => setTitle(e.target.value)
				})
			}),
			/* @__PURE__ */ jsx(Toggle, {
				label: t("room.part.bible"),
				checked: parts.bible,
				onChange: (v) => setParts((p) => ({
					...p,
					bible: v
				}))
			}),
			/* @__PURE__ */ jsx(Toggle, {
				label: t("room.part.outlines"),
				checked: parts.outlines,
				onChange: (v) => setParts((p) => ({
					...p,
					outlines: v
				}))
			}),
			/* @__PURE__ */ jsx(Toggle, {
				label: t("room.part.scripts"),
				checked: parts.scripts,
				onChange: (v) => setParts((p) => ({
					...p,
					scripts: v
				}))
			}),
			msg && /* @__PURE__ */ jsx(Notice, {
				tone: "warn",
				children: msg
			}),
			done && /* @__PURE__ */ jsx(Notice, {
				tone: done.artifact ? "ok" : "info",
				children: done.artifact ? t("arch.savedArtifact", { name: done.artifact.name }) : t("room.pageFile")
			}),
			/* @__PURE__ */ jsxs("div", {
				style: {
					display: "flex",
					gap: 8,
					flexWrap: "wrap"
				},
				children: [/* @__PURE__ */ jsx("button", {
					type: "button",
					className: "ps-btn",
					"data-testid": "room-page-save",
					disabled: busy || chosen.length === 0,
					onClick: async () => {
						setBusy(true);
						setMsg(null);
						try {
							setDone((await studio.seasonPage(r.id, {
								title,
								parts: chosen
							})).page);
						} catch (e) {
							const x = toStudioError(e);
							setMsg(errorNode(t, x.code, x.message));
						} finally {
							setBusy(false);
						}
					},
					children: busy ? /* @__PURE__ */ jsx(Spinner, { label: t("arch.sharing") }) : t("room.pageSave")
				}), done && /* @__PURE__ */ jsxs("button", {
					type: "button",
					className: "ps-btn",
					"data-testid": "room-page-download",
					onClick: async () => {
						try {
							const url = await studio.seasonPageUrl(r.id);
							const a = document.createElement("a");
							a.href = url;
							a.download = `${(title || r.title).replace(/[^\w\- ]+/g, "").trim() || "season"}.html`;
							document.body.appendChild(a);
							a.click();
							a.remove();
							setTimeout(() => URL.revokeObjectURL(url), 5e3);
						} catch (e) {
							const x = toStudioError(e);
							setMsg(errorNode(t, x.code, x.message));
						}
					},
					children: [
						/* @__PURE__ */ jsx(Download, {
							size: 16,
							"aria-hidden": true
						}),
						" ",
						t("arch.download")
					]
				})]
			})
		]
	});
}
// src/signup.tsx
/**
* Create a Petiht account (spec registration): the form, the activation step, field messages
* and the cooldown (security rule 18). Both passwords leave the page in one request and the
* fields are cleared as it is sent (rule 15).
*/
var TERMS_URL = "https://petiht.com/static/terms";
var PRIVACY_URL = "https://petiht.com/static/privacy";
var COOLDOWN_MS = 2e3;
/** The Petiht Studio bridge takes at most 256 characters per field. */
var FIELD_MAX = 256;
var USERNAME_RE = /^[a-z0-9_.]{3,32}$/;
/** Refusals shown with Petiht's own message (RG3.1, RG3.2, RG3.4). */
var PETIHTS_WORDS = [
	"SIGNUP_REFUSED",
	"ACTIVATION_REFUSED",
	"RATE_LIMITED"
];
/** Busy while the request runs; then, after an error, 2 more seconds (rule 18). */
function useCooldown() {
	const [busy, setBusy] = useState(false);
	const [cooling, setCooling] = useState(false);
	const timer = useRef();
	useEffect(() => () => clearTimeout(timer.current), []);
	const run = async (f) => {
		if (busy || cooling) return;
		setBusy(true);
		let failed = false;
		try {
			await f();
		} catch {
			failed = true;
		} finally {
			setBusy(false);
			if (failed) {
				setCooling(true);
				timer.current = setTimeout(() => setCooling(false), COOLDOWN_MS);
			}
		}
	};
	return {
		busy,
		waiting: busy || cooling,
		run
	};
}
/** A refusal for the field it is about: Petiht's words for Petiht's refusals, the page's words for ours. */
function fieldErrors(t, e) {
	const err = toStudioError(e);
	const field = typeof err.extra.field === "string" ? err.extra.field : "form";
	if (PETIHTS_WORDS.includes(err.code) && err.message) return { [field]: err.message };
	if (err.code === "BAD_REQUEST") {
		const key = `signup.bad.${field}`;
		const own = t(key);
		if (own !== key) return { [field]: own };
	}
	return { [field]: errorText(t, err.code, err.message) };
}
function Under({ id, text }) {
	if (!text) return null;
	return /* @__PURE__ */ jsx("div", {
		id,
		role: "alert",
		"data-testid": `err-${id}`,
		style: {
			color: C.yellow,
			fontSize: 13,
			margin: "-6px 0 10px",
			fontWeight: 600
		},
		children: text
	});
}
/** The register page (RG1.5): a welcome side and the form, or the code step when Petiht asks for it. */
function RegisterPage({ t, studio, status, onStatus, onSignIn, onClose }) {
	const perks = [
		{
			icon: Smartphone,
			key: "register.perk.same"
		},
		{
			icon: Sparkles,
			key: "register.perk.make"
		},
		{
			icon: Coins,
			key: "register.perk.credits"
		},
		{
			icon: ShieldCheck,
			key: "register.perk.safe"
		}
	];
	return /* @__PURE__ */ jsxs("section", {
		className: "ps-register",
		"aria-labelledby": "ps-register-h",
		"data-testid": "register-page",
		children: [/* @__PURE__ */ jsxs("div", {
			className: "ps-register-hero",
			children: [
				/* @__PURE__ */ jsx("h2", {
					id: "ps-register-h",
					className: "ps-register-title",
					children: t("register.title")
				}),
				/* @__PURE__ */ jsx("p", {
					className: "ps-register-lead",
					children: t("register.lead")
				}),
				/* @__PURE__ */ jsx("ul", {
					className: "ps-register-perks",
					children: perks.map(({ icon: Icon, key }) => /* @__PURE__ */ jsxs("li", { children: [/* @__PURE__ */ jsx("span", {
						className: "ps-register-ico",
						"aria-hidden": true,
						children: /* @__PURE__ */ jsx(Icon, { size: 18 })
					}), /* @__PURE__ */ jsx("span", { children: t(key) })] }, key))
				})
			]
		}), /* @__PURE__ */ jsxs("div", {
			className: "ps-register-card",
			children: [/* @__PURE__ */ jsx("button", {
				type: "button",
				className: "ps-btn ps-icon-btn ps-register-close",
				onClick: onClose,
				"aria-label": t("register.close"),
				"data-testid": "register-close",
				children: /* @__PURE__ */ jsx(X, {
					size: 16,
					"aria-hidden": true
				})
			}), status.activationPending ? /* @__PURE__ */ jsx(ActivationForm, {
				t,
				studio,
				onStatus
			}) : /* @__PURE__ */ jsx(SignUpForm, {
				t,
				studio,
				onStatus,
				onSignIn,
				heading: false
			})]
		})]
	});
}
function SignUpForm({ t, studio, onStatus, onSignIn, heading = true }) {
	const [f, setF] = useState({
		username: "",
		email: "",
		password: "",
		passwordConfirm: "",
		firstName: "",
		lastName: "",
		terms: false
	});
	const [errors, setErrors] = useState({});
	const { busy, waiting, run } = useCooldown();
	const set = (p) => {
		setF((x) => ({
			...x,
			...p
		}));
		setErrors((e) => {
			const n = { ...e };
			for (const k of Object.keys(p)) delete n[k];
			delete n.form;
			return n;
		});
	};
	const local = () => {
		const e = {};
		if (!USERNAME_RE.test(f.username.trim())) e.username = t("signup.bad.username");
		if (!f.email.trim() || !f.email.includes("@") || f.email.trim().length > 200) e.email = t("signup.bad.email");
		if (f.password.length < 6 || f.password.length > FIELD_MAX) e.password = t("signup.bad.password");
		if (f.passwordConfirm !== f.password) e.passwordConfirm = t("signup.bad.passwordConfirm");
		if (!f.terms) e.terms = t("signup.bad.terms");
		return e;
	};
	const submit = () => run(async () => {
		const e = local();
		if (Object.keys(e).length) {
			setErrors(e);
			throw new Error("form");
		}
		const sent = {
			...f,
			username: f.username.trim(),
			email: f.email.trim()
		};
		setF((x) => ({
			...x,
			password: "",
			passwordConfirm: ""
		}));
		try {
			onStatus(await studio.signUp(sent));
		} catch (err) {
			setErrors(fieldErrors(t, err));
			throw err;
		}
	});
	const input = (field, label, extra) => /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx(Field, {
		label,
		hint: extra.hint,
		children: (id, h) => /* @__PURE__ */ jsx("input", {
			id,
			"aria-describedby": [h, errors[field] ? `su-${field}` : ""].filter(Boolean).join(" ") || void 0,
			"aria-invalid": !!errors[field],
			className: "ps-input",
			type: extra.type ?? "text",
			autoComplete: extra.autoComplete,
			maxLength: extra.maxLength,
			value: f[field],
			"data-testid": `su-${field}`,
			onChange: (e) => set({ [field]: e.target.value })
		})
	}), /* @__PURE__ */ jsx(Under, {
		id: `su-${field}`,
		text: errors[field]
	})] });
	return /* @__PURE__ */ jsxs("form", {
		"data-testid": "signup-form",
		noValidate: true,
		onSubmit: (e) => {
			e.preventDefault();
			submit();
		},
		children: [
			heading ? /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsxs("h3", {
				style: {
					marginTop: 0,
					fontSize: 15
				},
				children: [
					/* @__PURE__ */ jsx(UserPlus, {
						size: 16,
						color: C.yellow,
						"aria-hidden": true,
						style: { verticalAlign: -3 }
					}),
					" ",
					t("signup.title")
				]
			}), /* @__PURE__ */ jsx("p", {
				style: {
					color: C.muted,
					marginTop: 0,
					fontSize: 13
				},
				children: t("signup.intro")
			})] }) : /* @__PURE__ */ jsx("h3", {
				className: "ps-register-form-h",
				children: t("signup.title")
			}),
			input("username", t("signup.username"), {
				autoComplete: "username",
				hint: t("signup.usernameHint"),
				maxLength: 32
			}),
			input("email", t("signup.email"), {
				type: "email",
				autoComplete: "email",
				maxLength: 200
			}),
			input("password", t("settings.password"), {
				type: "password",
				autoComplete: "new-password",
				hint: t("signup.passwordHint"),
				maxLength: FIELD_MAX
			}),
			input("passwordConfirm", t("signup.passwordConfirm"), {
				type: "password",
				autoComplete: "new-password",
				maxLength: FIELD_MAX
			}),
			/* @__PURE__ */ jsxs("div", {
				style: {
					display: "grid",
					gap: 0,
					gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
					columnGap: 10
				},
				children: [/* @__PURE__ */ jsx("div", { children: input("firstName", t("signup.firstName"), {
					autoComplete: "given-name",
					maxLength: 60
				}) }), /* @__PURE__ */ jsx("div", { children: input("lastName", t("signup.lastName"), {
					autoComplete: "family-name",
					maxLength: 60
				}) })]
			}),
			/* @__PURE__ */ jsxs("div", {
				style: {
					display: "flex",
					gap: 10,
					alignItems: "flex-start",
					margin: "4px 0 10px"
				},
				children: [/* @__PURE__ */ jsx("input", {
					id: "ps-su-terms",
					type: "checkbox",
					required: true,
					checked: f.terms,
					"data-testid": "su-terms",
					"aria-invalid": !!errors.terms,
					"aria-describedby": errors.terms ? "su-terms" : void 0,
					onChange: (e) => set({ terms: e.target.checked }),
					style: {
						width: 20,
						height: 20,
						marginTop: 2,
						accentColor: C.yellow,
						flex: "none"
					}
				}), /* @__PURE__ */ jsxs("label", {
					htmlFor: "ps-su-terms",
					children: [
						t("signup.agree1"),
						" ",
						/* @__PURE__ */ jsxs("a", {
							href: TERMS_URL,
							target: "_blank",
							rel: "noopener noreferrer",
							className: "ps-link",
							"data-testid": "su-terms-link",
							children: [t("signup.terms"), /* @__PURE__ */ jsx(ExternalLink, {
								size: 12,
								"aria-hidden": true
							})]
						}),
						" ",
						t("signup.and"),
						" ",
						/* @__PURE__ */ jsxs("a", {
							href: PRIVACY_URL,
							target: "_blank",
							rel: "noopener noreferrer",
							className: "ps-link",
							"data-testid": "su-privacy-link",
							children: [t("signup.privacy"), /* @__PURE__ */ jsx(ExternalLink, {
								size: 12,
								"aria-hidden": true
							})]
						})
					]
				})]
			}),
			/* @__PURE__ */ jsx(Under, {
				id: "su-terms",
				text: errors.terms
			}),
			errors.form && /* @__PURE__ */ jsx("div", {
				style: { marginBottom: 10 },
				"data-testid": "err-su-form",
				children: /* @__PURE__ */ jsx(Notice, {
					tone: "warn",
					children: errors.form
				})
			}),
			/* @__PURE__ */ jsxs("button", {
				type: "submit",
				className: "ps-btn",
				"data-testid": "su-submit",
				disabled: waiting,
				"aria-busy": busy,
				children: [
					busy ? /* @__PURE__ */ jsx(Spinner, { label: t("signup.creating") }) : /* @__PURE__ */ jsx(UserPlus, {
						size: 16,
						"aria-hidden": true
					}),
					" ",
					t("signup.create")
				]
			}),
			/* @__PURE__ */ jsxs("p", {
				style: { marginBottom: 0 },
				children: [
					t("signup.haveAccount"),
					" ",
					/* @__PURE__ */ jsx("button", {
						type: "button",
						className: "ps-link",
						"data-testid": "su-to-signin",
						onClick: onSignIn,
						children: t("settings.signIn")
					})
				]
			})
		]
	});
}
function ActivationForm({ t, studio, onStatus }) {
	const [code, setCode] = useState("");
	const [errors, setErrors] = useState({});
	const [sent, setSent] = useState(false);
	const { busy, waiting, run } = useCooldown();
	const act = (f, after) => run(async () => {
		setErrors({});
		try {
			const s = await f();
			after?.(s);
			onStatus(s);
		} catch (e) {
			setErrors(fieldErrors(t, e));
			if (toStudioError(e).code === "NOT_SIGNED_IN") studio.status().then(onStatus).catch(() => void 0);
			throw e;
		}
	});
	return /* @__PURE__ */ jsxs("form", {
		"data-testid": "activation-form",
		noValidate: true,
		onSubmit: (e) => {
			e.preventDefault();
			act(() => studio.activate(code));
		},
		children: [
			/* @__PURE__ */ jsxs("h3", {
				style: {
					marginTop: 0,
					fontSize: 15
				},
				children: [
					/* @__PURE__ */ jsx(MailCheck, {
						size: 16,
						color: C.yellow,
						"aria-hidden": true,
						style: { verticalAlign: -3 }
					}),
					" ",
					t("signup.activateTitle")
				]
			}),
			/* @__PURE__ */ jsx(Field, {
				label: t("signup.code"),
				hint: t("signup.codeHint"),
				children: (id, h) => /* @__PURE__ */ jsx("input", {
					id,
					"aria-describedby": [h, errors.code ? "su-code" : ""].filter(Boolean).join(" "),
					"aria-invalid": !!errors.code,
					className: "ps-input",
					inputMode: "numeric",
					autoComplete: "one-time-code",
					maxLength: 12,
					value: code,
					"data-testid": "su-code",
					onChange: (e) => {
						setCode(e.target.value);
						setErrors({});
					}
				})
			}),
			/* @__PURE__ */ jsx(Under, {
				id: "su-code",
				text: errors.code
			}),
			errors.form && /* @__PURE__ */ jsx("div", {
				style: { marginBottom: 10 },
				children: /* @__PURE__ */ jsx(Notice, {
					tone: "warn",
					children: errors.form
				})
			}),
			sent && !errors.form && /* @__PURE__ */ jsx("div", {
				style: { marginBottom: 10 },
				children: /* @__PURE__ */ jsx(Notice, {
					tone: "ok",
					children: t("signup.resent")
				})
			}),
			/* @__PURE__ */ jsxs("div", {
				style: {
					display: "flex",
					gap: 8,
					flexWrap: "wrap"
				},
				children: [
					/* @__PURE__ */ jsx("button", {
						type: "submit",
						className: "ps-btn",
						"data-testid": "su-activate",
						disabled: waiting || !code.trim(),
						"aria-busy": busy,
						children: t("settings.verify")
					}),
					/* @__PURE__ */ jsx("button", {
						type: "button",
						className: "ps-btn",
						"data-testid": "su-resend",
						disabled: waiting,
						onClick: () => void act(() => studio.resendActivation(), () => setSent(true)),
						children: t("signup.resend")
					}),
					/* @__PURE__ */ jsx("button", {
						type: "button",
						className: "ps-btn",
						"data-testid": "su-back",
						disabled: busy,
						onClick: () => void act(() => studio.signOut()),
						children: t("signup.back")
					})
				]
			})
		]
	});
}
// src/profile.tsx
/**
* The header's profile menu (spec profile-menu): the credit chip and the profile button open
* one drop-down with the account summary and Buy AI credits, Wallet · Add money, Get Pro /
* Manage Pro, Settings and Sign out. Menu button pattern (WAI-ARIA APG): aria-haspopup,
* aria-expanded, role="menu" / "menuitem", roving focus with the arrow keys, Home / End,
* Esc closes and gives focus back, Tab and a click outside close it.
*/
var MENU_ID = "ps-profile-menu";
var EDGE = 8;
function Avatar$1({ name, pro, size = 30 }) {
	return /* @__PURE__ */ jsxs("span", {
		className: "ps-avatar-sm",
		style: {
			width: size,
			height: size,
			background: C.blue,
			fontSize: size > 30 ? 18 : 14
		},
		"aria-hidden": true,
		children: [name.slice(0, 1).toUpperCase(), pro && /* @__PURE__ */ jsx("span", {
			className: "ps-avatar-crown",
			"data-testid": "pro-crown",
			children: /* @__PURE__ */ jsx(Crown, {
				size: 11,
				strokeWidth: 2.6
			})
		})]
	});
}
function ProfileMenu({ t, username, balance, onSettings, onSignOut }) {
	const p = usePortal();
	const isPro = !!p?.isPro;
	const [open, setOpen] = useState(false);
	const [align, setAlign] = useState("right");
	const wrapRef = useRef(null);
	const btnRef = useRef(null);
	const panelRef = useRef(null);
	const menuRef = useRef(null);
	const returnTo = useRef(null);
	const focusOnOpen = useRef("first");
	const n = balance == null ? "…" : credits(balance);
	const items = () => [...menuRef.current?.querySelectorAll("[role=\"menuitem\"]") ?? []];
	const focusAt = (i) => {
		const els = items();
		if (els.length) els[(i + els.length) % els.length].focus();
	};
	const show = (from, where = "first") => {
		returnTo.current = from;
		focusOnOpen.current = where;
		setAlign("right");
		setOpen(true);
	};
	const close = useCallback((refocus) => {
		setOpen(false);
		if (refocus) (returnTo.current ?? btnRef.current)?.focus();
	}, []);
	useLayoutEffect(() => {
		if (!open || !panelRef.current) return;
		const r = panelRef.current.getBoundingClientRect();
		if (align === "right" && r.left < EDGE) setAlign("left");
		else focusAt(focusOnOpen.current === "first" ? 0 : -1);
	}, [open, align]);
	useEffect(() => {
		if (!open) return;
		const onDown = (e) => {
			if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
		};
		document.addEventListener("mousedown", onDown);
		return () => document.removeEventListener("mousedown", onDown);
	}, [open]);
	const onButtonKey = (e) => {
		if (e.key === "ArrowDown" || e.key === "ArrowUp") {
			e.preventDefault();
			show(e.currentTarget, e.key === "ArrowUp" ? "last" : "first");
		}
	};
	const onButtonClick = (e) => {
		if (open) close(false);
		else show(e.currentTarget);
	};
	const onMenuKey = (e) => {
		const i = items().indexOf(document.activeElement);
		if (e.key === "ArrowDown") {
			e.preventDefault();
			focusAt(i + 1);
		} else if (e.key === "ArrowUp") {
			e.preventDefault();
			focusAt(i - 1);
		} else if (e.key === "Home") {
			e.preventDefault();
			focusAt(0);
		} else if (e.key === "End") {
			e.preventDefault();
			focusAt(-1);
		} else if (e.key === "Escape") {
			e.preventDefault();
			e.stopPropagation();
			close(true);
		} else if (e.key === "Tab") setOpen(false);
	};
	const buy = (to) => {
		close(true);
		p?.open(to);
	};
	const plan = isPro ? p?.packageName ? t("profile.pro", { package: p.packageName }) : t("profile.proNoName") : t("profile.free");
	return /* @__PURE__ */ jsxs("span", {
		className: "ps-profile",
		ref: wrapRef,
		children: [
			/* @__PURE__ */ jsxs("button", {
				type: "button",
				className: "ps-pill ps-credits ps-credit-chip",
				"data-testid": "credits-badge",
				"aria-haspopup": "menu",
				"aria-expanded": open,
				"aria-controls": MENU_ID,
				"aria-label": t("profile.creditsChip", { n }),
				onClick: onButtonClick,
				onKeyDown: onButtonKey,
				style: {
					background: C.yellow,
					color: C.onYellow,
					borderColor: C.yellow
				},
				children: [/* @__PURE__ */ jsx("span", {
					className: "ps-pill-ico",
					style: {
						background: C.onYellow,
						color: C.yellow
					},
					"aria-hidden": true,
					children: /* @__PURE__ */ jsx(Coins, { size: 14 })
				}), /* @__PURE__ */ jsx("strong", { children: t("header.credits", { n }) })]
			}),
			/* @__PURE__ */ jsxs("button", {
				type: "button",
				ref: btnRef,
				id: "ps-profile-btn",
				className: "ps-pill ps-profile-btn",
				"data-testid": "profile-btn",
				"aria-haspopup": "menu",
				"aria-expanded": open,
				"aria-controls": MENU_ID,
				onClick: onButtonClick,
				onKeyDown: onButtonKey,
				children: [
					/* @__PURE__ */ jsx(Avatar$1, {
						name: username,
						pro: isPro
					}),
					/* @__PURE__ */ jsxs("span", {
						className: "ps-profile-name",
						children: ["@", username]
					}),
					isPro && /* @__PURE__ */ jsxs("span", {
						className: "ps-sr",
						children: [" · ", t("profile.proSr")]
					}),
					/* @__PURE__ */ jsxs("span", {
						className: "ps-sr",
						children: [" · ", t("profile.menu")]
					}),
					/* @__PURE__ */ jsx(ChevronDown, {
						size: 16,
						"aria-hidden": true,
						className: "ps-profile-caret"
					})
				]
			}),
			open && /* @__PURE__ */ jsxs("div", {
				ref: panelRef,
				className: `ps-menu ps-menu-${align}`,
				"data-testid": "profile-menu",
				"data-align": align,
				children: [/* @__PURE__ */ jsxs("div", {
					className: "ps-menu-head",
					"data-testid": "profile-summary",
					children: [/* @__PURE__ */ jsx(Avatar$1, {
						name: username,
						pro: isPro,
						size: 40
					}), /* @__PURE__ */ jsxs("div", {
						style: { minWidth: 0 },
						children: [
							/* @__PURE__ */ jsxs("div", {
								className: "ps-menu-name",
								children: ["@", username]
							}),
							/* @__PURE__ */ jsx("div", {
								className: "ps-menu-sub",
								"data-testid": "profile-credits",
								children: t("header.credits", { n })
							}),
							/* @__PURE__ */ jsx("div", {
								className: "ps-menu-sub",
								"data-testid": "profile-plan",
								children: plan
							})
						]
					})]
				}), /* @__PURE__ */ jsxs("div", {
					role: "menu",
					id: MENU_ID,
					ref: menuRef,
					"aria-label": t("profile.menu"),
					onKeyDown: onMenuKey,
					children: [
						/* @__PURE__ */ jsxs("button", {
							type: "button",
							role: "menuitem",
							tabIndex: -1,
							className: "ps-menu-item",
							"data-testid": "menu-credits",
							onClick: () => buy("credits"),
							children: [
								/* @__PURE__ */ jsx(Coins, {
									size: 18,
									"aria-hidden": true
								}),
								" ",
								t("portal.buyCredits")
							]
						}),
						/* @__PURE__ */ jsxs("button", {
							type: "button",
							role: "menuitem",
							tabIndex: -1,
							className: "ps-menu-item",
							"data-testid": "menu-topup",
							onClick: () => buy("topup"),
							children: [
								/* @__PURE__ */ jsx(Wallet, {
									size: 18,
									"aria-hidden": true
								}),
								" ",
								t("profile.topup")
							]
						}),
						/* @__PURE__ */ jsxs("button", {
							type: "button",
							role: "menuitem",
							tabIndex: -1,
							className: "ps-menu-item",
							"data-testid": "menu-pro",
							onClick: () => buy("pro"),
							children: [
								/* @__PURE__ */ jsx(Crown, {
									size: 18,
									"aria-hidden": true
								}),
								" ",
								isPro ? t("profile.managePro") : t("portal.getPro")
							]
						}),
						/* @__PURE__ */ jsxs("button", {
							type: "button",
							role: "menuitem",
							tabIndex: -1,
							className: "ps-menu-item",
							"data-testid": "menu-settings",
							onClick: () => {
								close(false);
								onSettings();
							},
							children: [
								/* @__PURE__ */ jsx(Settings, {
									size: 18,
									"aria-hidden": true
								}),
								" ",
								t("header.settings")
							]
						}),
						/* @__PURE__ */ jsx("div", {
							role: "separator",
							className: "ps-menu-sep"
						}),
						/* @__PURE__ */ jsxs("button", {
							type: "button",
							role: "menuitem",
							tabIndex: -1,
							className: "ps-menu-item",
							"data-testid": "menu-signout",
							onClick: () => {
								close(false);
								onSignOut();
							},
							children: [
								/* @__PURE__ */ jsx(LogOut, {
									size: 18,
									"aria-hidden": true
								}),
								" ",
								t("settings.signOut")
							]
						})
					]
				})]
			})
		]
	});
}
/** Signed out: the profile button is "Sign in" and opens Settings → Petiht account. */
function SignInButton({ t, onClick }) {
	return /* @__PURE__ */ jsxs("button", {
		type: "button",
		id: "ps-signin-btn",
		className: "ps-pill ps-profile-btn",
		"data-testid": "signin-btn",
		"aria-controls": "ps-settings",
		onClick,
		children: [/* @__PURE__ */ jsx("span", {
			className: "ps-pill-ico",
			style: {
				background: C.blue,
				color: "#fff"
			},
			"aria-hidden": true,
			children: /* @__PURE__ */ jsx(LogIn, { size: 15 })
		}), /* @__PURE__ */ jsx("span", {
			className: "ps-profile-name",
			children: t("setup.signIn")
		})]
	});
}
// src/panels.tsx
/** The tool panels. Every paid panel uses MakeFlow: Petiht's price, then Confirm, then the job. */
var words = (s) => s.trim() ? s.trim().split(/\s+/).length : 0;
var withBrand = (prompt, use, suffix) => use && suffix ? `${prompt.trim()} ${suffix}`.trim() : prompt.trim();
async function aspectOf(file) {
	try {
		const bmp = await createImageBitmap(file);
		const a = bmp.width > bmp.height ? "4:3" : "3:4";
		bmp.close();
		return a;
	} catch {
		return "3:4";
	}
}
/** Price from Petiht, Make, Confirm, start. Nothing is spent before Confirm. */
function MakeFlow({ ctx, tool, priceTool, options, count = 1, blocked, buildSpec }) {
	const { t, studio } = ctx;
	const [quote, setQuote] = useState(null);
	const [loading, setLoading] = useState(false);
	const [confirming, setConfirming] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState(null);
	const optKey = JSON.stringify(options);
	const load = useCallback(async () => {
		if (!ctx.signedIn) return null;
		setLoading(true);
		try {
			const q = await studio.quote(priceTool, JSON.parse(optKey), count);
			setQuote(q);
			return q;
		} catch (e) {
			const err = toStudioError(e);
			setError(errorNode(t, err.code, err.message));
			setQuote(null);
			return null;
		} finally {
			setLoading(false);
		}
	}, [
		ctx.signedIn,
		studio,
		priceTool,
		optKey,
		count,
		t
	]);
	useEffect(() => {
		setConfirming(false);
		setError(null);
		load();
	}, [load]);
	const confirm = async () => {
		if (!quote) return;
		setBusy(true);
		setError(null);
		try {
			const spec = await buildSpec();
			const { job } = await studio.startJob(tool, spec, quote.credits);
			setConfirming(false);
			ctx.onJob(job);
		} catch (e) {
			const err = toStudioError(e);
			if ((err.code === "PRICE_CHANGED" || err.code === "CONFIRM_PRICE_REQUIRED") && typeof err.extra.price === "number") setQuote({
				...quote,
				credits: err.extra.price,
				usd: err.extra.usd ?? quote.usd
			});
			setError(errorNode(t, err.code, err.message));
		} finally {
			setBusy(false);
		}
	};
	return /* @__PURE__ */ jsxs("div", { children: [
		/* @__PURE__ */ jsx(PriceCard, {
			t,
			quote,
			loading,
			count
		}),
		error && /* @__PURE__ */ jsx(Notice, {
			tone: "warn",
			children: error
		}),
		!ctx.signedIn && /* @__PURE__ */ jsx(Notice, {
			tone: "warn",
			children: t("err.NOT_SIGNED_IN")
		}),
		blocked && ctx.signedIn && /* @__PURE__ */ jsx("p", {
			style: {
				color: C.muted,
				margin: "8px 0"
			},
			id: `${tool}-blocked`,
			children: blocked
		}),
		!confirming ? /* @__PURE__ */ jsx("button", {
			type: "button",
			className: "ps-btn ps-make",
			"data-testid": "panel-make",
			disabled: !ctx.signedIn || !!blocked || !quote || loading,
			"aria-describedby": blocked ? `${tool}-blocked` : void 0,
			onClick: async () => {
				setError(null);
				if (await load()) setConfirming(true);
			},
			style: { marginTop: 8 },
			children: t("make")
		}) : /* @__PURE__ */ jsxs("div", {
			role: "group",
			"aria-label": t("confirm.title"),
			style: {
				display: "flex",
				gap: 10,
				flexWrap: "wrap",
				alignItems: "center",
				marginTop: 8
			},
			children: [
				/* @__PURE__ */ jsx("span", {
					style: { fontWeight: 600 },
					children: count > 1 ? t("confirm.askBatch", {
						n: count,
						price: credits(quote.credits)
					}) : t("confirm.ask", { price: credits(quote.credits) })
				}),
				/* @__PURE__ */ jsx("button", {
					type: "button",
					className: "ps-btn ps-make",
					disabled: busy,
					onClick: () => void confirm(),
					autoFocus: true,
					children: busy ? /* @__PURE__ */ jsx(Spinner, { label: t("confirm.starting") }) : t("confirm.yes")
				}),
				/* @__PURE__ */ jsx("button", {
					type: "button",
					className: "ps-btn",
					disabled: busy,
					onClick: () => setConfirming(false),
					children: t("cancel")
				})
			]
		})
	] });
}
function RestorePanel({ ctx, initialPrompt }) {
	const { t, studio } = ctx;
	const [files, setFiles] = useState([]);
	const [prompt, setPrompt] = useState(initialPrompt);
	const [brand, setBrand] = useState(false);
	useEffect(() => setPrompt(initialPrompt), [initialPrompt]);
	const total = words(withBrand(prompt, brand, ctx.brandSuffix));
	const over = total > 50;
	const batch = files.length > 1;
	return /* @__PURE__ */ jsxs("div", { children: [
		/* @__PURE__ */ jsx("p", {
			style: {
				color: C.muted,
				marginTop: 0
			},
			children: t("restore.intro")
		}),
		/* @__PURE__ */ jsx(DropZone, {
			t,
			label: t("restore.drop"),
			multiple: true,
			folder: true,
			files,
			onFiles: setFiles
		}),
		/* @__PURE__ */ jsx(PromptBox, {
			label: t("restore.prompt"),
			value: prompt,
			onChange: setPrompt,
			over,
			counter: t("counter.words", {
				n: total,
				max: 50
			}),
			placeholder: t("restore.placeholder")
		}),
		/* @__PURE__ */ jsx(Toggle, {
			label: t("brand.use"),
			hint: ctx.brandSuffix || t("brand.empty"),
			checked: brand,
			onChange: setBrand
		}),
		batch && /* @__PURE__ */ jsx(Notice, {
			tone: "info",
			children: t("restore.batchNote", { n: files.length })
		}),
		/* @__PURE__ */ jsx(MakeFlow, {
			ctx,
			tool: batch ? "batch_restore" : "restore",
			priceTool: "restore",
			options: {},
			count: Math.max(1, files.length),
			blocked: files.length === 0 ? t("restore.needPhoto") : over ? t("restore.tooManyWords") : null,
			buildSpec: async () => {
				const photos = [];
				const aspects = {};
				for (const f of files) {
					const p = await studio.addPhoto(f);
					photos.push(p.photoId);
					aspects[p.photoId] = await aspectOf(f);
				}
				return batch ? {
					photoIds: photos,
					aspects,
					prompt,
					useBrandKit: brand
				} : {
					photoId: photos[0],
					aspect: aspects[photos[0]],
					prompt,
					useBrandKit: brand
				};
			}
		})
	] });
}
function QuickVideoPanel({ ctx, initialPrompt, hints }) {
	const { t, studio } = ctx;
	const [files, setFiles] = useState([]);
	const [prompt, setPrompt] = useState(initialPrompt);
	const [duration, setDuration] = useState(hints.duration ?? 10);
	const [aspect, setAspect] = useState(hints.aspect ?? "9:16");
	const [resolution, setResolution] = useState(hints.resolution ?? "360p");
	const [brand, setBrand] = useState(false);
	useEffect(() => {
		setPrompt(initialPrompt);
		if (hints.duration) setDuration(hints.duration);
		if (hints.aspect) setAspect(hints.aspect);
		if (hints.resolution) setResolution(hints.resolution);
	}, [
		initialPrompt,
		hints.duration,
		hints.aspect,
		hints.resolution
	]);
	const full = withBrand(prompt, brand, ctx.brandSuffix);
	const over = full.length > 1500;
	return /* @__PURE__ */ jsxs("div", { children: [
		/* @__PURE__ */ jsx("p", {
			style: {
				color: C.muted,
				marginTop: 0
			},
			children: t("video.intro")
		}),
		/* @__PURE__ */ jsx(DropZone, {
			t,
			label: t("video.drop"),
			files,
			onFiles: setFiles
		}),
		/* @__PURE__ */ jsx(PromptBox, {
			label: t("video.prompt"),
			value: prompt,
			onChange: setPrompt,
			over,
			counter: t("counter.chars", {
				n: full.length,
				max: 1500
			}),
			placeholder: t("video.placeholder")
		}),
		/* @__PURE__ */ jsx(Toggle, {
			label: t("brand.use"),
			hint: ctx.brandSuffix || t("brand.empty"),
			checked: brand,
			onChange: setBrand
		}),
		/* @__PURE__ */ jsx(ChoiceCards, {
			label: t("video.duration"),
			value: duration,
			onChange: setDuration,
			options: [
				5,
				8,
				10,
				15
			].map((d) => ({
				value: d,
				label: t("seconds", { n: d })
			}))
		}),
		/* @__PURE__ */ jsx(ChoiceCards, {
			label: t("video.aspect"),
			value: aspect,
			onChange: setAspect,
			options: [
				{
					value: "9:16",
					label: t("aspect.portrait")
				},
				{
					value: "16:9",
					label: t("aspect.landscape")
				},
				{
					value: "1:1",
					label: t("aspect.square")
				}
			]
		}),
		/* @__PURE__ */ jsx(ChoiceCards, {
			label: t("video.quality"),
			value: resolution,
			onChange: setResolution,
			options: [
				"360p",
				"720p",
				"1080p"
			].map((r) => ({
				value: r,
				label: r
			}))
		}),
		/* @__PURE__ */ jsx(MakeFlow, {
			ctx,
			tool: "video",
			priceTool: "video",
			options: {
				duration,
				resolution
			},
			blocked: !prompt.trim() ? t("video.needPrompt") : over ? t("video.tooLong") : null,
			buildSpec: async () => {
				return {
					photoId: files[0] ? (await studio.addPhoto(files[0])).photoId : null,
					prompt,
					duration,
					resolution,
					aspect,
					useBrandKit: brand
				};
			}
		})
	] });
}
function SkillsPanel({ ctx }) {
	const { t, studio } = ctx;
	const [skills, setSkills] = useState(null);
	const [slug, setSlug] = useState(null);
	const [values, setValues] = useState({});
	const [photos, setPhotos] = useState({});
	const [error, setError] = useState(null);
	useEffect(() => {
		if (!ctx.signedIn) return;
		studio.skills().then((d) => setSkills(d.skills)).catch((e) => {
			const err = toStudioError(e);
			setError(errorNode(t, err.code, err.message));
		});
	}, [
		ctx.signedIn,
		studio,
		t
	]);
	const skill = useMemo(() => skills?.find((s) => s.slug === slug) ?? null, [skills, slug]);
	if (!ctx.signedIn) return /* @__PURE__ */ jsx(Notice, {
		tone: "warn",
		children: t("err.NOT_SIGNED_IN")
	});
	const missing = skill?.inputs.find((i) => i.required && (i.type === "image" ? !photos[i.key]?.[0] : !values[i.key]));
	return /* @__PURE__ */ jsxs("div", { children: [
		/* @__PURE__ */ jsx("p", {
			style: {
				color: C.muted,
				marginTop: 0
			},
			children: t("skills.intro")
		}),
		error && /* @__PURE__ */ jsx(Notice, {
			tone: "warn",
			children: error
		}),
		skills === null && !error && /* @__PURE__ */ jsx(Spinner, { label: t("loading") }),
		skills && skills.length === 0 && /* @__PURE__ */ jsx("p", { children: t("skills.none") }),
		skills && skills.length > 0 && /* @__PURE__ */ jsx(ChoiceCards, {
			label: t("skills.pick"),
			value: slug ?? "",
			onChange: (v) => {
				setSlug(v);
				setValues({});
				setPhotos({});
			},
			options: skills.map((s) => ({
				value: s.slug,
				label: `${s.title} · ${t("price.credits", { price: credits(s.cost_credits) })}`
			}))
		}),
		skill && /* @__PURE__ */ jsxs("div", { children: [
			skill.subtitle && /* @__PURE__ */ jsx("p", {
				style: { color: C.muted },
				children: skill.subtitle
			}),
			skill.inputs.map((i) => {
				const label = i.label || i.key.replace(/_/g, " ");
				if (i.type === "image") return /* @__PURE__ */ jsx(DropZone, {
					t,
					label: `${label}${i.required ? " *" : ""}`,
					files: photos[i.key] ?? [],
					onFiles: (f) => setPhotos({
						...photos,
						[i.key]: f
					})
				}, i.key);
				if (i.type === "choice") return /* @__PURE__ */ jsx(ChoiceCards, {
					label: `${label}${i.required ? " *" : ""}`,
					value: values[i.key] ?? "",
					onChange: (v) => setValues({
						...values,
						[i.key]: v
					}),
					options: (i.options ?? []).map((o) => ({
						value: o,
						label: i.option_labels?.[o] ?? o
					}))
				}, i.key);
				return /* @__PURE__ */ jsx(Field, {
					label: `${label}${i.required ? " *" : ""}`,
					children: (id) => /* @__PURE__ */ jsx("input", {
						id,
						className: "ps-input",
						type: i.type === "date" ? "date" : "text",
						maxLength: i.max ?? 60,
						value: values[i.key] ?? "",
						onChange: (e) => setValues({
							...values,
							[i.key]: e.target.value
						})
					})
				}, i.key);
			}),
			/* @__PURE__ */ jsx(MakeFlow, {
				ctx,
				tool: "skill",
				priceTool: "skill",
				options: { slug: skill.slug },
				blocked: missing ? t("skills.missing", { field: missing.label || missing.key }) : null,
				buildSpec: async () => {
					const inputs = { ...values };
					for (const [k, f] of Object.entries(photos)) if (f[0]) inputs[k] = (await studio.addPhoto(f[0])).photoId;
					return {
						slug: skill.slug,
						inputs,
						title: skill.title
					};
				}
			})
		] })
	] });
}
function BrandKitPanel({ ctx, onSaved }) {
	const { t, studio } = ctx;
	const [kit, setKit] = useState({
		name: "",
		slogan: "",
		style: "",
		colors: [],
		hasLogo: false
	});
	const [logo, setLogo] = useState([]);
	const [logoUrl, setLogoUrl] = useState(null);
	const [msg, setMsg] = useState(null);
	const [suffix, setSuffix] = useState("");
	useEffect(() => {
		studio.brandkit().then((d) => {
			setKit(d.brandkit);
			setSuffix(d.suffix);
		}).catch(() => void 0);
	}, [studio]);
	useEffect(() => {
		if (!kit.hasLogo) return setLogoUrl(null);
		let url = null;
		studio.logoUrl().then((u) => {
			url = u;
			setLogoUrl(u);
		}).catch(() => setLogoUrl(null));
		return () => {
			if (url) URL.revokeObjectURL(url);
		};
	}, [kit.hasLogo, studio]);
	const setColor = (i, v) => {
		const colors = [...kit.colors];
		colors[i] = v.toUpperCase();
		setKit({
			...kit,
			colors
		});
	};
	const save = async () => {
		setMsg(null);
		try {
			const logoPhotoId = logo[0] ? (await studio.addPhoto(logo[0])).photoId : void 0;
			const d = await studio.saveBrandkit({
				...kit,
				colors: kit.colors.filter((c) => /^#[0-9A-F]{6}$/i.test(c)),
				logoPhotoId
			});
			setKit(d.brandkit);
			setSuffix(d.suffix);
			setLogo([]);
			onSaved(d.suffix);
			setMsg({
				tone: "ok",
				text: t("brand.saved")
			});
		} catch (e) {
			const err = toStudioError(e);
			setMsg({
				tone: "warn",
				text: errorNode(t, err.code, err.message)
			});
		}
	};
	return /* @__PURE__ */ jsxs("div", { children: [
		/* @__PURE__ */ jsx("p", {
			style: {
				color: C.muted,
				marginTop: 0
			},
			children: t("brand.intro")
		}),
		/* @__PURE__ */ jsx(Field, {
			label: t("brand.name"),
			children: (id) => /* @__PURE__ */ jsx("input", {
				id,
				className: "ps-input",
				maxLength: 60,
				value: kit.name,
				onChange: (e) => setKit({
					...kit,
					name: e.target.value
				})
			})
		}),
		/* @__PURE__ */ jsx(Field, {
			label: t("brand.slogan"),
			children: (id) => /* @__PURE__ */ jsx("input", {
				id,
				className: "ps-input",
				maxLength: 120,
				value: kit.slogan,
				onChange: (e) => setKit({
					...kit,
					slogan: e.target.value
				})
			})
		}),
		/* @__PURE__ */ jsx(Field, {
			label: t("brand.style"),
			hint: t("brand.styleHint"),
			children: (id, h) => /* @__PURE__ */ jsx("input", {
				id,
				"aria-describedby": h,
				className: "ps-input",
				maxLength: 120,
				value: kit.style,
				onChange: (e) => setKit({
					...kit,
					style: e.target.value
				})
			})
		}),
		/* @__PURE__ */ jsxs("fieldset", {
			style: {
				border: "none",
				padding: 0,
				margin: "0 0 12px"
			},
			children: [
				/* @__PURE__ */ jsx("legend", {
					style: {
						fontWeight: 600,
						marginBottom: 6
					},
					children: t("brand.colors")
				}),
				/* @__PURE__ */ jsx("div", {
					style: {
						display: "flex",
						gap: 10,
						flexWrap: "wrap"
					},
					children: [
						0,
						1,
						2,
						3,
						4
					].map((i) => /* @__PURE__ */ jsxs("label", {
						style: {
							display: "inline-flex",
							alignItems: "center",
							gap: 6
						},
						children: [/* @__PURE__ */ jsx("span", {
							className: "ps-sr",
							children: t("brand.colorN", { n: i + 1 })
						}), /* @__PURE__ */ jsx("input", {
							type: "color",
							value: kit.colors[i] ?? "#000000",
							onChange: (e) => setColor(i, e.target.value),
							style: {
								width: 40,
								height: 40,
								border: `1px solid ${C.border}`,
								background: C.page
							},
							"aria-label": t("brand.colorN", { n: i + 1 })
						})]
					}, i))
				}),
				/* @__PURE__ */ jsx("div", {
					style: {
						color: C.muted,
						fontSize: 13,
						marginTop: 4
					},
					children: kit.colors.join(", ") || t("brand.noColors")
				})
			]
		}),
		/* @__PURE__ */ jsx(DropZone, {
			t,
			label: t("brand.logo"),
			files: logo,
			onFiles: setLogo
		}),
		logoUrl && /* @__PURE__ */ jsx("img", {
			src: logoUrl,
			alt: t("brand.logoAlt"),
			style: {
				maxHeight: 64,
				marginBottom: 12,
				background: C.light,
				padding: 6,
				borderRadius: 8
			}
		}),
		suffix && /* @__PURE__ */ jsxs("div", {
			className: "ps-on-light",
			style: {
				background: C.light,
				color: C.onLight,
				padding: "8px 12px",
				borderRadius: 8,
				marginBottom: 12
			},
			children: [/* @__PURE__ */ jsx("div", {
				style: {
					fontSize: 12,
					fontWeight: 700,
					color: C.blue,
					textTransform: "uppercase"
				},
				children: t("brand.preview")
			}), suffix]
		}),
		msg && /* @__PURE__ */ jsx(Notice, {
			tone: msg.tone,
			children: msg.text
		}),
		/* @__PURE__ */ jsxs("button", {
			type: "button",
			className: "ps-btn",
			style: { marginTop: 8 },
			onClick: () => void save(),
			children: [
				/* @__PURE__ */ jsx(Save, {
					size: 16,
					"aria-hidden": true
				}),
				" ",
				t("brand.save")
			]
		})
	] });
}
// src/story.tsx
/**
* Video: "Story video" (the mobile app's Story Studio, Petiht Pro) and "Quick video"
* (Video kreyol). Story video: one photo, Petiht describes it (scene, place, up to four
* people), the user says what each person says or marks them silent, writes the actions
* with @Person tags, picks length, shape and quality, sees Petiht's price, confirms.
* Same fields and limits as flutterversion/.../story_studio_screen.dart.
* Built outside Kiro (see docs/kiro-journal.md).
*/
var MAX_CAST = 4;
var ACTIONS_MAX = 1e3;
var TAG = /@person\s*(\d+)/gi;
function VideoPanel({ ctx, initialPrompt, hints }) {
	const { t } = ctx;
	const [mode, setMode] = useState("story");
	return /* @__PURE__ */ jsxs("div", {
		style: {
			display: "grid",
			gap: 14
		},
		children: [/* @__PURE__ */ jsxs("div", {
			role: "tablist",
			"aria-label": t("video.mode"),
			className: "ps-seg",
			"data-testid": "video-mode",
			children: [/* @__PURE__ */ jsxs("button", {
				type: "button",
				role: "tab",
				"aria-selected": mode === "story",
				onClick: () => setMode("story"),
				"data-testid": "mode-story",
				children: [
					/* @__PURE__ */ jsx(Crown, {
						size: 16,
						"aria-hidden": true
					}),
					" ",
					t("story.tab")
				]
			}), /* @__PURE__ */ jsxs("button", {
				type: "button",
				role: "tab",
				"aria-selected": mode === "quick",
				onClick: () => setMode("quick"),
				"data-testid": "mode-quick",
				children: [
					/* @__PURE__ */ jsx(Zap, {
						size: 16,
						"aria-hidden": true
					}),
					" ",
					t("video.quickTab")
				]
			})]
		}), mode === "story" ? /* @__PURE__ */ jsx(StoryPanel, {
			ctx,
			initialPrompt,
			hints
		}) : /* @__PURE__ */ jsx(QuickVideoPanel, {
			ctx,
			initialPrompt,
			hints
		})]
	});
}
function StoryPanel({ ctx, initialPrompt, hints }) {
	const { t, studio } = ctx;
	const [files, setFiles] = useState([]);
	const [imageUrl, setImageUrl] = useState("");
	const [analyzing, setAnalyzing] = useState(false);
	const [analyzeError, setAnalyzeError] = useState(null);
	const [scene, setScene] = useState("");
	const [environment, setEnvironment] = useState("");
	const [cast, setCast] = useState([]);
	const [actions, setActions] = useState(initialPrompt);
	const [duration, setDuration] = useState(hints.duration ?? 8);
	const [aspect, setAspect] = useState(hints.aspect ?? "9:16");
	const [resolution, setResolution] = useState(hints.resolution ?? "360p");
	const actionsRef = useRef(null);
	const run = useRef(0);
	const analyze = async (file) => {
		const mine = ++run.current;
		setAnalyzing(true);
		setAnalyzeError(null);
		setImageUrl("");
		try {
			const p = await studio.addPhoto(file);
			const { job } = await studio.startJob("story_analyze", { photoId: p.photoId }, null);
			const done = await waitJob(studio, job.id);
			if (mine !== run.current) return;
			if (done.state !== "done") {
				setAnalyzeError(errorNode(t, done.error?.code ?? "ERROR", done.error?.message ?? ""));
				return;
			}
			const r = done.result ?? {};
			setImageUrl(String(r.imageUrl ?? ""));
			setScene(String(r.scene ?? ""));
			setEnvironment(String(r.environment ?? ""));
			const people = Array.isArray(r.people) ? r.people.map(String).slice(0, MAX_CAST) : [];
			setCast((people.length ? people : [""]).map((d) => ({
				description: d,
				silent: false,
				speech: ""
			})));
		} catch (e) {
			if (mine !== run.current) return;
			const err = toStudioError(e);
			setAnalyzeError(errorNode(t, err.code, err.message));
		} finally {
			if (mine === run.current) setAnalyzing(false);
		}
	};
	useEffect(() => {
		if (files[0]) analyze(files[0]);
		else {
			run.current++;
			setImageUrl("");
			setCast([]);
			setAnalyzing(false);
			setAnalyzeError(null);
		}
	}, [files]);
	const setPerson = (i, p) => setCast((c) => c.map((x, j) => j === i ? {
		...x,
		...p
	} : x));
	const insertTag = (n) => {
		const el = actionsRef.current;
		const tag = `@Person${n} `;
		const at = el ? el.selectionStart : actions.length;
		const next = (actions.slice(0, at) + (at > 0 && !/\s$/.test(actions.slice(0, at)) ? " " : "") + tag + actions.slice(at)).slice(0, ACTIONS_MAX);
		setActions(next);
		setTimeout(() => el?.focus(), 0);
	};
	const badTag = [...actions.matchAll(TAG)].map((m) => Number(m[1])).find((n) => n < 1 || n > cast.length);
	const missing = cast.findIndex((p) => !p.description.trim());
	const mute = cast.findIndex((p) => !p.silent && !p.speech.trim());
	const blocked = !files[0] ? t("story.needPhoto") : analyzing ? t("story.analyzing") : !imageUrl ? t("story.needAnalysis") : cast.length === 0 ? t("story.needPerson") : missing >= 0 ? t("story.needDescription", { n: missing + 1 }) : mute >= 0 ? t("story.needSpeech", { n: mute + 1 }) : !actions.trim() ? t("story.needActions") : badTag ? t("story.badTag", { tag: `@Person${badTag}` }) : null;
	return /* @__PURE__ */ jsxs("div", {
		style: {
			display: "grid",
			gap: 18
		},
		"data-testid": "story-panel",
		children: [
			/* @__PURE__ */ jsxs("p", {
				style: {
					color: C.muted,
					margin: 0
				},
				children: [
					t("story.intro"),
					" ",
					/* @__PURE__ */ jsxs("span", {
						className: "ps-badge",
						style: {
							color: C.yellow,
							borderColor: C.yellow
						},
						children: [
							/* @__PURE__ */ jsx(Crown, {
								size: 12,
								"aria-hidden": true
							}),
							" ",
							t("story.pro")
						]
					})
				]
			}),
			/* @__PURE__ */ jsxs("div", {
				className: "ps-grid2",
				children: [/* @__PURE__ */ jsxs("div", {
					className: "ps-card",
					children: [
						/* @__PURE__ */ jsxs("h3", {
							className: "ps-step",
							children: [/* @__PURE__ */ jsx("b", { children: "1" }), t("story.step1")]
						}),
						/* @__PURE__ */ jsx(DropZone, {
							t,
							label: t("story.drop"),
							files,
							onFiles: setFiles
						}),
						analyzing && /* @__PURE__ */ jsx(Notice, {
							tone: "info",
							children: /* @__PURE__ */ jsx(Spinner, { label: t("story.analyzing") })
						}),
						analyzeError && /* @__PURE__ */ jsxs(Notice, {
							tone: "warn",
							children: [
								analyzeError,
								" ",
								files[0] && /* @__PURE__ */ jsxs("button", {
									type: "button",
									className: "ps-link",
									onClick: () => void analyze(files[0]),
									children: [
										/* @__PURE__ */ jsx(RefreshCw, {
											size: 13,
											"aria-hidden": true
										}),
										" ",
										t("story.retry")
									]
								})
							]
						}),
						imageUrl && !analyzing && /* @__PURE__ */ jsx(Notice, {
							tone: "ok",
							children: t("story.analyzed", { n: cast.length })
						})
					]
				}), /* @__PURE__ */ jsxs("div", {
					className: "ps-card",
					children: [
						/* @__PURE__ */ jsxs("h3", {
							className: "ps-step",
							children: [/* @__PURE__ */ jsx("b", { children: "2" }), t("story.step2")]
						}),
						/* @__PURE__ */ jsx(Field, {
							label: t("story.scene"),
							hint: t("story.sceneHint"),
							children: (id, h) => /* @__PURE__ */ jsx("textarea", {
								id,
								"aria-describedby": h,
								className: "ps-input",
								rows: 3,
								maxLength: 1200,
								value: scene,
								onChange: (e) => setScene(e.target.value)
							})
						}),
						/* @__PURE__ */ jsx(Field, {
							label: t("story.environment"),
							children: (id) => /* @__PURE__ */ jsx("textarea", {
								id,
								className: "ps-input",
								rows: 2,
								maxLength: 600,
								value: environment,
								onChange: (e) => setEnvironment(e.target.value)
							})
						})
					]
				})]
			}),
			/* @__PURE__ */ jsxs("div", {
				className: "ps-card",
				children: [/* @__PURE__ */ jsxs("div", {
					style: {
						display: "flex",
						alignItems: "center",
						gap: 10,
						flexWrap: "wrap"
					},
					children: [/* @__PURE__ */ jsxs("h3", {
						className: "ps-step",
						style: {
							flex: "1 1 auto",
							margin: 0
						},
						children: [/* @__PURE__ */ jsx("b", { children: "3" }), t("story.step3", {
							n: cast.length,
							max: MAX_CAST
						})]
					}), /* @__PURE__ */ jsxs("button", {
						type: "button",
						className: "ps-btn",
						disabled: cast.length >= MAX_CAST || !imageUrl,
						onClick: () => setCast((c) => [...c, {
							description: "",
							silent: false,
							speech: ""
						}]),
						children: [
							/* @__PURE__ */ jsx(Plus, {
								size: 16,
								"aria-hidden": true
							}),
							" ",
							t("story.addPerson")
						]
					})]
				}), cast.length === 0 ? /* @__PURE__ */ jsx("p", {
					style: {
						color: C.muted,
						margin: "10px 0 0"
					},
					children: t("story.castEmpty")
				}) : /* @__PURE__ */ jsx("ol", {
					style: {
						listStyle: "none",
						margin: "12px 0 0",
						padding: 0,
						display: "grid",
						gap: 12,
						gridTemplateColumns: "repeat(auto-fit, minmax(min(280px, 100%), 1fr))"
					},
					"data-testid": "story-cast",
					children: cast.map((p, i) => /* @__PURE__ */ jsxs("li", {
						className: "ps-card",
						style: { background: C.page },
						"data-testid": "story-person",
						children: [
							/* @__PURE__ */ jsxs("div", {
								style: {
									display: "flex",
									alignItems: "center",
									gap: 8,
									marginBottom: 8
								},
								children: [
									/* @__PURE__ */ jsx("span", {
										className: "ps-pill-ico",
										style: {
											background: C.blue,
											color: "#fff"
										},
										"aria-hidden": true,
										children: /* @__PURE__ */ jsx(UserRound, { size: 16 })
									}),
									/* @__PURE__ */ jsxs("strong", {
										style: {
											flex: 1,
											color: C.yellow
										},
										children: ["@Person", i + 1]
									}),
									/* @__PURE__ */ jsx("button", {
										type: "button",
										className: "ps-act",
										onClick: () => setCast((c) => c.filter((_, j) => j !== i)),
										"aria-label": t("story.removePerson", { n: i + 1 }),
										children: /* @__PURE__ */ jsx(Trash2, {
											size: 14,
											"aria-hidden": true
										})
									})
								]
							}),
							/* @__PURE__ */ jsx(Field, {
								label: t("story.who"),
								children: (id) => /* @__PURE__ */ jsx("textarea", {
									id,
									className: "ps-input",
									rows: 2,
									maxLength: 400,
									value: p.description,
									onChange: (e) => setPerson(i, { description: e.target.value })
								})
							}),
							/* @__PURE__ */ jsx(Toggle, {
								label: t("story.silent"),
								checked: p.silent,
								onChange: (v) => setPerson(i, { silent: v })
							}),
							!p.silent && /* @__PURE__ */ jsx(Field, {
								label: t("story.says"),
								hint: t("story.saysHint"),
								children: (id, h) => /* @__PURE__ */ jsx("textarea", {
									id,
									"aria-describedby": h,
									className: "ps-input",
									rows: 2,
									maxLength: 400,
									value: p.speech,
									onChange: (e) => setPerson(i, { speech: e.target.value })
								})
							})
						]
					}, i))
				})]
			}),
			/* @__PURE__ */ jsxs("div", {
				className: "ps-card",
				children: [
					/* @__PURE__ */ jsxs("h3", {
						className: "ps-step",
						children: [/* @__PURE__ */ jsx("b", { children: "4" }), t("story.step4")]
					}),
					cast.length > 0 && /* @__PURE__ */ jsx("div", {
						style: {
							display: "flex",
							gap: 6,
							flexWrap: "wrap",
							marginBottom: 8
						},
						"aria-label": t("story.insertTag"),
						role: "group",
						children: cast.map((_, i) => /* @__PURE__ */ jsxs("button", {
							type: "button",
							className: "ps-tag",
							onClick: () => insertTag(i + 1),
							children: ["@Person", i + 1]
						}, i))
					}),
					/* @__PURE__ */ jsx("label", {
						htmlFor: "ps-story-actions",
						className: "ps-sr",
						children: t("story.step4")
					}),
					/* @__PURE__ */ jsx("textarea", {
						id: "ps-story-actions",
						ref: actionsRef,
						className: "ps-input",
						rows: 4,
						maxLength: ACTIONS_MAX,
						value: actions,
						placeholder: t("story.actionsHint"),
						onChange: (e) => setActions(e.target.value),
						"data-testid": "story-actions"
					}),
					/* @__PURE__ */ jsx("div", {
						style: {
							textAlign: "right",
							color: actions.length > ACTIONS_MAX * .9 ? C.yellow : C.muted,
							fontSize: 12,
							marginTop: 4
						},
						children: t("counter.chars", {
							n: actions.length,
							max: ACTIONS_MAX
						})
					})
				]
			}),
			/* @__PURE__ */ jsxs("div", {
				className: "ps-card",
				children: [
					/* @__PURE__ */ jsxs("h3", {
						className: "ps-step",
						children: [/* @__PURE__ */ jsx("b", { children: "5" }), t("story.step5")]
					}),
					/* @__PURE__ */ jsx(ChoiceCards, {
						label: t("video.duration"),
						value: duration,
						onChange: setDuration,
						options: [
							5,
							8,
							10,
							15
						].map((d) => ({
							value: d,
							label: t("seconds", { n: d })
						}))
					}),
					/* @__PURE__ */ jsx(ChoiceCards, {
						label: t("video.aspect"),
						value: aspect,
						onChange: setAspect,
						options: [
							{
								value: "9:16",
								label: t("aspect.portrait")
							},
							{
								value: "16:9",
								label: t("aspect.landscape")
							},
							{
								value: "1:1",
								label: t("aspect.square")
							}
						]
					}),
					/* @__PURE__ */ jsx(ChoiceCards, {
						label: t("video.quality"),
						value: resolution,
						onChange: setResolution,
						options: [
							"360p",
							"720p",
							"1080p"
						].map((r) => ({
							value: r,
							label: r
						}))
					}),
					/* @__PURE__ */ jsx(MakeFlow, {
						ctx,
						tool: "story",
						priceTool: "video",
						options: {
							duration,
							resolution
						},
						blocked,
						buildSpec: async () => ({
							imageUrl,
							scene,
							environment,
							characters: cast,
							actions,
							duration,
							resolution,
							aspect
						})
					})
				]
			})
		]
	});
}
// src/telenovela.tsx
/**
* Telenovela Kreyòl, the same flow as the mobile app (telenovela_screens.dart):
* Series list -> a series (cast + episodes) -> a character (photo, Petiht describes it,
* name, voice, personality) -> an episode (idea, Petiht writes it, edit the scene and the
* dialogue line by line, length / shape / quality, Petiht's price, generate, watch).
* Cast photos and episode videos are Petiht URLs: the backend fetches them (urlMedia).
* Built outside Kiro (see docs/kiro-journal.md).
*/
/** A Petiht URL fetched by the backend, as a blob URL. */
function useUrlMedia(studio, url, which, enabled = true) {
	const [src, setSrc] = useState(null);
	const [state, setState] = useState("idle");
	useEffect(() => {
		if (!url || !enabled) return;
		const ctrl = new AbortController();
		let made = null;
		let timer;
		setState("loading");
		const load = async (tries) => {
			try {
				const u = await studio.urlMedia(url, which, ctrl.signal);
				if (ctrl.signal.aborted) return URL.revokeObjectURL(u);
				made = u;
				setSrc(u);
				setState("ready");
			} catch (e) {
				if (ctrl.signal.aborted) return;
				if (toStudioError(e).code === "MEDIA_PREPARING" && tries < 20) {
					timer = setTimeout(() => void load(tries + 1), 1500);
					return;
				}
				setState("error");
			}
		};
		load(1);
		return () => {
			ctrl.abort();
			if (timer) clearTimeout(timer);
			if (made) URL.revokeObjectURL(made);
			setSrc(null);
		};
	}, [
		studio,
		url,
		which,
		enabled
	]);
	return {
		src,
		state
	};
}
function Avatar({ studio, c, size = 56 }) {
	const m = useUrlMedia(studio, c.photo_url, "thumb");
	return m.src ? /* @__PURE__ */ jsx("img", {
		src: m.src,
		alt: "",
		className: "ps-avatar",
		style: {
			width: size,
			height: size
		}
	}) : /* @__PURE__ */ jsx("span", {
		className: "ps-avatar",
		style: {
			width: size,
			height: size
		},
		"aria-hidden": true,
		children: c.name.slice(0, 1).toUpperCase() || "?"
	});
}
var STATUS_KEYS = {
	draft: "tn.status.draft",
	written: "tn.status.written",
	generating: "tn.status.generating",
	done: "tn.status.done",
	failed: "tn.status.failed"
};
var statusKey = (s) => STATUS_KEYS[s] ?? "tn.status.draft";
function TelenovelaPanel({ ctx, initialPrompt }) {
	const { t } = ctx;
	const [view, setView] = useState({ name: "home" });
	if (!ctx.signedIn) return /* @__PURE__ */ jsx(Notice, {
		tone: "warn",
		children: t("err.NOT_SIGNED_IN")
	});
	return /* @__PURE__ */ jsxs("div", {
		"data-testid": "tn-panel",
		style: {
			display: "grid",
			gap: 14
		},
		children: [
			view.name === "home" && /* @__PURE__ */ jsx(Home, {
				ctx,
				open: (id) => setView({
					name: "series",
					id
				})
			}),
			view.name === "series" && /* @__PURE__ */ jsx(SeriesView, {
				ctx,
				id: view.id,
				back: () => setView({ name: "home" }),
				editCharacter: (c) => setView({
					name: "character",
					seriesId: view.id,
					character: c
				}),
				openEpisode: (eid) => setView({
					name: "episode",
					seriesId: view.id,
					episodeId: eid
				})
			}),
			view.name === "character" && /* @__PURE__ */ jsx(CharacterView, {
				ctx,
				seriesId: view.seriesId,
				character: view.character,
				back: () => setView({
					name: "series",
					id: view.seriesId
				})
			}),
			view.name === "episode" && /* @__PURE__ */ jsx(EpisodeView, {
				ctx,
				seriesId: view.seriesId,
				episodeId: view.episodeId,
				initialIdea: initialPrompt,
				back: () => setView({
					name: "series",
					id: view.seriesId
				})
			})
		]
	});
}
function useRun(t) {
	const [busy, setBusy] = useState(null);
	const [error, setError] = useState(null);
	const run = async (label, f) => {
		setBusy(label);
		setError(null);
		try {
			await f();
		} catch (e) {
			const err = toStudioError(e);
			setError(errorNode(t, err.code, err.message));
		} finally {
			setBusy(null);
		}
	};
	return {
		busy,
		error,
		run,
		setError
	};
}
function BackBar({ t, back, title, children }) {
	return /* @__PURE__ */ jsxs("div", {
		style: {
			display: "flex",
			alignItems: "center",
			gap: 10,
			flexWrap: "wrap"
		},
		children: [
			/* @__PURE__ */ jsxs("button", {
				type: "button",
				className: "ps-btn",
				onClick: back,
				"aria-label": t("tn.back"),
				children: [
					/* @__PURE__ */ jsx(ArrowLeft, {
						size: 16,
						"aria-hidden": true
					}),
					" ",
					/* @__PURE__ */ jsx("span", {
						className: "ps-hide-sm",
						children: t("tn.back")
					})
				]
			}),
			/* @__PURE__ */ jsx("h3", {
				style: {
					margin: 0,
					fontSize: 17,
					flex: "1 1 200px",
					minWidth: 0,
					overflow: "hidden",
					textOverflow: "ellipsis",
					whiteSpace: "nowrap"
				},
				children: title
			}),
			children
		]
	});
}
function Home({ ctx, open }) {
	const { t, studio } = ctx;
	const [series, setSeries] = useState(null);
	const [creating, setCreating] = useState(false);
	const [title, setTitle] = useState("");
	const [setting, setSetting] = useState("");
	const { busy, error, run } = useRun(t);
	const load = useCallback(() => run("load", async () => setSeries((await studio.tnSeries()).series)), [studio]);
	useEffect(() => void load(), [load]);
	return /* @__PURE__ */ jsxs(Fragment, { children: [
		/* @__PURE__ */ jsxs("div", {
			style: {
				display: "flex",
				alignItems: "center",
				gap: 10,
				flexWrap: "wrap"
			},
			children: [/* @__PURE__ */ jsx("p", {
				style: {
					color: C.muted,
					margin: 0,
					flex: "1 1 260px"
				},
				children: t("tn.intro")
			}), /* @__PURE__ */ jsxs("button", {
				type: "button",
				className: "ps-btn ps-make",
				onClick: () => setCreating((c) => !c),
				"aria-expanded": creating,
				children: [
					/* @__PURE__ */ jsx(Plus, {
						size: 16,
						"aria-hidden": true
					}),
					" ",
					t("tn.newSeries")
				]
			})]
		}),
		error && /* @__PURE__ */ jsx(Notice, {
			tone: "warn",
			children: error
		}),
		creating && /* @__PURE__ */ jsxs("div", {
			className: "ps-card",
			children: [
				/* @__PURE__ */ jsx(Field, {
					label: t("tn.title"),
					children: (id) => /* @__PURE__ */ jsx("input", {
						id,
						className: "ps-input",
						value: title,
						maxLength: 120,
						onChange: (e) => setTitle(e.target.value),
						autoFocus: true
					})
				}),
				/* @__PURE__ */ jsx(Field, {
					label: t("tn.setting"),
					hint: t("tn.settingHint"),
					children: (id, h) => /* @__PURE__ */ jsx("textarea", {
						id,
						"aria-describedby": h,
						className: "ps-input",
						rows: 2,
						value: setting,
						maxLength: 600,
						onChange: (e) => setSetting(e.target.value)
					})
				}),
				/* @__PURE__ */ jsxs("div", {
					style: {
						display: "flex",
						gap: 8
					},
					children: [/* @__PURE__ */ jsx("button", {
						type: "button",
						className: "ps-btn ps-make",
						disabled: !title.trim() || !!busy,
						onClick: () => void run("create", async () => {
							const { series: s } = await studio.tnSeriesSave(title, setting);
							setTitle("");
							setSetting("");
							setCreating(false);
							open(s.id);
						}),
						children: busy === "create" ? /* @__PURE__ */ jsx(Spinner, { label: t("tn.saving") }) : /* @__PURE__ */ jsxs(Fragment, { children: [
							/* @__PURE__ */ jsx(Save, {
								size: 16,
								"aria-hidden": true
							}),
							" ",
							t("tn.createSeries")
						] })
					}), /* @__PURE__ */ jsx("button", {
						type: "button",
						className: "ps-btn",
						onClick: () => setCreating(false),
						children: t("cancel")
					})]
				})
			]
		}),
		series === null ? /* @__PURE__ */ jsx(Spinner, { label: t("loading") }) : series.length === 0 ? /* @__PURE__ */ jsxs("div", {
			className: "ps-card",
			style: {
				textAlign: "center",
				padding: 28
			},
			children: [
				/* @__PURE__ */ jsx(Clapperboard, {
					size: 30,
					color: C.yellow,
					"aria-hidden": true
				}),
				/* @__PURE__ */ jsx("p", {
					style: {
						fontWeight: 700,
						margin: "8px 0 4px"
					},
					children: t("tn.noSeries")
				}),
				/* @__PURE__ */ jsx("p", {
					style: {
						color: C.muted,
						margin: 0
					},
					children: t("tn.noSeriesHint")
				})
			]
		}) : /* @__PURE__ */ jsx("ul", {
			style: {
				listStyle: "none",
				margin: 0,
				padding: 0,
				display: "grid",
				gap: 10,
				gridTemplateColumns: "repeat(auto-fill, minmax(min(260px, 100%), 1fr))"
			},
			"data-testid": "tn-series-list",
			children: series.map((s) => /* @__PURE__ */ jsx("li", { children: /* @__PURE__ */ jsxs("button", {
				type: "button",
				className: "ps-row ps-row-btn",
				onClick: () => open(s.id),
				style: {
					minHeight: 84,
					alignItems: "flex-start"
				},
				children: [/* @__PURE__ */ jsx("span", {
					className: "ps-pill-ico",
					style: {
						background: C.blue,
						color: "#fff",
						width: 40,
						height: 40
					},
					"aria-hidden": true,
					children: /* @__PURE__ */ jsx(Clapperboard, { size: 18 })
				}), /* @__PURE__ */ jsxs("span", {
					style: {
						minWidth: 0,
						flex: 1
					},
					children: [
						/* @__PURE__ */ jsx("strong", {
							style: {
								display: "block",
								overflow: "hidden",
								textOverflow: "ellipsis",
								whiteSpace: "nowrap"
							},
							children: s.title
						}),
						/* @__PURE__ */ jsx("span", {
							style: {
								color: C.muted,
								fontSize: 13,
								display: "-webkit-box",
								WebkitLineClamp: 2,
								WebkitBoxOrient: "vertical",
								overflow: "hidden"
							},
							children: s.setting
						}),
						/* @__PURE__ */ jsx("span", {
							style: {
								color: C.muted,
								fontSize: 12
							},
							children: t("tn.counts", {
								c: s.character_count ?? 0,
								e: s.episode_count ?? 0
							})
						})
					]
				})]
			}) }, s.id))
		})
	] });
}
function SeriesView({ ctx, id, back, editCharacter, openEpisode }) {
	const { t, studio } = ctx;
	const [data, setData] = useState(null);
	const [editing, setEditing] = useState(false);
	const [title, setTitle] = useState("");
	const [setting, setSetting] = useState("");
	const [askDelete, setAskDelete] = useState(false);
	const [watch, setWatch] = useState(null);
	const { busy, error, run } = useRun(t);
	const load = useCallback(() => run("load", async () => {
		const d = await studio.tnSeriesGet(id);
		setData(d);
		setTitle(d.series.title);
		setSetting(d.series.setting);
	}), [studio, id]);
	useEffect(() => void load(), [load]);
	if (!data) return /* @__PURE__ */ jsx(Fragment, { children: error ? /* @__PURE__ */ jsx(Notice, {
		tone: "warn",
		children: error
	}) : /* @__PURE__ */ jsx(Spinner, { label: t("loading") }) });
	const { series, characters, episodes } = data;
	return /* @__PURE__ */ jsxs(Fragment, { children: [
		/* @__PURE__ */ jsxs(BackBar, {
			t,
			back,
			title: series.title,
			children: [/* @__PURE__ */ jsxs("button", {
				type: "button",
				className: "ps-btn",
				onClick: () => setEditing((e) => !e),
				"aria-expanded": editing,
				children: [
					/* @__PURE__ */ jsx(Pencil, {
						size: 16,
						"aria-hidden": true
					}),
					" ",
					t("tn.edit")
				]
			}), /* @__PURE__ */ jsxs("button", {
				type: "button",
				className: "ps-btn",
				onClick: () => setAskDelete(true),
				children: [
					/* @__PURE__ */ jsx(Trash2, {
						size: 16,
						"aria-hidden": true
					}),
					" ",
					/* @__PURE__ */ jsx("span", {
						className: "ps-hide-sm",
						children: t("tn.delete")
					})
				]
			})]
		}),
		error && /* @__PURE__ */ jsx(Notice, {
			tone: "warn",
			children: error
		}),
		askDelete && /* @__PURE__ */ jsxs(Notice, {
			tone: "warn",
			children: [
				t("tn.deleteSeriesAsk", { title: series.title }),
				" ",
				/* @__PURE__ */ jsx("button", {
					type: "button",
					className: "ps-btn ps-make",
					autoFocus: true,
					onClick: () => void run("delete", async () => {
						await studio.tnSeriesDelete(id);
						back();
					}),
					children: t("yes")
				}),
				" ",
				/* @__PURE__ */ jsx("button", {
					type: "button",
					className: "ps-btn",
					onClick: () => setAskDelete(false),
					children: t("no")
				})
			]
		}),
		editing ? /* @__PURE__ */ jsxs("div", {
			className: "ps-card",
			children: [
				/* @__PURE__ */ jsx(Field, {
					label: t("tn.title"),
					children: (fid) => /* @__PURE__ */ jsx("input", {
						id: fid,
						className: "ps-input",
						value: title,
						maxLength: 120,
						onChange: (e) => setTitle(e.target.value)
					})
				}),
				/* @__PURE__ */ jsx(Field, {
					label: t("tn.setting"),
					children: (fid) => /* @__PURE__ */ jsx("textarea", {
						id: fid,
						className: "ps-input",
						rows: 2,
						value: setting,
						maxLength: 600,
						onChange: (e) => setSetting(e.target.value)
					})
				}),
				/* @__PURE__ */ jsxs("button", {
					type: "button",
					className: "ps-btn ps-make",
					disabled: !title.trim() || !!busy,
					onClick: () => void run("save", async () => {
						await studio.tnSeriesSave(title, setting, id);
						setEditing(false);
						await load();
					}),
					children: [
						/* @__PURE__ */ jsx(Save, {
							size: 16,
							"aria-hidden": true
						}),
						" ",
						t("tn.save")
					]
				})
			]
		}) : series.setting && /* @__PURE__ */ jsx("p", {
			style: {
				color: C.muted,
				margin: 0
			},
			children: series.setting
		}),
		/* @__PURE__ */ jsxs("div", {
			className: "ps-grid2",
			children: [/* @__PURE__ */ jsxs("div", {
				className: "ps-card",
				children: [/* @__PURE__ */ jsxs("div", {
					style: {
						display: "flex",
						alignItems: "center",
						gap: 8,
						marginBottom: 10
					},
					children: [
						/* @__PURE__ */ jsx(Users, {
							size: 18,
							color: C.yellow,
							"aria-hidden": true
						}),
						/* @__PURE__ */ jsx("h4", {
							style: {
								margin: 0,
								flex: 1,
								fontSize: 15
							},
							children: t("tn.castN", { n: characters.length })
						}),
						/* @__PURE__ */ jsxs("button", {
							type: "button",
							className: "ps-btn",
							onClick: () => editCharacter(null),
							children: [
								/* @__PURE__ */ jsx(Plus, {
									size: 16,
									"aria-hidden": true
								}),
								" ",
								t("tn.addCharacter")
							]
						})
					]
				}), characters.length === 0 ? /* @__PURE__ */ jsx("p", {
					style: {
						color: C.muted,
						margin: 0
					},
					children: t("tn.noCast")
				}) : /* @__PURE__ */ jsx("ul", {
					style: {
						listStyle: "none",
						margin: 0,
						padding: 0,
						display: "grid",
						gap: 8
					},
					"data-testid": "tn-cast",
					children: characters.map((c) => /* @__PURE__ */ jsx("li", { children: /* @__PURE__ */ jsxs("button", {
						type: "button",
						className: "ps-row ps-row-btn",
						onClick: () => editCharacter(c),
						"aria-label": t("tn.editCharacterOf", { name: c.name }),
						children: [
							/* @__PURE__ */ jsx(Avatar, {
								studio,
								c
							}),
							/* @__PURE__ */ jsxs("span", {
								style: {
									minWidth: 0,
									flex: 1
								},
								children: [
									/* @__PURE__ */ jsx("strong", { children: c.name }),
									" ",
									/* @__PURE__ */ jsx("span", {
										style: {
											color: C.yellow,
											fontWeight: 700
										},
										children: c.tag
									}),
									/* @__PURE__ */ jsx("span", {
										style: {
											display: "block",
											color: C.muted,
											fontSize: 13,
											overflow: "hidden",
											textOverflow: "ellipsis",
											whiteSpace: "nowrap"
										},
										children: c.description
									})
								]
							}),
							/* @__PURE__ */ jsx(Pencil, {
								size: 14,
								color: C.muted,
								"aria-hidden": true
							})
						]
					}) }, c.id))
				})]
			}), /* @__PURE__ */ jsxs("div", {
				className: "ps-card",
				children: [/* @__PURE__ */ jsxs("div", {
					style: {
						display: "flex",
						alignItems: "center",
						gap: 8,
						marginBottom: 10
					},
					children: [
						/* @__PURE__ */ jsx(Clapperboard, {
							size: 18,
							color: C.yellow,
							"aria-hidden": true
						}),
						/* @__PURE__ */ jsx("h4", {
							style: {
								margin: 0,
								flex: 1,
								fontSize: 15
							},
							children: t("tn.episodes", { n: episodes.length })
						}),
						/* @__PURE__ */ jsx("button", {
							type: "button",
							className: "ps-btn ps-make",
							disabled: characters.length === 0 || !!busy,
							title: characters.length === 0 ? t("tn.noCast") : void 0,
							onClick: () => void run("new", async () => openEpisode((await studio.tnEpisodeNew(id)).episode.id)),
							children: busy === "new" ? /* @__PURE__ */ jsx(Spinner, { label: t("tn.saving") }) : /* @__PURE__ */ jsxs(Fragment, { children: [
								/* @__PURE__ */ jsx(Plus, {
									size: 16,
									"aria-hidden": true
								}),
								" ",
								t("tn.newEpisode")
							] })
						})
					]
				}), episodes.length === 0 ? /* @__PURE__ */ jsx("p", {
					style: {
						color: C.muted,
						margin: 0
					},
					children: t("tn.noEpisodes")
				}) : /* @__PURE__ */ jsx("ul", {
					style: {
						listStyle: "none",
						margin: 0,
						padding: 0,
						display: "grid",
						gap: 8
					},
					"data-testid": "tn-episodes",
					children: [...episodes].reverse().map((e) => /* @__PURE__ */ jsxs("li", {
						className: "ps-row",
						children: [
							/* @__PURE__ */ jsx("span", {
								className: "ps-pill-ico",
								style: {
									background: C.page,
									border: `1px solid ${C.border}`,
									width: 38,
									height: 38,
									fontWeight: 800
								},
								"aria-hidden": true,
								children: e.number
							}),
							/* @__PURE__ */ jsxs("span", {
								style: {
									minWidth: 0,
									flex: 1
								},
								children: [/* @__PURE__ */ jsx("strong", {
									style: {
										display: "block",
										overflow: "hidden",
										textOverflow: "ellipsis",
										whiteSpace: "nowrap"
									},
									children: e.title || t("tn.episodeN", { n: e.number })
								}), /* @__PURE__ */ jsx("span", {
									style: {
										color: e.status === "failed" ? C.yellow : C.muted,
										fontSize: 12
									},
									children: t(statusKey(e.status))
								})]
							}),
							e.video_url ? /* @__PURE__ */ jsxs("button", {
								type: "button",
								className: "ps-btn",
								onClick: () => setWatch(e),
								"aria-label": t("tn.watchOf", { n: e.number }),
								children: [
									/* @__PURE__ */ jsx(Play, {
										size: 16,
										color: C.yellow,
										"aria-hidden": true
									}),
									" ",
									/* @__PURE__ */ jsx("span", {
										className: "ps-hide-sm",
										children: t("tn.watch")
									})
								]
							}) : /* @__PURE__ */ jsxs("button", {
								type: "button",
								className: "ps-btn",
								onClick: () => openEpisode(e.id),
								"aria-label": t("tn.openOf", { n: e.number }),
								children: [
									/* @__PURE__ */ jsx(Pencil, {
										size: 16,
										"aria-hidden": true
									}),
									" ",
									/* @__PURE__ */ jsx("span", {
										className: "ps-hide-sm",
										children: t("tn.open")
									})
								]
							})
						]
					}, e.id))
				})]
			})]
		}),
		watch && /* @__PURE__ */ jsx(EpisodeWatch, {
			t,
			studio,
			episode: watch,
			onClose: () => setWatch(null)
		})
	] });
}
function EpisodeWatch({ t, studio, episode, onClose }) {
	const m = useUrlMedia(studio, episode.video_url, "full");
	return /* @__PURE__ */ jsx(Lightbox, {
		t,
		title: episode.title || t("tn.episodeN", { n: episode.number }),
		src: m.src,
		video: true,
		loading: m.state !== "error",
		error: m.state === "error" ? /* @__PURE__ */ jsx(Notice, {
			tone: "warn",
			children: t("gallery.previewError")
		}) : void 0,
		footer: episode.scene,
		onClose
	});
}
function CharacterView({ ctx, seriesId, character, back }) {
	const { t, studio } = ctx;
	const [files, setFiles] = useState([]);
	const [photoUrl, setPhotoUrl] = useState(character?.photo_url ?? "");
	const [name, setName] = useState(character?.name ?? "");
	const [desc, setDesc] = useState(character?.description ?? "");
	const [voice, setVoice] = useState(character?.voice ?? "");
	const [pers, setPers] = useState(character?.personality ?? "");
	const [askDelete, setAskDelete] = useState(false);
	const { busy, error, run } = useRun(t);
	useEffect(() => {
		if (!files[0]) return;
		run("describe", async () => {
			const p = await studio.addPhoto(files[0]);
			const { job } = await studio.startJob("tn_describe", {
				seriesId,
				photoId: p.photoId
			}, null);
			const done = await waitJob(studio, job.id);
			if (done.state !== "done") throw toStudioError({ body: JSON.stringify({
				code: done.error?.code,
				error: done.error?.message
			}) });
			setPhotoUrl(String(done.result?.photoUrl ?? ""));
			setDesc(String(done.result?.description ?? ""));
		});
	}, [files]);
	const ready = !!photoUrl && !!name.trim() && !!desc.trim();
	return /* @__PURE__ */ jsxs(Fragment, { children: [
		/* @__PURE__ */ jsx(BackBar, {
			t,
			back,
			title: character ? character.name : t("tn.addCharacter"),
			children: character && /* @__PURE__ */ jsxs("button", {
				type: "button",
				className: "ps-btn",
				onClick: () => setAskDelete(true),
				children: [
					/* @__PURE__ */ jsx(Trash2, {
						size: 16,
						"aria-hidden": true
					}),
					" ",
					/* @__PURE__ */ jsx("span", {
						className: "ps-hide-sm",
						children: t("tn.delete")
					})
				]
			})
		}),
		error && /* @__PURE__ */ jsx(Notice, {
			tone: "warn",
			children: error
		}),
		askDelete && character && /* @__PURE__ */ jsxs(Notice, {
			tone: "warn",
			children: [
				t("tn.deleteCharacterAsk", { name: character.name }),
				" ",
				/* @__PURE__ */ jsx("button", {
					type: "button",
					className: "ps-btn ps-make",
					autoFocus: true,
					onClick: () => void run("delete", async () => {
						await studio.tnCharacterDelete(character.id);
						back();
					}),
					children: t("yes")
				}),
				" ",
				/* @__PURE__ */ jsx("button", {
					type: "button",
					className: "ps-btn",
					onClick: () => setAskDelete(false),
					children: t("no")
				})
			]
		}),
		/* @__PURE__ */ jsxs("div", {
			className: "ps-grid2",
			children: [/* @__PURE__ */ jsxs("div", {
				className: "ps-card",
				children: [
					/* @__PURE__ */ jsxs("h3", {
						className: "ps-step",
						children: [/* @__PURE__ */ jsx("b", { children: "1" }), t("tn.characterPhoto")]
					}),
					character && files.length === 0 && photoUrl && /* @__PURE__ */ jsxs("div", {
						style: {
							display: "flex",
							alignItems: "center",
							gap: 12,
							marginBottom: 10
						},
						children: [/* @__PURE__ */ jsx(Avatar, {
							studio,
							c: {
								name,
								photo_url: photoUrl
							},
							size: 88
						}), /* @__PURE__ */ jsx("span", {
							style: {
								color: C.muted,
								fontSize: 13
							},
							children: t("tn.photoKeep")
						})]
					}),
					/* @__PURE__ */ jsx(DropZone, {
						t,
						label: character ? t("tn.photoReplace") : t("tn.characterPhoto"),
						files,
						onFiles: setFiles
					}),
					busy === "describe" && /* @__PURE__ */ jsx(Notice, {
						tone: "info",
						children: /* @__PURE__ */ jsx(Spinner, { label: t("tn.describing") })
					})
				]
			}), /* @__PURE__ */ jsxs("div", {
				className: "ps-card",
				children: [
					/* @__PURE__ */ jsxs("h3", {
						className: "ps-step",
						children: [/* @__PURE__ */ jsx("b", { children: "2" }), t("tn.aboutCharacter")]
					}),
					/* @__PURE__ */ jsx(Field, {
						label: t("tn.name"),
						hint: t("tn.nameHint"),
						children: (id, h) => /* @__PURE__ */ jsx("input", {
							id,
							"aria-describedby": h,
							className: "ps-input",
							value: name,
							maxLength: 40,
							onChange: (e) => setName(e.target.value)
						})
					}),
					/* @__PURE__ */ jsx(Field, {
						label: t("tn.description"),
						children: (id) => /* @__PURE__ */ jsx("textarea", {
							id,
							className: "ps-input",
							rows: 3,
							value: desc,
							maxLength: 600,
							onChange: (e) => setDesc(e.target.value)
						})
					}),
					/* @__PURE__ */ jsx(Field, {
						label: t("tn.voice"),
						hint: t("tn.voiceHint"),
						children: (id, h) => /* @__PURE__ */ jsx("input", {
							id,
							"aria-describedby": h,
							className: "ps-input",
							value: voice,
							maxLength: 160,
							onChange: (e) => setVoice(e.target.value)
						})
					}),
					/* @__PURE__ */ jsx(Field, {
						label: t("tn.personality"),
						children: (id) => /* @__PURE__ */ jsx("input", {
							id,
							className: "ps-input",
							value: pers,
							maxLength: 300,
							onChange: (e) => setPers(e.target.value)
						})
					}),
					/* @__PURE__ */ jsx("button", {
						type: "button",
						className: "ps-btn ps-make",
						disabled: !ready || !!busy,
						onClick: () => void run("save", async () => {
							await studio.tnCharacterSave({
								id: character?.id,
								seriesId,
								name,
								photoUrl,
								description: desc,
								voice,
								personality: pers
							});
							back();
						}),
						children: busy === "save" ? /* @__PURE__ */ jsx(Spinner, { label: t("tn.saving") }) : /* @__PURE__ */ jsxs(Fragment, { children: [
							/* @__PURE__ */ jsx(Save, {
								size: 16,
								"aria-hidden": true
							}),
							" ",
							t("tn.saveCharacter")
						] })
					}),
					!ready && /* @__PURE__ */ jsx("p", {
						style: {
							color: C.muted,
							fontSize: 13,
							margin: "8px 0 0"
						},
						children: t("tn.characterNeeds")
					})
				]
			})]
		})
	] });
}
function EpisodeView({ ctx, seriesId, episodeId, initialIdea, back }) {
	const { t, studio } = ctx;
	const [ep, setEp] = useState(null);
	const [cast, setCast] = useState([]);
	const [idea, setIdea] = useState("");
	const [duration, setDuration] = useState(10);
	const [aspect, setAspect] = useState("9:16");
	const [resolution, setResolution] = useState("720p");
	const [maxWords, setMaxWords] = useState({});
	const { busy, error, run } = useRun(t);
	useEffect(() => {
		run("load", async () => {
			const d = await studio.tnSeriesGet(seriesId);
			setCast(d.characters);
			const e = d.episodes.find((x) => x.id === episodeId) ?? null;
			setEp(e);
			setIdea(e?.idea || initialIdea);
			try {
				const cfg = await studio.tnConfig();
				setMaxWords(cfg.max_speech_words_by_duration ?? {});
				if (cfg.default_duration) setDuration(cfg.default_duration);
			} catch {}
		});
	}, [
		studio,
		seriesId,
		episodeId
	]);
	if (!ep) return /* @__PURE__ */ jsx(Fragment, { children: error ? /* @__PURE__ */ jsx(Notice, {
		tone: "warn",
		children: error
	}) : /* @__PURE__ */ jsx(Spinner, { label: t("loading") }) });
	const tags = cast.map((c) => c.tag);
	const lines = ep.lines ?? [];
	const setLine = (i, l) => setEp({
		...ep,
		lines: lines.map((x, j) => j === i ? {
			...x,
			...l
		} : x)
	});
	const limit = maxWords[String(duration)];
	const spoken = lines.reduce((n, l) => n + (l.line.trim() ? l.line.trim().split(/\s+/).length : 0), 0);
	const tooLong = !!limit && spoken > limit;
	const badLine = lines.findIndex((l) => !l.line.trim() || !tags.includes(l.tag));
	return /* @__PURE__ */ jsxs(Fragment, { children: [
		/* @__PURE__ */ jsx(BackBar, {
			t,
			back,
			title: ep.title || t("tn.episodeN", { n: ep.number })
		}),
		error && /* @__PURE__ */ jsx(Notice, {
			tone: "warn",
			children: error
		}),
		/* @__PURE__ */ jsxs("div", {
			className: "ps-card",
			children: [
				/* @__PURE__ */ jsxs("h3", {
					className: "ps-step",
					children: [/* @__PURE__ */ jsx("b", { children: "1" }), t("tn.idea")]
				}),
				/* @__PURE__ */ jsx("div", {
					style: {
						display: "flex",
						gap: 6,
						flexWrap: "wrap",
						marginBottom: 8
					},
					role: "group",
					"aria-label": t("story.insertTag"),
					children: tags.map((tag) => /* @__PURE__ */ jsx("button", {
						type: "button",
						className: "ps-tag",
						onClick: () => setIdea((s) => `${s}${s && !/\s$/.test(s) ? " " : ""}${tag} `.slice(0, 600)),
						children: tag
					}, tag))
				}),
				/* @__PURE__ */ jsx("label", {
					htmlFor: "ps-tn-idea",
					className: "ps-sr",
					children: t("tn.idea")
				}),
				/* @__PURE__ */ jsx("textarea", {
					id: "ps-tn-idea",
					className: "ps-input",
					rows: 3,
					maxLength: 600,
					value: idea,
					placeholder: t("tn.ideaHint", { tags: tags.join(" ") || "@Name" }),
					onChange: (e) => setIdea(e.target.value)
				}),
				/* @__PURE__ */ jsx(ChoiceCards, {
					label: t("video.duration"),
					value: duration,
					onChange: setDuration,
					options: [
						5,
						8,
						10,
						15
					].map((d) => ({
						value: d,
						label: t("seconds", { n: d })
					}))
				}),
				/* @__PURE__ */ jsx("button", {
					type: "button",
					className: "ps-btn",
					disabled: !idea.trim() || !!busy,
					onClick: () => void run("write", async () => {
						const { job } = await studio.startJob("tn_write", {
							episodeId: ep.id,
							idea,
							duration
						}, null);
						const done = await waitJob(studio, job.id);
						if (done.state !== "done") throw toStudioError({ body: JSON.stringify({
							code: done.error?.code,
							error: done.error?.message
						}) });
						setEp({
							...ep,
							...done.result?.episode
						});
					}),
					children: busy === "write" ? /* @__PURE__ */ jsx(Spinner, { label: t("tn.writing") }) : /* @__PURE__ */ jsxs(Fragment, { children: [
						/* @__PURE__ */ jsx(Wand2, {
							size: 16,
							color: C.yellow,
							"aria-hidden": true
						}),
						" ",
						ep.scene ? t("tn.rewrite") : t("tn.write")
					] })
				})
			]
		}),
		(ep.scene || lines.length > 0) && /* @__PURE__ */ jsxs("div", {
			className: "ps-card",
			children: [
				/* @__PURE__ */ jsxs("h3", {
					className: "ps-step",
					children: [/* @__PURE__ */ jsx("b", { children: "2" }), t("tn.script")]
				}),
				/* @__PURE__ */ jsx(Field, {
					label: t("tn.scene"),
					children: (id) => /* @__PURE__ */ jsx("textarea", {
						id,
						className: "ps-input",
						rows: 3,
						value: ep.scene,
						maxLength: 1200,
						onChange: (e) => setEp({
							...ep,
							scene: e.target.value
						})
					})
				}),
				/* @__PURE__ */ jsx("div", {
					style: {
						fontWeight: 600,
						marginBottom: 6
					},
					children: t("tn.lines")
				}),
				/* @__PURE__ */ jsx("ol", {
					style: {
						listStyle: "none",
						margin: 0,
						padding: 0,
						display: "grid",
						gap: 8
					},
					"data-testid": "tn-lines",
					children: lines.map((l, i) => /* @__PURE__ */ jsxs("li", {
						style: {
							display: "grid",
							gridTemplateColumns: "minmax(110px, 150px) minmax(0, 1fr) auto",
							gap: 8,
							alignItems: "start"
						},
						children: [
							/* @__PURE__ */ jsx("label", {
								className: "ps-sr",
								htmlFor: `ps-tn-tag-${i}`,
								children: t("tn.speaker", { n: i + 1 })
							}),
							/* @__PURE__ */ jsxs("select", {
								id: `ps-tn-tag-${i}`,
								className: "ps-input",
								value: l.tag,
								onChange: (e) => setLine(i, { tag: e.target.value }),
								children: [!tags.includes(l.tag) && /* @__PURE__ */ jsx("option", {
									value: l.tag,
									children: l.tag || "—"
								}), tags.map((tag) => /* @__PURE__ */ jsx("option", {
									value: tag,
									children: tag
								}, tag))]
							}),
							/* @__PURE__ */ jsx("label", {
								className: "ps-sr",
								htmlFor: `ps-tn-line-${i}`,
								children: t("tn.lineN", { n: i + 1 })
							}),
							/* @__PURE__ */ jsx("textarea", {
								id: `ps-tn-line-${i}`,
								className: "ps-input",
								rows: 1,
								maxLength: 300,
								value: l.line,
								onChange: (e) => setLine(i, { line: e.target.value })
							}),
							/* @__PURE__ */ jsx("button", {
								type: "button",
								className: "ps-btn ps-icon-btn",
								onClick: () => setEp({
									...ep,
									lines: lines.filter((_, j) => j !== i)
								}),
								"aria-label": t("tn.removeLine", { n: i + 1 }),
								children: /* @__PURE__ */ jsx(X, {
									size: 16,
									"aria-hidden": true
								})
							})
						]
					}, i))
				}),
				/* @__PURE__ */ jsxs("div", {
					style: {
						display: "flex",
						gap: 10,
						alignItems: "center",
						flexWrap: "wrap",
						marginTop: 10
					},
					children: [/* @__PURE__ */ jsxs("button", {
						type: "button",
						className: "ps-btn",
						disabled: lines.length >= 12 || tags.length === 0,
						onClick: () => setEp({
							...ep,
							lines: [...lines, {
								tag: tags[0] ?? "",
								line: ""
							}]
						}),
						children: [
							/* @__PURE__ */ jsx(Plus, {
								size: 16,
								"aria-hidden": true
							}),
							" ",
							t("tn.addLine")
						]
					}), limit ? /* @__PURE__ */ jsx("span", {
						style: {
							color: tooLong ? C.yellow : C.muted,
							fontSize: 13
						},
						children: t("tn.wordsUsed", {
							n: spoken,
							max: limit,
							s: duration
						})
					}) : null]
				})
			]
		}),
		(ep.scene || lines.length > 0) && /* @__PURE__ */ jsxs("div", {
			className: "ps-card",
			children: [
				/* @__PURE__ */ jsxs("h3", {
					className: "ps-step",
					children: [/* @__PURE__ */ jsx("b", { children: "3" }), t("tn.makeIt")]
				}),
				/* @__PURE__ */ jsx(ChoiceCards, {
					label: t("video.aspect"),
					value: aspect,
					onChange: setAspect,
					options: [
						{
							value: "9:16",
							label: t("aspect.portrait")
						},
						{
							value: "16:9",
							label: t("aspect.landscape")
						},
						{
							value: "1:1",
							label: t("aspect.square")
						}
					]
				}),
				/* @__PURE__ */ jsx(ChoiceCards, {
					label: t("video.quality"),
					value: resolution,
					onChange: setResolution,
					options: [
						"360p",
						"720p",
						"1080p"
					].map((r) => ({
						value: r,
						label: r
					}))
				}),
				/* @__PURE__ */ jsx(MakeFlow, {
					ctx: {
						...ctx,
						onJob: (j) => {
							ctx.onJob(j);
							back();
						}
					},
					tool: "telenovela",
					priceTool: "telenovela",
					options: {
						duration,
						resolution
					},
					blocked: !ep.scene.trim() ? t("tn.needScene") : badLine >= 0 ? t("tn.badLine", { n: badLine + 1 }) : tooLong ? t("tn.tooManyWords", { max: limit ?? 0 }) : null,
					buildSpec: async () => {
						await studio.tnEpisodeSave({
							id: ep.id,
							idea,
							scene: ep.scene,
							lines
						});
						return {
							episodeId: ep.id,
							scene: ep.scene,
							lines,
							duration,
							resolution,
							aspect,
							title: ep.title
						};
					}
				})
			]
		})
	] });
}
// src/logo.ts
/** The Petiht logo (from the founder's artwork, 96 px), inlined so the header needs no extra request. */
var LOGO_SRC = "data:image/png;base64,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";
// src/StudioPage.tsx
/**
* Petiht Studio page: design "B · Gallery with one command bar".
*
* Layout in inline styles plus our own scoped stylesheet (theme.ts): the dashboard's
* CSS is not guaranteed to have every utility. The page fills the host's bounded column;
* the scroll area is a grid whose rows take their content height
* (gridAutoRows: max-content), the fix Dokiman Desk found for squeezed sections.
* Checked in a real browser by test/layout.test.mjs.
*/
var PAGE_STYLE = {
	display: "flex",
	flexDirection: "column",
	flex: "1 1 0%",
	minHeight: 0
};
var SCROLL_STYLE = {
	flex: "1 1 0%",
	minHeight: 0,
	overflowY: "auto",
	display: "grid",
	gridTemplateColumns: "minmax(0, 1fr)",
	gridAutoRows: "max-content",
	alignContent: "start",
	rowGap: 16,
	padding: "16px 24px 32px"
};
var TOOLS = [
	{
		id: "restore",
		icon: Wand2,
		hwIcon: PotionIcon,
		key: "tool.restore"
	},
	{
		id: "video",
		icon: Film,
		hwIcon: CameraIcon,
		key: "tool.video"
	},
	{
		id: "telenovela",
		icon: Clapperboard,
		hwIcon: BatIcon,
		key: "tool.telenovela"
	},
	{
		id: "skills",
		icon: Sparkles,
		hwIcon: SpellBookOpenIcon,
		key: "tool.skills"
	},
	{
		id: "brandkit",
		icon: Brush,
		hwIcon: CauldronIcon,
		key: "tool.brandkit"
	},
	{
		id: "plan",
		icon: CalendarDays,
		hwIcon: CrystalBallIcon,
		key: "tool.plan"
	},
	{
		id: "schedules",
		icon: CalendarClock,
		hwIcon: MoonStarIcon,
		key: "tool.schedules"
	},
	{
		id: "archive",
		icon: Images,
		hwIcon: ChestIcon,
		key: "tool.archive"
	},
	{
		id: "room",
		icon: BookOpen,
		hwIcon: QuillIcon,
		key: "tool.room"
	}
];
function StudioPage({ studio, initialLang = "en", initialTool = null, pollMs = 2e3, mediaRetryMs, portalEveryMs }) {
	const [lang, setLang] = useState(initialLang);
	const t = useMemo(() => translator(lang), [lang]);
	const [status, setStatus] = useState(null);
	const [balance, setBalance] = useState(null);
	const [backendDown, setBackendDown] = useState(false);
	const [settingsOpen, setSettingsOpen] = useState(false);
	const [registerOpen, setRegisterOpen] = useState(false);
	const registerRef = useRef(null);
	const [text, setText] = useState("");
	const [route, setRoute] = useState(null);
	const [tool, setTool] = useState(initialTool);
	const [panelPrompt, setPanelPrompt] = useState("");
	const [hints, setHints] = useState({});
	const [jobs, setJobs] = useState([]);
	const [brandSuffix, setBrandSuffix] = useState("");
	const [galleryKey, setGalleryKey] = useState(0);
	const [draftsKey, setDraftsKey] = useState(0);
	const bumpDrafts = useCallback(() => setDraftsKey((k) => k + 1), []);
	const [pickHint, setPickHint] = useState(false);
	const panelRef = useRef(null);
	const settingsRef = useRef(null);
	const chipRefs = useRef([]);
	const readBalance = useCallback(() => studio.credits().then((c) => setBalance(c.credits ?? c.videoCredits)), [studio]);
	const refreshStatus = useCallback(async () => {
		try {
			const s = await studio.status();
			setStatus(s);
			setLang(s.language);
			setBackendDown(false);
			if (s.signedIn) readBalance().catch(() => setBalance(null));
			else setBalance(null);
		} catch {
			setBackendDown(true);
		}
	}, [studio, readBalance]);
	useEffect(() => {
		refreshStatus();
		studio.jobs().then((d) => setJobs(d.jobs.slice(0, 8))).catch(() => void 0);
		studio.brandkit().then((d) => setBrandSuffix(d.suffix)).catch(() => void 0);
	}, [refreshStatus, studio]);
	const anyActive = jobs.some((j) => j.active);
	useEffect(() => {
		if (!anyActive) return;
		const h = setInterval(async () => {
			try {
				const { jobs: fresh } = await studio.jobs();
				setJobs((old) => {
					const wasActive = new Set(old.filter((j) => j.active).map((j) => j.id));
					if (fresh.some((j) => wasActive.has(j.id) && !j.active)) {
						setGalleryKey((k) => k + 1);
						refreshStatus();
					}
					return fresh.slice(0, 8);
				});
			} catch {}
		}, pollMs);
		return () => clearInterval(h);
	}, [
		anyActive,
		studio,
		pollMs,
		refreshStatus
	]);
	useEffect(() => {
		if (!text.trim()) return setRoute(null);
		const h = setTimeout(() => {
			studio.route(text).then(setRoute).catch(() => setRoute(null));
		}, 250);
		return () => clearTimeout(h);
	}, [text, studio]);
	const openTool = (id, prompt = "") => {
		setTool(id);
		setPanelPrompt(prompt);
		setPickHint(false);
		setTimeout(() => panelRef.current?.focus(), 0);
	};
	const make = async () => {
		let r = route;
		if (text.trim() && !r) r = await studio.route(text).catch(() => null);
		if (r?.tool) {
			setHints(r.hints);
			openTool(r.tool, text);
		} else {
			setPickHint(true);
			chipRefs.current[0]?.focus();
		}
	};
	const onJob = (job) => {
		setJobs((j) => [job, ...j.filter((x) => x.id !== job.id)].slice(0, 8));
	};
	const ctx = {
		t,
		studio,
		signedIn: !!status?.signedIn,
		brandSuffix,
		onJob
	};
	const openSettings = () => {
		setRegisterOpen(false);
		setSettingsOpen(true);
		setTimeout(() => settingsRef.current?.focus(), 0);
	};
	const signOut = () => {
		studio.signOut().then((s) => {
			setStatus(s);
			setBalance(null);
			setGalleryKey((k) => k + 1);
			setTimeout(() => document.getElementById("ps-signin-btn")?.focus(), 0);
		}).catch(() => void 0);
	};
	const hw = status?.halloween === true;
	setLook(hw);
	const picked = route?.tool ? t(TOOLS.find((x) => x.id === route.tool).key) : null;
	return /* @__PURE__ */ jsx(LookContext.Provider, {
		value: hw,
		children: /* @__PURE__ */ jsxs("div", {
			lang,
			className: hw ? "ps-root ps-hw" : "ps-root",
			style: {
				...PAGE_STYLE,
				backgroundColor: C.page
			},
			"data-look": hw ? "halloween" : "petiht",
			children: [/* @__PURE__ */ jsx("style", { children: styleSheet(hw) }), /* @__PURE__ */ jsxs(PortalProvider, {
				t,
				studio,
				signedIn: !!status?.signedIn,
				username: status?.username ?? null,
				balance,
				onBalance: setBalance,
				everyMs: portalEveryMs,
				children: [
					hw && /* @__PURE__ */ jsx(HauntedScene, { t }),
					hw && /* @__PURE__ */ jsx(GhostParticles, {}),
					/* @__PURE__ */ jsxs("header", {
						className: "ps-head",
						"data-testid": "ps-header",
						children: [
							hw && /* @__PURE__ */ jsx(HeaderBats, {}),
							/* @__PURE__ */ jsxs("div", {
								className: "ps-head-brand",
								children: [hw ? /* @__PURE__ */ jsxs("span", {
									className: "ps-logo-wrap",
									children: [/* @__PURE__ */ jsx(LogoHat, {}), /* @__PURE__ */ jsx("img", {
										src: LOGO_SRC,
										alt: "",
										className: "ps-head-logo",
										"data-testid": "ps-logo"
									})]
								}) : /* @__PURE__ */ jsx("img", {
									src: LOGO_SRC,
									alt: "",
									className: "ps-head-logo",
									"data-testid": "ps-logo"
								}), /* @__PURE__ */ jsxs("div", {
									style: { minWidth: 0 },
									children: [/* @__PURE__ */ jsx("h1", {
										className: "ps-head-title",
										style: {
											margin: 0,
											fontSize: 21,
											fontWeight: 800,
											lineHeight: 1.2
										},
										children: t("app.title")
									}), /* @__PURE__ */ jsx("div", {
										className: "ps-head-tag",
										style: {
											color: C.muted,
											fontSize: 13,
											overflow: "hidden",
											textOverflow: "ellipsis",
											whiteSpace: "nowrap"
										},
										children: hw ? t("app.subtitleHw") : t("app.subtitle")
									})]
								})]
							}),
							/* @__PURE__ */ jsx("div", {
								className: "ps-head-tools",
								children: status?.signedIn ? /* @__PURE__ */ jsx(ProfileMenu, {
									t,
									username: status.username ?? "",
									balance,
									onSettings: openSettings,
									onSignOut: signOut
								}) : status ? /* @__PURE__ */ jsx(SignInButton, {
									t,
									onClick: openSettings
								}) : null
							})
						]
					}),
					/* @__PURE__ */ jsxs("div", {
						"data-testid": "ps-scroll",
						style: SCROLL_STYLE,
						children: [
							status?.demo && /* @__PURE__ */ jsxs("div", {
								className: "ps-pill ps-demo",
								"data-testid": "demo-banner",
								title: t("demo.hint"),
								style: { justifySelf: "start" },
								children: [
									/* @__PURE__ */ jsx("strong", { children: t("demo.label") }),
									" ",
									/* @__PURE__ */ jsx("span", { children: t("demo.local") })
								]
							}),
							backendDown && /* @__PURE__ */ jsx(Notice, {
								tone: "warn",
								children: t("err.BACKEND_UNREACHABLE")
							}),
							status && !status.configured && !settingsOpen && /* @__PURE__ */ jsxs(Notice, {
								tone: "warn",
								children: [
									t("setup.needKeys"),
									" ",
									/* @__PURE__ */ jsx("button", {
										type: "button",
										className: "ps-link",
										onClick: () => setSettingsOpen(true),
										children: t("setup.open")
									})
								]
							}),
							status && status.configured && !status.signedIn && !settingsOpen && !registerOpen && /* @__PURE__ */ jsx(Notice, {
								tone: "warn",
								children: /* @__PURE__ */ jsxs("span", {
									"data-testid": "signed-out-notice",
									children: [
										t("register.signedOut"),
										" ",
										/* @__PURE__ */ jsx("button", {
											type: "button",
											className: "ps-link",
											onClick: () => setSettingsOpen(true),
											children: t("setup.signIn")
										}),
										" ",
										t("register.or"),
										" ",
										/* @__PURE__ */ jsx("button", {
											type: "button",
											className: "ps-link",
											"data-testid": "notice-register",
											"aria-controls": "ps-register",
											onClick: () => {
												setRegisterOpen(true);
												setTimeout(() => registerRef.current?.focus(), 0);
											},
											children: t("register.create")
										})
									]
								})
							}),
							registerOpen && status && !status.signedIn && /* @__PURE__ */ jsx("div", {
								id: "ps-register",
								ref: registerRef,
								tabIndex: -1,
								children: /* @__PURE__ */ jsx(RegisterPage, {
									t,
									studio,
									status,
									onStatus: (s) => {
										setStatus(s);
										setLang(s.language);
										if (s.signedIn) {
											readBalance().catch(() => void 0);
											setGalleryKey((k) => k + 1);
											setRegisterOpen(false);
											setSettingsOpen(true);
										}
									},
									onSignIn: () => {
										setRegisterOpen(false);
										setSettingsOpen(true);
										setTimeout(() => settingsRef.current?.focus(), 0);
									},
									onClose: () => setRegisterOpen(false)
								})
							}),
							settingsOpen && status && /* @__PURE__ */ jsx("section", {
								id: "ps-settings",
								ref: settingsRef,
								tabIndex: -1,
								"aria-labelledby": "ps-settings-h",
								style: section(),
								children: /* @__PURE__ */ jsx(SettingsPanel, {
									t,
									studio,
									status,
									lang,
									onStatus: (s) => {
										setStatus(s);
										setLang(s.language);
										if (s.signedIn) readBalance().catch(() => void 0);
										setGalleryKey((k) => k + 1);
									},
									onClose: () => setSettingsOpen(false)
								})
							}),
							/* @__PURE__ */ jsxs("section", {
								"aria-labelledby": "ps-bar-label",
								className: "ps-bar-card",
								style: {
									...section(),
									padding: 16,
									position: "relative",
									isolation: "isolate"
								},
								"data-testid": "command-bar",
								children: [
									/* @__PURE__ */ jsxs("form", {
										onSubmit: (e) => {
											e.preventDefault();
											make();
										},
										style: {
											display: "flex",
											gap: 10,
											alignItems: "center",
											flexWrap: "wrap"
										},
										children: [
											/* @__PURE__ */ jsx("label", {
												id: "ps-bar-label",
												htmlFor: "ps-bar",
												className: "ps-sr",
												children: t("bar.label")
											}),
											/* @__PURE__ */ jsxs("div", {
												style: {
													position: "relative",
													flex: "1 1 320px",
													minWidth: 0
												},
												children: [hw ? /* @__PURE__ */ jsx(WandIcon, {
													size: 20,
													color: C.yellow,
													"aria-hidden": true,
													style: {
														position: "absolute",
														left: 12,
														top: 13
													},
													"data-testid": "bar-icon"
												}) : /* @__PURE__ */ jsx(Sparkles, {
													size: 20,
													color: C.yellow,
													"aria-hidden": true,
													style: {
														position: "absolute",
														left: 12,
														top: 12
													}
												}), /* @__PURE__ */ jsx("input", {
													id: "ps-bar",
													className: "ps-input ps-bar-input",
													value: text,
													onChange: (e) => setText(e.target.value),
													placeholder: hw ? t("bar.placeholderHw") : t("bar.label"),
													"aria-describedby": "ps-bar-picked",
													autoComplete: "off",
													style: {
														paddingLeft: 42,
														minHeight: 46,
														fontSize: 16
													}
												})]
											}),
											/* @__PURE__ */ jsxs("button", {
												type: "submit",
												className: "ps-btn ps-make ps-bar-make",
												"data-testid": "bar-make",
												style: {
													minHeight: 46,
													padding: "8px 22px"
												},
												children: [
													hw && /* @__PURE__ */ jsx(WandIcon, {
														size: 20,
														"aria-hidden": true
													}),
													t("make"),
													hw && /* @__PURE__ */ jsx(MakeDrip, {})
												]
											})
										]
									}),
									/* @__PURE__ */ jsx("div", {
										id: "ps-bar-picked",
										"aria-live": "polite",
										style: {
											marginTop: 8,
											color: C.muted,
											minHeight: 21
										},
										"data-testid": "bar-picked",
										children: picked ? /* @__PURE__ */ jsxs(Fragment, { children: [
											t("bar.picked"),
											" ",
											/* @__PURE__ */ jsx("strong", {
												style: { color: C.yellow },
												children: picked
											}),
											route?.hints.duration ? ` · ${t("seconds", { n: route.hints.duration })}` : "",
											" · ",
											t("bar.change")
										] }) : text.trim() ? t("bar.none") : t("bar.examples")
									}),
									/* @__PURE__ */ jsx("div", {
										role: "radiogroup",
										"aria-label": t("tools.label"),
										style: {
											display: "flex",
											flexWrap: "wrap",
											gap: hw ? 6 : 8,
											marginTop: 10
										},
										children: TOOLS.map((x, i) => {
											const Icon = hw ? x.hwIcon : x.icon;
											return /* @__PURE__ */ jsxs("button", {
												ref: (el) => {
													chipRefs.current[i] = el;
												},
												type: "button",
												role: "radio",
												"aria-checked": tool === x.id,
												tabIndex: tool === x.id || tool === null && i === 0 ? 0 : -1,
												className: "ps-chip",
												onClick: () => openTool(x.id, text),
												onKeyDown: (e) => {
													const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
													if (d) {
														e.preventDefault();
														chipRefs.current[(i + d + TOOLS.length) % TOOLS.length]?.focus();
													}
												},
												children: [
													/* @__PURE__ */ jsx(Icon, {
														size: 16,
														color: tool === x.id ? C.onYellow : C.yellow,
														"aria-hidden": true,
														"data-testid": `chip-icon-${x.id}`
													}),
													" ",
													t(x.key)
												]
											}, x.id);
										})
									}),
									pickHint && /* @__PURE__ */ jsx("div", {
										style: { marginTop: 8 },
										children: /* @__PURE__ */ jsx(Notice, {
											tone: "info",
											children: t("bar.pickTool")
										})
									})
								]
							}),
							tool && /* @__PURE__ */ jsxs("section", {
								ref: panelRef,
								tabIndex: -1,
								"aria-labelledby": "ps-panel-h",
								style: section(),
								"data-testid": `panel-${tool}`,
								children: [
									/* @__PURE__ */ jsxs("div", {
										style: {
											display: "flex",
											alignItems: "center",
											gap: 8,
											marginBottom: 10
										},
										children: [/* @__PURE__ */ jsx("h2", {
											id: "ps-panel-h",
											style: {
												margin: 0,
												fontSize: 18,
												flex: 1
											},
											children: t(TOOLS.find((x) => x.id === tool).key)
										}), /* @__PURE__ */ jsx("button", {
											type: "button",
											className: "ps-btn",
											onClick: () => setTool(null),
											"aria-label": t("panel.close"),
											children: /* @__PURE__ */ jsx(X, {
												size: 16,
												"aria-hidden": true
											})
										})]
									}),
									tool === "restore" && /* @__PURE__ */ jsx(RestorePanel, {
										ctx,
										initialPrompt: panelPrompt
									}),
									tool === "video" && /* @__PURE__ */ jsx(VideoPanel, {
										ctx,
										initialPrompt: panelPrompt,
										hints
									}),
									tool === "telenovela" && /* @__PURE__ */ jsx(TelenovelaPanel, {
										ctx,
										initialPrompt: panelPrompt
									}),
									tool === "skills" && /* @__PURE__ */ jsx(SkillsPanel, { ctx }),
									tool === "brandkit" && /* @__PURE__ */ jsx(BrandKitPanel, {
										ctx,
										onSaved: setBrandSuffix
									}),
									tool === "plan" && /* @__PURE__ */ jsx(PlanPanel, {
										ctx,
										initialPrompt: panelPrompt,
										onDraftsChanged: bumpDrafts
									}),
									tool === "archive" && /* @__PURE__ */ jsx(ArchivePanel, { ctx }),
									tool === "room" && /* @__PURE__ */ jsx(RoomPanel, { ctx }),
									tool === "schedules" && /* @__PURE__ */ jsx(SchedulesPanel, {
										ctx,
										lang,
										initialPrompt: panelPrompt,
										hints
									})
								]
							}),
							jobs.length > 0 && /* @__PURE__ */ jsx(JobsStrip, {
								t,
								jobs
							}),
							status?.signedIn && /* @__PURE__ */ jsx(DraftsSection, {
								t,
								studio,
								refreshKey: galleryKey + draftsKey,
								retryMs: mediaRetryMs
							}),
							/* @__PURE__ */ jsx(Gallery, {
								t,
								studio,
								refreshKey: galleryKey,
								signedIn: !!status?.signedIn,
								retryMs: mediaRetryMs
							})
						]
					})
				]
			})]
		})
	});
}
function SettingsPanel({ t, studio, status, lang, onStatus, onClose }) {
	const [baseUrl, setBaseUrl] = useState(status.baseUrl);
	const [apiKey, setApiKey] = useState("");
	const [apiSecret, setApiSecret] = useState("");
	const [user, setUser] = useState("");
	const [password, setPassword] = useState("");
	const [code, setCode] = useState("");
	const [twoFactor, setTwoFactor] = useState(status.twoFactorPending?.method ?? null);
	const [creating, setCreating] = useState(false);
	const [msg, setMsg] = useState(null);
	const [busy, setBusy] = useState(false);
	const run = async (f, ok) => {
		setBusy(true);
		setMsg(null);
		try {
			const s = await f();
			onStatus(s);
			setTwoFactor(s.twoFactor?.method ?? null);
			if (s.twoFactor) setMsg({
				tone: "ok",
				text: t("settings.twoFactorAsk", { method: s.twoFactor.method })
			});
			else if (ok) setMsg({
				tone: "ok",
				text: ok
			});
		} catch (e) {
			const err = toStudioError(e);
			setMsg({
				tone: "warn",
				text: errorText(t, err.code, err.message)
			});
		} finally {
			setBusy(false);
		}
	};
	return /* @__PURE__ */ jsxs("div", { children: [
		/* @__PURE__ */ jsxs("div", {
			style: {
				display: "flex",
				alignItems: "center",
				marginBottom: 10
			},
			children: [/* @__PURE__ */ jsx("h2", {
				id: "ps-settings-h",
				style: {
					margin: 0,
					fontSize: 18,
					flex: 1
				},
				children: t("header.settings")
			}), /* @__PURE__ */ jsx("button", {
				type: "button",
				className: "ps-btn",
				onClick: onClose,
				"aria-label": t("settings.close"),
				"data-testid": "settings-close",
				children: /* @__PURE__ */ jsx(X, {
					size: 16,
					"aria-hidden": true
				})
			})]
		}),
		msg && /* @__PURE__ */ jsx("div", {
			style: { marginBottom: 12 },
			children: /* @__PURE__ */ jsx(Notice, {
				tone: msg.tone,
				children: msg.text
			})
		}),
		/* @__PURE__ */ jsxs("div", {
			style: {
				display: "grid",
				gap: 20,
				gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))"
			},
			children: [/* @__PURE__ */ jsxs("div", { children: [
				/* @__PURE__ */ jsx("h3", {
					style: {
						marginTop: 0,
						fontSize: 15
					},
					children: t("settings.account")
				}),
				status.mode === "account" && !status.signedIn && /* @__PURE__ */ jsx("p", {
					style: {
						color: C.muted,
						marginTop: 0
					},
					children: t("settings.accountHint")
				}),
				status.signedIn ? /* @__PURE__ */ jsxs(Fragment, { children: [
					/* @__PURE__ */ jsx("p", { children: t("header.signedInAs", { name: status.username ?? "" }) }),
					/* @__PURE__ */ jsx("p", {
						style: {
							color: C.muted,
							fontSize: 13,
							margin: "0 0 8px"
						},
						children: t("portal.hint")
					}),
					/* @__PURE__ */ jsx("div", {
						style: { marginBottom: 12 },
						children: /* @__PURE__ */ jsx(BuyButtons, { where: "settings" })
					}),
					status.welcome && /* @__PURE__ */ jsx("div", {
						style: { marginBottom: 10 },
						"data-testid": "signup-welcome",
						children: /* @__PURE__ */ jsx(Notice, {
							tone: "ok",
							children: t("signup.welcome", { name: status.username ?? "" })
						})
					}),
					/* @__PURE__ */ jsxs("button", {
						type: "button",
						className: "ps-btn",
						disabled: busy,
						onClick: () => void run(() => studio.signOut(), t("settings.signedOut")),
						children: [
							/* @__PURE__ */ jsx(LogOut, {
								size: 16,
								"aria-hidden": true
							}),
							" ",
							t("settings.signOut")
						]
					})
				] }) : status.activationPending ? /* @__PURE__ */ jsx(ActivationForm, {
					t,
					studio,
					onStatus: (s) => {
						setCreating(false);
						onStatus(s);
					}
				}) : creating ? /* @__PURE__ */ jsx(SignUpForm, {
					t,
					studio,
					onStatus,
					onSignIn: () => setCreating(false)
				}) : twoFactor ? /* @__PURE__ */ jsxs("form", {
					onSubmit: (e) => {
						e.preventDefault();
						run(() => studio.twoFactor(code), t("settings.signedIn"));
					},
					children: [
						/* @__PURE__ */ jsx(Field, {
							label: t("settings.code"),
							hint: t("settings.twoFactorAsk", { method: twoFactor }),
							children: (id, h) => /* @__PURE__ */ jsx("input", {
								id,
								"aria-describedby": h,
								className: "ps-input",
								inputMode: "numeric",
								autoComplete: "one-time-code",
								value: code,
								onChange: (e) => setCode(e.target.value)
							})
						}),
						/* @__PURE__ */ jsx("button", {
							type: "submit",
							className: "ps-btn",
							disabled: busy || !code.trim(),
							children: t("settings.verify")
						}),
						/* @__PURE__ */ jsx("p", {
							style: {
								color: C.muted,
								fontSize: 13
							},
							children: t("settings.twoFactorFallback")
						})
					]
				}) : /* @__PURE__ */ jsxs("form", {
					onSubmit: (e) => {
						e.preventDefault();
						const pw = password;
						setPassword("");
						run(() => studio.signIn(user, pw), t("settings.signedIn"));
					},
					children: [
						/* @__PURE__ */ jsx(Field, {
							label: t("settings.user"),
							children: (id) => /* @__PURE__ */ jsx("input", {
								id,
								className: "ps-input",
								autoComplete: "username",
								value: user,
								onChange: (e) => setUser(e.target.value)
							})
						}),
						/* @__PURE__ */ jsx(Field, {
							label: t("settings.password"),
							hint: t("settings.passwordHint"),
							children: (id, h) => /* @__PURE__ */ jsx("input", {
								id,
								"aria-describedby": h,
								className: "ps-input",
								type: "password",
								autoComplete: "current-password",
								value: password,
								onChange: (e) => setPassword(e.target.value)
							})
						}),
						/* @__PURE__ */ jsx("button", {
							type: "submit",
							className: "ps-btn",
							disabled: busy || !status.configured || !user.trim() || !password,
							children: t("settings.signIn")
						}),
						!status.configured && /* @__PURE__ */ jsx("p", {
							style: {
								color: C.muted,
								fontSize: 13
							},
							children: t("setup.needKeys")
						}),
						/* @__PURE__ */ jsxs("p", {
							style: { marginBottom: 0 },
							children: [
								t("signup.noAccount"),
								" ",
								/* @__PURE__ */ jsx("button", {
									type: "button",
									className: "ps-link",
									"data-testid": "to-signup",
									disabled: !status.configured,
									onClick: () => {
										setMsg(null);
										setCreating(true);
									},
									children: t("signup.link")
								})
							]
						})
					]
				}),
				/* @__PURE__ */ jsx("div", {
					style: { marginTop: 16 },
					children: /* @__PURE__ */ jsx(Field, {
						label: t("settings.language"),
						children: (id) => /* @__PURE__ */ jsx("select", {
							id,
							className: "ps-input",
							value: lang,
							onChange: (e) => void run(() => studio.saveSettings({ language: e.target.value })),
							children: LANGS.map((l) => /* @__PURE__ */ jsx("option", {
								value: l,
								children: LANG_NAMES[l]
							}, l))
						})
					})
				}),
				/* @__PURE__ */ jsxs("div", {
					style: { marginTop: 16 },
					"data-testid": "settings-appearance",
					children: [
						/* @__PURE__ */ jsx("h3", {
							style: {
								margin: "0 0 8px",
								fontSize: 15
							},
							children: t("settings.appearance")
						}),
						/* @__PURE__ */ jsxs("label", {
							className: "ps-switch",
							children: [/* @__PURE__ */ jsx("input", {
								type: "checkbox",
								role: "switch",
								"data-testid": "halloween-switch",
								checked: status.halloween === true,
								disabled: busy,
								"aria-describedby": "ps-hw-hint",
								onChange: (e) => void run(() => studio.saveSettings({ halloween: e.target.checked }))
							}), /* @__PURE__ */ jsx("span", { children: t("settings.halloween") })]
						}),
						/* @__PURE__ */ jsx("p", {
							id: "ps-hw-hint",
							style: {
								color: C.muted,
								fontSize: 13,
								margin: "6px 0 0"
							},
							children: t("settings.halloweenHint")
						})
					]
				})
			] }), /* @__PURE__ */ jsxs("details", {
				open: status.mode === "key",
				"data-testid": "settings-advanced",
				children: [
					/* @__PURE__ */ jsx("summary", {
						style: {
							cursor: "pointer",
							color: C.yellow,
							fontWeight: 600
						},
						children: t("settings.advanced")
					}),
					/* @__PURE__ */ jsx("p", {
						style: {
							color: C.muted,
							fontSize: 13
						},
						children: t("settings.advancedHint")
					}),
					status.mode === "key" && /* @__PURE__ */ jsx("button", {
						type: "button",
						className: "ps-btn",
						disabled: busy,
						style: { marginBottom: 12 },
						onClick: () => void run(async () => {
							const s = await studio.saveSettings({ useAccount: true });
							setBaseUrl(s.baseUrl);
							return s;
						}, t("settings.saved")),
						children: t("settings.useAccount")
					}),
					/* @__PURE__ */ jsxs("form", {
						onSubmit: (e) => {
							e.preventDefault();
							run(async () => {
								const s = await studio.saveSettings({
									baseUrl,
									apiKey,
									apiSecret
								});
								setApiKey("");
								setApiSecret("");
								return s;
							}, t("settings.saved"));
						},
						children: [
							/* @__PURE__ */ jsx("h3", {
								style: {
									marginTop: 0,
									fontSize: 15
								},
								children: t("settings.keys")
							}),
							/* @__PURE__ */ jsx(Field, {
								label: t("settings.baseUrl"),
								children: (id) => /* @__PURE__ */ jsx("input", {
									id,
									className: "ps-input",
									value: baseUrl,
									onChange: (e) => setBaseUrl(e.target.value),
									autoComplete: "off",
									spellCheck: false
								})
							}),
							/* @__PURE__ */ jsx(Field, {
								label: t("settings.apiKey"),
								hint: status.configured ? t("settings.keySaved") : t("settings.keyHint"),
								children: (id, h) => /* @__PURE__ */ jsx("input", {
									id,
									"aria-describedby": h,
									className: "ps-input",
									type: "password",
									autoComplete: "off",
									value: apiKey,
									onChange: (e) => setApiKey(e.target.value)
								})
							}),
							/* @__PURE__ */ jsx(Field, {
								label: t("settings.apiSecret"),
								hint: status.configured ? t("settings.keySaved") : void 0,
								children: (id, h) => /* @__PURE__ */ jsx("input", {
									id,
									"aria-describedby": h,
									className: "ps-input",
									type: "password",
									autoComplete: "off",
									value: apiSecret,
									onChange: (e) => setApiSecret(e.target.value)
								})
							}),
							/* @__PURE__ */ jsxs("div", {
								style: {
									display: "flex",
									gap: 8,
									flexWrap: "wrap"
								},
								children: [/* @__PURE__ */ jsx("button", {
									type: "submit",
									className: "ps-btn",
									disabled: busy,
									children: t("settings.save")
								}), status.configured && /* @__PURE__ */ jsx("button", {
									type: "button",
									className: "ps-btn",
									disabled: busy,
									onClick: () => void run(() => studio.forgetKeys(), t("settings.forgot")),
									children: t("settings.forget")
								})]
							})
						]
					})
				]
			})]
		})
	] });
}
function jobLabel(t, j) {
	const tool = {
		restore: "tool.restore",
		batch_restore: "tool.batch",
		video: "tool.video",
		telenovela: "tool.telenovela",
		skill: "tool.skills",
		tn_write: "job.tnWrite",
		tn_describe: "job.tnDescribe"
	}[j.tool];
	return tool ? t(tool) : j.tool;
}
function JobsStrip({ t, jobs }) {
	const hw = useHalloween();
	return /* @__PURE__ */ jsxs("section", {
		"aria-labelledby": "ps-jobs-h",
		style: section(),
		"data-testid": "jobs",
		children: [/* @__PURE__ */ jsxs("h2", {
			id: "ps-jobs-h",
			style: {
				margin: "0 0 10px",
				fontSize: hw ? 20 : 16
			},
			children: [
				hw && /* @__PURE__ */ jsx(SkullIcon, {
					size: 22,
					className: "ps-h-ico",
					"aria-hidden": true
				}),
				hw ? t("jobs.titleHw") : t("jobs.title"),
				hw && /* @__PURE__ */ jsx("span", {
					className: "ps-flourish",
					"aria-hidden": true
				})
			]
		}), /* @__PURE__ */ jsx("ul", {
			style: {
				listStyle: "none",
				margin: 0,
				padding: 0,
				display: "grid",
				gap: 8
			},
			"aria-live": "polite",
			children: jobs.map((j) => {
				const stateKey = `state.${j.state}`;
				return /* @__PURE__ */ jsxs("li", {
					className: "ps-job-row",
					style: {
						background: C.panel2,
						borderRadius: 10,
						padding: "8px 12px",
						display: "grid",
						gap: 4
					},
					children: [
						/* @__PURE__ */ jsxs("div", {
							style: {
								display: "flex",
								gap: 10,
								flexWrap: "wrap",
								alignItems: "center"
							},
							children: [
								hw && /* @__PURE__ */ jsx("span", {
									className: "ps-job-thumb",
									"aria-hidden": true,
									children: /* @__PURE__ */ jsx(PictureIcon, { size: 18 })
								}),
								/* @__PURE__ */ jsx("strong", { children: jobLabel(t, j) }),
								/* @__PURE__ */ jsx("span", {
									style: { color: j.state === "done" ? C.ok : j.active ? C.yellow : C.muted },
									children: j.active ? /* @__PURE__ */ jsx(Spinner, { label: t(stateKey) }) : t(stateKey)
								}),
								j.price && /* @__PURE__ */ jsxs("span", {
									style: { color: C.muted },
									children: [t("price.credits", { price: credits(j.price.credits) }), j.price.count && j.price.count > 1 ? ` × ${j.price.count}` : ""]
								}),
								j.owner === "mcp" && /* @__PURE__ */ jsxs("span", {
									style: { color: C.muted },
									children: ["· ", t("jobs.byAgent")]
								})
							]
						}),
						j.batch && /* @__PURE__ */ jsxs("div", {
							style: { color: C.muted },
							children: [t("jobs.batch", {
								done: j.batch.done,
								failed: j.batch.failed,
								total: j.batch.total
							}), j.batch.items.filter((i) => i.error).map((i) => /* @__PURE__ */ jsxs("div", { children: [
								"· ",
								i.name,
								": ",
								/* @__PURE__ */ jsx(ErrorText, {
									t,
									code: i.error.code,
									message: i.error.message
								})
							] }, i.photoId))]
						}),
						j.error && !j.batch && /* @__PURE__ */ jsx("div", {
							style: { color: C.text },
							children: /* @__PURE__ */ jsx(ErrorText, {
								t,
								code: j.error.code,
								message: j.error.message
							})
						})
					]
				}, j.id);
			})
		})]
	});
}
// src/index.tsx
/**
* Bundle entry (`ui.entry` = dist/index.mjs): the Kiro Crew AppHost lazy-imports this
* module and renders its default export as the app's page.
*/
function hostLang() {
	try {
		const l = activeLocale().slice(0, 2).toLowerCase();
		return l === "fr" || l === "ht" ? l : "en";
	} catch {
		return "en";
	}
}
function PetihtStudio() {
	const api = useAppApi();
	const studio = useMemo(() => studioApi(api), [api]);
	return /* @__PURE__ */ jsx(StudioPage, {
		studio,
		initialLang: hostLang()
	});
}
export { PetihtStudio as default };
