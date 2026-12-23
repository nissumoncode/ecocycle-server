import mongoose from "mongoose";
import { env } from "./env.js";

export const connectDB = async (): Promise<void> => {
  try {
    await mongoose.connect(env.DATABASE_URL, {
      dbName: "ecocycle",
    });

    console.log("MongoDB connected successfully");
    console.log("Database: ecocycle");
  } catch (error) {
    console.error("MongoDB connection failed:", error);
    process.exit(1);
  }
};
