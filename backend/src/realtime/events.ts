export enum SocketEvent {
  // client -> server
  SUBSCRIBE_STUDENT = "student:subscribe",

  // server -> admins
  DEMAND_UPDATED = "demand:updated",
  DEMAND_ALERT = "demand:alert",
  DISPATCH_CREATED = "dispatch:created",
  DISPATCH_UPDATED = "dispatch:updated",
  TICKET_PAID = "ticket:paid",
  TICKET_SCANNED = "ticket:scanned",

  // server -> everyone (live map)
  BUS_UPDATED = "bus:updated",

  // server -> one driver's bus room
  ASSIGNMENT_UPDATED = "assignment:updated",

  // server -> one student
  STUDENT_MESSAGE = "student:message",
}

export const Rooms = {
  admins: "admins",
  bus: (busId: string) => `bus:${busId}`,
  student: (phone: string) => `student:${phone}`,
};
