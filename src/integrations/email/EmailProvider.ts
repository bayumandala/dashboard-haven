import type { RawEmail } from "../../types/integrations";

export interface EmailProvider {
  readonly id: "outlook-com";
  fetchRecentEmails(hours: number): Promise<RawEmail[]>;
  openOriginalEmail(entryId: string): Promise<void>;
}
