/** Stand-in for `@kirocrew/app-sdk`, for the layout test only. */
import type { AppApi } from '@kirocrew/app-sdk'

export function activeLocale(): string {
  return 'en'
}

export function useAppApi(): AppApi {
  throw new Error('the layout harness passes a fake studio API instead')
}

/** Records what the page asked the host chat to open (window.__chat), for the layout test. */
export function useChatLauncher() {
  return {
    openChat: (opts?: { agent?: string; message?: string; autoSend?: boolean }) => {
      ;((window as unknown as { __chat: unknown[] }).__chat ??= []).push(opts)
    },
  }
}
