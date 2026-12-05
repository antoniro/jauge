// Which build of the app this is: the day of its commit and the commit's short name (vite.config.ts).
declare const __APP_VERSION__: string

export const VERSION = __APP_VERSION__

export const REPOSITORY = 'https://github.com/antoniro/jauge'
/** The problem form on GitHub, with the version already filled in (.github/ISSUE_TEMPLATE/probleme.yml). */
export const REPORT_PROBLEM = `${REPOSITORY}/issues/new?template=probleme.yml&version=${encodeURIComponent(VERSION)}`
