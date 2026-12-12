import { ENV } from "../../config/env.js";
import { formatNaira } from "../../utils/string.js";
import { BotReply } from "./whatsapp.types.js";

export const MenuIds = {
  BUY: "menu:buy",
  QUEUE: "menu:queue",
  TRACK: "menu:track",
  TICKETS: "menu:tickets",
  STOPS: "menu:stops",
  MENU: "menu:main",
  LEAVE_QUEUE: "menu:leave",
} as const;

export const ticketQrUrl = (reference: string) =>
  `${ENV.APP_URL}/api/v1/tickets/${reference}/qr.png`;

export const mainMenu = (greeting?: string): BotReply[] => [
  {
    type: "list",
    text:
      greeting ??
      "Welcome to OAU Campus Transport 🚌\nWhat would you like to do?",
    buttonLabel: "Choose a service",
    rows: [
      { id: MenuIds.BUY, title: "Buy a ticket", description: "Pick a destination and pay" },
      { id: MenuIds.QUEUE, title: "Join queue", description: "Wait virtually at a bus stop" },
      { id: MenuIds.TRACK, title: "Track my bus", description: "See your bus and ETA" },
      { id: MenuIds.TICKETS, title: "My tickets", description: "Your recent tickets" },
      { id: MenuIds.STOPS, title: "Find a bus stop", description: "Stops and how busy they are" },
    ],
  },
];

export const backToMenuButtons = (text: string, extra: { id: string; title: string }[] = []): BotReply => ({
  type: "buttons",
  text,
  buttons: [...extra, { id: MenuIds.MENU, title: "Main menu" }].slice(0, 3),
});

export const ticketIssuedMessages = (ticket: {
  reference: string;
  fare: number;
  expiresAt: Date;
  destinationStop: { name: string };
}): BotReply[] => [
  {
    type: "image",
    url: ticketQrUrl(ticket.reference),
    caption: `Ticket ${ticket.reference}`,
  },
  {
    type: "text",
    text:
      `✅ Payment confirmed\n\n` +
      `Ticket: *${ticket.reference}*\n` +
      `To: ${ticket.destinationStop.name}\n` +
      `Fare: ${formatNaira(ticket.fare)}\n` +
      `Valid until: ${ticket.expiresAt.toLocaleString("en-NG", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" })}\n\n` +
      `Show this QR code to the driver when boarding. It can only be used once.`,
  },
  backToMenuButtons("Ready to wait for a bus?", [
    { id: MenuIds.QUEUE, title: "Join queue" },
  ]),
];
