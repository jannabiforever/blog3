declare global {
  namespace App {
    interface Locals {
      user: import("$lib/server/session").SessionUser | null;
      owner: boolean;
    }
  }
}

export {};
