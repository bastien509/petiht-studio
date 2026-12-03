import { activeLocale, useAppApi } from "@kirocrew/app-sdk";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { AlertTriangle, Brush, CheckCircle2, Clapperboard, Copy, Download, Film, FolderOpen, Image, ImagePlus, Loader2, LogOut, Play, Plus, RotateCw, Save, Settings, Sparkles, Trash2, Wand2, X } from "lucide-react";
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
		credits: () => get("/credits"),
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
		skills: () => get("/skills"),
		tnConfig: () => get("/telenovela/config"),
		tnSeries: () => get("/telenovela/series"),
		tnSeriesGet: (id) => post("/telenovela/series-get", { id }),
		tnSeriesSave: (title, setting) => post("/telenovela/series-save", {
			title,
			setting
		}),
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
	"app.subtitle": "Petiht's creative tools, with your Petiht account and credits",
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
	"err.NOT_ENOUGH_CREDITS": "Not enough Petiht credits for this. Top up in the Petiht app, then try again.",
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
	"preview.fetching": "Getting it from Petiht…"
};
var fr_default = {
	"app.title": "Petiht Studio",
	"app.subtitle": "Les outils créatifs de Petiht, avec votre compte et vos crédits Petiht",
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
	"err.NOT_ENOUGH_CREDITS": "Pas assez de crédits Petiht pour cela. Rechargez dans l'application Petiht, puis réessayez.",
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
	"preview.fetching": "Récupération depuis Petiht…"
};
var ht_default = {
	"app.title": "Petiht Studio",
	"app.subtitle": "Zouti kreyatif Petiht yo, ak kont Petiht ou ak kredi ou",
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
	"err.NOT_ENOUGH_CREDITS": "Ou pa gen ase kredi Petiht pou sa. Mete kredi nan aplikasyon Petiht la, epi eseye ankò.",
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
	"preview.fetching": "N ap chèche l sou Petiht…"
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
var C = {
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
	ok: "#8FE3A1"
};
/** Our own class names, so hover and focus states work without the dashboard's CSS. */
var STYLE_SHEET = `
.ps-root, .ps-root * { box-sizing: border-box; }
.ps-root { color: ${C.text}; background: ${C.page}; font: 14px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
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
.ps-sr { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
@media (prefers-reduced-motion: reduce) { .ps-tile .ps-actions { transition: none; } }
`;
// src/ui.tsx
/** Small shared pieces: fields, drop zone, prompt box, choice cards, price card, notices. */
var SECTION = {
	background: C.panel,
	border: `1px solid ${C.border}`,
	borderRadius: 14,
	padding: 18
};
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
				children: [urls.get(one) && /* @__PURE__ */ jsx("img", {
					src: urls.get(one),
					alt: t("drop.previewOf", { name: one.name }),
					className: "ps-thumb",
					style: {
						width: 160,
						height: 120
					},
					"data-testid": "drop-thumb"
				}), /* @__PURE__ */ jsxs("div", {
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
						gridTemplateColumns: "repeat(auto-fill, minmax(76px, 1fr))"
					},
					children: files.map((f, i) => /* @__PURE__ */ jsxs("li", {
						style: { position: "relative" },
						"data-testid": "drop-cell",
						title: `${f.name} · ${fileSize(f.size)}`,
						children: [urls.get(f) && /* @__PURE__ */ jsx("img", {
							src: urls.get(f),
							alt: f.name,
							className: "ps-thumb",
							style: {
								width: "100%",
								aspectRatio: "1 / 1"
							}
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
	const [items, setItems] = useState(null);
	const [remoteError, setRemoteError] = useState(null);
	const [msg, setMsg] = useState(null);
	const [open, setOpen] = useState(null);
	const tRef = useRef(t);
	tRef.current = t;
	const load = useCallback(async () => {
		try {
			const d = await studio.creations(filter);
			setItems(d.items);
			setRemoteError(d.remoteError);
		} catch (e) {
			const err = toStudioError(e);
			setMsg(errorText(tRef.current, err.code, err.message));
			setItems([]);
		}
	}, [studio, filter]);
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
	const filterKeys = {
		all: "filter.all",
		photos: "filter.photos",
		videos: "filter.videos",
		episodes: "filter.episodes"
	};
	return /* @__PURE__ */ jsxs("section", {
		"aria-labelledby": "ps-gallery-h",
		style: SECTION,
		"data-testid": "gallery",
		children: [
			/* @__PURE__ */ jsxs("div", {
				style: {
					display: "flex",
					flexWrap: "wrap",
					gap: 10,
					alignItems: "center",
					marginBottom: 12
				},
				children: [/* @__PURE__ */ jsx("h2", {
					id: "ps-gallery-h",
					style: {
						margin: 0,
						fontSize: 18,
						flex: "1 1 auto"
					},
					children: t("gallery.title")
				}), /* @__PURE__ */ jsx("div", {
					role: "radiogroup",
					"aria-label": t("gallery.filter"),
					style: {
						display: "flex",
						gap: 6,
						flexWrap: "wrap"
					},
					children: FILTERS.map((f) => /* @__PURE__ */ jsx("button", {
						type: "button",
						role: "radio",
						"aria-checked": filter === f,
						className: "ps-chip",
						onClick: () => setFilter(f),
						children: t(filterKeys[f])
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
			items === null ? /* @__PURE__ */ jsx(Spinner, { label: t("loading") }) : items.length === 0 ? /* @__PURE__ */ jsxs("div", {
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
					gap: 12,
					gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))"
				},
				children: items.map((it) => /* @__PURE__ */ jsx(Tile, {
					t,
					studio,
					item: it,
					act,
					onOpen: (from) => setOpen({
						item: it,
						from
					}),
					retryMs
				}, it.id))
			}),
			open && /* @__PURE__ */ jsx(Preview, {
				t,
				studio,
				item: open.item,
				retryMs,
				onFolder: () => void act(() => studio.openFolder(open.item.hasLocal ? open.item.id : void 0)),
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
	const media = {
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
			display: "grid",
			placeItems: isVideo ? "end center" : "center",
			color: C.muted,
			textAlign: "center",
			padding: isVideo ? "0 10px 22%" : 10
		},
		children: /* @__PURE__ */ jsxs("div", { children: [!isVideo && /* @__PURE__ */ jsx(Image, {
			size: 28,
			color: C.yellow,
			"aria-hidden": true
		}), /* @__PURE__ */ jsx("div", {
			style: { fontSize: 13 },
			children: thumb.state === "none" ? t("gallery.noPoster") : t("gallery.previewError")
		})] })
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
		children: [
			/* @__PURE__ */ jsxs("div", {
				style: { position: "relative" },
				children: [/* @__PURE__ */ jsxs("button", {
					type: "button",
					className: "ps-tile-media",
					"aria-label": isVideo ? t("gallery.playOf", { title: name }) : t("gallery.openOf", { title: name }),
					onClick: (e) => onOpen(e.currentTarget),
					style: {
						position: "relative",
						display: "block",
						width: "100%",
						aspectRatio: "1 / 1",
						padding: 0,
						border: "none",
						background: C.page,
						cursor: "zoom-in",
						overflow: "hidden"
					},
					children: [picture, isVideo && /* @__PURE__ */ jsx("span", {
						"data-testid": "play-mark",
						"aria-hidden": true,
						style: {
							position: "absolute",
							left: "50%",
							top: "50%",
							transform: "translate(-50%, -50%)",
							width: 48,
							height: 48,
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
					})]
				}), /* @__PURE__ */ jsxs("div", {
					className: "ps-actions",
					style: {
						position: "absolute",
						left: 0,
						right: 0,
						bottom: 0,
						display: "flex",
						gap: 6,
						justifyContent: "flex-end",
						padding: "22px 8px 8px",
						background: "linear-gradient(to top, rgba(15,18,22,.92), rgba(15,18,22,0))"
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
							title: t("act.folder"),
							onClick: () => void act(() => studio.openFolder(item.hasLocal ? item.id : void 0)),
							"aria-label": t("act.folder"),
							children: /* @__PURE__ */ jsx(FolderOpen, {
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
				})]
			}),
			thumb.state === "error" && /* @__PURE__ */ jsx("div", {
				style: { padding: "6px 10px 0" },
				children: /* @__PURE__ */ jsxs("button", {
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
				})
			}),
			/* @__PURE__ */ jsxs("div", {
				style: { padding: "8px 10px 10px" },
				children: [
					/* @__PURE__ */ jsx("div", {
						style: {
							fontWeight: 600,
							overflow: "hidden",
							textOverflow: "ellipsis",
							whiteSpace: "nowrap"
						},
						title: item.title,
						children: name
					}),
					/* @__PURE__ */ jsxs("div", {
						style: {
							color: C.muted,
							fontSize: 12
						},
						children: [
							t(kindKey(item)),
							" · ",
							item.createdAt.slice(0, 10),
							" · ",
							item.origin === "petiht" ? t("gallery.petiht") : item.source === "mcp" ? t("gallery.byAgent") : t("gallery.local")
						]
					}),
					confirmDelete && /* @__PURE__ */ jsxs("div", {
						role: "group",
						"aria-label": t("act.deleteAsk"),
						style: {
							display: "flex",
							gap: 6,
							alignItems: "center",
							flexWrap: "wrap",
							marginTop: 6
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
					})
				]
			})
		]
	});
}
/** The large preview: the full photo, or the video playing (R15). */
function Preview({ t, studio, item, onClose, onFolder, retryMs }) {
	const full = useMedia(studio, item.id, "full", true, retryMs);
	const closeRef = useRef(null);
	const isVideo = item.kind !== "photo";
	const name = item.title || t(kindKey(item));
	useEffect(() => {
		closeRef.current?.focus();
		const onKey = (e) => {
			if (e.key === "Escape") {
				e.preventDefault();
				onClose();
			} else if (e.key === "Tab") {
				const dlg = document.querySelector("[data-testid=\"preview\"]");
				const els = dlg ? [...dlg.querySelectorAll("button:not([disabled]), video, [tabindex]:not([tabindex=\"-1\"])")] : [];
				if (els.length === 0) return;
				const first = els[0], last = els[els.length - 1];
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
	}, [onClose]);
	const box = {
		maxWidth: "100%",
		maxHeight: "calc(100vh - 220px)",
		display: "block",
		margin: "0 auto",
		borderRadius: 10,
		background: "#000"
	};
	return /* @__PURE__ */ jsx("div", {
		"data-testid": "preview-backdrop",
		onMouseDown: (e) => e.target === e.currentTarget && onClose(),
		style: {
			position: "fixed",
			inset: 0,
			zIndex: 50,
			background: "rgba(6,8,10,.82)",
			display: "grid",
			placeItems: "center",
			padding: 24
		},
		children: /* @__PURE__ */ jsxs("div", {
			role: "dialog",
			"aria-modal": "true",
			"aria-labelledby": "ps-preview-h",
			"data-testid": "preview",
			style: {
				...SECTION,
				width: "min(1100px, 100%)",
				maxHeight: "100%",
				overflow: "auto"
			},
			children: [
				/* @__PURE__ */ jsxs("div", {
					style: {
						display: "flex",
						alignItems: "center",
						gap: 10,
						marginBottom: 12
					},
					children: [
						/* @__PURE__ */ jsx("h2", {
							id: "ps-preview-h",
							style: {
								margin: 0,
								fontSize: 17,
								flex: 1,
								overflow: "hidden",
								textOverflow: "ellipsis",
								whiteSpace: "nowrap"
							},
							children: name
						}),
						/* @__PURE__ */ jsxs("button", {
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
								t("act.download")
							]
						}),
						/* @__PURE__ */ jsxs("button", {
							type: "button",
							className: "ps-btn",
							onClick: onFolder,
							children: [
								/* @__PURE__ */ jsx(FolderOpen, {
									size: 16,
									color: C.yellow,
									"aria-hidden": true
								}),
								" ",
								t("act.folder")
							]
						}),
						/* @__PURE__ */ jsxs("button", {
							ref: closeRef,
							type: "button",
							className: "ps-btn",
							onClick: onClose,
							"aria-label": t("preview.close"),
							children: [
								/* @__PURE__ */ jsx(X, {
									size: 16,
									"aria-hidden": true
								}),
								" ",
								t("preview.closeShort")
							]
						})
					]
				}),
				full.state === "ready" && full.url ? isVideo ? /* @__PURE__ */ jsx("video", {
					src: full.url,
					controls: true,
					autoPlay: true,
					playsInline: true,
					style: box,
					"aria-label": name,
					"data-testid": "preview-video"
				}) : /* @__PURE__ */ jsx("img", {
					src: full.url,
					alt: name,
					style: {
						...box,
						objectFit: "contain"
					},
					"data-testid": "preview-img"
				}) : full.state === "error" || full.state === "none" ? /* @__PURE__ */ jsxs(Notice, {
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
				}) : /* @__PURE__ */ jsx("div", {
					style: {
						padding: 40,
						textAlign: "center"
					},
					children: /* @__PURE__ */ jsx(Spinner, { label: item.origin === "petiht" ? t("preview.fetching") : t("loading") })
				}),
				item.prompt && /* @__PURE__ */ jsx("p", {
					style: {
						color: C.muted,
						marginBottom: 0
					},
					children: item.prompt
				})
			]
		})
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
			setError(errorText(t, err.code, err.message));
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
			setError(errorText(t, err.code, err.message));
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
function VideoPanel({ ctx, initialPrompt, hints }) {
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
function TelenovelaPanel({ ctx, initialPrompt }) {
	const { t, studio } = ctx;
	const [series, setSeries] = useState([]);
	const [sid, setSid] = useState(null);
	const [detail, setDetail] = useState(null);
	const [error, setError] = useState(null);
	const [title, setTitle] = useState("");
	const [setting, setSetting] = useState("");
	const [episode, setEpisode] = useState(null);
	const [idea, setIdea] = useState(initialPrompt);
	const [duration, setDuration] = useState(10);
	const [aspect, setAspect] = useState("9:16");
	const [resolution, setResolution] = useState("720p");
	const [busy, setBusy] = useState(null);
	const [cFiles, setCFiles] = useState([]);
	const [cName, setCName] = useState("");
	const [cDesc, setCDesc] = useState("");
	const [cVoice, setCVoice] = useState("");
	const [cPers, setCPers] = useState("");
	const [cPhotoUrl, setCPhotoUrl] = useState("");
	const fail = (e) => {
		const err = toStudioError(e);
		setError(errorText(t, err.code, err.message));
	};
	const loadList = useCallback(async () => {
		if (!ctx.signedIn) return;
		try {
			const { series } = await studio.tnSeries();
			setSeries(series);
			setSid((cur) => cur ?? series[0]?.id ?? null);
		} catch (e) {
			fail(e);
		}
	}, [ctx.signedIn, studio]);
	const loadSeries = useCallback(async () => {
		if (!sid) return setDetail(null);
		try {
			const d = await studio.tnSeriesGet(sid);
			setDetail({
				characters: d.characters,
				episodes: d.episodes
			});
			const open = [...d.episodes].reverse().find((e) => [
				"draft",
				"written",
				"failed"
			].includes(e.status));
			setEpisode(open ?? null);
			if (open?.idea) setIdea(open.idea);
		} catch (e) {
			fail(e);
		}
	}, [sid, studio]);
	useEffect(() => void loadList(), [loadList]);
	useEffect(() => void loadSeries(), [loadSeries]);
	const run = async (label, f) => {
		setBusy(label);
		setError(null);
		try {
			await f();
		} catch (e) {
			fail(e);
		} finally {
			setBusy(null);
		}
	};
	const tags = detail?.characters.map((c) => c.tag).join(" ") ?? "";
	if (!ctx.signedIn) return /* @__PURE__ */ jsx(Notice, {
		tone: "warn",
		children: t("err.NOT_SIGNED_IN")
	});
	return /* @__PURE__ */ jsxs("div", {
		style: {
			display: "grid",
			gap: 16
		},
		children: [
			/* @__PURE__ */ jsx("p", {
				style: {
					color: C.muted,
					margin: 0
				},
				children: t("tn.intro")
			}),
			error && /* @__PURE__ */ jsx(Notice, {
				tone: "warn",
				children: error
			}),
			/* @__PURE__ */ jsxs("div", { children: [/* @__PURE__ */ jsx(Field, {
				label: t("tn.series"),
				children: (id) => /* @__PURE__ */ jsxs("select", {
					id,
					className: "ps-input",
					value: sid ?? "",
					onChange: (e) => setSid(Number(e.target.value) || null),
					children: [series.length === 0 && /* @__PURE__ */ jsx("option", {
						value: "",
						children: t("tn.noSeries")
					}), series.map((s) => /* @__PURE__ */ jsx("option", {
						value: s.id,
						children: s.title
					}, s.id))]
				})
			}), /* @__PURE__ */ jsxs("details", { children: [/* @__PURE__ */ jsx("summary", {
				style: {
					cursor: "pointer",
					color: C.yellow
				},
				children: t("tn.newSeries")
			}), /* @__PURE__ */ jsxs("div", {
				style: { marginTop: 10 },
				children: [
					/* @__PURE__ */ jsx(Field, {
						label: t("tn.title"),
						children: (id) => /* @__PURE__ */ jsx("input", {
							id,
							className: "ps-input",
							value: title,
							maxLength: 120,
							onChange: (e) => setTitle(e.target.value)
						})
					}),
					/* @__PURE__ */ jsx(Field, {
						label: t("tn.setting"),
						children: (id) => /* @__PURE__ */ jsx("input", {
							id,
							className: "ps-input",
							value: setting,
							maxLength: 600,
							onChange: (e) => setSetting(e.target.value)
						})
					}),
					/* @__PURE__ */ jsxs("button", {
						type: "button",
						className: "ps-btn",
						disabled: !title.trim() || !!busy,
						onClick: () => void run("series", async () => {
							const { series: s } = await studio.tnSeriesSave(title, setting);
							setTitle("");
							setSetting("");
							await loadList();
							setSid(s.id);
						}),
						children: [
							/* @__PURE__ */ jsx(Plus, {
								size: 16,
								"aria-hidden": true
							}),
							" ",
							t("tn.createSeries")
						]
					})
				]
			})] })] }),
			sid && detail && /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsxs("div", { children: [
				/* @__PURE__ */ jsx("h3", {
					style: {
						margin: "0 0 8px",
						fontSize: 15
					},
					children: t("tn.cast")
				}),
				detail.characters.length === 0 ? /* @__PURE__ */ jsx("p", {
					style: { color: C.muted },
					children: t("tn.noCast")
				}) : /* @__PURE__ */ jsx("ul", {
					style: {
						margin: 0,
						paddingLeft: 18
					},
					children: detail.characters.map((c) => /* @__PURE__ */ jsxs("li", { children: [
						/* @__PURE__ */ jsx("strong", {
							style: { color: C.yellow },
							children: c.tag
						}),
						" · ",
						c.name,
						" · ",
						/* @__PURE__ */ jsx("span", {
							style: { color: C.muted },
							children: c.description
						})
					] }, c.id))
				}),
				/* @__PURE__ */ jsxs("details", {
					style: { marginTop: 8 },
					children: [/* @__PURE__ */ jsx("summary", {
						style: {
							cursor: "pointer",
							color: C.yellow
						},
						children: t("tn.addCharacter")
					}), /* @__PURE__ */ jsxs("div", {
						style: { marginTop: 10 },
						children: [
							/* @__PURE__ */ jsx(DropZone, {
								t,
								label: t("tn.characterPhoto"),
								files: cFiles,
								onFiles: setCFiles
							}),
							/* @__PURE__ */ jsx("button", {
								type: "button",
								className: "ps-btn",
								disabled: !cFiles[0] || !!busy,
								onClick: () => void run("describe", async () => {
									const p = await studio.addPhoto(cFiles[0]);
									const { job } = await studio.startJob("tn_describe", {
										seriesId: sid,
										photoId: p.photoId
									}, null);
									const done = await waitJob(studio, job.id);
									if (done.state !== "done") throw toStudioError({ body: JSON.stringify({
										code: done.error?.code,
										error: done.error?.message
									}) });
									setCPhotoUrl(String(done.result?.photoUrl ?? ""));
									setCDesc(String(done.result?.description ?? ""));
								}),
								children: busy === "describe" ? /* @__PURE__ */ jsx(Spinner, { label: t("tn.describing") }) : /* @__PURE__ */ jsxs(Fragment, { children: [
									/* @__PURE__ */ jsx(Wand2, {
										size: 16,
										color: C.yellow,
										"aria-hidden": true
									}),
									" ",
									t("tn.describe")
								] })
							}),
							/* @__PURE__ */ jsx("div", { style: { height: 10 } }),
							/* @__PURE__ */ jsx(Field, {
								label: t("tn.name"),
								hint: t("tn.nameHint"),
								children: (id, h) => /* @__PURE__ */ jsx("input", {
									id,
									"aria-describedby": h,
									className: "ps-input",
									value: cName,
									maxLength: 40,
									onChange: (e) => setCName(e.target.value)
								})
							}),
							/* @__PURE__ */ jsx(Field, {
								label: t("tn.description"),
								children: (id) => /* @__PURE__ */ jsx("textarea", {
									id,
									className: "ps-input",
									rows: 2,
									value: cDesc,
									maxLength: 600,
									onChange: (e) => setCDesc(e.target.value)
								})
							}),
							/* @__PURE__ */ jsx(Field, {
								label: t("tn.voice"),
								children: (id) => /* @__PURE__ */ jsx("input", {
									id,
									className: "ps-input",
									value: cVoice,
									maxLength: 160,
									onChange: (e) => setCVoice(e.target.value)
								})
							}),
							/* @__PURE__ */ jsx(Field, {
								label: t("tn.personality"),
								children: (id) => /* @__PURE__ */ jsx("input", {
									id,
									className: "ps-input",
									value: cPers,
									maxLength: 300,
									onChange: (e) => setCPers(e.target.value)
								})
							}),
							/* @__PURE__ */ jsxs("button", {
								type: "button",
								className: "ps-btn",
								disabled: !cPhotoUrl || !cName.trim() || !cDesc.trim() || !!busy,
								onClick: () => void run("char", async () => {
									await studio.tnCharacterSave({
										seriesId: sid,
										name: cName,
										photoUrl: cPhotoUrl,
										description: cDesc,
										voice: cVoice,
										personality: cPers
									});
									setCFiles([]);
									setCName("");
									setCDesc("");
									setCVoice("");
									setCPers("");
									setCPhotoUrl("");
									await loadSeries();
								}),
								children: [
									/* @__PURE__ */ jsx(Save, {
										size: 16,
										"aria-hidden": true
									}),
									" ",
									t("tn.saveCharacter")
								]
							})
						]
					})]
				})
			] }), /* @__PURE__ */ jsxs("div", { children: [/* @__PURE__ */ jsx("h3", {
				style: {
					margin: "0 0 8px",
					fontSize: 15
				},
				children: episode ? t("tn.episodeN", { n: episode.number }) : t("tn.episodes", { n: detail.episodes.length })
			}), !episode ? /* @__PURE__ */ jsxs("button", {
				type: "button",
				className: "ps-btn",
				disabled: !!busy || detail.characters.length === 0,
				onClick: () => void run("new", async () => setEpisode((await studio.tnEpisodeNew(sid)).episode)),
				children: [
					/* @__PURE__ */ jsx(Plus, {
						size: 16,
						"aria-hidden": true
					}),
					" ",
					t("tn.newEpisode")
				]
			}) : /* @__PURE__ */ jsxs(Fragment, { children: [
				/* @__PURE__ */ jsx(PromptBox, {
					label: t("tn.idea"),
					value: idea,
					onChange: setIdea,
					over: idea.length > 600,
					counter: t("counter.chars", {
						n: idea.length,
						max: 600
					}),
					placeholder: t("tn.ideaHint", { tags: tags || "@Name" })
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
							episodeId: episode.id,
							idea,
							duration
						}, null);
						const done = await waitJob(studio, job.id);
						if (done.state !== "done") throw toStudioError({ body: JSON.stringify({
							code: done.error?.code,
							error: done.error?.message
						}) });
						setEpisode(done.result?.episode);
					}),
					children: busy === "write" ? /* @__PURE__ */ jsx(Spinner, { label: t("tn.writing") }) : /* @__PURE__ */ jsxs(Fragment, { children: [
						/* @__PURE__ */ jsx(Wand2, {
							size: 16,
							color: C.yellow,
							"aria-hidden": true
						}),
						" ",
						t("tn.write")
					] })
				}),
				episode.scene && /* @__PURE__ */ jsxs("div", {
					style: { marginTop: 12 },
					children: [
						/* @__PURE__ */ jsx(Field, {
							label: t("tn.scene"),
							children: (id) => /* @__PURE__ */ jsx("textarea", {
								id,
								className: "ps-input",
								rows: 3,
								value: episode.scene,
								maxLength: 1200,
								onChange: (e) => setEpisode({
									...episode,
									scene: e.target.value
								})
							})
						}),
						episode.lines.length > 0 && /* @__PURE__ */ jsx("ul", {
							style: {
								margin: "0 0 12px",
								paddingLeft: 18
							},
							"aria-label": t("tn.lines"),
							children: episode.lines.map((l, i) => /* @__PURE__ */ jsxs("li", { children: [
								/* @__PURE__ */ jsx("strong", {
									style: { color: C.yellow },
									children: l.tag
								}),
								" ",
								l.line
							] }, i))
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
									setEpisode(null);
								}
							},
							tool: "telenovela",
							priceTool: "telenovela",
							options: {
								duration,
								resolution
							},
							blocked: null,
							buildSpec: async () => ({
								episodeId: episode.id,
								scene: episode.scene,
								lines: episode.lines,
								duration,
								resolution,
								aspect,
								title: episode.title
							})
						})
					]
				})
			] })] })] })
		]
	});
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
			setError(errorText(t, err.code, err.message));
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
				text: errorText(t, err.code, err.message)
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
	minHeight: 0,
	background: C.page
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
	padding: "0 24px 32px"
};
var TOOLS = [
	{
		id: "restore",
		icon: Wand2,
		key: "tool.restore"
	},
	{
		id: "video",
		icon: Film,
		key: "tool.video"
	},
	{
		id: "telenovela",
		icon: Clapperboard,
		key: "tool.telenovela"
	},
	{
		id: "skills",
		icon: Sparkles,
		key: "tool.skills"
	},
	{
		id: "brandkit",
		icon: Brush,
		key: "tool.brandkit"
	}
];
function StudioPage({ studio, initialLang = "en", initialTool = null, pollMs = 2e3, mediaRetryMs }) {
	const [lang, setLang] = useState(initialLang);
	const t = useMemo(() => translator(lang), [lang]);
	const [status, setStatus] = useState(null);
	const [balance, setBalance] = useState(null);
	const [backendDown, setBackendDown] = useState(false);
	const [settingsOpen, setSettingsOpen] = useState(false);
	const [text, setText] = useState("");
	const [route, setRoute] = useState(null);
	const [tool, setTool] = useState(initialTool);
	const [panelPrompt, setPanelPrompt] = useState("");
	const [hints, setHints] = useState({});
	const [jobs, setJobs] = useState([]);
	const [brandSuffix, setBrandSuffix] = useState("");
	const [galleryKey, setGalleryKey] = useState(0);
	const [pickHint, setPickHint] = useState(false);
	const panelRef = useRef(null);
	const settingsRef = useRef(null);
	const chipRefs = useRef([]);
	const refreshStatus = useCallback(async () => {
		try {
			const s = await studio.status();
			setStatus(s);
			setLang(s.language);
			setBackendDown(false);
			if (s.signedIn) studio.credits().then((c) => setBalance(c.videoCredits)).catch(() => setBalance(null));
			else setBalance(null);
		} catch {
			setBackendDown(true);
		}
	}, [studio]);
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
	const picked = route?.tool ? t(TOOLS.find((x) => x.id === route.tool).key) : null;
	return /* @__PURE__ */ jsxs("div", {
		lang,
		className: "ps-root",
		style: PAGE_STYLE,
		children: [
			/* @__PURE__ */ jsx("style", { children: STYLE_SHEET }),
			/* @__PURE__ */ jsxs("header", {
				style: {
					display: "flex",
					flexWrap: "wrap",
					alignItems: "center",
					gap: 12,
					padding: "14px 24px 12px"
				},
				children: [
					/* @__PURE__ */ jsxs("div", {
						style: {
							flex: "1 1 auto",
							minWidth: 0
						},
						children: [/* @__PURE__ */ jsx("h1", {
							style: {
								margin: 0,
								fontSize: 22,
								fontWeight: 800
							},
							children: t("app.title")
						}), /* @__PURE__ */ jsx("div", {
							style: {
								color: C.muted,
								fontSize: 13
							},
							children: t("app.subtitle")
						})]
					}),
					status?.signedIn && /* @__PURE__ */ jsx("span", {
						"data-testid": "credits-badge",
						"aria-label": t("header.creditsLabel", { n: balance == null ? "…" : credits(balance) }),
						style: {
							background: C.yellow,
							color: C.onYellow,
							borderRadius: 999,
							padding: "6px 12px",
							fontWeight: 800
						},
						children: t("header.credits", { n: balance == null ? "…" : credits(balance) })
					}),
					status?.signedIn && status.username && /* @__PURE__ */ jsxs("span", {
						style: { color: C.text },
						"aria-label": t("header.signedInAs", { name: status.username }),
						children: ["@", status.username]
					}),
					/* @__PURE__ */ jsxs("button", {
						type: "button",
						className: "ps-btn",
						"aria-expanded": settingsOpen,
						"aria-controls": "ps-settings",
						onClick: () => {
							setSettingsOpen((o) => !o);
							setTimeout(() => settingsRef.current?.focus(), 0);
						},
						children: [
							/* @__PURE__ */ jsx(Settings, {
								size: 16,
								color: C.yellow,
								"aria-hidden": true
							}),
							" ",
							t("header.settings")
						]
					})
				]
			}),
			/* @__PURE__ */ jsxs("div", {
				"data-testid": "ps-scroll",
				style: SCROLL_STYLE,
				children: [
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
					status && status.configured && !status.signedIn && !settingsOpen && /* @__PURE__ */ jsxs(Notice, {
						tone: "warn",
						children: [
							t("err.NOT_SIGNED_IN"),
							" ",
							/* @__PURE__ */ jsx("button", {
								type: "button",
								className: "ps-link",
								onClick: () => setSettingsOpen(true),
								children: t("setup.signIn")
							})
						]
					}),
					settingsOpen && status && /* @__PURE__ */ jsx("section", {
						id: "ps-settings",
						ref: settingsRef,
						tabIndex: -1,
						"aria-labelledby": "ps-settings-h",
						style: SECTION,
						children: /* @__PURE__ */ jsx(SettingsPanel, {
							t,
							studio,
							status,
							lang,
							onStatus: (s) => {
								setStatus(s);
								setLang(s.language);
								if (s.signedIn) studio.credits().then((c) => setBalance(c.videoCredits)).catch(() => void 0);
								setGalleryKey((k) => k + 1);
							},
							onClose: () => setSettingsOpen(false)
						})
					}),
					/* @__PURE__ */ jsxs("section", {
						"aria-labelledby": "ps-bar-label",
						style: {
							...SECTION,
							padding: 16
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
										children: [/* @__PURE__ */ jsx(Sparkles, {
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
											className: "ps-input",
											value: text,
											onChange: (e) => setText(e.target.value),
											placeholder: t("bar.label"),
											"aria-describedby": "ps-bar-picked",
											autoComplete: "off",
											style: {
												paddingLeft: 42,
												minHeight: 46,
												fontSize: 16
											}
										})]
									}),
									/* @__PURE__ */ jsx("button", {
										type: "submit",
										className: "ps-btn ps-make",
										"data-testid": "bar-make",
										style: {
											minHeight: 46,
											padding: "8px 22px"
										},
										children: t("make")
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
									gap: 8,
									marginTop: 10
								},
								children: TOOLS.map((x, i) => {
									const Icon = x.icon;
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
						style: SECTION,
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
							})
						]
					}),
					jobs.length > 0 && /* @__PURE__ */ jsx(JobsStrip, {
						t,
						jobs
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
			children: [/* @__PURE__ */ jsxs("form", {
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
			}), /* @__PURE__ */ jsxs("div", { children: [
				/* @__PURE__ */ jsx("h3", {
					style: {
						marginTop: 0,
						fontSize: 15
					},
					children: t("settings.account")
				}),
				status.signedIn ? /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx("p", { children: t("header.signedInAs", { name: status.username ?? "" }) }), /* @__PURE__ */ jsxs("button", {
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
				})] }) : twoFactor ? /* @__PURE__ */ jsxs("form", {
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
				})
			] })]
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
	return /* @__PURE__ */ jsxs("section", {
		"aria-labelledby": "ps-jobs-h",
		style: SECTION,
		"data-testid": "jobs",
		children: [/* @__PURE__ */ jsx("h2", {
			id: "ps-jobs-h",
			style: {
				margin: "0 0 10px",
				fontSize: 16
			},
			children: t("jobs.title")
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
								errorText(t, i.error.code, i.error.message)
							] }, i.photoId))]
						}),
						j.error && !j.batch && /* @__PURE__ */ jsx("div", {
							style: { color: C.text },
							children: errorText(t, j.error.code, j.error.message)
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
