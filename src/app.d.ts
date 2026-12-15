// See https://svelte.dev/docs/kit/types#app
declare global {
  namespace App {
    // interface Error {}
    interface Locals {
      /** Whoever is signed in with GitHub (or the owner, via the token). */
      user: import("$lib/server/session").SessionUser | null;
      /** The signed-in user is the blog's owner (may use /write). */
      owner: boolean;
    }
    // interface PageData {}
    // interface PageState {}
    // interface Platform {}
  }
}

export {};
