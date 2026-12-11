import { useEffect } from 'react'
import { create } from 'zustand'

type ContentPage = 'correction' | 'translation'

interface ContentState {
  pages: Partial<Record<ContentPage, boolean>>
}

export const useContentStore = create<ContentState>()(() => ({ pages: {} }))

/** Marks a tab as holding work, so the menu can frame it. */
export function useTabContent(page: ContentPage, hasContent: boolean): void {
  useEffect(() => {
    useContentStore.setState((s) => ({ pages: { ...s.pages, [page]: hasContent } }))
  }, [page, hasContent])
}
