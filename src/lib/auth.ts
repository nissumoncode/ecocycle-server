import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { MongoClient } from "mongodb";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { admin as adminPlugin, jwt } from "better-auth/plugins";

import { env } from "../config/env.js";
import {
  ac,
  adminRole,
  customerRole,
  operatorRole,
} from "../constants/auth-permissions.js";

const client = new MongoClient(env.DATABASE_URL);
export const db = client.db("ecocycle");

export const closeAuthClient = async (): Promise<void> => {
  await client.close();
};

export const auth = betterAuth({
  appName: "EcoCycle",

  baseURL: env.BETTER_AUTH_URL,

  secret: env.BETTER_AUTH_SECRET,

  advanced: {
    defaultCookieAttributes: {
      sameSite: env.NODE_ENV === "production" ? "none" : "lax",
      secure: env.NODE_ENV === "production",
    },
  },

  trustedOrigins: [env.FRONTEND_URL, "http://localhost:3000"],

  database: mongodbAdapter(db, {
    client,
  }),

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
  },

  user: {
    additionalFields: {
      phoneNumber: {
        type: "string",
        required: false,
        input: true,
      },
    },
  },

  databaseHooks: {
    user: {
      create: {
        before: async (user, context) => {
          // Require phone number only for email/password registration.
          // Google registration and Admin-created users remain unaffected.
          if (context?.path !== "/sign-up/email") {
            return;
          }

          const name = typeof user.name === "string" ? user.name.trim() : "";

          const phoneNumber = user.phoneNumber;

          if (name.length < 2) {
            throw new APIError("BAD_REQUEST", {
              message: "Full name must contain at least 2 characters.",
            });
          }

          if (
            typeof phoneNumber !== "string" ||
            !/^\+?[0-9\s()-]{10,20}$/.test(phoneNumber.trim())
          ) {
            throw new APIError("BAD_REQUEST", {
              message: "A valid phone number is required.",
            });
          }

          return {
            data: {
              ...user,
              name,
              phoneNumber: phoneNumber.trim(),
            },
          };
        },
      },
    },
  },

  socialProviders:
    env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
      ? {
          google: {
            clientId: env.GOOGLE_CLIENT_ID,
            clientSecret: env.GOOGLE_CLIENT_SECRET,
          },
        }
      : {},

  plugins: [
    adminPlugin({
      ac,
      roles: {
        admin: adminRole,
        customer: customerRole,
        operator: operatorRole,
      },
      defaultRole: "customer",
      adminRoles: ["admin"],
    }),

    jwt({
      jwt: {
        definePayload: ({ user }) => ({
          id: user.id,
          email: user.email,
          role: user.role,
        }),
      },
    }),
  ],
});
