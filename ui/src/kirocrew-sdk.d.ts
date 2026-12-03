/**
 * The host module this bundle imports. It is not on npm: the Kiro Crew dashboard's
 * import map serves it at runtime, so vite.config.ts keeps it external. Only the names
 * this page uses are declared. `raw` returns the fetch Response (Kiro Crew 0.14.1's
 * app SDK, read from the dashboard bundle); the page uses it for media bytes.
 * The page does not use `@kirocrew/app-sdk/ui`: its buttons carry the host accent
 * color, and this design keeps to its own Haiti palette (theme.ts).
 */
declare module '@kirocrew/app-sdk' {
  export interface AppApi {
    request<T = unknown>(path: string, init?: RequestInit): Promise<T>
    get<T = unknown>(path: string, init?: RequestInit): Promise<T>
    raw?(path: string, init?: RequestInit): Promise<Response>
  }
  export function useAppApi(): AppApi
  export function activeLocale(): string
  /** Published SDK (kirocrew-app-sdk.d.ts): open a chat in the host dashboard; no manifest permission needed. */
  export interface ChatLaunchOptions {
    agent?: string
    message?: string
    slotKey?: string
    autoSend?: boolean
    /** Setting it opens a draft session (not sent automatically); omitted = 'persistent'. */
    memoryMode?: 'persistent' | 'incognito' | 'temporary'
  }
  export function useChatLauncher(): { openChat: (opts?: ChatLaunchOptions) => void }
}
