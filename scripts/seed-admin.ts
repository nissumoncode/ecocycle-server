import "dotenv/config";
import { MongoClient } from "mongodb";
import { auth } from "../src/lib/auth.js";
import { env } from "../src/config/env.js";

const run = async (): Promise<void> => {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME?.trim() || "EcoCycle Admin";
  const phoneNumber = process.env.ADMIN_PHONE?.trim() || "";

  if (!email || !password) {
    throw new Error(
      "ADMIN_EMAIL and ADMIN_PASSWORD environment variables are required to seed an admin account."
    );
  }

  if (password.length < 8) {
    throw new Error("ADMIN_PASSWORD must be at least 8 characters long.");
  }

  const client = new MongoClient(env.DATABASE_URL);

  try {
    await client.connect();
    const db = client.db("ecocycle");
    const users = db.collection("user");

    const existing = await users.findOne({ email });

    if (existing) {
      if (existing.role !== "admin") {
        await users.updateOne(
          { _id: existing._id },
          {
            $set: {
              role: "admin",
              updatedAt: new Date(),
            },
          }
        );
        console.log(`Updated existing user (${email}) to role: admin.`);
      } else {
        console.log(`Admin account already exists for ${email}. No changes made.`);
      }
      return;
    }

    const result = await auth.api.signUpEmail({
      body: {
        name,
        email,
        password,
        ...(phoneNumber ? { phoneNumber } : { phoneNumber: "+10000000000" }),
      },
    });

    if (!result?.user) {
      throw new Error("Failed to create admin user via Better Auth.");
    }

    await users.updateOne(
      { email },
      {
        $set: {
          role: "admin",
          ...(phoneNumber ? { phoneNumber } : {}),
          emailVerified: true,
          updatedAt: new Date(),
        },
      }
    );

    console.log(`Admin account created successfully for ${email}.`);
  } finally {
    await client.close();
  }
};

run()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Seed admin failed:", error);
    process.exit(1);
  });
