import { MessageKey } from "./messageKeys.js";

export const messages: Record<MessageKey, string> = {
  // AUTH / SESSION
  [MessageKey.AUTH_UNAUTHORIZED]: "Unauthorized access",
  [MessageKey.AUTH_FORBIDDEN]: "You do not have permission to perform this action",
  [MessageKey.ACCOUNT_DISABLED]: "Your account has been disabled. Contact the transport office",
  [MessageKey.AUTH_SESSION_INVALID]: "Session not found or invalid",
  [MessageKey.AUTH_SESSION_EXPIRED]: "Session expired, please login again",
  [MessageKey.AUTH_INVALID_CREDENTIALS]: "Invalid email or password",
  [MessageKey.AUTH_LOGIN_SUCCESS]: "Login successful",
  [MessageKey.AUTH_LOGOUT_SUCCESS]: "Logout successful",
  [MessageKey.GET_ME_SUCCESS]: "User retrieved successfully",

  // ERROR HANDLING
  [MessageKey.RATE_LIMIT_EXCEEDED]: "Too many requests, please try again later",
  [MessageKey.SERVICE_TEMPORARILY_UNAVAILABLE]: "Service temporarily unavailable, please try again",
  [MessageKey.VALIDATION_ERROR]: "Validation failed",
  [MessageKey.DUPLICATE_RECORD]: "A record with these details already exists",
  [MessageKey.RECORD_NOT_FOUND]: "Record not found",
  [MessageKey.INVALID_DATA]: "Invalid data provided",
  [MessageKey.INTERNAL_SERVER_ERROR]: "Something went wrong, please try again",
  [MessageKey.ROUTE_NOT_FOUND]: "Route not found",

  // STOPS
  [MessageKey.STOP_NOT_FOUND]: "Bus stop not found",
  [MessageKey.STOP_CREATED_SUCCESSFULLY]: "Bus stop created successfully",
  [MessageKey.STOP_UPDATED_SUCCESSFULLY]: "Bus stop updated successfully",
  [MessageKey.STOPS_FETCHED_SUCCESSFULLY]: "Bus stops fetched successfully",
  [MessageKey.NEAREST_STOP_FOUND]: "Nearest bus stop found",

  // BUSES / DRIVERS
  [MessageKey.BUS_NOT_FOUND]: "Bus not found",
  [MessageKey.BUS_CREATED_SUCCESSFULLY]: "Bus created successfully",
  [MessageKey.BUS_UPDATED_SUCCESSFULLY]: "Bus updated successfully",
  [MessageKey.BUSES_FETCHED_SUCCESSFULLY]: "Buses fetched successfully",
  [MessageKey.DRIVER_NOT_FOUND]: "Driver not found",
  [MessageKey.DRIVER_CREATED_SUCCESSFULLY]: "Driver created successfully",
  [MessageKey.DRIVERS_FETCHED_SUCCESSFULLY]: "Drivers fetched successfully",
  [MessageKey.DRIVER_ALREADY_ASSIGNED]: "This driver is already assigned to another bus",
  [MessageKey.DRIVER_HAS_NO_BUS]: "No bus is assigned to this driver",

  // SETTINGS
  [MessageKey.SETTINGS_FETCHED_SUCCESSFULLY]: "Settings fetched successfully",
  [MessageKey.SETTINGS_UPDATED_SUCCESSFULLY]: "Settings updated successfully",

  // TICKETS
  [MessageKey.TICKET_CREATED_SUCCESSFULLY]: "Ticket created. Complete payment to activate it",
  [MessageKey.TICKET_FETCHED_SUCCESSFULLY]: "Ticket fetched successfully",
  [MessageKey.TICKETS_FETCHED_SUCCESSFULLY]: "Tickets fetched successfully",
  [MessageKey.TICKET_NOT_FOUND]: "Ticket not found",
  [MessageKey.TICKET_NOT_PAID]: "Ticket has not been paid for",
  [MessageKey.TICKET_ALREADY_USED]: "Ticket has already been used",
  [MessageKey.TICKET_EXPIRED]: "Ticket has expired",
  [MessageKey.STUDENT_NOT_FOUND]: "Student not found",

  // PAYMENTS
  [MessageKey.PAYMENT_NOT_FOUND]: "Payment not found",
  [MessageKey.PAYMENT_CONFIRMED]: "Payment confirmed",
  [MessageKey.PAYMENT_ALREADY_PROCESSED]: "Payment already processed",
  [MessageKey.PAYMENT_INIT_FAILED]: "Could not start payment, please try again",
  [MessageKey.PAYMENT_AMOUNT_MISMATCH]: "Payment amount does not match the ticket fare",
  [MessageKey.PAYMENT_WEBHOOK_REJECTED]: "Payment webhook rejected: unknown source",
  [MessageKey.PAYMENT_NOT_SUCCESSFUL]: "Payment has not been completed",
  [MessageKey.MOCK_PAYMENTS_DISABLED]: "Test payments are disabled on this server",

  // QUEUE
  [MessageKey.QUEUE_JOINED_SUCCESSFULLY]: "You have joined the queue",
  [MessageKey.QUEUE_POSITION_FETCHED]: "Queue position fetched successfully",
  [MessageKey.QUEUE_LEFT_SUCCESSFULLY]: "You have left the queue",
  [MessageKey.QUEUE_ENTRY_NOT_FOUND]: "You are not in any queue with this ticket",
  [MessageKey.ALREADY_IN_QUEUE]: "This ticket is already in a queue",
  [MessageKey.SAME_STOP_AND_DESTINATION]: "Pickup stop and destination cannot be the same",

  // DISPATCH
  [MessageKey.DEMAND_FETCHED_SUCCESSFULLY]: "Demand fetched successfully",
  [MessageKey.RECOMMENDATIONS_FETCHED_SUCCESSFULLY]: "Dispatch recommendations fetched successfully",
  [MessageKey.DISPATCH_CREATED_SUCCESSFULLY]: "Bus dispatched successfully",
  [MessageKey.DISPATCH_CANCELLED_SUCCESSFULLY]: "Dispatch cancelled successfully",
  [MessageKey.DISPATCH_NOT_FOUND]: "Dispatch not found",
  [MessageKey.DISPATCHES_FETCHED_SUCCESSFULLY]: "Dispatches fetched successfully",
  [MessageKey.BUS_NOT_AVAILABLE]: "This bus is not available for dispatch",
  [MessageKey.STOP_ALREADY_HAS_BUS]: "A bus is already on its way to this stop",
  [MessageKey.DASHBOARD_FETCHED_SUCCESSFULLY]: "Dashboard fetched successfully",

  // DRIVER TRIP
  [MessageKey.ASSIGNMENT_FETCHED_SUCCESSFULLY]: "Assignment fetched successfully",
  [MessageKey.LOCATION_UPDATED_SUCCESSFULLY]: "Location updated successfully",
  [MessageKey.BUS_ARRIVED_SUCCESSFULLY]: "Arrival recorded. Boarding has started",
  [MessageKey.BUS_DEPARTED_SUCCESSFULLY]: "Bus departed",
  [MessageKey.TRIP_COMPLETED_SUCCESSFULLY]: "Trip completed. Bus is available again",
  [MessageKey.INVALID_BUS_STATE]: "This action is not allowed in the current bus state",
  [MessageKey.SCAN_ACCEPTED]: "Ticket valid. Passenger boarded",
  [MessageKey.SCAN_REJECTED]: "Ticket rejected",
  [MessageKey.BUS_FULL]: "Bus is full",

  // WHATSAPP
  [MessageKey.WEBHOOK_VERIFIED]: "Webhook verified",
  [MessageKey.WEBHOOK_RECEIVED]: "Webhook received",
  [MessageKey.CHAT_REPLY]: "Bot reply generated",
};
