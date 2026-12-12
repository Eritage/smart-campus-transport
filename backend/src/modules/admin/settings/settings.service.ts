import { prisma } from "../../../config/db/index.js";
import {
  SystemSetting,
  TravelPeriod,
} from "../../../generated/prisma/client.js";
import { campusMinutesNow, toMinutes } from "../../../utils/date.js";
import { UpdateSettingsInput } from "./settings.schema.js";

const SETTINGS_ID = 1;

export class SettingsService {
  static async getSettings() {
    return prisma.systemSetting.upsert({
      where: { id: SETTINGS_ID },
      update: {},
      create: { id: SETTINGS_ID },
    });
  }

  static async updateSettings(data: UpdateSettingsInput) {
    await SettingsService.getSettings();
    return prisma.systemSetting.update({
      where: { id: SETTINGS_ID },
      data,
    });
  }

  /**
   * Morning peak: students mostly move from the gate INTO campus.
   * Evening peak: students mostly move from campus TOWARDS the gate.
   */
  static getCurrentPeriod(settings: SystemSetting, now = new Date()) {
    const minutes = campusMinutesNow(now);
    const within = (start: string, end: string) =>
      minutes >= toMinutes(start) && minutes < toMinutes(end);

    if (within(settings.morningPeakStart, settings.morningPeakEnd)) {
      return TravelPeriod.MORNING_PEAK;
    }
    if (within(settings.eveningPeakStart, settings.eveningPeakEnd)) {
      return TravelPeriod.EVENING_PEAK;
    }
    return TravelPeriod.OFF_PEAK;
  }
}
