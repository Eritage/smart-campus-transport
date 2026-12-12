import { prisma } from "../../../config/db/index.js";
import { NOT_FOUND, UNAUTHORIZED } from "../../../constants/http.js";
import { MessageKey } from "../../../constants/messageKeys.js";
import { messages } from "../../../constants/messages.en.js";
import appAssert from "../../../utils/appAssert.js";
import { compareValue } from "../../../utils/bcrypt.js";
import { hoursFromNow } from "../../../utils/date.js";
import { signToken } from "../../../utils/jwt.js";
import { LoginInput } from "./auth.schema.js";

const SESSION_HOURS = 12;

export class AuthService {
  static async login(data: LoginInput, userAgent?: string) {
    const user = await prisma.user.findUnique({
      where: { email: data.email },
    });

    appAssert(
      user && (await compareValue(data.password, user.passwordHash)),
      UNAUTHORIZED,
      messages[MessageKey.AUTH_INVALID_CREDENTIALS],
      MessageKey.AUTH_INVALID_CREDENTIALS
    );
    appAssert(
      user.isActive,
      UNAUTHORIZED,
      messages[MessageKey.ACCOUNT_DISABLED],
      MessageKey.ACCOUNT_DISABLED
    );

    const session = await prisma.session.create({
      data: {
        userId: user.id,
        userAgent,
        expiresAt: hoursFromNow(SESSION_HOURS),
      },
    });

    const accessToken = signToken({
      userId: user.id,
      sessionId: session.id,
      role: user.role,
    });

    const { passwordHash: _passwordHash, ...safeUser } = user;
    return { user: safeUser, accessToken };
  }

  static async logout(sessionId: string) {
    await prisma.session.deleteMany({ where: { id: sessionId } });
  }

  static async getMe(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        bus: { select: { id: true, label: true, plateNumber: true } },
      },
    });

    appAssert(
      user,
      NOT_FOUND,
      messages[MessageKey.RECORD_NOT_FOUND],
      MessageKey.RECORD_NOT_FOUND
    );
    return user;
  }
}
