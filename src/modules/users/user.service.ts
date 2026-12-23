import { fromNodeHeaders } from "better-auth/node";
import type { IncomingHttpHeaders } from "node:http";
import { auth } from "../../lib/auth.js";
import { USER_ROLES } from "../../constants/index.js";
import { ApiError } from "../../utils/ApiError.js";
import { getUserCollection } from "../../utils/userLookup.js";
import type { CreateOperatorInput } from "./user.validation.js";

export const createOperator = async (
  input: CreateOperatorInput,
  requestHeaders: IncomingHttpHeaders,
) => {
  const email = input.email.trim().toLowerCase();
  const existing = await getUserCollection().findOne({ email });

  if (existing) {
    throw new ApiError(409, "An account with this email already exists.");
  }

  // The route is already protected by JWT authentication and the Admin role guard.
  // Use Better Auth's session-based Admin API only when a cookie is available.
  if (requestHeaders.cookie) {
    const result = await auth.api.createUser({
      body: {
        name: input.name,
        email,
        password: input.password,
        role: USER_ROLES.OPERATOR,
        data: {
          phoneNumber: input.phoneNumber,
        },
      },
      headers: fromNodeHeaders(requestHeaders),
    });

    return result.user;
  }

  // JWT-verified Admin request without a Better Auth session cookie.
  const ctx = await auth.$context;
  const hashedPassword = await ctx.password.hash(input.password);

  const createdUser = await ctx.internalAdapter.createUser(
    {
      name: input.name,
      email,
      emailVerified: true,
      role: USER_ROLES.OPERATOR,
      phoneNumber: input.phoneNumber,
    },
    { method: "admin" },
  );

  if (!createdUser) {
    throw new ApiError(500, "Failed to create operator account.");
  }

  await ctx.internalAdapter.createAccount({
    accountId: createdUser.id,
    providerId: "credential",
    userId: createdUser.id,
    password: hashedPassword,
  });

  return createdUser;
};

