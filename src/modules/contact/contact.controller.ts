import type { Request, Response } from "express";
import asyncHandler from "../../utils/asyncHandler.js";
import { createContactMessage } from "./contact.service.js";

export const submitContactMessage = asyncHandler(
  async (req: Request, res: Response) => {
    const contactMessage = await createContactMessage(req.body);

    res.status(201).json({
      success: true,
      message: "Your message has been submitted successfully.",
      data: {
        id: contactMessage._id,
        name: contactMessage.name,
        email: contactMessage.email,
        subject: contactMessage.subject,
        status: contactMessage.status,
        createdAt: contactMessage.createdAt,
      },
    });
  }
);
