import { prisma } from "../../config/db/index.js";
import logger from "../../config/logger.js";
import AppError from "../../utils/AppErrors.js";
import { formatNaira } from "../../utils/string.js";
import { QueueService } from "../student/queue/queue.service.js";
import { TicketService } from "../student/ticket/ticket.service.js";
import { StopService } from "../transport/stop/stop.service.js";
import {
  backToMenuButtons,
  MenuIds,
  mainMenu,
} from "./whatsapp.messages.js";
import { BotInput, BotReply } from "./whatsapp.types.js";

const FAR_FROM_STOP_METERS = 500;

const TEXT_COMMANDS: Record<string, string> = {
  hi: MenuIds.MENU,
  hello: MenuIds.MENU,
  menu: MenuIds.MENU,
  start: MenuIds.MENU,
  buy: MenuIds.BUY,
  ticket: MenuIds.BUY,
  queue: MenuIds.QUEUE,
  join: MenuIds.QUEUE,
  track: MenuIds.TRACK,
  tickets: MenuIds.TICKETS,
  "my tickets": MenuIds.TICKETS,
  stops: MenuIds.STOPS,
  leave: MenuIds.LEAVE_QUEUE,
};

type Student = Awaited<ReturnType<typeof TicketService.findOrCreateStudent>>;

/**
 * Channel-agnostic conversation logic. WhatsApp webhooks and the web simulator
 * both call handleMessage() and render the returned replies.
 */
export class BotService {
  static async handleMessage(phone: string, input: BotInput): Promise<BotReply[]> {
    const student = await TicketService.findOrCreateStudent(phone, input.name);

    const command = input.location
      ? "location"
      : input.replyId ??
        TEXT_COMMANDS[(input.text ?? "").trim().toLowerCase()] ??
        "unknown";

    await prisma.chatSession.upsert({
      where: { studentId: student.id },
      update: { step: command },
      create: { studentId: student.id, step: command },
    });

    try {
      return await BotService.route(student, command, input);
    } catch (error) {
      if (error instanceof AppError) {
        return [backToMenuButtons(`⚠️ ${error.message}`)];
      }
      logger.error({ err: error }, "Bot failed to handle message");
      return [backToMenuButtons("Sorry, something went wrong. Please try again.")];
    }
  }

  private static async route(student: Student, command: string, input: BotInput) {
    if (command === "location" && input.location) {
      return BotService.handleLocation(input.location);
    }
    if (command.startsWith("dest:")) {
      return BotService.buyTicket(student, command.slice(5));
    }
    if (command.startsWith("stop:")) {
      return BotService.joinQueue(student, command.slice(5));
    }

    switch (command) {
      case MenuIds.MENU:
        return mainMenu();
      case MenuIds.BUY:
        return BotService.chooseDestination();
      case MenuIds.QUEUE:
        return BotService.chooseStop(student);
      case MenuIds.TRACK:
        return BotService.track(student);
      case MenuIds.TICKETS:
        return BotService.myTickets(student);
      case MenuIds.STOPS:
        return BotService.listStops();
      case MenuIds.LEAVE_QUEUE:
        return BotService.leaveQueue(student);
      default:
        return mainMenu("Sorry, I didn't get that. Please choose an option 👇");
    }
  }

  private static async chooseDestination(): Promise<BotReply[]> {
    const stops = await StopService.getActiveStops();
    return [
      {
        type: "list",
        text: "Where are you going?",
        buttonLabel: "Choose destination",
        rows: stops.map((stop) => ({
          id: `dest:${stop.id}`,
          title: stop.name,
          description: `Fare ${formatNaira(stop.fare)}`,
        })),
      },
    ];
  }

  private static async buyTicket(student: Student, destinationStopId: string): Promise<BotReply[]> {
    const { ticket, checkoutUrl } = await TicketService.createTicket({
      phone: student.phone,
      destinationStopId,
    });
    return [
      {
        type: "text",
        text:
          `🎫 Ticket ${ticket.reference}\n` +
          `To: ${ticket.destinationStop.name}\n` +
          `Fare: ${formatNaira(ticket.fare)}\n\n` +
          `Pay here 👇\n${checkoutUrl}\n\n` +
          `Your QR ticket will arrive here as soon as the payment is confirmed.`,
      },
    ];
  }

  private static async chooseStop(student: Student): Promise<BotReply[]> {
    const active = await QueueService.getActiveEntryForStudent(student.id);
    if (active) {
      return BotService.track(student);
    }

    const ticket = await TicketService.getUsableTicket(student.id);
    if (!ticket) {
      return [
        backToMenuButtons("You need a paid ticket before joining a queue.", [
          { id: MenuIds.BUY, title: "Buy a ticket" },
        ]),
      ];
    }

    const stops = await StopService.getActiveStops();
    return [
      {
        type: "text",
        text: "📍 Share your location (📎 → Location) and I'll find the nearest stop, or pick a stop below.",
      },
      {
        type: "list",
        text: `Where are you waiting? (ticket to ${ticket.destinationStop.name})`,
        buttonLabel: "Choose stop",
        rows: stops
          .filter((stop) => stop.id !== ticket.destinationStop.id)
          .map((stop) => ({ id: `stop:${stop.id}`, title: stop.name })),
      },
    ];
  }

  private static async handleLocation(location: {
    latitude: number;
    longitude: number;
  }): Promise<BotReply[]> {
    const { stop, distanceMeters } = await StopService.findNearestStop(location);
    const far = distanceMeters > FAR_FROM_STOP_METERS;
    return [
      {
        type: "buttons",
        text:
          `Nearest recognised stop: *${stop.name}* (${distanceMeters} m away).` +
          (far ? "\nThat's a bit far, please walk to the stop before the bus arrives." : "") +
          `\nJoin the queue there?`,
        buttons: [
          { id: `stop:${stop.id}`, title: "Yes, join here" },
          { id: MenuIds.QUEUE, title: "Pick another stop" },
        ],
      },
    ];
  }

  private static async joinQueue(student: Student, stopId: string): Promise<BotReply[]> {
    const ticket = await TicketService.getUsableTicket(student.id);
    if (!ticket) {
      return [
        backToMenuButtons("You need a paid ticket before joining a queue.", [
          { id: MenuIds.BUY, title: "Buy a ticket" },
        ]),
      ];
    }

    const queue = await QueueService.joinQueue({
      phone: student.phone,
      ticketReference: ticket.reference,
      stopId,
    });

    return [
      backToMenuButtons(
        `✅ You're in the virtual queue at *${queue.stop.name}* → ${queue.destination.name}.\n` +
          `Position: ${queue.position} · ${queue.waitingAtStop} waiting here.\n` +
          `I'll message you when a bus is assigned.`,
        [
          { id: MenuIds.TRACK, title: "Track my bus" },
          { id: MenuIds.LEAVE_QUEUE, title: "Leave queue" },
        ]
      ),
    ];
  }

  private static async track(student: Student): Promise<BotReply[]> {
    const active = await QueueService.getActiveEntryForStudent(student.id);
    if (!active) {
      return [
        backToMenuButtons("You're not in any queue right now.", [
          { id: MenuIds.QUEUE, title: "Join queue" },
        ]),
      ];
    }

    const queue = await QueueService.getQueueStatus(active.ticket.reference);
    const text = queue.bus
      ? `🚌 ${queue.bus.label} is coming to ${queue.stop.name}` +
        (queue.bus.etaMinutes ? `, ETA about ${queue.bus.etaMinutes} min` : "") +
        `.\n${queue.bus.seatsLeft} seats free.`
      : `You're number ${queue.position} at ${queue.stop.name} (${queue.waitingAtStop} waiting).\nNo bus assigned yet, I'll message you when one is on the way.`;

    return [
      backToMenuButtons(text, [
        { id: MenuIds.TRACK, title: "Refresh" },
        { id: MenuIds.LEAVE_QUEUE, title: "Leave queue" },
      ]),
    ];
  }

  private static async myTickets(student: Student): Promise<BotReply[]> {
    const tickets = await TicketService.getStudentTickets(student.phone, 3);
    if (tickets.length === 0) {
      return [
        backToMenuButtons("You have no tickets yet.", [
          { id: MenuIds.BUY, title: "Buy a ticket" },
        ]),
      ];
    }
    const lines = tickets.map(
      (ticket) =>
        `• ${ticket.reference} → ${ticket.destinationStop.name} · ${ticket.status.replace("_", " ").toLowerCase()}`
    );
    return [backToMenuButtons(`Your recent tickets:\n${lines.join("\n")}`)];
  }

  private static async listStops(): Promise<BotReply[]> {
    const stops = await StopService.getActiveStops();
    const counts = await prisma.queueEntry.groupBy({
      by: ["stopId"],
      where: { status: { in: ["WAITING", "ASSIGNED"] } },
      _count: { _all: true },
    });
    const lines = stops.map((stop) => {
      const waiting = counts.find((row) => row.stopId === stop.id)?._count._all ?? 0;
      return `• ${stop.name}: ${waiting} waiting`;
    });
    return [
      backToMenuButtons(`Recognised bus stops:\n${lines.join("\n")}`, [
        { id: MenuIds.QUEUE, title: "Join queue" },
      ]),
    ];
  }

  private static async leaveQueue(student: Student): Promise<BotReply[]> {
    const active = await QueueService.getActiveEntryForStudent(student.id);
    if (!active) {
      return [backToMenuButtons("You're not in any queue right now.")];
    }
    await QueueService.leaveQueue({
      phone: student.phone,
      ticketReference: active.ticket.reference,
    });
    return [
      backToMenuButtons("You've left the queue. Your ticket is still valid.", [
        { id: MenuIds.QUEUE, title: "Join queue" },
      ]),
    ];
  }
}
