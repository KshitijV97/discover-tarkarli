import type { DefaultSession } from "next-auth";
import type { UserRole } from "@/lib/server/platform-users-repo";

declare module "next-auth" {
  interface Session {
    /** role: at the Partner this site serves. console: may open /console (platform admin or a Partner member). */
    user: { id: string; role: UserRole; console?: boolean } & DefaultSession["user"];
  }
}
