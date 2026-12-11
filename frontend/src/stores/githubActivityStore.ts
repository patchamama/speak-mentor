import { create } from 'zustand'

/** Writes to GitHub in progress. */
export const useGitHubActivityStore = create<{ writing: number }>()(() => ({ writing: 0 }))

export async function trackGitHubWrite<T>(request: Promise<T>): Promise<T> {
  useGitHubActivityStore.setState((s) => ({ writing: s.writing + 1 }))
  try {
    return await request
  } finally {
    useGitHubActivityStore.setState((s) => ({ writing: s.writing - 1 }))
  }
}
