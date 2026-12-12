import { emitToStudent } from "../../realtime/socket.js";
import { SocketEvent } from "../../realtime/events.js";
import { WhatsappClient } from "../whatsapp/whatsapp.client.js";
import { BotReply } from "../whatsapp/whatsapp.types.js";

export class NotificationService {
  /** Pushes bot messages to the student on WhatsApp (if configured) and to any open web simulator */
  static async notifyStudent(phone: string, replies: BotReply[]) {
    emitToStudent(phone, SocketEvent.STUDENT_MESSAGE, { replies });
    await WhatsappClient.send(phone, replies);
  }

  static notifyStudentText(phone: string, text: string) {
    return NotificationService.notifyStudent(phone, [{ type: "text", text }]);
  }

  /** Fire-and-forget helper for use after a DB transaction */
  static notifyMany(phones: string[], text: string) {
    void Promise.all(
      phones.map((phone) => NotificationService.notifyStudentText(phone, text))
    );
  }
}
