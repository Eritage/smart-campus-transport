/** Channel-agnostic bot replies. The WhatsApp client and the web simulator both render these. */
export type BotButton = { id: string; title: string };
export type BotListRow = { id: string; title: string; description?: string };

export type BotReply =
  | { type: "text"; text: string }
  | { type: "buttons"; text: string; buttons: BotButton[] } // max 3 on WhatsApp
  | { type: "list"; text: string; buttonLabel: string; rows: BotListRow[] } // max 10 on WhatsApp
  | { type: "image"; url: string; caption?: string };

export type BotInput = {
  text?: string;
  replyId?: string; // id of a tapped button / list row
  location?: { latitude: number; longitude: number };
  name?: string;
};
