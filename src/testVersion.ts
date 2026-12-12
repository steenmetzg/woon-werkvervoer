/** De testversie staat in de submap test/ en deelt de opslag met de echte app. */
export function isTestVersion(): boolean {
  return typeof location !== 'undefined' && location.pathname.includes('/test/')
}
